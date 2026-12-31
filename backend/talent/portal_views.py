import json
import os

from django.conf import settings
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.contrib.sessions.models import Session
from django.core.mail import send_mail
from django.db.models import Count
from django.http import JsonResponse
from django.shortcuts import get_object_or_404, redirect, render
from django.utils import timezone
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_exempt

from rmg.models import InternalProject, ProjectDemand, ResourceAllocation

from .auth_views import _get_employee_from_cookie, is_api_request
from .models import Certification, CompetencyRating, EmployeeProfile, ProjectExperience, Skill, TargetPosition
from .profile_health_views import get_freshness_metrics, touch_profile_update
from .serializers import CompetencyRatingSerializer, EmployeeProfileSerializer, ProjectExperienceSerializer
from .taxonomy_skill_data import ensure_skills_seeded


def parse_body(request):
    if request.content_type == 'application/json':
        try: return json.loads(request.body)
        except (json.JSONDecodeError, TypeError, ValueError): return {}
    return request.POST

def get_target_profile(request, data):
    # Prioritize the isolated Employee Portal cookie so Admin sessions never hijack employee saves
    emp_user = _get_employee_from_cookie(request)
    if emp_user:
        p = EmployeeProfile.objects.filter(user=emp_user).first()
        if p: return p
    for k in ['employee_id', 'employee']:
        val = data.get(k)
        if val:
            p = EmployeeProfile.objects.filter(employee_id=str(val)).first() or (
                EmployeeProfile.objects.filter(id=int(val)).first() if str(val).isdigit() else None
            )
            if p: return p
    if request.user.is_authenticated and not (request.user.is_staff or request.user.is_superuser):
        p = EmployeeProfile.objects.filter(user=request.user).first()
        if p: return p
    if request.user.is_authenticated:
        p = EmployeeProfile.objects.filter(user=request.user).first()
        if p: return p
    return EmployeeProfile.objects.first() if is_api_request(request) else None

