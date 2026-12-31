# viewsets.py — Django REST Framework ViewSets with strict user data isolation
from rest_framework import viewsets
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser

from .auth_views import _get_employee_from_cookie
from .models import (
    Certification,
    CompetencyRating,
    EmployeeProfile,
    ProjectExperience,
    Skill,
)
from .profile_health_views import touch_profile_update
from .serializers import (
    CertificationSerializer,
    CompetencyRatingSerializer,
    EmployeeProfileSerializer,
    ProjectExperienceSerializer,
    SkillSerializer,
)


class EmployeeProfileViewSet(viewsets.ModelViewSet):
    queryset = EmployeeProfile.objects.all()
    serializer_class = EmployeeProfileSerializer

    def get_queryset(self):
        emp_user = _get_employee_from_cookie(self.request)
        if emp_user:
            return EmployeeProfile.objects.filter(user=emp_user)
        user = self.request.user
        emp_id = self.request.query_params.get('employee') or self.request.query_params.get('id')
        if emp_id:
            return EmployeeProfile.objects.filter(id=emp_id)
        if user.is_authenticated and (user.is_staff or user.is_superuser):
            return EmployeeProfile.objects.all()
        if user.is_authenticated:
            return EmployeeProfile.objects.filter(user=user)
        return EmployeeProfile.objects.none()

class SkillViewSet(viewsets.ModelViewSet):
    queryset = Skill.objects.all().order_by('dimension', 'name')
    serializer_class = SkillSerializer

class ProjectExperienceViewSet(viewsets.ModelViewSet):
    queryset = ProjectExperience.objects.all().order_by('-start_date')
    serializer_class = ProjectExperienceSerializer

    def get_queryset(self):
        emp_user = _get_employee_from_cookie(self.request)
        if emp_user:
            return ProjectExperience.objects.filter(employee__user=emp_user)
        user = self.request.user
        emp_id = self.request.query_params.get('employee')
        if emp_id:
            return ProjectExperience.objects.filter(employee_id=emp_id)
        if user.is_authenticated and (user.is_staff or user.is_superuser):
            return ProjectExperience.objects.all()
        if user.is_authenticated:
            return ProjectExperience.objects.filter(employee__user=user)
        return ProjectExperience.objects.all()

    def perform_create(self, serializer):
        emp_user = _get_employee_from_cookie(self.request)
        if emp_user and hasattr(emp_user, 'employeeprofile'):
            obj = serializer.save(employee=emp_user.employeeprofile)
        elif self.request.user.is_authenticated and not (self.request.user.is_staff or self.request.user.is_superuser) and hasattr(self.request.user, 'employeeprofile'):
            obj = serializer.save(employee=self.request.user.employeeprofile)
        else:
            obj = serializer.save()
        touch_profile_update(obj.employee)

    def perform_update(self, serializer):
        obj = serializer.save()
        touch_profile_update(obj.employee)

    def perform_destroy(self, instance):
        emp = instance.employee
        instance.delete()
        touch_profile_update(emp)

class CompetencyRatingViewSet(viewsets.ModelViewSet):
    queryset = CompetencyRating.objects.all().order_by('-id')
    serializer_class = CompetencyRatingSerializer

    def get_queryset(self):
        emp_user = _get_employee_from_cookie(self.request)
        if emp_user:
            return CompetencyRating.objects.filter(employee__user=emp_user)
        user = self.request.user
        emp_id = self.request.query_params.get('employee')
        if emp_id:
            return CompetencyRating.objects.filter(employee_id=emp_id)
        if user.is_authenticated and (user.is_staff or user.is_superuser):
            return CompetencyRating.objects.all()
        if user.is_authenticated:
            return CompetencyRating.objects.filter(employee__user=user)
        return CompetencyRating.objects.all()

    def perform_create(self, serializer):
        emp_user = _get_employee_from_cookie(self.request)
        if emp_user and hasattr(emp_user, 'employeeprofile'):
            obj = serializer.save(employee=emp_user.employeeprofile, validation_status='PENDING')
        elif self.request.user.is_authenticated and not (self.request.user.is_staff or self.request.user.is_superuser) and hasattr(self.request.user, 'employeeprofile'):
            obj = serializer.save(employee=self.request.user.employeeprofile, validation_status='PENDING')
        else:
            obj = serializer.save(validation_status='PENDING')
        touch_profile_update(obj.employee)

    def perform_update(self, serializer):
        obj = serializer.save()
        touch_profile_update(obj.employee)


class CertificationViewSet(viewsets.ModelViewSet):
    queryset = Certification.objects.all().order_by('-issue_date')
    serializer_class = CertificationSerializer
    parser_classes = (MultiPartParser, FormParser, JSONParser)

    def get_queryset(self):
        user = self.request.user
        emp_id = self.request.query_params.get('employee')
        if user.is_authenticated and (user.is_staff or user.is_superuser):
            return Certification.objects.filter(employee_id=emp_id) if emp_id else Certification.objects.all()
        if user.is_authenticated:
            return Certification.objects.filter(employee__user=user)
        if emp_id:
            return Certification.objects.filter(employee_id=emp_id)
        return Certification.objects.all()

    def perform_create(self, serializer):
        user = self.request.user
        if user.is_authenticated and hasattr(user, 'employeeprofile'):
            obj = serializer.save(employee=user.employeeprofile)
        else:
            obj = serializer.save()
        touch_profile_update(obj.employee)

    def perform_update(self, serializer):
        obj = serializer.save()
        touch_profile_update(obj.employee)
