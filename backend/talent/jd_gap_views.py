import json
import logging
import re

import google.generativeai as genai
from django.conf import settings
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt

from .customer_resume_views import project_match_score, resolve_profile
from .resume_parser import GEMINI_MODELS
from .taxonomy_skill_data import DEFAULT_SKILLS

logger = logging.getLogger(__name__)
RATING_ORDER = {'ZERO': 0, 'TRAINED': 1, 'BEGINNER': 2, 'INTERMEDIATE': 3, 'ADVANCED': 4, 'EXPERT': 5}
SKILL_ALIASES = {'aws': 'AWS Cloud', 'azure': 'Azure Cloud', 'react': 'React.js', 'postgres': 'PostgreSQL', 'kafka': 'Apache Kafka'}


def _skill_patterns(skill_name):
    parts = [p.strip().lower() for p in re.split(r'[/&,]', skill_name or '') if len(p.strip()) >= 2]
    alias = next((k for k, v in SKILL_ALIASES.items() if v.lower() == (skill_name or '').lower()), '')
    return list(dict.fromkeys(([skill_name.lower()] if skill_name else []) + parts + ([alias] if alias else [])))


def _project_matches_skill(proj, skill_name):
    hay = f'{proj.project_name} {proj.technology_stack} {proj.individual_responsibilities} {proj.industry}'.lower()
    return any(re.search(r'(?<!\w)' + re.escape(tok) + r'(?!\w)', hay) for tok in _skill_patterns(skill_name))


def merge_intervals_years(projects):
    today = timezone.now().date()
    ivs = sorted([(p.start_date, p.end_date or today) for p in projects if p.start_date and (p.end_date or today) >= p.start_date])
    if not ivs:
        return 0.0
    merged = [list(ivs[0])]
    for start, end in ivs[1:]:
        if start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return round(sum(max(0, (e - s).days) for s, e in merged) / 365.25, 1)


def parse_profile_years(profile):
    m = re.search(r'\d+(?:\.\d+)?', str(getattr(profile, 'years_of_experience', '') or ''))
    return round(float(m.group(0)), 1) if m else 0.0


def skill_experience_years(skill_name, projects):
    return merge_intervals_years([p for p in projects if _project_matches_skill(p, skill_name)])


def years_to_level(yrs):
    if yrs < 0.5:
        return 'BEGINNER'
    if yrs <= 2.0:
        return 'INTERMEDIATE'
    return 'ADVANCED' if yrs < 5.0 else 'EXPERT'


def _infer_years(jd_text, manual_years=None):
    if manual_years is not None and str(manual_years).strip() != '':
        return round(float(manual_years), 1)
    hits = re.findall(r'(\d+(?:\.\d+)?)\s*(?:\+|-\s*\d+)?\s*(?:years?|yrs?)', jd_text or '', re.IGNORECASE)
    if hits:
        return round(max(float(x) for x in hits), 1)
    low = (jd_text or '').lower()
    if any(k in low for k in ('architect', 'principal', 'staff')):
        return 7.0
    if any(k in low for k in ('lead', 'senior', 'sr.')):
        return 5.0
    return 1.0 if any(k in low for k in ('junior', 'entry')) else 3.0


def _fallback_extract_jd(jd_text, req_years):
    low, lvl = (jd_text or '').lower(), years_to_level(req_years)
    matched = [
        {'name': name, 'dimension': dim, 'required_level': lvl}
        for name, _, dim, _ in DEFAULT_SKILLS
        if any(re.search(r'(?<!\w)' + re.escape(t) + r'(?!\w)', low) for t in _skill_patterns(name))
    ]
    return {'required_years': req_years, 'priority_skills': matched[:6], 'secondary_skills': matched[6:11], 'used_ai': False}


def extract_jd_requirements(jd_text, manual_priority=None, manual_years=None):
    req_years = _infer_years(jd_text, manual_years)
    out = _fallback_extract_jd(jd_text, req_years)
    key = getattr(settings, 'GEMINI_API_KEY', '') or ''
    if key and (jd_text or '').strip():
        prompt = (
            'Extract JD requirements as ONLY valid JSON with keys "required_years" (number), '
            '"priority_skills" (must-have {"name","dimension","required_level"}), "secondary_skills". '
            f'Levels: BEGINNER|INTERMEDIATE|ADVANCED|EXPERT.\n\nJD:\n{jd_text[:8000]}'
        )
        genai.configure(api_key=key)
        for m_name in GEMINI_MODELS:
            try:
                res = genai.GenerativeModel(m_name).generate_content(prompt, request_options={'timeout': 20})
                parsed = json.loads(re.sub(r'^```(?:json)?\s*|\s*```$', '', res.text.strip()))
                if isinstance(parsed, dict) and ('priority_skills' in parsed or 'required_years' in parsed):
                    if manual_years is None and parsed.get('required_years'):
                        req_years = round(float(parsed['required_years']), 1)
                    out = {
                        'required_years': req_years,
                        'priority_skills': parsed.get('priority_skills') or out['priority_skills'],
                        'secondary_skills': parsed.get('secondary_skills') or [],
                        'used_ai': True,
                    }
                    break
            except Exception as exc:  # noqa: BLE001
                logger.warning('Gemini JD extraction failed (%s): %s', m_name, exc)

    dim_map = {n.lower(): d for n, _, d, _ in DEFAULT_SKILLS}
    prio, seen = list(out['priority_skills']), {s['name'].lower() for s in out['priority_skills'] if s.get('name')}
    for raw in (manual_priority or []):
        nm = str(raw).strip()
        if nm and nm.lower() not in seen:
            seen.add(nm.lower())
            prio.append({'name': nm, 'dimension': dim_map.get(nm.lower(), 'TECHNICAL'), 'required_level': years_to_level(req_years)})
    out['priority_skills'], out['required_years'] = prio, req_years
    out['secondary_skills'] = [s for s in out['secondary_skills'] if s.get('name', '').lower() not in seen]
    return out