@never_cache
@login_required(login_url='/admin-login/')
def dashboard_view(request):
    """Admin Dashboard: strict access control for staff and superusers."""
    if not (request.user.is_staff or request.user.is_superuser):
        messages.error(request, 'Unauthorized: Admin access required.')
        return redirect('admin_login')
    ensure_skills_seeded()
    profile, _ = EmployeeProfile.objects.get_or_create(
        user=request.user,
        defaults={'employee_id': f"ADM-{request.user.id:04d}", 'designation': 'Administrator', 'department': 'Executive Management'}
    )
    emps = EmployeeProfile.objects.all().select_related('user').order_by('-id')
    projs = ProjectExperience.objects.all().select_related('employee__user').order_by('-start_date')
    pending = CompetencyRating.objects.filter(validation_status='PENDING').select_related('employee__user', 'skill').prefetch_related('project_evidence')
    all_skills = Skill.objects.all().order_by('dimension', 'name')
    all_positions = TargetPosition.objects.all().order_by('-created_at')
    all_certifications = list(Certification.objects.all().select_related('employee__user').order_by('-issue_date'))
    today = timezone.now().date()
    for cert in all_certifications:
        if cert.verification_status != 'VERIFIED' and not cert.does_not_expire and cert.expiration_date:
            if cert.expiration_date < today:
                new_status = 'EXPIRED'
            elif (cert.expiration_date - today).days <= 30:
                new_status = 'EXPIRING_SOON'
            else:
                new_status = 'ACTIVE'
            if cert.verification_status != new_status:
                cert.verification_status = new_status
                cert.save(update_fields=['verification_status'])
    all_demands = ProjectDemand.objects.all().select_related('project').prefetch_related('required_skills').order_by('-id')
    all_internal_projects = InternalProject.objects.all().order_by('name')
    completed_reminders = emps.filter(reminder_status='COMPLETED_BY_EMPLOYEE')
    admin_notif_count = pending.count() + completed_reminders.count()

    # Competency density (top 8 skills by number of employee ratings)
    total_emps = max(emps.count(), 1)
    top_skills_qs = (
        Skill.objects.annotate(rating_count=Count('competencyrating'))
        .filter(rating_count__gt=0)
        .order_by('-rating_count', 'name')[:8]
    )
    competency_density = [
        {
            'name': s.name,
            'code': s.skill_code,
            'dimension': s.dimension,
            'count': s.rating_count,
            'pct': min(100, round((s.rating_count / total_emps) * 100)),
        }
        for s in top_skills_qs
    ]

    # Resource deployment readiness breakdown
    complete_count = emps.filter(is_profile_complete=True).count()
    action_req_count = emps.filter(reminder_status='ACTION_REQUIRED').count()
    incomplete_count = max(0, emps.count() - complete_count)
    expiring_profiles = []
    for e in emps:
        fm = get_freshness_metrics(e)
        if fm['freshness_status'] in ('WARNING', 'OVERDUE'):
            expiring_profiles.append({
                'id': e.id,
                'name': e.user.get_full_name() or e.user.username,
                'employee_id': e.employee_id,
                'email': e.user.email or '',
                'days_until_due': fm['days_until_due'],
                'days_since_update': fm['days_since_update'],
                'freshness_status': fm['freshness_status'],
            })
    expiring_profiles.sort(key=lambda x: x['days_until_due'])
    expiring_soon_count = len(expiring_profiles)
    deployment_stats = {
        'complete_count': complete_count,
        'complete_pct': round((complete_count / total_emps) * 100),
        'action_req_count': action_req_count,
        'action_req_pct': round((action_req_count / total_emps) * 100),
        'incomplete_count': incomplete_count,
        'incomplete_pct': round((incomplete_count / total_emps) * 100),
        'expiring_soon_count': expiring_soon_count,
    }

    # Diagnostics
    active_sessions = Session.objects.filter(expire_date__gte=timezone.now()).count()
    diagnostics = {
        'total_ratings': CompetencyRating.objects.count(),
        'total_allocations': ResourceAllocation.objects.count(),
        'active_sessions': active_sessions,
        'open_demands': all_demands.filter(status='OPEN').count(),
    }

    return render(request, 'talent/dashboard.html', {
        'profile': profile, 'all_employees': emps, 'all_projects': projs,
        'pending_validations': pending, 'completed_reminders': completed_reminders,
        'admin_notif_count': admin_notif_count,
        'total_employees': emps.count(),
        'total_projects_count': projs.count(), 'total_pending_count': pending.count(),
        'total_skills_count': all_skills.count(), 'all_skills': all_skills,
        'all_positions': all_positions, 'total_positions_count': all_positions.count(),
        'all_certifications': all_certifications, 'total_certifications_count': len(all_certifications),
        'all_demands': all_demands, 'total_demands_count': all_demands.count(),
        'all_internal_projects': all_internal_projects,
        'competency_density': competency_density,
        'deployment_stats': deployment_stats,
        'expiring_profiles': expiring_profiles,
        'diagnostics': diagnostics,
    })

@csrf_exempt
def competency_validate(request, pk):
    """Update competency validation status, manager notes, and accept approved_rating from admin."""
    if request.method in ['POST', 'GET']:
        comp = get_object_or_404(CompetencyRating, id=pk)
        data = parse_body(request) if request.method == 'POST' else request.GET
        action = str(data.get('action') or request.GET.get('action', 'approve')).lower()
        feedback = data.get('feedback') or data.get('manager_feedback') or request.GET.get('feedback', '')
        approved_rating = data.get('approved_rating') or request.GET.get('approved_rating', '')
        if action in ['approve', 'approved']:
            comp.validation_status = 'APPROVED'
            comp.approved_rating = approved_rating or comp.self_assessed_rating
            comp.manager_feedback = feedback or 'Approved by administrator.'
        elif action in ['reject', 'rejected']:
            comp.validation_status = 'REJECTED'
            comp.approved_rating = None
            comp.manager_feedback = feedback or 'Needs further project evidence.'
        elif action in ['revise', 'revised']:
            comp.validation_status = 'REVISED'
            comp.approved_rating = approved_rating or comp.self_assessed_rating
            comp.manager_feedback = feedback or 'Rating revised with manager feedback.'
        if feedback: comp.manager_feedback = feedback
        comp.save()
        messages.success(request, f'Skill "{comp.skill.name}" for {comp.employee.user.username} marked as {comp.validation_status}.')
        if request.headers.get('X-Requested-With') == 'XMLHttpRequest' or is_api_request(request):
            return JsonResponse({
                'message': f'Rating {comp.validation_status.lower()}.', 'status': comp.validation_status,
                'rating': comp.approved_rating, 'feedback': comp.manager_feedback, 'competency': CompetencyRatingSerializer(comp).data
            })
    return redirect('/dashboard/?tab=admin-validations')

