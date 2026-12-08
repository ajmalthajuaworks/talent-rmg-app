import json
import logging
import re

import google.generativeai as genai
from django.conf import settings
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from .customer_resume_views import resolve_profile
from .resume_parser import GEMINI_MODELS
from .taxonomy_skill_data import DEFAULT_SKILLS

logger = logging.getLogger(__name__)
VALID_ACTIONS = {'polish_summary', 'polish_project', 'tailor_resume'}
ROLE_KEYWORDS = {
    'cloud': ('AWS', 'Azure', 'Kubernetes', 'Docker', 'CI/CD', 'Linux', 'Solution Architect'),
    'devops': ('Docker', 'Kubernetes', 'CI/CD', 'Linux', 'AWS', 'Git', 'Python'),
    'backend': ('Python', 'Django', 'FastAPI', 'PostgreSQL', 'Redis', 'Kafka', 'REST APIs'),
    'full': ('React.js', 'TypeScript', 'Python', 'Django', 'PostgreSQL', 'Docker', 'REST APIs'),
    'architect': ('Solution Architect', 'AWS', 'Kubernetes', 'REST APIs', 'Technology Lead'),
}

def _pick_recommended_skills(comps, target_role):
    existing = {c.skill.name.lower() for c in comps if c.skill_id}
    role_l = (target_role or '').lower()
    priority = [kw for key, kws in ROLE_KEYWORDS.items() if key in role_l for kw in kws]
    candidates = [s for s in DEFAULT_SKILLS if s[0].lower() not in existing]
    ranked = sorted(candidates, key=lambda s: 0 if any(p.lower() in s[0].lower() for p in priority) else 1)
    role_label = target_role or 'target engineering'
    return [{'name': n, 'code': c, 'dimension': d, 'reason': f'Boosts {role_label} readiness.'} for n, c, d, _ in ranked[:5]]


def _build_tips(profile, projects, comps, certs, target_role):
    tips = []
    if not (profile.summary or '').strip():
        tips.append('Add a crisp 3-4 sentence executive summary highlighting core architecture outcomes.')
    if not projects or any(not (p.measurable_achievements or '').strip() for p in projects):
        tips.append('Quantify project outcomes with measurable metrics (latency, uptime, cost, or throughput).')
    if any(len(c.project_evidence.all()) == 0 for c in comps):
        tips.append('Link unmapped skills to at least one Project Experience card to raise validation evidence.')
    if not certs:
        tips.append(f'Add a verified certification aligned with {target_role or "cloud/backend delivery"}.')
    if len(tips) < 3:
        tips.append(f'Align top project responsibilities with {target_role or "client engagement"} keywords.')
    return tips[:4]


def _fallback_ai_assist(profile, projects, comps, certs, target_role, target_proj):
    role = (target_role or profile.designation or 'Senior Software Engineer').strip()
    yrs = f'{profile.years_of_experience}+ years of experience ' if profile.years_of_experience else ''
    top = ', '.join(c.skill.name for c in comps[:6] if c.skill_id) or 'cloud-native backend & full-stack systems'
    inds = ', '.join(dict.fromkeys(p.industry for p in projects if p.industry)) or 'enterprise technology'
    cert_note = f' Certified across {certs[0].name}.' if certs else ''
    summary = (
        f'Results-driven {role} with {yrs}delivering scalable platforms across {inds}. '
        f'Specialized in {top}, translating complex business needs into reliable client solutions. '
        f'Proven record of leading architecture, automated quality, and measurable delivery impact.{cert_note}'
    )
    proj_out = None
    if target_proj is not None:
        stack = target_proj.technology_stack or top
        prob = (target_proj.business_problem or '').strip()
        resp = (target_proj.individual_responsibilities or '').strip()
        achv = (target_proj.measurable_achievements or '').strip()
        proj_out = {
            'business_problem': prob or f'Modernized {target_proj.customer_or_employer or "client"} workflows.',
            'individual_responsibilities': f'Architected {target_proj.project_name} ({stack}) for {role}. {resp}'.strip(),
            'measurable_achievements': achv or f'Improved reliability and release velocity across {stack}.',
        }
    return {
        'polished_summary': summary,
        'polished_project': proj_out,
        'recommended_skills': _pick_recommended_skills(comps, role),
        'improvement_tips': _build_tips(profile, projects, comps, certs, role),
    }


