# auth_views.py — Authentication & Registration Controllers
from django.contrib import messages
from django.contrib.auth import authenticate, login, logout
from django.contrib.auth.models import User
from django.core import signing
from django.http import JsonResponse
from django.shortcuts import redirect, render
from django.views.decorators.csrf import csrf_exempt
from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from .models import EmployeeProfile
from .serializers import EmployeeProfileSerializer

EMP_COOKIE_NAME = 'talent_employee_session'
EMP_COOKIE_SALT = 'talent.employee.session.v1'


def _set_employee_cookie(response, user):
    token = signing.dumps({'uid': user.id}, salt=EMP_COOKIE_SALT)
    response.set_cookie(
        EMP_COOKIE_NAME,
        token,
        max_age=86400,
        httponly=True,
        samesite='Lax',
    )
    return response


def _get_employee_from_cookie(request):
    raw = request.COOKIES.get(EMP_COOKIE_NAME)
    if not raw:
        return None
    try:
        payload = signing.loads(raw, salt=EMP_COOKIE_SALT, max_age=86400)
        uid = payload.get('uid')
        if not uid:
            return None
        user = User.objects.filter(id=uid, is_staff=False, is_superuser=False).first()
        return user
    except (signing.BadSignature, signing.SignatureExpired, ValueError, TypeError):
        return None


def is_api_request(request):
    accept = request.headers.get('Accept', '')
    content_type = request.headers.get('Content-Type', '')
    return 'application/json' in accept or 'application/json' in content_type or request.path.startswith('/api/')

@csrf_exempt
def login_page(request):
    """Handles both HTML browser login and JSON API login. Enforces manual sign-in."""
    error = None
    username_val = ''

    if request.method == 'POST':
        if request.content_type == 'application/json':
            import json
            try:
                data = json.loads(request.body)
            except (json.JSONDecodeError, TypeError, ValueError):
                data = {}
        else:
            data = request.POST

        username = data.get('username', '').strip()
        password = data.get('password', '')
        username_val = username
        next_url = data.get('next') or request.GET.get('next') or '/dashboard/'

        if not username or not password:
            error = 'Please enter both username and password.'
            err_status = 400
        else:
            user = authenticate(request, username=username, password=password)
            if user is not None:
                if is_api_request(request):
                    if user.is_staff or user.is_superuser:
                        return JsonResponse({'error': 'Admin accounts must sign in through the Admin Portal.'}, status=403)
                    try:
                        profile = EmployeeProfile.objects.get(user=user)
                        profile_data = EmployeeProfileSerializer(profile).data
                    except EmployeeProfile.DoesNotExist:
                        profile_data = None
                    resp = JsonResponse({
                        'message': 'Login successful.',
                        'user_id': user.id,
                        'username': user.username,
                        'profile': profile_data
                    })
                    return _set_employee_cookie(resp, user)
                login(request, user)
                return redirect(next_url)
            else:
                error = 'Invalid username or password. Please try again.'
                err_status = 401

        if is_api_request(request):
            return JsonResponse({'error': error}, status=err_status)

    return render(request, 'talent/login.html', {
        'error': error,
        'username': username_val,
        'next': request.GET.get('next', '')
    })

@csrf_exempt
def signup_page(request):
    """Handles both HTML browser signup and JSON API signup."""
    if request.user.is_authenticated and request.method == 'GET':
        return redirect('/dashboard/')

    error = None
    form_data = {}

    if request.method == 'POST':
        if request.content_type == 'application/json':
            import json
            try:
                data = json.loads(request.body)
            except (json.JSONDecodeError, TypeError, ValueError):
                data = {}
        else:
            data = request.POST

        form_data = {
            'username': data.get('username', '').strip(),
            'email': data.get('email', '').strip(),
            'first_name': data.get('first_name', '').strip(),
            'last_name': data.get('last_name', '').strip(),
            'employee_id': data.get('employee_id', '').strip(),
            'designation': data.get('designation', '').strip(),
            'department': data.get('department', '').strip(),
        }
        password = data.get('password', '')
        confirm_password = data.get('confirm_password', '')

        if not form_data['username']:
            error = 'Username is required.'
        elif User.objects.filter(username=form_data['username']).exists():
            error = f"Username '{form_data['username']}' already exists."
        elif not password or len(password) < 6:
            error = 'Password must be at least 6 characters long.'
        elif password != confirm_password:
            error = 'Passwords do not match.'
        elif not form_data['employee_id'] or not form_data['designation'] or not form_data['department']:
            error = 'Employee ID, Designation, and Department are mandatory.'
        elif EmployeeProfile.objects.filter(employee_id=form_data['employee_id']).exists():
            error = f"Employee ID '{form_data['employee_id']}' is already in use."
        else:
            user = User.objects.create_user(
                username=form_data['username'],
                email=form_data['email'],
                password=password,
                first_name=form_data['first_name'],
                last_name=form_data['last_name']
            )
            profile = EmployeeProfile.objects.create(
                user=user,
                employee_id=form_data['employee_id'],
                designation=form_data['designation'],
                department=form_data['department']
            )
            if is_api_request(request):
                resp = JsonResponse({
                    'message': 'Account created successfully.',
                    'user_id': user.id,
                    'username': user.username,
                    'profile': EmployeeProfileSerializer(profile).data
                }, status=201)
                return _set_employee_cookie(resp, user)
            login(request, user)
            messages.success(request, f"Welcome to TalentRMG, {user.first_name or user.username}!")
            return redirect('/dashboard/')

        if is_api_request(request):
            return JsonResponse({'error': error}, status=400)

    return render(request, 'talent/signup.html', {'error': error, 'form_data': form_data})

@csrf_exempt
def logout_view(request):
    """Logs the user out without disconnecting the Admin session when called from the Employee API."""
    if is_api_request(request):
        resp = JsonResponse({'message': 'Logged out successfully.'})
        resp.delete_cookie(EMP_COOKIE_NAME)
        return resp
    logout(request)
    messages.success(request, 'You have been signed out.')
    return redirect('login')

@api_view(['GET'])
@permission_classes([AllowAny])
def me_view(request):
    """Returns the profile of the logged-in employee using the isolated employee cookie (never Admin's sessionid)."""
    emp_user = _get_employee_from_cookie(request)
    if not emp_user and request.user.is_authenticated and not (request.user.is_staff or request.user.is_superuser):
        emp_user = request.user
    if not emp_user:
        return Response({'detail': 'Authentication credentials were not provided.'}, status=status.HTTP_401_UNAUTHORIZED)
    try:
        profile = EmployeeProfile.objects.get(user=emp_user)
        return Response(EmployeeProfileSerializer(profile).data)
    except EmployeeProfile.DoesNotExist:
        return Response({'detail': 'Employee profile not found.'}, status=status.HTTP_404_NOT_FOUND)
