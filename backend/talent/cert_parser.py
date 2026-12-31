import io
import json
import logging
import re

import google.generativeai as genai
from django.conf import settings
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from pypdf import PdfReader
from pypdf.errors import PdfReadError

logger = logging.getLogger(__name__)
GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.1-flash-lite']
MIME_MAP = {
    '.pdf': 'application/pdf',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
}
ORG_HINTS = [
    ('amazon web services', 'Amazon Web Services'),
    ('aws', 'Amazon Web Services'),
    ('microsoft', 'Microsoft'),
    ('azure', 'Microsoft'),
    ('google cloud', 'Google Cloud'),
    ('gcp', 'Google Cloud'),
    ('cncf', 'CNCF / Linux Foundation'),
    ('linux foundation', 'CNCF / Linux Foundation'),
    ('cisco', 'Cisco'),
    ('hashicorp', 'HashiCorp'),
    ('oracle', 'Oracle'),
]


def detect_mime_type(filename):
    lower = (filename or '').lower()
    for ext, mime in MIME_MAP.items():
        if lower.endswith(ext):
            return mime
    return ''


def extract_pdf_text(raw):
    try:
        reader = PdfReader(io.BytesIO(raw))
        return '\n'.join(p.extract_text() or '' for p in reader.pages)
    except (PdfReadError, ValueError, KeyError, OSError):
        return ''


def fallback_cert_parse(text, filename):
    lower = text.lower()
    org = next((label for kw, label in ORG_HINTS if kw in lower), '')
    id_m = re.search(
        r'(?:credential\s*id|certificate\s*id|license\s*no\.?|id)\s*[:#-]?\s*([A-Z0-9-]{4,})', text, re.IGNORECASE
    )
    url_m = re.search(r'https?://[^\s<>"\')]+', text)
    dates = re.findall(r'\b(20\d{2}-\d{2}-\d{2})\b', text)
    lines = [ln.strip() for ln in text.splitlines() if len(ln.strip()) > 4]
    clean_file = re.sub(r'\.[^.]+$', '', filename or '').replace('_', ' ').replace('-', ' ').strip()
    return {
        'name': lines[0][:180] if lines else clean_file,
        'issuing_organization': org or 'Certification Authority',
        'credential_id': id_m.group(1) if id_m else '',
        'credential_url': url_m.group(0) if url_m else '',
        'issue_date': dates[0] if dates else '',
        'expiration_date': dates[1] if len(dates) > 1 else '',
        'does_not_expire': any(k in lower for k in ('does not expire', 'lifetime', 'no expiration')),
    }


def call_gemini_cert_extraction(raw, mime_type, text, filename):
    key = getattr(settings, 'GEMINI_API_KEY', '') or ''
    if not key:
        return fallback_cert_parse(text, filename)

    genai.configure(api_key=key)
    prompt = (
        "Extract certificate metadata and return ONLY valid JSON (no markdown) with keys: "
        "'name', 'issuing_organization', 'credential_id', 'credential_url', "
        "'issue_date' (YYYY-MM-DD or ''), 'expiration_date' (YYYY-MM-DD or ''), 'does_not_expire' (boolean)."
    )
    parts = [f"{prompt}\n\nCertificate Text:\n{text[:10000]}"] if len(text.strip()) > 20 else [
        {'mime_type': mime_type, 'data': raw},
        prompt,
    ]
    for m_name in GEMINI_MODELS:
        try:
            model = genai.GenerativeModel(m_name)
            res = model.generate_content(parts, request_options={'timeout': 25})
            clean = re.sub(r'^```(?:json)?\s*|\s*```$', '', res.text.strip())
            parsed = json.loads(clean)
            if isinstance(parsed, dict):
                return parsed
        except Exception as exc:  # noqa: BLE001
            logger.warning("Gemini model %s failed for %s: %s", m_name, filename, exc)
    return fallback_cert_parse(text, filename)


@csrf_exempt
def cert_parse_view(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'POST method required'}, status=405)

    uploaded = request.FILES.get('certificate') or request.FILES.get('file')
    if not uploaded:
        return JsonResponse({'error': 'No certificate file provided.'}, status=400)

    mime_type = detect_mime_type(uploaded.name)
    raw = uploaded.read()
    if not mime_type or not raw:
        return JsonResponse({'error': 'Unsupported or empty certificate file.'}, status=400)

    text = extract_pdf_text(raw) if mime_type == 'application/pdf' else ''
    if mime_type == 'application/pdf' and not text.strip() and not getattr(settings, 'GEMINI_API_KEY', ''):
        return JsonResponse({
            'error': 'No valid certificate text found in the uploaded PDF. Please upload a valid certificate.'
        }, status=400)
    data = call_gemini_cert_extraction(raw, mime_type, text, uploaded.name)
    has_details = bool(
        data and (
            data.get('credential_id')
            or data.get('credential_url')
            or data.get('issue_date')
            or (data.get('issuing_organization') and data.get('issuing_organization') != 'Certification Authority')
            or (mime_type == 'application/pdf' and len(text.strip()) > 20)
            or (mime_type.startswith('image/') and data.get('name'))
        )
    )
    if not has_details:
        return JsonResponse({
            'error': 'No valid certificate details were found in the uploaded file. Please upload a valid certificate.'
        }, status=400)
    return JsonResponse({'status': 'success', 'data': data})
