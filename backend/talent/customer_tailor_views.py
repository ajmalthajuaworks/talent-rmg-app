import json
import logging
import re

import google.generativeai as genai
from django.conf import settings
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt

from .customer_resume_views import build_customer_resume_payload, resolve_profile
from .resume_parser import GEMINI_MODELS
from .taxonomy_skill_data import DEFAULT_SKILLS

logger = logging.getLogger(__name__)
SKILL_ALIASES = {
    'aws': 'AWS Cloud', 'amazon web services': 'AWS Cloud', 'azure': 'Azure Cloud', 'react': 'React.js',
    'reactjs': 'React.js', 'postgres': 'PostgreSQL', 'kafka': 'Apache Kafka', 'k8s': 'Kubernetes',
    'nodejs': 'Node.js', 'javascript': 'TypeScript / JavaScript', 'typescript': 'TypeScript / JavaScript',
    'ci/cd': 'CI/CD & GitHub Actions', 'microservices': 'REST APIs & Microservices',
    'fintech': 'Financial Services & Fintech', 'agile': 'Scrum Master & Agile',
}


def _parse_wanted_list(raw):
    if isinstance(raw, list):
        return [str(x).strip() for x in raw if str(x).strip()]
    return [x.strip() for x in str(raw or '').split(',') if x.strip()]


def _extract_priority_skills(jd_text, wanted_skills=''):
    prio = _parse_wanted_list(wanted_skills)
    seen = {s.lower() for s in prio}
    low = (jd_text or '').lower()
    for name, _, _, _ in DEFAULT_SKILLS:
        parts = [p.strip().lower() for p in re.split(r'[/&,]', name) if len(p.strip()) >= 2]
        aliases = [k for k, v in SKILL_ALIASES.items() if v.lower() == name.lower()]
        toks = [name.lower(), *parts, *aliases]
        if any(re.search(r'(?<!\w)' + re.escape(t) + r'(?!\w)', low) for t in toks) and name.lower() not in seen:
            seen.add(name.lower())
            prio.append(name)
    return prio


def _clean_responsibility(proj, top_prio):
    resp = (proj.get('individual_responsibilities') or '').strip()
    if resp:
        return resp if resp.endswith('.') else f'{resp}.'
    stack = [s for s in top_prio if s.lower() in f"{proj.get('technology_stack', '')}".lower()][:3]
    if stack:
        return f"Delivered production engineering outcomes using {', '.join(stack)}."
    return f"Executed core engineering deliverables for {proj.get('project_name', 'this engagement')}."


def _fallback_tailor(payload, jd_text, prio):
    c = payload['candidate']
    role = c.get('designation') or 'Software Engineer'
    yrs = f"{c['years_of_experience']}+ years of experience " if c.get('years_of_experience') else ''
    top_prio = prio[:6]
    top_skills = ', '.join((top_prio or payload['skills']['technical'])[:5]) or 'cloud & full-stack engineering'
    lead_proj = payload['projects'][0]['project_name'] if payload['projects'] else 'enterprise delivery'
    lead_cert = payload['certifications'][0]['name'] if payload['certifications'] else ''
    summary = (
        f'{role} with {yrs}delivering scalable systems centered on {top_skills}. '
        f'Proven track record leading {lead_proj} with measurable impact on reliability and delivery speed, '
        'prepared to contribute immediately to target client engineering outcomes.'
    )
    tailored_projs = [{**p, 'individual_responsibilities': _clean_responsibility(p, top_prio)} for p in payload['projects']]
    recs = [
        f"Prioritized {len(top_prio)} JD-matched skill(s): {', '.join(top_prio)}." if top_prio else 'Highlighted strongest verified technical skills first.',
        f"Ranked '{lead_proj}' first based on JD stack overlap and tenure." if payload['projects'] else 'Add project experiences to strengthen tailored ranking.',
        f"Ordered relevant certification '{lead_cert}' first." if lead_cert else 'Add verified certifications to reinforce client credibility.',
    ]
    return {
        'priority_skills': top_prio, 'tailored_summary': summary, 'tailored_projects': tailored_projs,
        'tailored_certifications': payload['certifications'], 'ai_recommendations': recs, 'used_ai': False,
    }