@csrf_exempt
def project_validate(request, pk):
    if request.method in ['POST', 'GET']:
        proj = get_object_or_404(ProjectExperience, id=pk)
        action = request.POST.get('action') or request.GET.get('action', 'approve')
        proj.validation_status = 'APPROVED' if action == 'approve' else 'REJECTED'
        proj.save()
        messages.success(request, f'Project "{proj.project_name}" marked as {proj.validation_status}.')
        if request.headers.get('X-Requested-With') == 'XMLHttpRequest':
            return JsonResponse({'message': f'Project {proj.validation_status.lower()}.', 'status': proj.validation_status})
    return redirect('/dashboard/?tab=admin-projects')

@csrf_exempt
def profile_update(request):
    if request.method in ['POST', 'PUT', 'PATCH']:
        data = parse_body(request)
        if not is_api_request(request) and request.user.is_authenticated:
            profile = EmployeeProfile.objects.filter(user=request.user).first()
        else:
            profile = get_target_profile(request, data)
        if not profile:
            if is_api_request(request): return JsonResponse({'error': 'Profile not found.'}, status=401)
            return redirect('/dashboard/?tab=my-profile')
        u, ud = profile.user, data.get('user', {})
        for f in ['first_name', 'last_name', 'email']:
            if f in data or f in ud: setattr(u, f, data.get(f, ud.get(f)))
        u.save()
        for f in ['designation', 'department', 'phone', 'location', 'summary', 'years_of_experience', 'target_position', 'linkedin_url', 'employment_history']:
            if f in data: setattr(profile, f, data[f])
        profile.save()
        if is_api_request(request): return JsonResponse({'message': 'Profile updated successfully.', 'profile': EmployeeProfileSerializer(profile).data})
        messages.success(request, 'Admin profile details updated successfully.')
        return redirect('/dashboard/?tab=my-profile')
    return redirect('dashboard')

@csrf_exempt
def project_add(request):
    if request.method == 'POST':
        data = parse_body(request)
        profile = get_target_profile(request, data)
        if not profile:
            if is_api_request(request): return JsonResponse({'error': 'Profile not found. Please log in.'}, status=401)
            return redirect('login')
        name = data.get('project_name')
        if not name:
            if is_api_request(request): return JsonResponse({'error': 'Project name is required.'}, status=400)
            return redirect('dashboard')
        proj = ProjectExperience.objects.create(
            employee=profile, project_name=name, customer_or_employer=data.get('customer_or_employer', ''),
            industry=data.get('industry', 'Technology'), start_date=data.get('start_date') or '2024-01-01',
            end_date=data.get('end_date') or None, business_problem=data.get('business_problem', ''),
            technology_stack=data.get('technology_stack', ''), individual_responsibilities=data.get('individual_responsibilities', ''),
            measurable_achievements=data.get('measurable_achievements', '')
        )
        touch_profile_update(profile)
        if is_api_request(request): return JsonResponse(ProjectExperienceSerializer(proj).data, status=201)
        messages.success(request, f'Project "{name}" added.')
    return redirect('dashboard')

