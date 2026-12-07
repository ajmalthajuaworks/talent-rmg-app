from django.http import JsonResponse
from django.shortcuts import get_object_or_404

from .models import EmployeeProfile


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


def build_customer_resume_payload(profile):
    user = profile.user
    full_name = (user.get_full_name() or user.username).strip()
    candidate = {
        'full_name': full_name,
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

    projects = [
        {
            'project_name': p.project_name,
            'customer_or_employer': p.customer_or_employer,
            'industry': p.industry,
            'start_date': p.start_date.isoformat() if p.start_date else None,
            'end_date': p.end_date.isoformat() if p.end_date else None,
            'business_problem': p.business_problem or '',
            'individual_responsibilities': p.individual_responsibilities or '',
            'measurable_achievements': p.measurable_achievements or '',
            'technology_stack': p.technology_stack or '',
        }
        for p in profile.project_experiences.all().order_by('-start_date')
    ]

    certifications = [
        {
            'name': c.name,
            'issuing_organization': c.issuing_organization,
            'issue_date': c.issue_date.isoformat() if c.issue_date else None,
            'expiration_date': c.expiration_date.isoformat() if c.expiration_date else None,
            'does_not_expire': c.does_not_expire,
            'credential_id': c.credential_id or '',
            'credential_url': c.credential_url or '',
        }
        for c in profile.certifications.all().order_by('-issue_date')
    ]

    one_page_summary = {
        'candidate': candidate,
        'skills': {
            'technical': skills['technical'][:8],
            'domain': skills['domain'],
            'functional': skills['functional'],
        },
        'projects': projects[:3],
        'certifications': certifications[:3],
    }

    return {
        'candidate': candidate,
        'skills': skills,
        'projects': projects,
        'certifications': certifications,
        'one_page_summary': one_page_summary,
    }


def customer_resume_view(request, employee_id=None):
    if request.method != 'GET':
        return JsonResponse({'error': 'GET method required.'}, status=405)
    profile, explicit_missing = resolve_profile(request, employee_id)
    if explicit_missing:
        get_object_or_404(EmployeeProfile, id=-1)
    if not profile:
        return JsonResponse({'error': 'Employee profile not found.'}, status=404)
    return JsonResponse(build_customer_resume_payload(profile))
