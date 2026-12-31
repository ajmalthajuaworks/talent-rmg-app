import io
import json
import logging
import re
import xml.etree.ElementTree as ET
import zipfile
from datetime import date, datetime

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
    name, raw = (uploaded_file.name or '').lower(), uploaded_file.read()
    try:
        if name.endswith('.pdf'):
            return '\n'.join(p.extract_text() or '' for p in PdfReader(io.BytesIO(raw)).pages)
        if name.endswith('.docx'):
            with zipfile.ZipFile(io.BytesIO(raw)) as docx:
                return ' '.join(n.text for n in ET.fromstring(docx.read('word/document.xml')).iter() if n.text)
    except Exception as exc:  # noqa: BLE001
        logger.warning('File text extraction failed (%s): %s', name, exc)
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
        if max(ends) > min(starts):
            return str(max(ends) - min(starts))
    return ''


def _normalize_date(val, fallback=''):
    txt = str(val or '').strip()
    pats = ((r'^\d{4}-\d{2}-\d{2}$', ''), (r'^\d{4}-\d{2}$', '-01'), (r'^\d{4}$', '-01-01'))
    return next((f'{txt}{suf}' for pat, suf in pats if re.match(pat, txt)), fallback)


def _parse_date(val, default=None):
    norm = _normalize_date(val, '')
    try:
        return datetime.strptime(norm, '%Y-%m-%d').date() if norm else default
    except ValueError:
        return default


def compute_skill_years_from_projects(skill_name, projects):
    low = (skill_name or '').strip().lower()
    if not low or not projects:
        return 0.0
    parts = [p.strip() for p in re.split(r'[/&]', low) if len(p.strip()) >= 2]
    first = parts[0].split()[0].split('.')[0] if parts else ''
    skip = {'individual', 'industrial', 'technical', 'solution', 'financial', 'energy', 'rest'}
    keys = ('technology_stack', 'individual_responsibilities', 'project_name')
    intervals = []
    for proj in (p for p in projects if isinstance(p, dict)):
        hay = ' '.join(str(proj.get(k) or '') for k in keys).lower()
        matched = any(p in hay for p in parts) or (
            len(first) >= 3 and first not in skip and re.search(rf'\b{re.escape(first)}\b', hay)
        )
        if matched:
            s, e = _parse_date(proj.get('start_date')), _parse_date(proj.get('end_date'), date.today())
            if s and e:
                intervals.append((s, max(s, e)))
    merged = []
    for s, e in sorted(intervals):
        if merged and s <= merged[-1][1]:
            merged[-1] = (merged[-1][0], max(merged[-1][1], e))
        else:
            merged.append((s, e))
    return round(sum((e - s).days for s, e in merged) / 365.25, 1)


def rating_from_years(years):
    yrs = float(years or 0)
    if yrs <= 0:
        return 'ZERO'
    if yrs <= 0.5:
        return 'TRAINED'
    if yrs <= 1.0:
        return 'BEGINNER'
    if yrs <= 2.0:
        return 'INTERMEDIATE'
    if yrs < 5.0:
        return 'ADVANCED'
    return 'EXPERT'


def fallback_regex_parse(text, filename):
    lower = text.lower()
    skills = [
        {'name': n, 'code': c, 'dimension': d, 'confidence': '88%'}
        for n, c, d, _ in DEFAULT_SKILLS
        if re.search(r'\b' + re.escape(n.split('/')[0].split('&')[0].strip().lower()) + r'\b', lower)
    ]
    if not skills:
        return {
            'filename': filename,
            'extractedYearsOfExperience': _extract_years_from_text(text),
            'extractedSkills': [],
            'extractedSummary': '',
            'extractedProjects': [],
        }
    return enrich_skills_with_codes({
        'filename': filename, 'extractedYearsOfExperience': _extract_years_from_text(text), 'extractedSkills': skills,
        'extractedSummary': text[:260].replace('\n', ' ') + '...' if len(text) > 80 else 'Resume profile imported.',
        'extractedProjects': [{
            'project_name': 'Professional Client Engagement', 'customer_or_employer': 'Enterprise Client',
            'industry': 'Information Technology', 'start_date': '2023-01-01', 'end_date': '',
            'business_problem': 'End-to-end architecture and feature delivery.',
            'technology_stack': ', '.join([s['name'] for s in skills[:6]]),
            'individual_responsibilities': 'Core development and sprint delivery.',
            'measurable_achievements': 'Delivered production features with on-time milestones.'}],
    })


