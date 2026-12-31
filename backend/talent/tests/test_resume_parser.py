import json

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase
from django.urls import reverse

from talent.models import CompetencyRating, EmployeeProfile
from talent.resume_parser import compute_skill_years_from_projects, enrich_skills_with_codes, rating_from_years
from talent.taxonomy_skill_data import ensure_skills_seeded


class ResumeParserApiTest(TestCase):
    def setUp(self):
        self.client = Client()
        ensure_skills_seeded()

    def test_parse_resume_text_success(self):
        sample_text = (
            "Ajmal Thaju - Senior Full Stack Engineer. "
            "Extensive experience in Python, Django, React.js, PostgreSQL, Docker, AWS Cloud. "
            "Led Financial Services Core Banking API modernization."
        )
        response = self.client.post(
            reverse('resume_parse'),
            data=json.dumps({'resume_text': sample_text}),
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 200)
        data = response.json()
        self.assertEqual(data.get('status'), 'success')
        extracted = data.get('data', {})
        self.assertIn('extractedSkills', extracted)
        self.assertIn('extractedProjects', extracted)
        self.assertTrue(len(extracted['extractedSkills']) >= 1)
        for skill in extracted['extractedSkills']:
            self.assertIn(skill.get('suggestedRating'), ('BEGINNER', 'INTERMEDIATE', 'ADVANCED', 'EXPERT'))
            self.assertIn('detectedYears', skill)

    def test_experience_to_rating_thresholds_and_overlap_merge(self):
        projects = [
            {
                'project_name': 'Core API',
                'technology_stack': 'Python, Django',
                'start_date': '2020-01-01',
                'end_date': '2023-01-01',
            },
            {
                'project_name': 'Parallel Platform',
                'technology_stack': 'Django',
                'start_date': '2021-01-01',
                'end_date': '2025-07-01',
            },
        ]
        enriched = enrich_skills_with_codes({
            'extractedProjects': projects,
            'extractedSkills': [
                {'name': 'Docker', 'dimension': 'TECHNICAL', 'confidence': '90%'},
                {'name': 'Python', 'dimension': 'TECHNICAL', 'confidence': '95%'},
                {'name': 'Django', 'dimension': 'TECHNICAL', 'confidence': '95%'},
            ],
        })
        by_name = {s['name']: s for s in enriched['extractedSkills']}
        self.assertEqual(by_name['Docker']['detectedYears'], 0.0)
        self.assertEqual(by_name['Docker']['suggestedRating'], 'BEGINNER')
        self.assertAlmostEqual(by_name['Python']['detectedYears'], 3.0, delta=0.1)
        self.assertEqual(by_name['Python']['suggestedRating'], 'ADVANCED')
        self.assertEqual(compute_skill_years_from_projects('Django', projects), 5.5)
        self.assertEqual(by_name['Django']['suggestedRating'], 'EXPERT')
        self.assertEqual(rating_from_years(0.0), 'BEGINNER')
        self.assertEqual(rating_from_years(0.5), 'INTERMEDIATE')
        self.assertEqual(rating_from_years(2.0), 'ADVANCED')
        self.assertEqual(rating_from_years(5.0), 'EXPERT')

    def test_skill_add_supports_draft_unrated_and_manual_rating(self):
        user = User.objects.create_user(username='draft_eng', password='DevPassword123!')
        profile = EmployeeProfile.objects.create(user=user, employee_id='EMP-DRF-01')
        self.client.force_login(user)

        draft_res = self.client.post(
            '/api/talent/skills/add/',
            data=json.dumps({'employee': profile.id, 'skill_name': 'Python', 'dimension': 'TECHNICAL'}),
            content_type='application/json'
        )
        self.assertEqual(draft_res.status_code, 201)
        comp = CompetencyRating.objects.get(employee=profile, skill__name='Python')
        self.assertIsNone(comp.self_assessed_rating)
        self.assertEqual(comp.validation_status, 'DRAFT')

        rated_res = self.client.post(
            '/api/talent/skills/add/',
            data=json.dumps({
                'employee': profile.id,
                'skill_name': 'Python',
                'self_assessed_rating': 'ADVANCED',
            }),
            content_type='application/json'
        )
        self.assertEqual(rated_res.status_code, 201)
        comp.refresh_from_db()
        self.assertEqual(comp.self_assessed_rating, 'ADVANCED')
        self.assertEqual(comp.validation_status, 'PENDING')

    def test_parse_resume_empty_fails(self):
        response = self.client.post(
            reverse('resume_parse'),
            data=json.dumps({'resume_text': '   '}),
            content_type='application/json'
        )
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.json())

    def test_parse_resume_get_method_not_allowed(self):
        response = self.client.get(reverse('resume_parse'))
        self.assertEqual(response.status_code, 405)

    def test_corrupt_pdf_upload_returns_clean_400_not_500(self):
        bad_pdf = SimpleUploadedFile('broken.pdf', b'%PDF-1.4\ncorrupt-bytes', content_type='application/pdf')
        response = self.client.post(reverse('resume_parse'), data={'resume': bad_pdf})
        self.assertEqual(response.status_code, 400)
        self.assertIn('error', response.json())

    def test_enrich_handles_malformed_llm_shapes(self):
        enriched = enrich_skills_with_codes({
            'extractedProjects': [
                None,
                {'project_name': 'API', 'technology_stack': ['Python', 'Django'], 'start_date': '2022-01-01'},
            ],
            'extractedSkills': ['Python', None, {'name': None}, {'name': 'Docker'}],
        })
        self.assertEqual(len(enriched['extractedProjects']), 1)
        self.assertEqual(enriched['extractedProjects'][0]['technology_stack'], 'Python, Django')
        names = [s['name'] for s in enriched['extractedSkills']]
        self.assertEqual(names, ['Python', 'Docker'])
