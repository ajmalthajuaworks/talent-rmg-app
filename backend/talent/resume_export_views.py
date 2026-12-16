import io
import json
import re
from xml.sax.saxutils import escape

from django.http import HttpResponse, JsonResponse
from django.shortcuts import get_object_or_404
from django.views.decorators.csrf import csrf_exempt
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import HRFlowable, Paragraph, SimpleDocTemplate, Spacer

from .customer_resume_views import build_customer_resume_payload, resolve_profile
from .models import EmployeeProfile

ACCENT = colors.HexColor('#1d4ed8')
DARK = colors.HexColor('#0f172a')
MUTED = colors.HexColor('#475569')
SAFE_PROJ_KEYS = (
    'project_name', 'customer_or_employer', 'industry', 'start_date', 'end_date',
    'business_problem', 'individual_responsibilities', 'measurable_achievements', 'technology_stack',
)
SAFE_CERT_KEYS = (
    'name', 'issuing_organization', 'issue_date', 'expiration_date',
    'does_not_expire', 'credential_id', 'credential_url',
)


def _build_styles():
    base = getSampleStyleSheet()
    return {
        'title': ParagraphStyle('RTitle', parent=base['Title'], fontSize=18, textColor=DARK, spaceAfter=2, alignment=0),
        'sub': ParagraphStyle('RSub', parent=base['Normal'], fontSize=10, textColor=ACCENT, spaceAfter=4),
        'meta': ParagraphStyle('RMeta', parent=base['Normal'], fontSize=9, textColor=MUTED, spaceAfter=8),
        'sec': ParagraphStyle('RSec', parent=base['Heading2'], fontSize=11.5, textColor=ACCENT, spaceBefore=8, spaceAfter=3),
        'head': ParagraphStyle('RHead', parent=base['Normal'], fontSize=10, textColor=DARK, leading=13, spaceBefore=4),
        'body': ParagraphStyle('RBody', parent=base['Normal'], fontSize=9.2, textColor=DARK, leading=13, spaceAfter=3),
    }


def _add_section(story, title, st):
    story.append(Paragraph(f'<b>{escape(title)}</b>', st['sec']))
    story.append(HRFlowable(width='100%', thickness=0.8, color=ACCENT, spaceAfter=5))


def _render_pdf_bytes(data):
    buf = io.BytesIO()
    doc = SimpleDocTemplate(buf, pagesize=letter, leftMargin=42, rightMargin=42, topMargin=38, bottomMargin=36)
    st, c = _build_styles(), data['candidate']
    story = [
        Paragraph(f"<b>{escape(c['full_name'] or 'Candidate')}</b>", st['title']),
        Paragraph(f"<b>{escape(' · '.join(x for x in (c['designation'], c['department']) if x))}</b>", st['sub']),
    ]
    contact = '  |  '.join(x for x in (c['email'], c['location'], c['linkedin_url']) if x)
    if contact:
        story.append(Paragraph(escape(contact), st['meta']))
    if c['summary']:
        _add_section(story, 'Professional Summary', st)
        story.append(Paragraph(escape(c['summary']), st['body']))

    sk = data['skills']
    skill_groups = [
        ('Core Technical Skills', sk.get('technical', [])),
        ('Industry Domain Knowledge', sk.get('domain', [])),
        ('Functional Capabilities', sk.get('functional', [])),
    ]
    if any(items for _, items in skill_groups):
        _add_section(story, 'Competencies & Capabilities', st)
        for label, items in skill_groups:
            if items:
                story.append(Paragraph(f"<b>{escape(label)}:</b> {escape(', '.join(items))}", st['body']))

    if data.get('projects'):
        _add_section(story, 'Project Experience', st)
        for p in data['projects']:
            dates = f"{p.get('start_date') or ''} – {p.get('end_date') or 'Present'}"
            story.append(Paragraph(f"<b>{escape(p.get('project_name') or '')}</b>", st['head']))
            sub = ' · '.join(x for x in (p.get('customer_or_employer'), p.get('industry'), dates) if x)
            story.append(Paragraph(escape(sub), st['meta']))
            for lbl, val in (
                ('Business Context', p.get('business_problem')),
                ('Responsibilities', p.get('individual_responsibilities')),
                ('Achievements', p.get('measurable_achievements')),
                ('Technologies Used', p.get('technology_stack')),
            ):
                if val:
                    story.append(Paragraph(f"<b>{lbl}:</b> {escape(val)}", st['body']))
            story.append(Spacer(1, 4))

    if data.get('certifications'):
        _add_section(story, 'Professional Certifications & Credentials', st)
        for cert in data['certifications']:
            exp = 'Lifetime' if cert.get('does_not_expire') else (cert.get('expiration_date') or '')
            cid = f" | ID: {cert['credential_id']}" if cert.get('credential_id') else ''
            line = f"<b>{escape(cert['name'])}</b> — {escape(cert['issuing_organization'])}"
            meta = f" ({escape(cert.get('issue_date') or '')}{f' – {escape(exp)}' if exp else ''}{escape(cid)})"
            story.append(Paragraph(f'{line}{meta}', st['body']))

    doc.build(story)
    return buf.getvalue()