@csrf_exempt
def project_delete(request, pk):
    if request.method in ['POST', 'DELETE']:
        data = parse_body(request)
        profile = get_target_profile(request, data)
        qs = ProjectExperience.objects.filter(id=pk)
        if profile and request.user.is_authenticated and not (request.user.is_staff or request.user.is_superuser):
            qs = qs.filter(employee=profile)
        proj = qs.first()
        if proj:
            p_name, owner = proj.project_name, proj.employee
            proj.delete(); touch_profile_update(owner)
            if is_api_request(request): return JsonResponse({'message': f'Project "{p_name}" deleted.'})
            messages.success(request, f'Project "{p_name}" deleted.')
        elif is_api_request(request):
            return JsonResponse({'message': 'Project not found or already deleted.'}, status=200)
    return redirect('dashboard')

@csrf_exempt
def skill_add(request):
    if request.method == 'POST':
        data = parse_body(request)
        profile = get_target_profile(request, data)
        if not profile:
            if is_api_request(request): return JsonResponse({'error': 'Profile not found. Please log in.'}, status=401)
            return redirect('login')
        s_val, code = data.get('skill_id') or data.get('skill'), data.get('skill_code') or data.get('code')
        name = data.get('skill_name') or data.get('name')
        rating = data.get('rating') or data.get('self_assessed_rating') or None
        if s_val or code or name:
            qs = Skill.objects
            skill = ((qs.filter(skill_code=code).first() if code else None) or (qs.filter(name__iexact=name).first() if name else None)
                     or (qs.filter(skill_code=str(s_val)).first() if s_val else None) or (qs.filter(id=int(s_val)).first() if str(s_val).isdigit() else None)
                     or (qs.filter(name__iexact=str(s_val)).first() if s_val else None))
            if not skill: skill = Skill.objects.create(name=name or str(s_val), skill_code=code or f"SKL-{Skill.objects.count()+1:03d}", dimension=data.get('dimension', 'TECHNICAL'))
            status = data.get('validation_status') or ('PENDING' if rating else 'DRAFT')
            comp, _ = CompetencyRating.objects.get_or_create(employee=profile, skill=skill, defaults={'self_assessed_rating': rating, 'validation_status': status})
            comp.self_assessed_rating = rating; comp.validation_status = status; comp.approved_rating = None
            if 'manager_feedback' in data: comp.manager_feedback = data['manager_feedback']
            comp.save()
            ev = data.get('project_evidence') or data.get('evidence_ids') or []
            if ev: comp.project_evidence.set(ProjectExperience.objects.filter(id__in=[p['id'] if isinstance(p, dict) else p for p in ev], employee=profile))
            touch_profile_update(profile)
            if is_api_request(request): return JsonResponse(CompetencyRatingSerializer(comp).data, status=201)
            messages.success(request, f'Rating for "{skill.name}" submitted.')
    return redirect('dashboard')

@csrf_exempt
def skill_delete(request, pk):
    if request.method in ['POST', 'DELETE']:
        data = parse_body(request)
        profile = get_target_profile(request, data)
        qs = CompetencyRating.objects.filter(id=pk)
        if profile and not (request.user.is_authenticated and (request.user.is_staff or request.user.is_superuser)):
            qs = qs.filter(employee=profile)
        comp = qs.first()
        if comp: comp.delete()
        if is_api_request(request): return JsonResponse({'message': 'Rating removed.'})
        messages.success(request, 'Rating removed.')
    return redirect('dashboard')


@csrf_exempt
def profile_resume_view(request, employee_id=None):
    """Upload (POST) or delete (DELETE) the employee's persistent resume file."""
    profile = None
    if employee_id:
        profile = EmployeeProfile.objects.filter(id=employee_id).first() or EmployeeProfile.objects.filter(employee_id=str(employee_id)).first()
    if not profile and request.user.is_authenticated:
        profile = EmployeeProfile.objects.filter(user=request.user).first()
    if not profile:
        return JsonResponse({'error': 'Employee profile not found.'}, status=404)

    if request.method == 'POST':
        uploaded = request.FILES.get('resume') or request.FILES.get('file')
        if not uploaded:
            return JsonResponse({'error': 'No resume file provided.'}, status=400)
        if profile.resume_file:
            profile.resume_file.delete(save=False)
        profile.resume_file = uploaded
        profile.save()
        return JsonResponse({
            'message': 'Resume uploaded successfully.',
            'resume_file': profile.resume_file.url,
            'resume_name': uploaded.name,
            'profile': EmployeeProfileSerializer(profile).data,
        })

    if request.method == 'DELETE':
        if profile.resume_file:
            profile.resume_file.delete(save=False)
            profile.resume_file = None
            profile.save()
        return JsonResponse({
            'message': 'Resume deleted successfully.',
            'profile': EmployeeProfileSerializer(profile).data,
        })

    return JsonResponse({'error': 'Method not allowed.'}, status=405)


