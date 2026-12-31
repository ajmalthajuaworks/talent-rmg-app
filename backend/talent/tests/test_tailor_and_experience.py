import io
import json
from datetime import date

import pypdf
from django.contrib.auth.models import User
from django.test import TestCase, override_settings

from talent.customer_resume_views import build_customer_resume_payload
from talent.models import Certification, CompetencyRating, EmployeeProfile, ProjectExperience, Skill
from talent.taxonomy_skill_data import ensure_skills_seeded


class TailorAndExperienceTests(TestCase):
    def setUp(self):
        ensure_skills_seeded()
        self.user = User.objects.create_user(
            username='tailordev', password='DevPassword123!', first_name='Riya', last_name='Sen', email='riya@co.com'
        )
        self.profile = EmployeeProfile.objects.create(
            user=self.user, employee_id='EMP-TR-01', designation='Cloud Engineer',
            department='Platform', years_of_experience='4', admin_feedback='Internal admin note',
        )
        self.py = Skill.objects.filter(name='Python').first()
        self.dk = Skill.objects.filter(name='Docker').first()
        self.aws = Skill.objects.filter(name='AWS Cloud').first()
        self.k8 = Skill.objects.filter(name='Kubernetes').first()
        self.p_py = ProjectExperience.objects.create(
            employee=self.profile, project_name='Order API', customer_or_employer='ShopCo',
            industry='Retail', start_date=date(2024, 6, 1), end_date=None,
            technology_stack='Python, Django', individual_responsibilities='Built API endpoints.',
        )
        self.p_aws = ProjectExperience.objects.create(
            employee=self.profile, project_name='Cloud Mesh', customer_or_employer='FinEdge',
            industry='FinTech', start_date=date(2022, 1, 1), end_date=date(2024, 1, 1),
            technology_stack='AWS Cloud, Python', individual_responsibilities='Led AWS cloud migration.',
        )
        CompetencyRating.objects.create(
            employee=self.profile, skill=self.py, self_assessed_rating='ADVANCED',
            approved_rating='ADVANCED', validation_status='APPROVED', manager_feedback='Internal manager feedback',
        )
        CompetencyRating.objects.create(
            employee=self.profile, skill=self.dk, self_assessed_rating='ADVANCED', validation_status='APPROVED'
        )
        CompetencyRating.objects.create(
            employee=self.profile, skill=self.aws, self_assessed_rating='ADVANCED', validation_status='APPROVED'
        )
        CompetencyRating.objects.create(
            employee=self.profile, skill=self.k8, self_assessed_rating='BEGINNER', validation_status='REJECTED'
        )
        Certification.objects.create(
            employee=self.profile, name='Oracle Java Associate', issuing_organization='Oracle',
            issue_date='2025-05-01', does_not_expire=True,
        )
        Certification.objects.create(
            employee=self.profile, name='AWS Certified Solutions Architect', issuing_organization='Amazon Web Services',
            issue_date='2023-01-01', does_not_expire=True,
        )

    @override_settings(GEMINI_API_KEY='')
    def test_resume_parser_extracts_years_of_experience(self):
        res = self.client.post(
            '/api/talent/resume/parse/',
            data=json.dumps({
                'resume_text': 'Riya Sen — Senior Engineer with 5.5 years of experience in Python, AWS Cloud, and Docker.'
            }),
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 200)
        data = res.json()['data']
        self.assertEqual(data['extractedYearsOfExperience'], '5.5')
        self.assertTrue(bool(data['extractedProjects'][0]['start_date']))

    def test_priority_index_ordering_and_cert_ranking(self):
        payload = build_customer_resume_payload(self.profile, priority_skills=['Docker', 'Python'])
        self.assertEqual(payload['skills']['technical'][:2], ['Docker', 'Python'])

        aws_payload = build_customer_resume_payload(self.profile, priority_skills=['AWS Cloud'])
        self.assertEqual(aws_payload['skills']['technical'][0], 'AWS Cloud')
        self.assertEqual(aws_payload['projects'][0]['project_name'], 'Cloud Mesh')
        self.assertEqual(aws_payload['certifications'][0]['name'], 'AWS Certified Solutions Architect')
        self.assertNotIn('Kubernetes', aws_payload['skills']['technical'])

    @override_settings(GEMINI_API_KEY='')
    def test_tailor_customer_resume_and_cert_recommendations(self):
        res = self.client.post(
            '/api/talent/resume/tailor/',
            data=json.dumps({
                'employee': self.profile.id,
                'customer_details': 'Need AWS Cloud migration lead.',
                'wanted_skills': 'AWS Cloud, Python',
            }),
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertEqual(body['priority_skills'], ['AWS Cloud', 'Python'])
        self.assertIn('AWS Cloud', body['tailored_summary'])
        self.assertEqual(body['tailored_projects'][0]['project_name'], 'Cloud Mesh')
        self.assertEqual(body['tailored_certifications'][0]['name'], 'AWS Certified Solutions Architect')
        raw = str(body)
        for forbidden in ('TEC-', 'ADVANCED', 'Internal manager feedback', 'Internal admin note', 'Kubernetes'):
            self.assertNotIn(forbidden, raw)

    @override_settings(GEMINI_API_KEY='')
    def test_tailor_with_job_description_only_and_clean_responsibilities(self):
        res = self.client.post(
            '/api/talent/resume/tailor/',
            data=json.dumps({
                'employee': self.profile.id,
                'job_description': 'Seeking Senior Cloud Engineer with AWS, Python, and microservices experience.',
            }),
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 200)
        body = res.json()
        self.assertIn('AWS Cloud', body['priority_skills'])
        self.assertIn('Python', body['priority_skills'])
        for proj in body['tailored_projects']:
            self.assertNotIn('Prioritized for customer stack', proj['individual_responsibilities'])
        for forbidden in ('TEC-', 'ADVANCED', 'Internal manager feedback', 'Internal admin note', 'Kubernetes'):
            self.assertNotIn(forbidden, str(body))

    def test_post_export_pdf_uses_tailored_certs_and_sys08(self):
        custom_summary = 'Tailored AWS Cloud architect summary crafted for FinEdge client.'
        res = self.client.post(
            f'/api/talent/employees/{self.profile.id}/export-pdf/',
            data=json.dumps({
                'mode': 'detailed',
                'priority_skills': ['AWS Cloud'],
                'tailored_summary': custom_summary,
                'tailored_projects': [{
                    'project_name': 'Cloud Mesh',
                    'customer_or_employer': 'FinEdge',
                    'industry': 'FinTech',
                    'start_date': '2022-01-01',
                    'end_date': '2024-01-01',
                    'individual_responsibilities': 'Prioritized AWS Cloud delivery.',
                    'technology_stack': 'AWS Cloud, Python',
                    'manager_feedback': 'Should be stripped',
                }],
                'tailored_certifications': [{
                    'name': 'AWS Certified Solutions Architect',
                    'issuing_organization': 'Amazon Web Services',
                    'issue_date': '2023-01-01',
                    'does_not_expire': True,
                    'credential_id': 'AWS-999',
                }],
            }),
            content_type='application/json',
        )
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.content.startswith(b'%PDF-'))
        pdf_text = '\n'.join(p.extract_text() or '' for p in pypdf.PdfReader(io.BytesIO(res.content)).pages)
        self.assertIn(custom_summary, pdf_text)
        self.assertIn('AWS Certified Solutions Architect', pdf_text)
        for forbidden in ('TEC-', 'Should be stripped', 'Internal manager feedback', 'Kubernetes'):
            self.assertNotIn(forbidden, pdf_text)
