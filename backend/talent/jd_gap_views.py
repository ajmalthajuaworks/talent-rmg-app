import json
import logging
import re

import google.generativeai as genai
from django.conf import settings
from django.http import JsonResponse
from django.utils import timezone
from django.views.decorators.csrf import csrf_exempt

from .customer_resume_views import project_match_score, resolve_profile
from .resume_parser import GEMINI_MODELS, extract_text_from_file
from .taxonomy_skill_data import DEFAULT_SKILLS

logger = logging.getLogger(__name__)
RATING_ORDER = {'ZERO': 0, 'TRAINED': 1, 'BEGINNER': 2, 'INTERMEDIATE': 3, 'ADVANCED': 4, 'EXPERT': 5}
SKILL_ALIASES = {'aws': 'AWS Cloud', 'azure': 'Azure Cloud', 'react': 'React.js', 'postgres': 'PostgreSQL', 'kafka': 'Apache Kafka', 'k8s': 'Kubernetes'}


def _skill_patterns(skill_name):
    parts = [p.strip().lower() for p in re.split(r'[/&,]', skill_name or '') if len(p.strip()) >= 2]
    aliases = [k for k, v in SKILL_ALIASES.items() if v.lower() == (skill_name or '').lower()]
    return list(dict.fromkeys(([skill_name.lower()] if skill_name else []) + parts + aliases))


def _project_matches_skill(proj, skill_name):
    hay = f'{proj.project_name} {proj.technology_stack} {proj.individual_responsibilities} {proj.industry}'.lower()
    return any(re.search(r'(?<!\w)' + re.escape(tok) + r'(?!\w)', hay) for tok in _skill_patterns(skill_name))


def merge_intervals_years(projects):
    today = timezone.now().date()
    ivs = sorted([(p.start_date, p.end_date or today) for p in projects if p.start_date and (p.end_date or today) >= p.start_date])
    merged = []
    for start, end in ivs:
        if merged and start <= merged[-1][1]:
            merged[-1][1] = max(merged[-1][1], end)
        else:
            merged.append([start, end])
    return round(sum(max(0, (e - s).days) for s, e in merged) / 365.25, 1) if merged else 0.0


def parse_profile_years(profile):
    m = re.search(r'\d+(?:\.\d+)?', str(getattr(profile, 'years_of_experience', '') or ''))
    return round(float(m.group(0)), 1) if m else 0.0


def skill_experience_years(skill_name, projects):
    return merge_intervals_years([p for p in projects if _project_matches_skill(p, skill_name)])


def years_to_level(yrs):
    return 'BEGINNER' if yrs < 0.5 else ('INTERMEDIATE' if yrs <= 2.0 else ('ADVANCED' if yrs < 5.0 else 'EXPERT'))


def _infer_years(jd_text, manual_years=None):
    if manual_years is not None and str(manual_years).strip():
        m = re.search(r'\d+(?:\.\d+)?', str(manual_years))
        if m:
            return round(float(m.group(0)), 1)
    hits = re.findall(r'(\d+(?:\.\d+)?)\s*(?:\+|-\s*\d+)?\s*(?:years?|yrs?)', jd_text or '', re.IGNORECASE)
    if hits:
        return round(max(float(x) for x in hits), 1)
    low = (jd_text or '').lower()
    if any(k in low for k in ('architect', 'principal', 'staff')):
        return 7.0
    return 5.0 if any(k in low for k in ('lead', 'senior', 'sr.')) else (1.0 if any(k in low for k in ('junior', 'entry')) else 3.0)


def _normalize_skill_items(raw_items, dim_map, req_years):
    items, fb_lvl = [], years_to_level(req_years)
    for raw in (raw_items if isinstance(raw_items, list) else []):
        if isinstance(raw, str) and raw.strip():
            nm = raw.strip()
            items.append({'name': nm, 'dimension': dim_map.get(nm.lower(), 'TECHNICAL'), 'required_level': fb_lvl})
        elif isinstance(raw, dict) and raw.get('name'):
            nm = str(raw['name']).strip()
            cand = str(raw.get('required_level') or fb_lvl).upper()
            items.append({'name': nm, 'dimension': str(raw.get('dimension') or dim_map.get(nm.lower(), 'TECHNICAL')).upper(), 'required_level': cand if cand in RATING_ORDER else fb_lvl})
    return items