def _wants_json(request):
    accept = request.headers.get('Accept', '')
    content_type = request.headers.get('Content-Type', '')
    return (
        request.headers.get('X-Requested-With') == 'XMLHttpRequest'
        or 'application/json' in content_type
        or ('application/json' in accept and 'text/html' not in accept)
    )


@csrf_exempt
def admin_skill_save(request, pk=None):
    """Admin endpoint to add a new skill (Functional/Domain/Technical) or customize an existing skill's code."""
    if request.method not in ['POST', 'PUT', 'PATCH']:
        return JsonResponse({'error': 'POST method required.'}, status=405)
    if request.user.is_authenticated and not (request.user.is_staff or request.user.is_superuser):
        if _wants_json(request):
            return JsonResponse({'error': 'Unauthorized: Admin access required.'}, status=403)
        messages.error(request, 'Unauthorized: Admin access required.')
        return redirect('admin_login')

    data = parse_body(request)
    skill_id = pk or data.get('id')
    if skill_id:
        skill = get_object_or_404(Skill, id=skill_id)
        new_code = str(data.get('skill_code') or skill.skill_code).strip().upper()
        if new_code != skill.skill_code and Skill.objects.filter(skill_code__iexact=new_code).exclude(id=skill.id).exists():
            msg = f'Skill code "{new_code}" is already in use.'
            if _wants_json(request):
                return JsonResponse({'error': msg}, status=400)
            messages.error(request, msg)
            return redirect('/dashboard/?tab=admin-skills')
        skill.skill_code = new_code
        if data.get('name'):
            skill.name = str(data['name']).strip()
        if data.get('dimension') in ('TECHNICAL', 'DOMAIN', 'FUNCTIONAL'):
            skill.dimension = data['dimension']
        if 'description' in data:
            skill.description = str(data.get('description') or '').strip()
        skill.save()
        msg = f'Updated {skill.name} ({skill.skill_code}) successfully.'
    else:
        name = str(data.get('name') or '').strip()
        dimension = str(data.get('dimension') or 'TECHNICAL').upper()
        if dimension not in ('TECHNICAL', 'DOMAIN', 'FUNCTIONAL'):
            dimension = 'TECHNICAL'
        raw_code = str(data.get('skill_code') or '').strip().upper()
        prefix = {'TECHNICAL': 'TECH', 'DOMAIN': 'DOM', 'FUNCTIONAL': 'FUNC'}[dimension]
        skill_code = raw_code or f'{prefix}-{Skill.objects.filter(dimension=dimension).count() + 1:03d}'
        if not name:
            msg = 'Skill name is required.'
            if _wants_json(request):
                return JsonResponse({'error': msg}, status=400)
            messages.error(request, msg)
            return redirect('/dashboard/?tab=admin-skills')
        if Skill.objects.filter(skill_code__iexact=skill_code).exists():
            msg = f'Skill code "{skill_code}" already exists.'
            if _wants_json(request):
                return JsonResponse({'error': msg}, status=400)
            messages.error(request, msg)
            return redirect('/dashboard/?tab=admin-skills')
        skill = Skill.objects.create(
            name=name,
            skill_code=skill_code,
            dimension=dimension,
            description=str(data.get('description') or '').strip(),
        )
        msg = f'Added {skill.name} successfully.'

    messages.success(request, msg)
    if _wants_json(request):
        return JsonResponse({
            'message': msg,
            'skill': {'id': skill.id, 'name': skill.name, 'skill_code': skill.skill_code, 'dimension': skill.dimension, 'description': skill.description},
        })
    return redirect('/dashboard/?tab=admin-skills')


