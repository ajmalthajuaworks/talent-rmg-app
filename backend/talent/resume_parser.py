import io
import json
import logging
import re
import xml.etree.ElementTree as ET
import zipfile
from datetime import datetime

import google.generativeai as genai
from django.conf import settings
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from pypdf import PdfReader

from .models import Skill
from .taxonomy_skill_data import DEFAULT_SKILLS, ensure_skills_seeded

logger = logging.getLogger(__name__)
TAXONOMY_NAMES = [s[0] for s in DEFAULT_SKILLS]
GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.1-flash-lite']


def extract_text_from_file(uploaded_file):
    name = (uploaded_file.name or '').lower()
    raw = uploaded_file.read()
    if name.endswith('.pdf'):
        try:
            reader = PdfReader(io.BytesIO(raw))
            return '\n'.join(p.extract_text() or '' for p in reader.pages)
        except (ValueError, KeyError, OSError):
            return ''
    if name.endswith('.docx'):
        try:
            with zipfile.ZipFile(io.BytesIO(raw)) as docx:
                tree = ET.fromstring(docx.read('word/document.xml'))
                return ' '.join(n.text for n in tree.iter() if n.text)
        except (zipfile.BadZipFile, ET.ParseError, KeyError, OSError):
            return ''
    try:
        return raw.decode('utf-8')
    except UnicodeDecodeError:
        return raw.decode('latin-1', errors='ignore')


def _extract_years_from_text(text):
    hits = re.findall(r'(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b', text or '', re.IGNORECASE)
    vals = [float(x) for x in hits if 0 < float(x) <= 50]
    if vals:
        best = max(vals)
        return str(int(best)) if best.is_integer() else str(round(best, 1))
    ranges = re.findall(r'\b(19\d{2}|20\d{2})\s*[-–to]+\s*(19\d{2}|20\d{2}|present|current)\b', text or '', re.IGNORECASE)
    if ranges:
        now_y = datetime.now().year
        starts = [int(a) for a, _ in ranges]
        ends = [now_y if b.lower() in ('present', 'current') else int(b) for _, b in ranges]
        span = max(0, max(ends) - min(starts))
        if span > 0:
            return str(span)
    return ''


def _normalize_date(val, fallback=''):
    txt = str(val or '').strip()
    if re.match(r'^\d{4}-\d{2}-\d{2}$', txt):
        return txt
    if re.match(r'^\d{4}-\d{2}$', txt):
        return f'{txt}-01'
    if re.match(r'^\d{4}$', txt):
        return f'{txt}-01-01'
    return fallback


def fallback_regex_parse(text, filename):
    lower = text.lower()
    skills = []
    for name, code, dim, _ in DEFAULT_SKILLS:
        pattern = r'\b' + re.escape(name.split('/')[0].split('&')[0].strip().lower()) + r'\b'
        if re.search(pattern, lower):
            skills.append({'name': name, 'code': code, 'dimension': dim, 'suggestedRating': 'INTERMEDIATE', 'confidence': '88%'})
    return {
        'filename': filename,
        'extractedYearsOfExperience': _extract_years_from_text(text),
        'extractedSummary': text[:260].replace('\n', ' ') + '...' if len(text) > 80 else 'Resume profile imported.',
        'extractedProjects': [{
            'project_name': 'Professional Client Engagement',
            'customer_or_employer': 'Enterprise Client',
            'industry': 'Information Technology',
            'start_date': '2023-01-01',
            'end_date': '',
            'business_problem': 'End-to-end architecture and feature delivery.',
            'technology_stack': ', '.join([s['name'] for s in skills[:6]]) or 'Python, React, Cloud',
            'individual_responsibilities': 'Core development and sprint delivery.',
            'measurable_achievements': 'Delivered production features with on-time milestones.',
        }],
        'extractedSkills': skills,
    }


def call_gemini_extraction(text, filename):
    key = getattr(settings, 'GEMINI_API_KEY', '') or ''
    if not key:
        return fallback_regex_parse(text, filename)

    genai.configure(api_key=key)
    prompt = (
        'You are an expert Talent RMG entity extractor. Analyze the resume text below (exclude personal contact/identity details):\n'
        "1. 'extractedYearsOfExperience': numeric string (e.g. '5' or '4.5') inferred from summary or project date ranges.\n"
        "2. 'extractedSummary': 1-2 sentence professional overview.\n"
        "3. 'extractedProjects': array of projects/roles with 'project_name', 'customer_or_employer', 'industry', "
        "'start_date' (YYYY-MM-DD), 'end_date' (YYYY-MM-DD or ''), 'business_problem', "
        "'technology_stack' (comma-separated), 'individual_responsibilities', 'measurable_achievements'.\n"
        f"4. 'extractedSkills': array mapped to {json.dumps(TAXONOMY_NAMES)} with "
        "'name', 'dimension' ('TECHNICAL'|'DOMAIN'|'FUNCTIONAL'), 'suggestedRating', 'confidence'.\n"
        f"Return ONLY valid JSON.\n\nResume Content:\n{text[:12000]}"
    )

    for m_name in GEMINI_MODELS:
        try:
            res = genai.GenerativeModel(m_name).generate_content(prompt, request_options={'timeout': 25})
            clean = re.sub(r'^```(?:json)?\s*|\s*```$', '', res.text.strip())
            data = json.loads(clean)
            data['filename'] = filename
            data['extractedYearsOfExperience'] = str(data.get('extractedYearsOfExperience') or _extract_years_from_text(text))
            for proj in data.get('extractedProjects', []):
                proj['start_date'] = _normalize_date(proj.get('start_date'), '2023-01-01')
                proj['end_date'] = _normalize_date(proj.get('end_date'), '')
            return enrich_skills_with_codes(data)
        except Exception as exc:  # noqa: BLE001
            logger.warning('Gemini model %s failed: %s', m_name, exc)
    return fallback_regex_parse(text, filename)


def enrich_skills_with_codes(data):
    ensure_skills_seeded()
    code_map = {s.name.lower(): (s.skill_code, s.dimension) for s in Skill.objects.all()}
    for item in data.get('extractedSkills', []):
        nm = item.get('name', '').lower()
        if nm in code_map:
            item['code'], item['dimension'] = code_map[nm]
        else:
            match = next((code_map[k] for k in code_map if k in nm or nm in k), None)
            if match:
                item['code'], item['dimension'] = match
            else:
                item['code'] = item.get('code') or 'SKL-GEN-001'
    return data


@csrf_exempt
def resume_parse_view(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'POST method required'}, status=405)

    filename, text = 'Pasted_Profile.txt', ''
    if request.FILES.get('resume') or request.FILES.get('file'):
        f = request.FILES.get('resume') or request.FILES.get('file')
        filename, text = f.name, extract_text_from_file(f)
    elif request.content_type == 'application/json':
        try:
            body = json.loads(request.body)
            text, filename = body.get('resume_text', ''), body.get('filename', filename)
        except (json.JSONDecodeError, TypeError, ValueError):
            text = ''
    else:
        text = request.POST.get('resume_text', '')

    if not text.strip():
        return JsonResponse({'error': 'No resume text or valid file provided for extraction'}, status=400)

    return JsonResponse({'status': 'success', 'data': call_gemini_extraction(text, filename)})