def _analyze_gap(profile, projects, comps, certs_count, jd_req):
    cmap = {c.skill.name.lower(): (c.approved_rating or c.self_assessed_rating or 'ZERO') for c in comps if c.skill_id}
    req_yrs, gaps, prio_s, sec_s = jd_req['required_years'], [], [], []
    for label, items in (('HIGH', jd_req['priority_skills']), ('MEDIUM', jd_req['secondary_skills'])):
        for sk in items:
            nm, req_lvl = sk['name'], sk.get('required_level') or years_to_level(req_yrs)
            cur_lvl = cmap.get(nm.lower()) or next((v for k, v in cmap.items() if k in nm.lower() or nm.lower() in k), 'ZERO')
            yrs_used = skill_experience_years(nm, projects)
            if cur_lvl == 'ZERO' and yrs_used == 0:
                status, sc = 'MISSING', 0
            elif RATING_ORDER.get(cur_lvl, 0) < RATING_ORDER.get(req_lvl, 3) or (req_yrs > 0 and yrs_used < 0.5 * req_yrs):
                status, sc = 'GAP', 50
            else:
                status, sc = 'MET', 100
            (prio_s if label == 'HIGH' else sec_s).append(sc)
            gaps.append({'name': nm, 'dimension': sk.get('dimension', 'TECHNICAL'), 'priority': label, 'years_used': yrs_used, 'current_rating': cur_lvl, 'required_level': req_lvl, 'status': status})

    prio_names = [s['name'] for s in jd_req['priority_skills']]
    total_yrs = round(max(parse_profile_years(profile), merge_intervals_years(projects)), 1)
    rel_yrs = merge_intervals_years([p for p in projects if any(_project_matches_skill(p, n) for n in prio_names)])
    eff_yrs = rel_yrs if prio_names else total_yrs
    exp_fit = min(100, round((eff_yrs / req_yrs) * 100)) if req_yrs > 0 else 100
    prio_fit = round(sum(prio_s) / len(prio_s)) if prio_s else 100
    sec_fit = min(100, (round(sum(sec_s) / len(sec_s)) if sec_s else 80) + (20 if certs_count > 0 else 0))
    order = [
        {'id': p.id, 'project_name': p.project_name, 'matched_priority_skills': [n for n in prio_names if _project_matches_skill(p, n)], 'duration_years': merge_intervals_years([p])}
        for p in sorted(projects, key=lambda p: project_match_score(p, prio_names), reverse=True)
    ]
    return {
        'jd_match_percentage': round(0.40 * exp_fit + 0.40 * prio_fit + 0.20 * sec_fit),
        'experience_analysis': {
            'candidate_total_years': total_yrs, 'relevant_years': rel_yrs, 'required_years': req_yrs,
            'experience_gap_years': round(max(0.0, req_yrs - total_yrs), 1), 'status': 'MET' if total_yrs >= req_yrs else 'GAP',
        },
        'priority_skills_list': prio_names, 'skill_gaps': gaps, 'tailored_project_order': order, 'used_ai': jd_req['used_ai'],
    }


@csrf_exempt
def jd_gap_analysis_view(request, employee_id=None):
    if request.method != 'POST':
        return JsonResponse({'error': 'POST method required.'}, status=405)
    try:
        body = json.loads(request.body or '{}')
    except (json.JSONDecodeError, TypeError, ValueError):
        body = {}
    profile, missing = resolve_profile(request, employee_id if employee_id is not None else body.get('employee'))
    if missing or not profile:
        return JsonResponse({'error': 'Employee profile not found.'}, status=404)
    jd_text, manual_prio = body.get('job_description') or '', body.get('priority_skills') or []
    if not jd_text.strip() and not manual_prio:
        return JsonResponse({'error': 'Provide job_description or priority_skills.'}, status=400)
    projects = list(profile.project_experiences.all().order_by('-start_date'))
    comps = list(profile.competencies.exclude(validation_status='REJECTED').select_related('skill'))
    return JsonResponse(_analyze_gap(profile, projects, comps, profile.certifications.count(), extract_jd_requirements(jd_text, manual_prio, body.get('required_years'))))