@csrf_exempt
def admin_position_save(request, pk=None):
    """Admin endpoint to create or update a target position with required skills and experience."""
    if request.method not in ['POST', 'PUT', 'PATCH']:
        return JsonResponse({'error': 'POST method required.'}, status=405)
    if request.user.is_authenticated and not (request.user.is_staff or request.user.is_superuser):
        if _wants_json(request):
            return JsonResponse({'error': 'Unauthorized: Admin access required.'}, status=403)
        messages.error(request, 'Unauthorized: Admin access required.')
        return redirect('admin_login')

    data = parse_body(request)
    title = str(data.get('title') or '').strip()
    department = str(data.get('department') or '').strip()
    description = str(data.get('description') or '').strip()
    skills_raw = data.get('required_skills') or ''
    if isinstance(skills_raw, list):
        required_skills = ', '.join(str(s).strip() for s in skills_raw if str(s).strip())
    elif request.POST.getlist('required_skills_list'):
        picked = [s.strip() for s in request.POST.getlist('required_skills_list') if s.strip()]
        extra = [s.strip() for s in str(skills_raw).split(',') if s.strip()]
        required_skills = ', '.join(dict.fromkeys(picked + extra))
    else:
        required_skills = str(skills_raw).strip()
    try:
        min_years = float(data.get('min_years_experience') or 0)
    except (TypeError, ValueError):
        min_years = 0.0

    if not title:
        msg = 'Position title is required.'
        if _wants_json(request):
            return JsonResponse({'error': msg}, status=400)
        messages.error(request, msg)
        return redirect('/dashboard/?tab=admin-positions')

    # Reject repeated skills in the same position
    seen_skills = set()
    dup_skills = []
    for entry in [s.strip() for s in required_skills.split(',') if s.strip()]:
        base = entry.split('(')[0].strip()
        key = base.lower()
        if key in seen_skills and base not in dup_skills:
            dup_skills.append(base)
        seen_skills.add(key)
    if dup_skills:
        msg = f'Repeated skill(s) not allowed: {", ".join(dup_skills)}. Please remove duplicates.'
        if _wants_json(request):
            return JsonResponse({'error': msg}, status=400)
        messages.error(request, msg)
        return redirect('/dashboard/?tab=admin-positions')

    pos_id = pk or data.get('id')
    if pos_id:
        pos = get_object_or_404(TargetPosition, id=pos_id)
        pos.title = title
        pos.department = department
        pos.min_years_experience = max(0.0, min_years)
        pos.required_skills = required_skills
        pos.description = description
        pos.save()
        msg = f'Updated {pos.title} successfully.'
        status_code = 200
    else:
        pos = TargetPosition.objects.create(
            title=title,
            department=department,
            min_years_experience=max(0.0, min_years),
            required_skills=required_skills,
            description=description,
        )
        msg = f'Added {pos.title} successfully.'
        status_code = 201
    messages.success(request, msg)
    if _wants_json(request):
        return JsonResponse({
            'message': msg,
            'position': {
                'id': pos.id, 'title': pos.title, 'department': pos.department,
                'min_years_experience': pos.min_years_experience,
                'required_skills': pos.required_skills, 'description': pos.description,
            },
        }, status=status_code)
    return redirect('/dashboard/?tab=admin-positions')


@csrf_exempt
def admin_position_delete(request, pk):
    if request.user.is_authenticated and not (request.user.is_staff or request.user.is_superuser):
        if _wants_json(request):
            return JsonResponse({'error': 'Unauthorized: Admin access required.'}, status=403)
        messages.error(request, 'Unauthorized: Admin access required.')
        return redirect('admin_login')
    pos = TargetPosition.objects.filter(id=pk).first()
    if pos:
        title = pos.title
        pos.delete()
        msg = f'Removed {title} successfully.'
        messages.success(request, msg)
    else:
        msg = 'Position not found.'
    if _wants_json(request):
        return JsonResponse({'message': msg})
    return redirect('/dashboard/?tab=admin-positions')