def _parse_export_body(request):
    if request.method == 'POST':
        try:
            body = json.loads(request.body or '{}')
        except (json.JSONDecodeError, TypeError, ValueError):
            body = {}
        raw_prio = body.get('priority_skills') or []
        prio = [str(x).strip() for x in (raw_prio if isinstance(raw_prio, list) else str(raw_prio).split(',')) if str(x).strip()]
        return (
            (body.get('mode') or 'detailed').lower(),
            prio,
            body.get('tailored_summary') or '',
            body.get('tailored_projects') or [],
            body.get('tailored_certifications') or [],
        )
    raw_prio = request.GET.get('priority_skills', '')
    return (request.GET.get('mode') or 'detailed').lower(), [s.strip() for s in raw_prio.split(',') if s.strip()], '', [], []


@csrf_exempt
def export_resume_pdf_view(request, employee_id=None):
    if request.method not in ('GET', 'POST'):
        return JsonResponse({'error': 'GET or POST method required.'}, status=405)
    profile, explicit_missing = resolve_profile(request, employee_id)
    if explicit_missing:
        get_object_or_404(EmployeeProfile, id=-1)
    if not profile:
        return JsonResponse({'error': 'Employee profile not found.'}, status=404)

    mode, prio_list, t_summary, t_projs, t_certs = _parse_export_body(request)
    payload = build_customer_resume_payload(profile, priority_skills=prio_list or None)
    if t_summary:
        payload['candidate']['summary'] = t_summary
        payload['one_page_summary']['candidate']['summary'] = t_summary
    if isinstance(t_projs, list) and t_projs:
        safe_projs = [{k: p.get(k, '') for k in SAFE_PROJ_KEYS} for p in t_projs if isinstance(p, dict)]
        if safe_projs:
            payload['projects'] = safe_projs
            payload['one_page_summary']['projects'] = safe_projs[:3]
    if isinstance(t_certs, list) and t_certs:
        safe_certs = [{k: c.get(k, '') for k in SAFE_CERT_KEYS} for c in t_certs if isinstance(c, dict)]
        if safe_certs:
            payload['certifications'] = safe_certs
            payload['one_page_summary']['certifications'] = safe_certs[:3]

    selected = payload['one_page_summary'] if mode == 'onepage' else payload
    raw_name = payload['candidate']['full_name'] or 'candidate'
    safe_name = re.sub(r'[^a-zA-Z0-9_-]+', '_', raw_name).strip('_').lower() or 'candidate'
    suffix = '_onepage' if mode == 'onepage' else ''
    response = HttpResponse(_render_pdf_bytes(selected), content_type='application/pdf')
    response['Content-Disposition'] = f'attachment; filename="{safe_name}{suffix}_resume.pdf"'
    return response