def _call_gemini_tailor(payload, jd_text, prio):
    fb = _fallback_tailor(payload, jd_text, prio)
    key = getattr(settings, 'GEMINI_API_KEY', '') or ''
    if not key:
        return fb
    ctx = {
        'designation': payload['candidate']['designation'],
        'years_of_experience': payload['candidate']['years_of_experience'],
        'jd_priority_candidates': prio[:6],
        'job_description': (jd_text or '')[:2500],
        'candidate_skills': payload['skills'],
        'projects': payload['projects'][:4],
        'certifications': payload['certifications'],
    }
    prompt = (
        'Tailor a truthful, client-ready resume (SYS-08: NEVER include internal skill codes, rating levels, or manager notes; '
        'NEVER invent skills or projects absent from Context). '
        '"priority_skills" MUST contain ONLY the top 3-6 real candidate skills matching the job_description. '
        'Keep each project individual_responsibilities crisp, natural, and JD-aligned without debug prefixes. '
        'Return ONLY valid JSON with keys: "priority_skills" (3-6 strings), "tailored_summary" (3-4 sentences), '
        '"tailored_projects" (ordered project dicts), "tailored_certifications" (ordered cert objects), '
        f'"ai_recommendations" (2-4 concise bullets).\n\nContext:\n{json.dumps(ctx)}'
    )
    genai.configure(api_key=key)
    for m_name in GEMINI_MODELS:
        try:
            res = genai.GenerativeModel(m_name).generate_content(prompt, request_options={'timeout': 20})
            parsed = json.loads(re.sub(r'^```(?:json)?\s*|\s*```$', '', res.text.strip()))
            if isinstance(parsed, dict) and parsed.get('tailored_summary'):
                raw_prio = parsed.get('priority_skills')
                prio_out = [
                    str(x.get('name') if isinstance(x, dict) else x).strip()
                    for x in (raw_prio if isinstance(raw_prio, list) else []) if x
                ][:6]
                projs_out = [p for p in (parsed.get('tailored_projects') or []) if isinstance(p, dict) and p.get('project_name')]
                certs_out = [c for c in (parsed.get('tailored_certifications') or []) if isinstance(c, dict) and c.get('name')]
                recs_out = [str(r) for r in (parsed.get('ai_recommendations') or []) if isinstance(r, str) and r.strip()][:4]
                return {
                    'priority_skills': prio_out or fb['priority_skills'],
                    'tailored_summary': str(parsed['tailored_summary']),
                    'tailored_projects': projs_out or fb['tailored_projects'],
                    'tailored_certifications': certs_out or fb['tailored_certifications'],
                    'ai_recommendations': recs_out or fb['ai_recommendations'],
                    'used_ai': True,
                }
        except Exception as exc:  # noqa: BLE001
            logger.warning('Gemini customer tailor failed (%s): %s', m_name, exc)
    return fb


@csrf_exempt
def tailor_customer_resume_view(request, employee_id=None):
    if request.method != 'POST':
        return JsonResponse({'error': 'POST method required.'}, status=405)
    try:
        body = json.loads(request.body or '{}')
    except (json.JSONDecodeError, TypeError, ValueError):
        body = {}

    profile, missing = resolve_profile(request, employee_id if employee_id is not None else body.get('employee'))
    if missing or not profile:
        return JsonResponse({'error': 'Employee profile not found.'}, status=404)

    details = body.get('job_description') or body.get('customer_details') or ''
    wanted = body.get('wanted_skills') or ''
    if not str(details).strip() and not _parse_wanted_list(wanted):
        return JsonResponse({'error': 'Provide job_description or customer_details.'}, status=400)

    prio = _extract_priority_skills(details, wanted)
    payload = build_customer_resume_payload(profile, priority_skills=prio, customer_details=details)
    return JsonResponse(_call_gemini_tailor(payload, details, prio))
