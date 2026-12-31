import re
from datetime import date

from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone

from .models import EmployeeProfile

CERT_ALIASES = {
    'aws': ('aws', 'amazon web services'),
    'kubernetes': ('kubernetes', 'cka', 'ckad', 'cks', 'cncf'),
    'azure': ('azure', 'microsoft'),
    'gcp': ('gcp', 'google cloud'),
    'docker': ('docker', 'dca'),
    'terraform': ('terraform', 'hashicorp'),
}
STOPWORDS = {'with', 'and', 'for', 'the', 'that', 'this', 'from', 'need', 'looking', 'experience', 'years', 'role'}


def _tokens(text):
    return [t for t in re.split(r'[/&,\s()]+', (text or '').lower()) if len(t) >= 2 and t not in STOPWORDS]


def skill_priority_rank(name, prio_list):
    low = (name or '').strip().lower()
    if not low or not prio_list:
        return 999
    for idx, p in enumerate(prio_list):
        if low == p:
            return idx
    for idx, p in enumerate(prio_list):
        if len(p) >= 2 and (p in low or low in p):
            return idx
    return 999


def _customer_keywords(customer_details):
    return list(dict.fromkeys([t for t in _tokens(customer_details) if len(t) >= 3]))


def project_match_score(proj, priority_skills, customer_details=''):
    prio = [s.strip().lower() for s in (priority_skills or []) if s and s.strip()]
    kws = _customer_keywords(customer_details)
    hay = f'{proj.project_name} {proj.technology_stack} {proj.individual_responsibilities} {proj.industry}'.lower()
    prio_hits = sum(1 for p in prio if p in hay)
    kw_hits = sum(1 for k in kws if k in hay)
    today = timezone.now().date()
    dur_days = max(0, ((proj.end_date or today) - proj.start_date).days) if proj.start_date else 0
    return (prio_hits, kw_hits, dur_days, proj.start_date or date.min)


def cert_match_score(cert, prio_list, customer_keywords=()):
    hay = f'{cert.name} {cert.issuing_organization}'.lower()
    terms = []
    for p in prio_list:
        terms.append(p)
        for key, aliases in CERT_ALIASES.items():
            if key in p or any(a in p for a in aliases):
                terms.extend(aliases)
    terms.extend(customer_keywords)
    hits = sum(1 for term in dict.fromkeys(terms) if len(term) >= 3 and term in hay)
    return (hits, cert.issue_date or date.min)


def resolve_profile(request, employee_id=None):
    if employee_id is not None:
        prof = (
            EmployeeProfile.objects.filter(id=employee_id).first()
            or EmployeeProfile.objects.filter(employee_id=str(employee_id)).first()
        )
        return prof, prof is None
    qp = request.GET.get('employee_id') or request.GET.get('employee')
    if qp:
        prof = (
            EmployeeProfile.objects.filter(id=qp).first()
            or EmployeeProfile.objects.filter(employee_id=str(qp)).first()
        )
        return prof, prof is None
    if request.user.is_authenticated:
        prof = EmployeeProfile.objects.filter(user=request.user).first()
        if prof:
            return prof, False
    return EmployeeProfile.objects.first(), False


def build_customer_resume_payload(profile, priority_skills=None, customer_details=''):
    user = profile.user
    candidate = {
        'full_name': (user.get_full_name() or user.username).strip(),
        'designation': profile.designation or '',
        'department': profile.department or '',
        'location': profile.location or '',
        'summary': profile.summary or '',
        'years_of_experience': profile.years_of_experience or '',
        'email': user.email or '',
        'linkedin_url': profile.linkedin_url or '',
    }

    skills = {'technical': [], 'domain': [], 'functional': []}
    comps = profile.competencies.exclude(validation_status='REJECTED').select_related('skill')
    for comp in comps:
        dim = (comp.skill.dimension or 'TECHNICAL').lower()
        if dim in skills and comp.skill.name not in skills[dim]:
            skills[dim].append(comp.skill.name)

    prio = [s.strip().lower() for s in (priority_skills or []) if s and s.strip()]
    kws = _customer_keywords(customer_details)
    if prio:
        for dim_skills in skills.values():
            dim_skills.sort(key=lambda n: skill_priority_rank(n, prio))

    proj_list = list(profile.project_experiences.all().order_by('-start_date'))
    if prio or kws:
        proj_list.sort(key=lambda p: project_match_score(p, prio, customer_details), reverse=True)

    projects = [
        {
            'id': p.id, 'project_name': p.project_name, 'customer_or_employer': p.customer_or_employer,
            'industry': p.industry, 'start_date': p.start_date.isoformat() if p.start_date else None,
            'end_date': p.end_date.isoformat() if p.end_date else None,
            'business_problem': p.business_problem or '',
            'individual_responsibilities': p.individual_responsibilities or '',
            'measurable_achievements': p.measurable_achievements or '',
            'technology_stack': p.technology_stack or '',
        }
        for p in proj_list
    ]

    cert_list = list(profile.certifications.all().order_by('-issue_date'))
    if prio or kws:
        cert_list.sort(key=lambda c: cert_match_score(c, prio, kws), reverse=True)

    certifications = [
        {
            'name': c.name, 'issuing_organization': c.issuing_organization,
            'issue_date': c.issue_date.isoformat() if c.issue_date else None,
            'expiration_date': c.expiration_date.isoformat() if c.expiration_date else None,
            'does_not_expire': c.does_not_expire, 'credential_id': c.credential_id or '',
            'credential_url': c.credential_url or '',
        }
        for c in cert_list
    ]

    one_page_summary = {
        'candidate': candidate,
        'skills': {'technical': skills['technical'][:8], 'domain': skills['domain'], 'functional': skills['functional']},
        'projects': projects[:3],
        'certifications': certifications[:3],
    }
    return {'candidate': candidate, 'skills': skills, 'projects': projects, 'certifications': certifications, 'one_page_summary': one_page_summary}


def customer_resume_view(request, employee_id=None):
    if request.method != 'GET':
        return JsonResponse({'error': 'GET method required.'}, status=405)
    profile, explicit_missing = resolve_profile(request, employee_id)
    if explicit_missing:
        get_object_or_404(EmployeeProfile, id=-1)
    if not profile:
        return JsonResponse({'error': 'Employee profile not found.'}, status=404)
    return JsonResponse(build_customer_resume_payload(profile))
