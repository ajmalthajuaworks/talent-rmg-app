import io
import json
from datetime import date
from types import SimpleNamespace
from unittest.mock import patch

import pypdf
from django.contrib.auth.models import User
from django.test import TestCase, override_settings

from talent.customer_resume_views import build_customer_resume_payload
from talent.jd_gap_views import merge_intervals_years, skill_experience_years
from talent.models import Certification, CompetencyRating, EmployeeProfile, ProjectExperience, Skill
from talent.taxonomy_skill_data import ensure_skills_seeded


class JdGapAnalysisTests(TestCase):
    def setUp(self):
        ensure_skills_seeded()
        self.user = User.objects.create_user(
            username='jddev', password='DevPassword123!', first_name='Meera', last_name='Nair', email='meera@co.com'
        )
        self.profile = EmployeeProfile.objects.create(
            user=self.user, employee_id='EMP-JD-01', designation='Backend Engineer',
            department='Cloud', years_of_experience='2', admin_feedback='Internal admin note',
        )
        self.py = Skill.objects.filter(name='Python').first()
        self.dk = Skill.objects.filter(name='Docker').first()
        self.aws = Skill.objects.filter(name='Kubernetes').first()
        self.p1 = ProjectExperience.objects.create(
            employee=self.profile, project_name='Legacy Portal', customer_or_employer='OldCo',
            industry='Retail', start_date=date(2023, 1, 1), end_date=date(2024, 1, 1),
            technology_stack='Docker', individual_responsibilities='Maintained containers',
        )
        self.p2 = ProjectExperience.objects.create(
            employee=self.profile, project_name='Cloud Billing API', customer_or_employer='FinBank',
            industry='FinTech', start_date=date(2023, 7, 1), end_date=date(2024, 7, 1),
            technology_stack='Python, AWS Cloud', individual_responsibilities='Built Python AWS microservices',
        )
        CompetencyRating.objects.create(
            employee=self.profile, skill=self.py, self_assessed_rating='ADVANCED',
            approved_rating='ADVANCED', validation_status='APPROVED', manager_feedback='Internal manager feedback',
        )
        CompetencyRating.objects.create(
            employee=self.profile, skill=self.dk, self_assessed_rating='INTERMEDIATE', validation_status='APPROVED'
        )
        CompetencyRating.objects.create(
            employee=self.profile, skill=self.aws, self_assessed_rating='BEGINNER', validation_status='REJECTED'
        )
        Certification.objects.create(
            employee=self.profile, name='AWS Associate', issuing_organization='Amazon Web Services',
            issue_date='2024-03-01', does_not_expire=True,
        )

    def test_non_overlapping_interval_merge_and_skill_years(self):
        projects = [self.p1, self.p2]  # 2023-01..2024-01 overlaps 2023-07..2024-07 -> merged 1.5 yrs (not 2.0)
        self.assertEqual(merge_intervals_years(projects), 1.5)
        self.assertEqual(skill_experience_years('Python', projects), 1.0)
        self.assertEqual(skill_experience_years('Docker', projects), 1.0)

    @override_settings(GEMINI_API_KEY='')
    def test_experience_gap_and_priority_skills_fallback(self):
        res = self.client.post(
            f'/api/talent/employees/{self.profile.id}/jd-gap/',
            data=json.dumps({
                'job_description': 'Need Senior Engineer with 5+ years experience in Python, Docker, Kubernetes.',
                'priority_skills': ['Python', 'Kubernetes'],
            }),
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()
        self.assertFalse(data['used_ai'])
        self.assertTrue(0 <= data['jd_match_percentage'] <= 100)
        exp = data['experience_analysis']
        self.assertEqual(exp['candidate_total_years'], 2.0)
        self.assertEqual(exp['required_years'], 5.0)
        self.assertEqual(exp['experience_gap_years'], 3.0)
        self.assertEqual(exp['status'], 'GAP')

        statuses = {g['name']: g['status'] for g in data['skill_gaps']}
        self.assertEqual(statuses['Kubernetes'], 'MISSING')
        self.assertEqual(data['tailored_project_order'][0]['project_name'], 'Cloud Billing API')
        self.assertIn('eligibility', data)
        self.assertIn(data['eligibility']['status'], ('PARTIALLY_ELIGIBLE', 'NOT_ELIGIBLE'))
        self.assertTrue(len(data['improvement_suggestions']) >= 1)

    @override_settings(GEMINI_API_KEY='')
    def test_eligibility_levels_and_improvement_suggestions(self):
        self.profile.years_of_experience = '6'
        self.profile.save()
        self.p2.start_date = date(2021, 1, 1)
        self.p2.end_date = date(2026, 1, 1)
        self.p2.save()
        res_ok = self.client.post(
            '/api/talent/resume/jd-gap/',
            data=json.dumps({
                'employee': self.profile.id,
                'job_description': 'Need 4+ years Python engineer.',
                'priority_skills': ['Python'],
            }),
            content_type='application/json',
        )
        self.assertEqual(res_ok.status_code, 200)
        ok_data = res_ok.json()
        self.assertEqual(ok_data['eligibility']['status'], 'ELIGIBLE')
        self.assertTrue(ok_data['improvement_suggestions'])

        res_low = self.client.post(
            '/api/talent/resume/jd-gap/',
            data=json.dumps({
                'employee': self.profile.id,
                'job_description': 'Need 10+ years Rust & Kubernetes Principal Architect.',
                'priority_skills': ['Rust', 'Kubernetes'],
                'required_years': 10,
            }),
            content_type='application/json',
        )
        self.assertEqual(res_low.status_code, 200)
        low_data = res_low.json()
        self.assertEqual(low_data['eligibility']['status'], 'NOT_ELIGIBLE')
        self.assertTrue(any('Kubernetes' in s or 'Rust' in s for s in low_data['improvement_suggestions']))

    @override_settings(GEMINI_API_KEY='test-key')
    def test_mocked_gemini_jd_extraction(self):
        mock_out = {
            'required_years': '4+',
            'priority_skills': ['Python', {'name': 'AWS Cloud', 'dimension': 'TECHNICAL', 'required_level': 'ADVANCED'}],
            'secondary_skills': ['Docker', 'Redis'],
        }
        fake_res = SimpleNamespace(text=f"```json\n{json.dumps(mock_out)}\n```")
        with patch('talent.jd_gap_views.genai.GenerativeModel') as mock_cls:
            mock_cls.return_value.generate_content.return_value = fake_res
            res = self.client.post(
                '/api/talent/resume/jd-gap/',
                data=json.dumps({'employee': self.profile.id, 'job_description': 'Python Cloud Backend'}),
                content_type='application/json',
            )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertTrue(body['used_ai'])
        self.assertIn('Python', body['priority_skills_list'])
        self.assertEqual(body['experience_analysis']['required_years'], 4.0)

    def test_priority_ordering_customer_resume_and_pdf_sys08(self):
        self.p1.start_date = date(2024, 8, 1)
        self.p1.end_date = None
        self.p1.save()
        payload = build_customer_resume_payload(self.profile, priority_skills=['Python'])
        self.assertEqual(payload['skills']['technical'][0], 'Python')
        self.assertEqual(payload['projects'][0]['project_name'], 'Cloud Billing API')

        res = self.client.get(f'/api/talent/employees/{self.profile.id}/export-pdf/?priority_skills=Python')
        self.assertEqual(res.status_code, 200)
        pdf_text = '\n'.join(p.extract_text() or '' for p in pypdf.PdfReader(io.BytesIO(res.content)).pages)
        self.assertIn('Cloud Billing API', pdf_text)
        self.assertIn('Python', pdf_text)
        for forbidden in ('TEC-', 'Kubernetes', 'ADVANCED', 'Internal manager feedback', 'Internal admin note'):
            self.assertNotIn(forbidden, pdf_text)

    def test_validation_405_400_404(self):
        self.assertEqual(self.client.get('/api/talent/resume/jd-gap/').status_code, 405)
        res_400 = self.client.post('/api/talent/resume/jd-gap/', data=json.dumps({'employee': self.profile.id}), content_type='application/json')
        self.assertEqual(res_400.status_code, 400)
        res_404 = self.client.post('/api/talent/employees/999999/jd-gap/', data=json.dumps({'job_description': 'Python'}), content_type='application/json')
        self.assertEqual(res_404.status_code, 404)