def positions_list_api(request):
    items = [
        {
            'id': p.id,
            'title': p.title,
            'department': p.department,
            'min_years_experience': p.min_years_experience,
            'required_skills': p.required_skills,
            'description': p.description,
        }
        for p in TargetPosition.objects.all().order_by('title')
    ]
    return JsonResponse(items, safe=False)



@csrf_exempt
def admin_cert_verify(request, pk):
    """Admin action to verify or mark a certification as active."""
    if request.user.is_authenticated and not (request.user.is_staff or request.user.is_superuser):
        messages.error(request, 'Unauthorized: Admin access required.')
        return redirect('admin_login')
    cert = get_object_or_404(Certification, id=pk)
    action = str(request.POST.get('action') or request.GET.get('action') or 'verify').lower()
    cert.verification_status = 'VERIFIED' if action == 'verify' else 'ACTIVE'
    cert.save()
    messages.success(request, f'Certification "{cert.name}" marked as {cert.verification_status}.')
    return redirect('/dashboard/?tab=admin-certifications')


@csrf_exempt
def admin_demand_save(request):
    """Admin action to create an RMG ProjectDemand."""
    if request.method != 'POST':
        return redirect('/dashboard/?tab=admin-demands')

    if request.user.is_authenticated and not (request.user.is_staff or request.user.is_superuser):
        messages.error(request, 'Unauthorized: Admin access required.')
        return redirect('admin_login')

    project_name = (request.POST.get('project_name') or '').strip()
    customer = (request.POST.get('customer') or 'Internal').strip()
    role = (request.POST.get('functional_role') or '').strip()
    positions_count = max(1, int(request.POST.get('positions_count') or 1))
    joining_date = request.POST.get('target_joining_date') or timezone.now().date().isoformat()
    skill_ids = [int(x) for x in request.POST.getlist('required_skill_ids') if str(x).isdigit()]

    if not project_name or not role:
        messages.error(request, 'Project name and functional role are required.')
        return redirect('/dashboard/?tab=admin-demands')


    internal_proj, _ = InternalProject.objects.get_or_create(
        name=project_name,
        defaults={
            'customer': customer,
            'practice': request.POST.get('practice') or 'Engineering',
            'delivery_unit': request.POST.get('delivery_unit') or 'Core Delivery',
            'start_date': timezone.now().date(),
        },
    )
    demand = ProjectDemand.objects.create(
        project=internal_proj,
        functional_role=role,
        positions_count=positions_count,
        target_joining_date=joining_date,
        status=request.POST.get('status') or 'OPEN',
    )
    if skill_ids:
        demand.required_skills.set(Skill.objects.filter(id__in=skill_ids))
    messages.success(request, f'Added staffing demand "{role}" for {internal_proj.name} successfully.')
    return redirect('/dashboard/?tab=admin-demands')



@csrf_exempt
def admin_demand_delete(request, pk):
    if request.user.is_authenticated and not (request.user.is_staff or request.user.is_superuser):
        messages.error(request, 'Unauthorized: Admin access required.')
        return redirect('admin_login')
    demand = ProjectDemand.objects.filter(id=pk).first()
    if demand:
        label = f'{demand.functional_role} ({demand.project.name})'
        demand.delete()
        messages.success(request, f'Removed demand "{label}" successfully.')
    return redirect('/dashboard/?tab=admin-demands')



@csrf_exempt
def admin_assign_position(request, employee_id):
    """Admin action to edit an employee's designation, department, and current position."""
    if request.method != 'POST':
        return redirect('/dashboard/?tab=admin-employees')

    if request.user.is_authenticated and not (request.user.is_staff or request.user.is_superuser):
        messages.error(request, 'Unauthorized: Admin access required.')
        return redirect('admin_login')
    emp = get_object_or_404(EmployeeProfile, id=employee_id)
    updated_parts = []
    if 'designation' in request.POST:
        desig = (request.POST.get('designation') or '').strip()
        if desig:
            emp.designation = desig
            updated_parts.append('designation')
    if 'department' in request.POST:
        dept = (request.POST.get('department') or '').strip()
        if dept:
            emp.department = dept
            updated_parts.append('department')
    if 'target_position' in request.POST:
        pos = (request.POST.get('target_position') or '').strip()
        emp.target_position = pos or None
        updated_parts.append('current position')
    emp.save()
    name = emp.user.get_full_name() or emp.user.username
    summary = ', '.join(updated_parts) if updated_parts else 'profile'
    messages.success(request, f'Updated {summary} for {name} successfully.')
    return redirect('/dashboard/?tab=admin-employees')