def extract_jd_requirements(jd_text, manual_priority=None, manual_years=None):
    req_years = _infer_years(jd_text, manual_years)
    dim_map = {n.lower(): d for n, _, d, _ in DEFAULT_SKILLS}
    low, lvl = (jd_text or '').lower(), years_to_level(req_years)
    matched = [
        {'name': n, 'dimension': d, 'required_level': lvl} for n, _, d, _ in DEFAULT_SKILLS
        if any(re.search(r'(?<!\w)' + re.escape(t) + r'(?!\w)', low) for t in _skill_patterns(n))
    ]
    out = {'required_years': req_years, 'priority_skills': matched[:6], 'secondary_skills': matched[6:11], 'used_ai': False}
    key = getattr(settings, 'GEMINI_API_KEY', '') or ''
    if key and (jd_text or '').strip():
        prompt = (
            'Extract JD requirements as ONLY valid JSON: "required_years" (number), '
            '"priority_skills" (must-have {"name","dimension","required_level"}), '
            '"secondary_skills" (nice-to-have {"name","dimension","required_level"}). '
            f'Levels: BEGINNER|INTERMEDIATE|ADVANCED|EXPERT.\n\nJD:\n{jd_text[:8000]}'
        )
        genai.configure(api_key=key)
        for m_name in GEMINI_MODELS:
            try:
                res = genai.GenerativeModel(m_name).generate_content(prompt, request_options={'timeout': 20})
                parsed = json.loads(re.sub(r'^```(?:json)?\s*|\s*```$', '', res.text.strip()))
                if isinstance(parsed, dict) and ('priority_skills' in parsed or 'required_years' in parsed):
                    if manual_years is None and parsed.get('required_years') is not None:
                        req_years = _infer_years(jd_text, parsed.get('required_years'))
                    out = {
                        'required_years': req_years,
                        'priority_skills': _normalize_skill_items(parsed.get('priority_skills'), dim_map, req_years) or out['priority_skills'],
                        'secondary_skills': _normalize_skill_items(parsed.get('secondary_skills'), dim_map, req_years),
                        'used_ai': True,
                    }
                    break
            except Exception as exc:  # noqa: BLE001
                logger.warning('Gemini JD extraction failed (%s): %s', m_name, exc)

    prio = _normalize_skill_items(out['priority_skills'], dim_map, req_years)
    seen = {s['name'].lower() for s in prio}
    for s in _normalize_skill_items(manual_priority or [], dim_map, req_years):
        if s['name'].lower() not in seen:
            seen.add(s['name'].lower())
            prio.append(s)
    sec = [s for s in _normalize_skill_items(out['secondary_skills'], dim_map, req_years) if s['name'].lower() not in seen]
    return {'required_years': req_years, 'priority_skills': prio, 'secondary_skills': sec, 'used_ai': out['used_ai']}


def _build_eligibility_and_tips(gaps, match_pct, total_yrs, req_yrs):
    miss_hi = [g['name'] for g in gaps if g['priority'] == 'HIGH' and g['status'] == 'MISSING']
    miss_med = [g['name'] for g in gaps if g['priority'] != 'HIGH' and g['status'] == 'MISSING']
    has_hi_met = any(g['priority'] == 'HIGH' and g['status'] == 'MET' for g in gaps)
    if match_pct >= 75 and total_yrs >= req_yrs and not miss_hi:
        elig = {'status': 'ELIGIBLE', 'label': 'Eligible for Role', 'reason': f'{match_pct}% fit with {total_yrs} yrs experience meets all core targets.'}
    elif match_pct >= 45 or (has_hi_met and total_yrs > 0):
        elig = {'status': 'PARTIALLY_ELIGIBLE', 'label': 'Partially Eligible — Upskilling Needed', 'reason': f'{match_pct}% fit; close missing core skills or experience gaps below.'}
    else:
        elig = {'status': 'NOT_ELIGIBLE', 'label': 'Not Eligible Yet', 'reason': f'{match_pct}% fit; core JD skills and tenure require substantial buildup.'}
    tips = [x for x in (
        f'Gain +{round(req_yrs - total_yrs, 1)} yrs project experience ({total_yrs} yrs recorded vs {req_yrs} yrs required).' if total_yrs < req_yrs else '',
        f"Acquire and validate project evidence for missing core skill(s): {', '.join(miss_hi[:4])}." if miss_hi else '',
        f"Add secondary JD skill(s) if relevant: {', '.join(miss_med[:3])}." if miss_med else '',
    ) if x]
    for g in [x for x in gaps if x['status'] == 'GAP'][:4]:
        is_lvl = RATING_ORDER.get(g['current_rating'], 0) < RATING_ORDER.get(g['required_level'], 3)
        tips.append(
            f"Upgrade {g['name']} from {g['current_rating']} to {g['required_level']} with project evidence."
            if is_lvl else f"Log more project experience for {g['name']} ({g['years_used']} yrs vs {req_yrs} yrs role target)."
        )
    return elig, tips or ['You meet all core skill and experience targets — ready to generate your tailored customer resume.']


