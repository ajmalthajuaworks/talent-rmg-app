from django.conf import settings
from django.conf.urls.static import static
from django.contrib import admin
from django.shortcuts import redirect
from django.urls import include, path

from talent import views as talent_views

urlpatterns = [
    path('admin/', admin.site.urls),
    path('', lambda request: redirect('admin_login')),
    path('dashboard/', talent_views.dashboard_view, name='dashboard'),
    path('admin-login/', talent_views.admin_login_page, name='admin_login'),
    path('admin-logout/', talent_views.admin_logout_view, name='admin_logout'),
    path('profile/update/', talent_views.profile_update, name='profile_update'),
    path('resume/parse/', talent_views.resume_parse_view, name='resume_parse_root'),
    path('resume/ai-assist/', talent_views.ai_resume_assist_view, name='ai_resume_assist'),
    path('employees/<int:employee_id>/feedback/', talent_views.send_employee_feedback, name='send_employee_feedback_root'),
    path('employees/<int:employee_id>/toggle-complete/', talent_views.toggle_profile_completeness, name='toggle_profile_completeness_root'),
    path('employees/<int:employee_id>/withdraw-reminder/', talent_views.withdraw_employee_reminder, name='withdraw_employee_reminder_root'),
    path('employees/<int:employee_id>/complete-reminder/', talent_views.employee_complete_reminder, name='employee_complete_reminder_by_id_root'),
    path('profile/complete-reminder/', talent_views.employee_complete_reminder, name='employee_complete_reminder_root'),
    path('projects/add/', talent_views.project_add, name='project_add'),
    path('projects/<int:pk>/delete/', talent_views.project_delete, name='project_delete'),
    path('projects/<int:pk>/validate/', talent_views.project_validate, name='project_validate'),
    path('skills/add/', talent_views.skill_add, name='skill_add'),
    path('skills/<int:pk>/delete/', talent_views.skill_delete, name='skill_delete'),
    path('competencies/<int:pk>/validate/', talent_views.competency_validate, name='competency_validate'),
    path('certifications/parse/', talent_views.cert_parse_view, name='cert_parse_root'),
    path('resume/customer/', talent_views.customer_resume_view, name='customer_resume_root'),
    path('employees/<int:employee_id>/customer-resume/', talent_views.customer_resume_view, name='customer_resume_by_id_root'),
    path('profile/health/', talent_views.profile_health_view, name='profile_health_root'),
    path('employees/<int:employee_id>/health/', talent_views.profile_health_view, name='profile_health_by_id_root'),
    path('resume/export-pdf/', talent_views.export_resume_pdf_view, name='export_resume_pdf_root'),
    path('employees/<int:employee_id>/export-pdf/', talent_views.export_resume_pdf_view, name='export_resume_pdf_by_id_root'),
    path('resume/jd-gap/', talent_views.jd_gap_analysis_view, name='jd_gap_analysis_root'),
    path('employees/<int:employee_id>/jd-gap/', talent_views.jd_gap_analysis_view, name='jd_gap_analysis_by_id_root'),
    path('resume/tailor/', talent_views.tailor_customer_resume_view, name='tailor_customer_resume_root'),
    path('employees/<int:employee_id>/tailor/', talent_views.tailor_customer_resume_view, name='tailor_customer_resume_by_id_root'),
    path('login/', talent_views.login_page, name='login'),
    path('signup/', talent_views.signup_page, name='signup'),
    path('logout/', talent_views.logout_view, name='logout'),
    path('api/talent/', include('talent.urls')),
    path('api/rmg/', include('rmg.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
