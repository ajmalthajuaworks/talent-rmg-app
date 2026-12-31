# views.py — Re-exports modular controllers to maintain clean line-count and backwards compatibility
from .admin_auth_views import admin_login_page, admin_logout_view
from .ai_resume_assistant import ai_resume_assist_view
from .auth_views import login_page, logout_view, me_view, signup_page
from .cert_parser import cert_parse_view
from .customer_resume_views import customer_resume_view
from .customer_tailor_views import tailor_customer_resume_view
from .feedback_views import (
    employee_complete_reminder,
    send_employee_feedback,
    toggle_profile_completeness,
    withdraw_employee_reminder,
)
from .jd_gap_views import jd_gap_analysis_view
from .portal_views import (
    admin_assign_position,
    admin_cert_verify,
    admin_demand_delete,
    admin_demand_save,
    admin_employee_full_profile,
    admin_send_email,
    admin_position_delete,
    admin_position_save,
    admin_skill_save,
    competency_validate,
    dashboard_view,
    open_demands_list_api,
    positions_list_api,
    profile_update,
    profile_resume_view,
    project_add,
    project_delete,
    project_validate,
    skill_add,
    skill_delete,
)
from .profile_health_views import profile_health_view
from .resume_export_views import export_resume_pdf_view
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
    'admin_assign_position',
    'admin_cert_verify',
    'admin_demand_delete',
    'admin_demand_save',
    'admin_employee_full_profile',
    'admin_send_email',
    'admin_login_page',
    'admin_logout_view',
    'admin_position_delete',
    'admin_position_save',
    'admin_skill_save',
    'ai_resume_assist_view',
    'cert_parse_view',
    'competency_validate',
    'customer_resume_view',
    'dashboard_view',
    'employee_complete_reminder',
    'export_resume_pdf_view',
    'jd_gap_analysis_view',
    'login_page',
    'logout_view',
    'me_view',
    'open_demands_list_api',
    'positions_list_api',
    'profile_health_view',
    'profile_resume_view',
    'profile_update',
    'project_add',
    'project_delete',
    'project_validate',
    'resume_parse_view',
    'send_employee_feedback',
    'signup_page',
    'skill_add',
    'skill_delete',
    'tailor_customer_resume_view',
    'toggle_profile_completeness',
    'withdraw_employee_reminder'
]
