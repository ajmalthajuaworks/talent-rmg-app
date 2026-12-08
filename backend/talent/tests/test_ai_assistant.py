import json
from types import SimpleNamespace
from unittest.mock import patch

from django.contrib.auth.models import User
from django.test import TestCase, override_settings

from talent.models import Certification, CompetencyRating, EmployeeProfile, ProjectExperience, Skill
from talent.taxonomy_skill_data import ensure_skills_seeded


class AiResumeAssistantTests(TestCase):
    def setUp(self):
        ensure_skills_seeded()
        self.user = User.objects.create_user(
            username='coachdev', password='DevPassword123!', first_name='Kiran', last_name='Nair', email='k@co.com'
        )
        self.profile = EmployeeProfile.objects.create(
            user=self.user,
            employee_id='EMP-AI-01',
            designation='Senior Backend Engineer',
            department='Cloud Platform',
            years_of_experience='7',
            summary='Builds reliable Python APIs.',
        )
        self.py_skill = Skill.objects.filter(name='Python').first()
        self.rej_skill = Skill.objects.filter(name='Docker').first()
        self.project = ProjectExperience.objects.create(
            employee=self.profile,
            project_name='Payments Ledger',
            customer_or_employer='FinCorp',
            industry='Financial Services',
            start_date='2024-01-01',
            business_problem='',
            individual_responsibilities='Built API services.',
            measurable_achievements='',
            technology_stack='Python, PostgreSQL',
        )
        CompetencyRating.objects.create(
            employee=self.profile, skill=self.py_skill, self_assessed_rating='ADVANCED', validation_status='APPROVED'
        )
        CompetencyRating.objects.create(
            employee=self.profile, skill=self.rej_skill, self_assessed_rating='BEGINNER', validation_status='REJECTED'
        )
        Certification.objects.create(
            employee=self.profile,
            name='AWS Certified Developer',
            issuing_organization='Amazon Web Services',
            issue_date='2025-02-01',
            does_not_expire=True,
        )

    @override_settings(GEMINI_API_KEY='')
    def test_polish_summary_fallback(self):
        self.client.force_login(self.user)
        res = self.client.post(
            '/api/talent/resume/ai-assist/',
            data=json.dumps({'action': 'polish_summary', 'target_role': 'Backend Lead'}),
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()['data']
        self.assertIn('Backend Lead', data['polished_summary'])
        self.assertIsNone(data['polished_project'])
        self.assertTrue(1 <= len(data['recommended_skills']) <= 5)
        self.assertNotIn('Python', [s['name'] for s in data['recommended_skills']])
        self.assertTrue(3 <= len(data['improvement_tips']) <= 4)

    @override_settings(GEMINI_API_KEY='')
    def test_polish_project_fallback(self):
        res = self.client.post(
            '/api/talent/resume/ai-assist/',
            data=json.dumps({
                'employee': self.profile.id,
                'action': 'polish_project',
                'target_role': 'Cloud & DevOps Architect',
                'project_id': self.project.id,
            }),
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 200)
        proj = res.json()['data']['polished_project']
        self.assertIsNotNone(proj)
        self.assertIn('FinCorp', proj['business_problem'])
        self.assertIn('Payments Ledger', proj['individual_responsibilities'])
        self.assertTrue(bool(proj['measurable_achievements']))

    @override_settings(GEMINI_API_KEY='test-gemini-key')
    def test_tailor_resume_mocked_gemini_and_failure_fallback(self):
        mock_payload = {
            'polished_summary': 'Principal Cloud Engineer architecting resilient financial systems.',
            'polished_project': {
                'business_problem': 'Eliminated payment settlement bottlenecks.',
                'individual_responsibilities': 'Designed async Python workers.',
                'measurable_achievements': 'Cut p99 latency by 45%.',
            },
            'recommended_skills': [
                {'name': 'Kubernetes', 'code': 'TEC-K8-001', 'dimension': 'TECHNICAL', 'reason': 'Core orchestration.'}
            ],
            'improvement_tips': ['Quantify SLA uptime.', 'Link Docker proof.', 'Highlight AWS cert.'],
        }
        fake_res = SimpleNamespace(text=f"```json\n{json.dumps(mock_payload)}\n```")
        with patch('talent.ai_resume_assistant.genai.GenerativeModel') as mock_cls:
            mock_cls.return_value.generate_content.return_value = fake_res
            res = self.client.post(
                '/api/talent/resume/ai-assist/',
                data=json.dumps({
                    'employee': self.profile.id,
                    'action': 'tailor_resume',
                    'target_role': 'Cloud & DevOps Architect',
                    'project_id': self.project.id,
                }),
                content_type='application/json',
            )
        self.assertEqual(res.status_code, 200)
        body = res.json()['data']
        self.assertEqual(body['polished_summary'], mock_payload['polished_summary'])
        self.assertEqual(body['polished_project']['measurable_achievements'], 'Cut p99 latency by 45%.')

        with patch('talent.ai_resume_assistant.genai.GenerativeModel') as mock_cls:
            mock_cls.return_value.generate_content.side_effect = RuntimeError('API timeout')
            res_fb = self.client.post(
                '/api/talent/resume/ai-assist/',
                data=json.dumps({'employee': self.profile.id, 'action': 'tailor_resume'}),
                content_type='application/json',
            )
        self.assertEqual(res_fb.status_code, 200)
        self.assertTrue(bool(res_fb.json()['data']['polished_summary']))

    def test_method_not_allowed_and_missing_profile(self):
        self.assertEqual(self.client.get('/api/talent/resume/ai-assist/').status_code, 405)
        res_missing = self.client.post(
            '/api/talent/resume/ai-assist/',
            data=json.dumps({'employee': 999999}),
            content_type='application/json',
        )
        self.assertEqual(res_missing.status_code, 404)
