from django.contrib.auth.models import User
from rest_framework import serializers

from .models import (
    Certification,
    CompetencyRating,
    EmployeeProfile,
    ProjectExperience,
    Skill,
)
from .profile_health_views import get_freshness_metrics


class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ('id', 'username', 'first_name', 'last_name', 'email')


class EmployeeProfileSerializer(serializers.ModelSerializer):
    user = UserSerializer(read_only=True)
    username = serializers.CharField(source='user.username', read_only=True)
    days_since_update = serializers.SerializerMethodField(read_only=True)
    days_until_due = serializers.SerializerMethodField(read_only=True)
    freshness_status = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = EmployeeProfile
        fields = '__all__'

    def get_days_since_update(self, obj):
        return get_freshness_metrics(obj)['days_since_update']

    def get_days_until_due(self, obj):
        return get_freshness_metrics(obj)['days_until_due']

    def get_freshness_status(self, obj):
        return get_freshness_metrics(obj)['freshness_status']


class SkillSerializer(serializers.ModelSerializer):
    class Meta:
        model = Skill
        fields = '__all__'


class ProjectExperienceSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProjectExperience
        fields = '__all__'
        extra_kwargs = {
            'employee': {'required': False},
            'end_date': {'allow_null': True, 'required': False},
            'individual_responsibilities': {'allow_blank': True, 'required': False},
            'technology_stack': {'allow_blank': True, 'required': False},
            'business_problem': {'allow_blank': True, 'allow_null': True, 'required': False},
            'measurable_achievements': {'allow_blank': True, 'allow_null': True, 'required': False},
        }

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, 'copy') else dict(data)
        if data.get('end_date') == '':
            data['end_date'] = None
        if not data.get('start_date'):
            data.pop('start_date', None)
        return super().to_internal_value(data)


class CompetencyRatingSerializer(serializers.ModelSerializer):
    skill = SkillSerializer(read_only=True)
    skill_id = serializers.PrimaryKeyRelatedField(
        queryset=Skill.objects.all(), source='skill', write_only=True, required=False
    )
    skill_name = serializers.CharField(source='skill.name', read_only=True)
    skill_code = serializers.CharField(source='skill.skill_code', read_only=True)
    dimension = serializers.CharField(source='skill.dimension', read_only=True)
    project_evidence = ProjectExperienceSerializer(many=True, read_only=True)
    employee_name = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = CompetencyRating
        fields = '__all__'

    def get_employee_name(self, obj):
        if obj.employee and obj.employee.user:
            full = obj.employee.user.get_full_name()
            return full if full.strip() else obj.employee.user.username
        return 'Unknown'


class CertificationSerializer(serializers.ModelSerializer):
    employee_name = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Certification
        fields = '__all__'

    def get_employee_name(self, obj):
        if obj.employee and obj.employee.user:
            full = obj.employee.user.get_full_name()
            return full if full.strip() else obj.employee.user.username
        return 'Unknown'
