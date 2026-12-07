# views.py — Re-exports modular controllers to maintain clean line-count and backwards compatibility
from .admin_auth_views import admin_login_page, admin_logout_view
from .auth_views import login_page, logout_view, me_view, signup_page
from .cert_parser import cert_parse_view
from .feedback_views import (
    employee_complete_reminder,
    send_employee_feedback,
    toggle_profile_completeness,
    withdraw_employee_reminder,
)
from .portal_views import (
    competency_validate,
    dashboard_view,
    profile_update,
    project_add,
    project_delete,
    project_validate,
    skill_add,
    skill_delete,
)
from .resume_parser import resume_parse_view
from .viewsets import (
    CertificationViewSet,
    CompetencyRatingViewSet,
    EmployeeProfileViewSet,
    ProjectExperienceViewSet,
    SkillViewSet,
)

__all__ = [
    'CertificationViewSet',
    'CompetencyRatingViewSet',
    'EmployeeProfileViewSet',
    'ProjectExperienceViewSet',
    'SkillViewSet',
    'admin_login_page',
    'admin_logout_view',
    'cert_parse_view',
    'competency_validate',
    'dashboard_view',
    'employee_complete_reminder',
    'login_page',
    'logout_view',
    'me_view',
    'profile_update',
    'project_add',
    'project_delete',
    'project_validate',
    'resume_parse_view',
    'send_employee_feedback',
    'signup_page',
    'skill_add',
    'skill_delete',
    'toggle_profile_completeness',
    'withdraw_employee_reminder'
]
