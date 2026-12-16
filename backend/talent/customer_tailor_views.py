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
ALIASES = {'aws': 'AWS Cloud', 'azure': 'Azure Cloud', 'react': 'React.js', 'postgres': 'PostgreSQL', 'kafka': 'Apache Kafka'}


def _parse_wanted_list(raw):
    if isinstance(raw, list):
        return [str(x).strip() for x in raw if str(x).strip()]
    return [x.strip() for x in str(raw or '').split(',') if x.strip()]


def _extract_priority_skills(customer_details, wanted_skills):
    prio = _parse_wanted_list(wanted_skills)
    seen = {s.lower() for s in prio}
    low = (customer_details or '').lower()
    for name, _, _, _ in DEFAULT_SKILLS:
        parts = [p.strip().lower() for p in re.split(r'[/&,]', name) if len(p.strip()) >= 2]
        alias = next((k for k, v in ALIASES.items() if v.lower() == name.lower()), '')
        toks = [name.lower(), *parts, *([alias] if alias else [])]
        if any(re.search(r'(?<!\w)' + re.escape(t) + r'(?!\w)', low) for t in toks) and name.lower() not in seen:
            seen.add(name.lower())
            prio.append(name)
    return prio


def _fallback_tailor(payload, customer_details, prio):
    c = payload['candidate']
    role = c.get('designation') or 'Software Engineer'
    yrs = f"{c['years_of_experience']}+ years of experience " if c.get('years_of_experience') else ''
    top_prio = prio[:6]
    top_skills = ', '.join((top_prio or payload['skills']['technical'])[:5]) or 'cloud & full-stack engineering'
    lead_proj = payload['projects'][0]['project_name'] if payload['projects'] else 'enterprise delivery'
    lead_cert = payload['certifications'][0]['name'] if payload['certifications'] else ''
    focus = (customer_details or '').strip()[:120]
    focus_clause = f' Directly aligned to customer scope ({focus}).' if focus else ''
    summary = (
        f'{role} with {yrs}delivering production systems centered on {top_skills}. '
        f'Recently led architecture and delivery on {lead_proj}, driving measurable reliability and client outcomes. '
        f'Ready to contribute immediately across prioritized customer technical and delivery goals.{focus_clause}'
    )
    tailored_projs = []
    for p in payload['projects']:
        item = dict(p)
        resp = (item.get('individual_responsibilities') or '').strip()
        if top_prio and any(s.lower() in f"{item.get('technology_stack', '')} {resp}".lower() for s in top_prio):
            item['individual_responsibilities'] = f"Prioritized for customer stack ({', '.join(top_prio[:3])}): {resp}".strip()
        tailored_projs.append(item)

    recs = [
        f"Prioritized {len(top_prio)} customer-requested skill(s): {', '.join(top_prio)}." if top_prio else 'Highlighted strongest verified technical skills first.',
        f"Ranked '{lead_proj}' first based on customer stack overlap and project duration." if payload['projects'] else 'Add project experiences to strengthen tailored ranking.',
        f"Prioritized relevant certification '{lead_cert}' ahead of unrelated credentials." if lead_cert else 'Add verified certifications to reinforce client credibility.',
    ]
    return {
        'priority_skills': top_prio,
        'tailored_summary': summary,
        'tailored_projects': tailored_projs,
        'tailored_certifications': payload['certifications'],
        'ai_recommendations': recs,
        'used_ai': False,
    }


def _call_gemini_tailor(payload, customer_details, prio):
    fb = _fallback_tailor(payload, customer_details, prio)
    key = getattr(settings, 'GEMINI_API_KEY', '') or ''
    if not key:
        return fb
    ctx = {
        'designation': payload['candidate']['designation'],
        'years_of_experience': payload['candidate']['years_of_experience'],
        'wanted_skills': prio[:6],
        'customer_details': (customer_details or '')[:2000],
        'candidate_skills': payload['skills'],
        'projects': payload['projects'][:4],
        'certifications': payload['certifications'],
    }
    prompt = (
        'Tailor a client-ready engineering resume (SYS-08: NEVER include internal skill codes, numeric/level ratings, or feedback). '
        '"priority_skills" MUST contain ONLY the top 3-6 skills directly required by customer_details/wanted_skills (never dump all candidate skills). '
        'Return ONLY valid JSON with keys: "priority_skills" (3-6 ordered strings), "tailored_summary" (3-4 crisp sentences), '
        '"tailored_projects" (ordered project dicts with sharpened individual_responsibilities), '
        '"tailored_certifications" (exact cert objects ordered by customer relevance), '
        f'"ai_recommendations" (2-4 concise bullets mentioning prioritized projects and certifications).\n\nContext:\n{json.dumps(ctx)}'
    )
    genai.configure(api_key=key)
    for m_name in GEMINI_MODELS:
        try:
            res = genai.GenerativeModel(m_name).generate_content(prompt, request_options={'timeout': 20})
            parsed = json.loads(re.sub(r'^```(?:json)?\s*|\s*```$', '', res.text.strip()))
            if isinstance(parsed, dict) and parsed.get('tailored_summary'):
                return {
                    'priority_skills': (parsed.get('priority_skills') or fb['priority_skills'])[:6],
                    'tailored_summary': parsed['tailored_summary'],
                    'tailored_projects': parsed.get('tailored_projects') or fb['tailored_projects'],
                    'tailored_certifications': parsed.get('tailored_certifications') or fb['tailored_certifications'],
                    'ai_recommendations': (parsed.get('ai_recommendations') or fb['ai_recommendations'])[:4],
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

    details, wanted = body.get('customer_details') or '', body.get('wanted_skills') or ''
    if not str(details).strip() and not _parse_wanted_list(wanted):
        return JsonResponse({'error': 'Provide customer_details or wanted_skills.'}, status=400)

    prio = _extract_priority_skills(details, wanted)
    payload = build_customer_resume_payload(profile, priority_skills=prio, customer_details=details)
    return JsonResponse(_call_gemini_tailor(payload, details, prio))
