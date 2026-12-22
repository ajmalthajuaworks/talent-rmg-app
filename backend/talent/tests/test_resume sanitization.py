import io
from datetime import timedelta

import pypdf
from django.contrib.auth.models import User
from django.test import TestCase
from django.utils import timezone

from talent.models import (
    Certification,
    CompetencyRating,
    EmployeeProfile,
    ProjectExperience,
    Skill,
)
from talent.serializers import EmployeeProfileSerializer


class Week4BackendServicesTests(TestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='w4dev', password='DevPassword123!', first_name='Asha', last_name='Rao', email='asha@co.com'
        )
        self.profile = EmployeeProfile.objects.create(
            user=self.user,
            employee_id='EMP-W4-01',
            designation='Senior Backend Engineer',
            department='Core Engineering',
            location='Bengaluru',
            summary='Distributed systems specialist.',
            years_of_experience='6',
            linkedin_url='https://linkedin.com/in/asha-rao',
            admin_feedback='Internal admin note only',
            needs_project_update=False,
        )
        self.tech_skills = [
            Skill.objects.create(name=f'TechSkill{i}', skill_code=f'TEC-W4-{i}', dimension='TECHNICAL')
            for i in range(10)
        ]
        self.domain_skill = Skill.objects.create(name='Healthcare', skill_code='DOM-W4-1', dimension='DOMAIN')
        self.func_skill = Skill.objects.create(name='Tech Lead', skill_code='FUN-W4-1', dimension='FUNCTIONAL')

        self.projects = []
        for i in range(4):
            p = ProjectExperience.objects.create(
                employee=self.profile,
                project_name=f'Project {i}',
                customer_or_employer=f'Client {i}',
                industry='Healthcare',
                start_date=f'202{i}-01-01',
                business_problem='Scaling pipeline',
                technology_stack='Python, Django',
                individual_responsibilities='Lead API architecture',
                measurable_achievements='Reduced latency by 40%',
            )
            self.projects.append(p)

        for i, sk in enumerate(self.tech_skills):
            comp = CompetencyRating.objects.create(
                employee=self.profile,
                skill=sk,
                self_assessed_rating='ADVANCED',
                approved_rating='ADVANCED' if i < 8 else None,
                validation_status='REJECTED' if i == 9 else 'APPROVED',
                manager_feedback='Internal manager feedback',
            )
            if i < 5:
                comp.project_evidence.add(self.projects[0])

        CompetencyRating.objects.create(
            employee=self.profile, skill=self.domain_skill, self_assessed_rating='INTERMEDIATE', validation_status='APPROVED'
        )
        CompetencyRating.objects.create(
            employee=self.profile, skill=self.func_skill, self_assessed_rating='ADVANCED', validation_status='PENDING'
        )

        for i in range(4):
            Certification.objects.create(
                employee=self.profile,
                name=f'Cert {i}',
                issuing_organization='AWS',
                issue_date=f'202{i}-05-01',
                does_not_expire=True,
                credential_id=f'CID-{i}',
            )

    def test_customer_resume_excludes_internal_fields_and_rejected(self):
        self.client.force_login(self.user)
        res = self.client.get(f'/api/talent/employees/{self.profile.id}/customer-resume/')
        self.assertEqual(res.status_code, 200)
        payload = res.json()
        raw_text = str(payload)
        for forbidden in (
            'skill_code', 'self_assessed_rating', 'approved_rating', 'validation_status',
            'manager_feedback', 'admin_feedback', 'needs_project_update', 'reminder_status',
            'TEC-W4-', 'Internal manager feedback', 'Internal admin note only',
        ):
            self.assertNotIn(forbidden, raw_text)

        self.assertEqual(payload['candidate']['full_name'], 'Asha Rao')
        self.assertNotIn('TechSkill9', payload['skills']['technical'])
        self.assertEqual(len(payload['skills']['technical']), 9)
        self.assertEqual(len(payload['projects']), 4)
        self.assertEqual(len(payload['certifications']), 4)

        summary = payload['one_page_summary']
        self.assertEqual(len(summary['skills']['technical']), 8)
        self.assertEqual(len(summary['projects']), 3)
        self.assertEqual(len(summary['certifications']), 3)

    def test_profile_health_and_freshness_thresholds(self):
        self.client.force_login(self.user)
        res = self.client.get('/api/talent/profile/health/')
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertEqual(data['freshness_status'], 'FRESH')
        self.assertEqual(data['completeness_score'], 100)
        self.assertEqual(data['freshness_score'], 100)
        self.assertEqual(data['validation_stats']['rejected'], 1)
        self.assertIn(data['health_grade'], ('GOOD', 'EXCELLENT'))

        EmployeeProfile.objects.filter(id=self.profile.id).update(
            last_substantive_update=timezone.now() - timedelta(days=95)
        )
        res_overdue = self.client.get(f'/api/talent/employees/{self.profile.id}/health/')
        self.assertEqual(res_overdue.status_code, 200)
        overdue = res_overdue.json()
        self.assertEqual(overdue['freshness_status'], 'OVERDUE')
        self.assertEqual(overdue['freshness_score'], 15)
        self.assertEqual(overdue['days_until_due'], 0)
        self.assertTrue(bool(overdue['reminder_message']))

    def test_serializer_exposes_freshness_and_actions_touch_timestamp(self):
        stale_dt = timezone.now() - timedelta(days=80)
        EmployeeProfile.objects.filter(id=self.profile.id).update(last_substantive_update=stale_dt)
        self.profile.refresh_from_db()
        ser_data = EmployeeProfileSerializer(self.profile).data
        self.assertEqual(ser_data['freshness_status'], 'WARNING')
        self.assertEqual(ser_data['days_until_due'], 10)

        self.client.force_login(self.user)
        res = self.client.post('/api/talent/projects/add/', {
            'employee': self.profile.id,
            'project_name': 'Freshness Bump Project',
            'customer_or_employer': 'Acme',
            'industry': 'FinTech',
            'start_date': '2025-01-01',
        })
        self.assertIn(res.status_code, (200, 302, 201))
        self.profile.refresh_from_db()
        self.assertLess((timezone.now() - self.profile.last_substantive_update).days, 1)

    def test_export_resume_pdf_detailed_onepage_and_missing(self):
        self.client.force_login(self.user)
        res = self.client.get(f'/api/talent/employees/{self.profile.id}/export-pdf/?mode=detailed')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res['Content-Type'], 'application/pdf')
        self.assertIn('asha_rao_resume.pdf', res['Content-Disposition'])
        self.assertTrue(res.content.startswith(b'%PDF-'))

        pdf_reader = pypdf.PdfReader(io.BytesIO(res.content))
        pdf_text = '\n'.join(page.extract_text() or '' for page in pdf_reader.pages)
        self.assertIn('Asha Rao', pdf_text)
        self.assertIn('TechSkill0', pdf_text)
        for forbidden in ('TEC-W4-', 'Internal manager feedback', 'Internal admin note only'):
            self.assertNotIn(forbidden, pdf_text)

        res_one = self.client.get('/api/talent/resume/export-pdf/?mode=onepage')
        self.assertEqual(res_one.status_code, 200)
        self.assertEqual(res_one['Content-Type'], 'application/pdf')
        self.assertIn('asha_rao_onepage_resume.pdf', res_one['Content-Disposition'])
        self.assertTrue(res_one.content.startswith(b'%PDF-'))

        res_404 = self.client.get('/api/talent/employees/999999/export-pdf/')
        self.assertEqual(res_404.status_code, 404)
