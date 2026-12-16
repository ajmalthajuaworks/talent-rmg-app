from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .resume_parser import resume_parse_view
from .views import (
    CertificationViewSet,
    CompetencyRatingViewSet,
    EmployeeProfileViewSet,
    ProjectExperienceViewSet,
    SkillViewSet,
    admin_login_page,
    admin_logout_view,
    ai_resume_assist_view,
    cert_parse_view,
    competency_validate,
    customer_resume_view,
    dashboard_view,
    employee_complete_reminder,
    export_resume_pdf_view,
    jd_gap_analysis_view,
    login_page,
    logout_view,
    me_view,
    profile_health_view,
    profile_update,
    project_add,
    project_delete,
    project_validate,
    send_employee_feedback,
    signup_page,
    skill_add,
    skill_delete,
    tailor_customer_resume_view,
    toggle_profile_completeness,
    withdraw_employee_reminder,
)

router = DefaultRouter()
router.register(r'employees', EmployeeProfileViewSet)
router.register(r'skills', SkillViewSet)
router.register(r'experiences', ProjectExperienceViewSet)
router.register(r'competencies', CompetencyRatingViewSet)
router.register(r'certifications', CertificationViewSet)

urlpatterns = [
    path('dashboard/', dashboard_view, name='dashboard'),
    path('admin-login/', admin_login_page, name='admin_login'),
    path('admin-logout/', admin_logout_view, name='admin_logout'),
    path('profile/update/', profile_update, name='profile_update'),
    path('profile/complete-reminder/', employee_complete_reminder, name='employee_complete_reminder'),
    path('resume/parse/', resume_parse_view, name='resume_parse'),
    path('resume/ai-assist/', ai_resume_assist_view, name='ai_resume_assist'),
    path('employees/<int:employee_id>/feedback/', send_employee_feedback, name='send_employee_feedback'),
    path('employees/<int:employee_id>/toggle-complete/', toggle_profile_completeness, name='toggle_profile_completeness'),
    path('employees/<int:employee_id>/complete-reminder/', employee_complete_reminder, name='employee_complete_reminder_by_id'),
    path('employees/<int:employee_id>/withdraw-reminder/', withdraw_employee_reminder, name='withdraw_employee_reminder'),
    path('projects/add/', project_add, name='project_add'),
    path('projects/<int:pk>/delete/', project_delete, name='project_delete'),
    path('projects/<int:pk>/validate/', project_validate, name='project_validate'),
    path('skills/add/', skill_add, name='skill_add'),
    path('skills/<int:pk>/delete/', skill_delete, name='skill_delete'),
    path('competencies/<int:pk>/validate/', competency_validate, name='competency_validate'),
    path('login/', login_page, name='talent_login'),
    path('signup/', signup_page, name='talent_signup'),
    path('logout/', logout_view, name='talent_logout'),
    path('me/', me_view, name='talent_me'),
    path('certifications/parse/', cert_parse_view, name='cert_parse'),
    path('resume/customer/', customer_resume_view, name='customer_resume'),
    path('employees/<int:employee_id>/customer-resume/', customer_resume_view, name='customer_resume_by_id'),
    path('profile/health/', profile_health_view, name='profile_health'),
    path('employees/<int:employee_id>/health/', profile_health_view, name='profile_health_by_id'),
    path('resume/export-pdf/', export_resume_pdf_view, name='export_resume_pdf'),
    path('employees/<int:employee_id>/export-pdf/', export_resume_pdf_view, name='export_resume_pdf_by_id'),
    path('resume/jd-gap/', jd_gap_analysis_view, name='jd_gap_analysis'),
    path('employees/<int:employee_id>/jd-gap/', jd_gap_analysis_view, name='jd_gap_analysis_by_id'),
    path('resume/tailor/', tailor_customer_resume_view, name='tailor_customer_resume'),
    path('employees/<int:employee_id>/tailor/', tailor_customer_resume_view, name='tailor_customer_resume_by_id'),
    path('', include(router.urls)),
]