def _call_gemini_assist(profile, projects, comps, certs, action, target_role, target_proj):
    key = getattr(settings, 'GEMINI_API_KEY', '') or ''
    if not key:
        return _fallback_ai_assist(profile, projects, comps, certs, target_role, target_proj)
    sel_proj = None
    if target_proj:
        sel_proj = {
            'project_name': target_proj.project_name, 'business_problem': target_proj.business_problem,
            'individual_responsibilities': target_proj.individual_responsibilities,
            'measurable_achievements': target_proj.measurable_achievements, 'technology_stack': target_proj.technology_stack,
        }
    ctx = {
        'action': action, 'target_role': target_role or profile.designation or 'Senior Engineer',
        'years_of_experience': profile.years_of_experience, 'current_summary': profile.summary,
        'skills': [c.skill.name for c in comps if c.skill_id][:20],
        'projects': [{'id': p.id, 'name': p.project_name, 'stack': p.technology_stack} for p in projects[:5]],
        'selected_project': sel_proj, 'certifications': [c.name for c in certs[:5]],
        'candidate_missing_skills': [s['name'] for s in _pick_recommended_skills(comps, target_role)],
    }
    prompt = (
        'AI Resume Coach (exclude internal skill codes/numeric ratings). Return ONLY JSON with keys: '
        '"polished_summary" (3-4 sentences), "polished_project" (null if selected_project is null, else '
        '{"business_problem","individual_responsibilities","measurable_achievements"}), '
        '"recommended_skills" (<=5 objects: {"name","code","dimension","reason"}), '
        f'"improvement_tips" (3-4 strings).\n\nContext:\n{json.dumps(ctx)}'
    )
    genai.configure(api_key=key)
    for m_name in GEMINI_MODELS:
        try:
            res = genai.GenerativeModel(m_name).generate_content(prompt, request_options={'timeout': 25})
            clean = re.sub(r'^```(?:json)?\s*|\s*```$', '', res.text.strip())
            parsed = json.loads(clean)
            if isinstance(parsed, dict) and parsed.get('polished_summary'):
                fb = _fallback_ai_assist(profile, projects, comps, certs, target_role, target_proj)
                return {
                    'polished_summary': parsed.get('polished_summary') or fb['polished_summary'],
                    'polished_project': parsed.get('polished_project') if target_proj else None,
                    'recommended_skills': (parsed.get('recommended_skills') or fb['recommended_skills'])[:5],
                    'improvement_tips': (parsed.get('improvement_tips') or fb['improvement_tips'])[:4],
                }
        except Exception as exc:  # noqa: BLE001
            logger.warning('Gemini AI resume assist model %s failed: %s', m_name, exc)
    return _fallback_ai_assist(profile, projects, comps, certs, target_role, target_proj)


@csrf_exempt
def ai_resume_assist_view(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'POST method required.'}, status=405)
    try:
        body = json.loads(request.body or '{}')
    except (json.JSONDecodeError, TypeError, ValueError):
        body = {}

    profile, explicit_missing = resolve_profile(request, employee_id=body.get('employee'))
    if explicit_missing or not profile:
        return JsonResponse({'error': 'Employee profile not found.'}, status=404)

    action = body.get('action') if body.get('action') in VALID_ACTIONS else 'tailor_resume'
    target_role = (body.get('target_role') or '').strip()
    target_proj = None
    if body.get('project_id'):
        try:
            target_proj = profile.project_experiences.filter(id=int(body['project_id'])).first()
        except (TypeError, ValueError):
            target_proj = None

    projects = list(profile.project_experiences.all().order_by('-start_date'))
    comps = list(profile.competencies.exclude(validation_status='REJECTED').select_related('skill').prefetch_related('project_evidence'))
    certs = list(profile.certifications.all().order_by('-issue_date'))
    return JsonResponse({'status': 'success', 'data': _call_gemini_assist(profile, projects, comps, certs, action, target_role, target_proj)})