def _analyze_gap(profile, projects, comps, certs_count, jd_req):
    cmap = {c.skill.name.lower(): (c.approved_rating or c.self_assessed_rating or 'ZERO') for c in comps if c.skill_id}
    req_yrs, gaps, prio_s, sec_s = jd_req['required_years'], [], [], []
    for label, items in (('HIGH', jd_req['priority_skills']), ('MEDIUM', jd_req['secondary_skills'])):
        for sk in items:
            nm, req_lvl = sk['name'], sk.get('required_level') or years_to_level(req_yrs)
            cur_lvl = cmap.get(nm.lower()) or next((v for k, v in cmap.items() if k in nm.lower() or nm.lower() in k), 'ZERO')
            yrs_used = skill_experience_years(nm, projects)
            st, sc = ('MISSING', 0) if cur_lvl == 'ZERO' and yrs_used == 0 else (
                ('GAP', 50) if RATING_ORDER.get(cur_lvl, 0) < RATING_ORDER.get(req_lvl, 3) or (req_yrs > 0 and yrs_used < 0.5 * req_yrs) else ('MET', 100)
            )
            (prio_s if label == 'HIGH' else sec_s).append(sc)
            gaps.append({'name': nm, 'dimension': sk.get('dimension', 'TECHNICAL'), 'priority': label, 'years_used': yrs_used, 'current_rating': cur_lvl, 'required_level': req_lvl, 'status': st})

    gaps.sort(key=lambda g: (0 if g['priority'] == 'HIGH' else 1, -g['years_used']))
    prio_names = [s['name'] for s in jd_req['priority_skills']]
    total_yrs = round(max(parse_profile_years(profile), merge_intervals_years(projects)), 1)
    rel_yrs = merge_intervals_years([p for p in projects if any(_project_matches_skill(p, n) for n in prio_names)])
    exp_fit = min(100, round(((rel_yrs if prio_names else total_yrs) / req_yrs) * 100)) if req_yrs > 0 else 100
    prio_fit = round(sum(prio_s) / len(prio_s)) if prio_s else 100
    sec_fit = min(100, (round(sum(sec_s) / len(sec_s)) if sec_s else 80) + (20 if certs_count > 0 else 0))
    match_pct = round(0.40 * exp_fit + 0.40 * prio_fit + 0.20 * sec_fit)
    elig, tips = _build_eligibility_and_tips(gaps, match_pct, total_yrs, req_yrs)
    order = [{'id': p.id, 'project_name': p.project_name, 'matched_priority_skills': [n for n in prio_names if _project_matches_skill(p, n)], 'duration_years': merge_intervals_years([p])}
             for p in sorted(projects, key=lambda p: project_match_score(p, prio_names), reverse=True)]
    return {
        'jd_match_percentage': match_pct, 'eligibility': elig, 'improvement_suggestions': tips,
        'experience_analysis': {'candidate_total_years': total_yrs, 'relevant_years': rel_yrs, 'required_years': req_yrs, 'experience_gap_years': round(max(0.0, req_yrs - total_yrs), 1), 'status': 'MET' if total_yrs >= req_yrs else 'GAP'},
        'priority_skills_list': prio_names, 'skill_gaps': gaps, 'tailored_project_order': order, 'used_ai': jd_req['used_ai'],
    }


@csrf_exempt
def jd_gap_analysis_view(request, employee_id=None):
    if request.method != 'POST':
        return JsonResponse({'error': 'POST method required.'}, status=405)

    uploaded_jd = request.FILES.get('file') or request.FILES.get('jd_file')
    extracted_jd_text = ''
    if uploaded_jd:
        body = request.POST
        raw_prio = body.get('priority_skills') or ''
        if isinstance(raw_prio, str) and raw_prio.strip().startswith('['):
            try:
                manual_prio = json.loads(raw_prio)
            except (json.JSONDecodeError, TypeError, ValueError):
                manual_prio = []
        elif isinstance(raw_prio, str):
            manual_prio = [s.strip() for s in raw_prio.split(',') if s.strip()]
        else:
            manual_prio = list(raw_prio)
        fname = (uploaded_jd.name or '').lower()
        if not fname.endswith(('.doc', '.docx', '.pdf', '.txt')):
            return JsonResponse({'error': 'Unsupported JD file format. Use .doc, .docx, .pdf, or .txt.'}, status=400)
        extracted_jd_text = (extract_text_from_file(uploaded_jd) or '').strip()
        jd_text = extracted_jd_text or (body.get('job_description') or '')
    else:
        try:
            body = json.loads(request.body or '{}')
        except (json.JSONDecodeError, TypeError, ValueError):
            body = {}
        jd_text = body.get('job_description') or ''
        manual_prio = body.get('priority_skills') or []

    profile, missing = resolve_profile(request, employee_id if employee_id is not None else body.get('employee'))
    if missing or not profile:
        return JsonResponse({'error': 'Employee profile not found.'}, status=404)
    if not str(jd_text).strip() and not manual_prio:
        return JsonResponse({'error': 'Provide job_description, upload a JD file (.doc/.docx/.pdf/.txt), or priority_skills.'}, status=400)
    projects = list(profile.project_experiences.all().order_by('-start_date'))
    comps = list(profile.competencies.exclude(validation_status='REJECTED').select_related('skill'))
    jd_req = extract_jd_requirements(jd_text, manual_prio, body.get('required_years'))
    if not jd_req.get('priority_skills') and not jd_req.get('secondary_skills'):
        return JsonResponse({
            'error': 'No valid job description content or required skills were found. Please upload or paste a valid JD.'
        }, status=400)
    result = _analyze_gap(profile, projects, comps, profile.certifications.count(), jd_req)
    if extracted_jd_text:
        result['extracted_jd_text'] = extracted_jd_text
    return JsonResponse(result)