def call_gemini_extraction(text, filename):
    key = getattr(settings, 'GEMINI_API_KEY', '') or ''
    if not key:
        return fallback_regex_parse(text, filename)

    genai.configure(api_key=key)
    prompt = (
        'You are an expert Talent RMG entity extractor. Analyze resume text (exclude contact details):\n'
        "1. 'extractedYearsOfExperience': numeric string (e.g. '5' or '4.5'). 2. 'extractedSummary': 1-2 sentences.\n"
        "3. 'extractedProjects': array with 'project_name', 'customer_or_employer', 'industry', 'start_date' "
        "(YYYY-MM-DD), 'end_date' (YYYY-MM-DD or ''), 'business_problem', 'technology_stack', "
        "'individual_responsibilities', 'measurable_achievements'.\n"
        f"4. 'extractedSkills': array mapped to {json.dumps(TAXONOMY_NAMES)} with 'name', 'dimension' "
        f"('TECHNICAL'|'DOMAIN'|'FUNCTIONAL'), 'confidence'. Return ONLY valid JSON.\n\nResume:\n{text[:12000]}"
    )

    for m_name in GEMINI_MODELS:
        try:
            res = genai.GenerativeModel(m_name).generate_content(prompt, request_options={'timeout': 25})
            data = json.loads(re.sub(r'^```(?:json)?\s*|\s*```$', '', res.text.strip()))
            if isinstance(data, dict):
                data['filename'] = filename
                data['extractedYearsOfExperience'] = str(data.get('extractedYearsOfExperience') or _extract_years_from_text(text))
                return enrich_skills_with_codes(data)
        except Exception as exc:  # noqa: BLE001
            logger.warning('Gemini model %s failed: %s', m_name, exc)
    return fallback_regex_parse(text, filename)


def enrich_skills_with_codes(data):
    ensure_skills_seeded()
    data = data if isinstance(data, dict) else {}
    code_map = {s.name.lower(): (s.skill_code, s.dimension) for s in Skill.objects.all()}
    projects = [p for p in (data.get('extractedProjects') or []) if isinstance(p, dict)]
    txt_f = ('technology_stack', 'individual_responsibilities', 'business_problem', 'measurable_achievements')
    for proj in projects:
        proj['start_date'] = _normalize_date(proj.get('start_date'), '2023-01-01')
        proj['end_date'] = _normalize_date(proj.get('end_date'), '')
        proj.update({tf: ', '.join(str(x) for x in proj[tf] if x) for tf in txt_f if isinstance(proj.get(tf), list)})
    norm_skills = []
    for raw in (data.get('extractedSkills') if isinstance(data.get('extractedSkills'), list) else []):
        item = {'name': raw} if isinstance(raw, str) else (dict(raw) if isinstance(raw, dict) else {})
        nm_raw = str(item.get('name') or '').strip()
        if not nm_raw:
            continue
        nm = nm_raw.lower()
        match = code_map.get(nm) or next((code_map[k] for k in code_map if k in nm or nm in k), None)
        item['name'], item['confidence'] = nm_raw, item.get('confidence') or '85%'
        fallback_meta = (item.get('code') or 'SKL-GEN-001', item.get('dimension') or 'TECHNICAL')
        item['code'], item['dimension'] = match or fallback_meta
        yrs = compute_skill_years_from_projects(nm_raw, projects)
        item['detectedYears'], item['suggestedRating'] = yrs, rating_from_years(yrs)
        norm_skills.append(item)
    data['extractedProjects'], data['extractedSkills'] = projects, norm_skills
    return data


@csrf_exempt
def resume_parse_view(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'POST method required'}, status=405)

    filename, text = 'Pasted_Profile.txt', ''
    if request.FILES.get('resume') or request.FILES.get('file'):
        f = request.FILES.get('resume') or request.FILES.get('file')
        filename, text = f.name or 'Uploaded_Resume', extract_text_from_file(f)
    elif request.content_type == 'application/json':
        try:
            body = json.loads(request.body)
            text, filename = body.get('resume_text', ''), body.get('filename', filename)
        except (json.JSONDecodeError, TypeError, ValueError):
            text = ''
    else:
        text = request.POST.get('resume_text', '')

    if not text.strip():
        return JsonResponse({'error': 'No readable text found in the uploaded file or pasted content. Please upload a valid resume.'}, status=400)

    extracted = call_gemini_extraction(text, filename)
    if not extracted.get('extractedSkills') and not extracted.get('extractedProjects'):
        return JsonResponse({
            'error': 'No valid skills or projects were found in the uploaded file or text. Please upload a valid resume containing skills or project details.'
        }, status=400)

    return JsonResponse({'status': 'success', 'data': extracted})
