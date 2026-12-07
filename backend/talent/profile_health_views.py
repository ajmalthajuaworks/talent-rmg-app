from django.http import JsonResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone

from .customer_resume_views import resolve_profile
from .models import EmployeeProfile


def touch_profile_update(profile):
    if profile is None:
        return
    profile.last_substantive_update = timezone.now()
    profile.save(update_fields=['last_substantive_update'])


def get_freshness_metrics(profile):
    last_dt = getattr(profile, 'last_substantive_update', None)
    days_since_update = max(0, (timezone.now() - last_dt).days) if last_dt else 0
    days_until_due = max(0, 90 - days_since_update)
    if days_since_update <= 30:
        freshness_status = 'FRESH'
    elif days_since_update <= 75:
        freshness_status = 'DUE_SOON'
    elif days_since_update <= 89:
        freshness_status = 'WARNING'
    else:
        freshness_status = 'OVERDUE'
    return {
        'days_since_update': days_since_update,
        'days_until_due': days_until_due,
        'freshness_status': freshness_status,
    }


def compute_profile_health(profile):
    freshness = get_freshness_metrics(profile)
    days_since = freshness['days_since_update']
    reminder_message = ''
    if profile.needs_project_update:
        reminder_message = 'Manager requested a project portfolio update for your profile.'
    elif days_since >= 90:
        reminder_message = f'Profile update is overdue ({days_since} days since last update; 90-day policy).'
    elif days_since >= 60:
        reminder_message = f'Profile refresh recommended ({freshness["days_until_due"]} days left in 90-day cycle).'

    projects = list(profile.project_experiences.all())
    comps = list(profile.competencies.select_related('skill').prefetch_related('project_evidence'))
    dims = {c.skill.dimension for c in comps if c.skill_id}
    has_detailed_project = any(
        (p.individual_responsibilities or '').strip() and (p.technology_stack or '').strip()
        for p in projects
    )

    completeness_score = (
        (15 if (profile.employee_id and profile.designation and profile.department) else 0)
        + (15 if (profile.summary or '').strip() else 0)
        + (30 if has_detailed_project else 0)
        + (round(25 * len(dims) / 3) if dims else 0)
        + (15 if profile.certifications.exists() else 0)
    )

    total = len(comps)
    approved = sum(1 for c in comps if c.validation_status == 'APPROVED')
    pending = sum(1 for c in comps if c.validation_status == 'PENDING')
    rejected = sum(1 for c in comps if c.validation_status == 'REJECTED')
    revised = sum(1 for c in comps if c.validation_status == 'REVISED')
    validation_stats = {
        'total': total,
        'approved': approved,
        'pending': pending,
        'rejected': rejected,
        'revised': revised,
    }
    validation_score = round((approved / total) * 100) if total > 0 else 0
    evidenced = sum(1 for c in comps if len(c.project_evidence.all()) > 0)
    evidence_score = round((evidenced / total) * 100) if total > 0 else 0

    if days_since <= 30:
        freshness_score = 100
    elif days_since <= 60:
        freshness_score = 75
    elif days_since <= 89:
        freshness_score = 45
    else:
        freshness_score = 15

    overall_health_score = round(
        0.40 * completeness_score + 0.25 * validation_score + 0.20 * evidence_score + 0.15 * freshness_score
    )
    if overall_health_score >= 85:
        health_grade = 'EXCELLENT'
    elif overall_health_score >= 65:
        health_grade = 'GOOD'
    else:
        health_grade = 'NEEDS_ATTENTION'

    return {
        **freshness,
        'reminder_message': reminder_message,
        'completeness_score': completeness_score,
        'validation_stats': validation_stats,
        'validation_score': validation_score,
        'evidence_score': evidence_score,
        'freshness_score': freshness_score,
        'overall_health_score': overall_health_score,
        'health_grade': health_grade,
    }


def profile_health_view(request, employee_id=None):
    if request.method != 'GET':
        return JsonResponse({'error': 'GET method required.'}, status=405)
    profile, explicit_missing = resolve_profile(request, employee_id)
    if explicit_missing:
        get_object_or_404(EmployeeProfile, id=-1)
    if not profile:
        return JsonResponse({'error': 'Employee profile not found.'}, status=404)
    return JsonResponse(compute_profile_health(profile))