def open_demands_list_api(request):
    """Returns open RMG staffing demands for employee notifications."""
    demands = ProjectDemand.objects.filter(status='OPEN').select_related('project').prefetch_related('required_skills').order_by('-id')
    items = [
        {
            'id': d.id,
            'project_name': d.project.name,
            'customer': d.project.customer,
            'functional_role': d.functional_role,
            'positions_count': d.positions_count,
            'target_joining_date': d.target_joining_date.isoformat() if d.target_joining_date else '',
            'required_skills': [s.name for s in d.required_skills.all()],
            'status': d.status,
        }
        for d in demands
    ]
    return JsonResponse(items, safe=False)


@login_required(login_url='/admin-login/')
def admin_employee_full_profile(request, employee_id):
    """Dedicated Admin page displaying every detail of a single employee."""
    if not (request.user.is_staff or request.user.is_superuser):
        messages.error(request, 'Unauthorized: Admin access required.')
        return redirect('admin_login')

    emp = get_object_or_404(EmployeeProfile.objects.select_related('user'), id=employee_id)
    projects = emp.project_experiences.all().order_by('-start_date')
    competencies = emp.competencies.all().select_related('skill').prefetch_related('project_evidence').order_by('skill__dimension', 'skill__name')
    certifications = list(emp.certifications.all().order_by('-issue_date'))
    today = timezone.now().date()
    for cert in certifications:
        if cert.verification_status != 'VERIFIED' and not cert.does_not_expire and cert.expiration_date:
            if cert.expiration_date < today:
                new_status = 'EXPIRED'
            elif (cert.expiration_date - today).days <= 30:
                new_status = 'EXPIRING_SOON'
            else:
                new_status = 'ACTIVE'
            if cert.verification_status != new_status:
                cert.verification_status = new_status
                cert.save(update_fields=['verification_status'])

    freshness = get_freshness_metrics(emp)
    full_name = emp.user.get_full_name() or emp.user.username
    initials = ''.join(part[0] for part in full_name.split()[:2]).upper() or 'EM'
    employment_history = emp.employment_history if isinstance(emp.employment_history, list) else []

    return render(request, 'talent/employee_full_profile.html', {
        'emp': emp,
        'full_name': full_name,
        'initials': initials,
        'projects': projects,
        'competencies': competencies,
        'certifications': certifications,
        'employment_history': employment_history,
        'freshness': freshness,
    })


@login_required(login_url='/admin-login/')
def admin_send_email(request, employee_id):
    """Send a profile update reminder email to an employee via configured SMTP/Gmail."""
    if request.method != 'POST':
        return redirect('/dashboard/')
    if not (request.user.is_staff or request.user.is_superuser):
        messages.error(request, 'Unauthorized: Admin access required.')
        return redirect('admin_login')
    emp = get_object_or_404(EmployeeProfile.objects.select_related('user'), id=employee_id)
    recipient = (request.POST.get('to_email') or emp.user.email or '').strip()
    subject = (request.POST.get('subject') or 'Reminder: Please Update Your TalentRMG Profile').strip()
    body = (request.POST.get('message') or '').strip()
    if not recipient or not body:
        messages.error(request, 'Recipient email and message are required.')
        return redirect('/dashboard/')
    gmail_user = os.getenv('GMAIL_USER') or getattr(settings, 'EMAIL_HOST_USER', '')
    try:
        send_mail(subject, body, gmail_user or 'noreply@talentrmg.local', [recipient], fail_silently=False)
        messages.success(request, f'Reminder email sent to {recipient} successfully.')
    except Exception as exc:  # noqa: BLE001
        messages.error(request, f'Could not send email via server SMTP ({exc}). Use "Open in Gmail" to send directly.')
    return redirect('/dashboard/')
