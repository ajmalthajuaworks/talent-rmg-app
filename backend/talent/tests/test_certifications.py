import json
import shutil
import tempfile

from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import Client, TestCase, override_settings

from talent.models import Certification, EmployeeProfile


class CertificationTests(TestCase):
    def setUp(self):
        self.client = Client()
        self.user = User.objects.create_user(username='certdev', password='DevPassword123!')
        self.profile = EmployeeProfile.objects.create(
            user=self.user,
            employee_id='EMP-777777',
            designation='Cloud Engineer',
            department='Platform Engineering'
        )
        self.other_user = User.objects.create_user(username='otherdev', password='DevPassword123!')
        self.other_profile = EmployeeProfile.objects.create(
            user=self.other_user,
            employee_id='EMP-888888',
            designation='DevOps Engineer',
            department='Infrastructure'
        )
        self.cert1 = Certification.objects.create(
            employee=self.profile,
            name='AWS Certified Solutions Architect - Associate',
            issuing_organization='Amazon Web Services',
            credential_id='AWS-SAA-100234',
            credential_url='https://www.credly.com/badges/sample-aws-cert',
            issue_date='2023-05-15',
            expiration_date='2026-05-15',
            does_not_expire=False,
            verification_status='ACTIVE'
        )

    def test_create_certification_positive(self):
        cert = Certification.objects.create(
            employee=self.profile,
            name='Certified Kubernetes Administrator (CKA)',
            issuing_organization='Cloud Native Computing Foundation (CNCF)',
            credential_id='CKA-992123',
            issue_date='2024-01-10',
            expiration_date='2027-01-10',
            does_not_expire=False
        )
        self.assertEqual(cert.name, 'Certified Kubernetes Administrator (CKA)')
        self.assertEqual(cert.employee, self.profile)
        self.assertEqual(cert.verification_status, 'ACTIVE')
        self.assertFalse(cert.does_not_expire)

    def test_create_certification_lifetime_validity(self):
        cert = Certification.objects.create(
            employee=self.profile,
            name='Python Institute Certified Associate in Python Programming',
            issuing_organization='OpenEDG Python Institute',
            issue_date='2022-08-01',
            does_not_expire=True,
            verification_status='ACTIVE'
        )
        self.assertTrue(cert.does_not_expire)
        self.assertIsNone(cert.expiration_date)

    def test_retrieve_certifications_for_employee_isolation(self):
        Certification.objects.create(
            employee=self.other_profile,
            name='HashiCorp Certified: Terraform Associate',
            issuing_organization='HashiCorp',
            issue_date='2023-11-01',
            does_not_expire=True
        )
        user_certs = Certification.objects.filter(employee=self.profile)
        self.assertEqual(user_certs.count(), 1)
        self.assertEqual(user_certs.first().name, 'AWS Certified Solutions Architect - Associate')

    def test_update_certification_status_positive(self):
        self.cert1.verification_status = 'VERIFIED'
        self.cert1.save()
        self.cert1.refresh_from_db()
        self.assertEqual(self.cert1.verification_status, 'VERIFIED')

    def test_delete_certification_positive(self):
        cert_id = self.cert1.id
        self.cert1.delete()
        self.assertFalse(Certification.objects.filter(id=cert_id).exists())

    def test_api_list_certifications_authenticated(self):
        self.client.force_login(self.user)
        response = self.client.get(f'/api/talent/certifications/?employee={self.profile.id}')
        self.assertEqual(response.status_code, 200)
        data = response.json()
        items = data if isinstance(data, list) else data.get('results', [])
        self.assertEqual(len(items), 1)
        self.assertEqual(items[0]['name'], 'AWS Certified Solutions Architect - Associate')

    def test_api_create_certification(self):
        self.client.force_login(self.user)
        payload = {
            'employee': self.profile.id,
            'name': 'Microsoft Certified: Azure Fundamentals',
            'issuing_organization': 'Microsoft',
            'credential_id': 'AZ-900-3321',
            'issue_date': '2024-02-01',
            'does_not_expire': True,
            'verification_status': 'ACTIVE'
        }
        response = self.client.post('/api/talent/certifications/', data=json.dumps(payload), content_type='application/json')
        self.assertIn(response.status_code, [200, 201])
        self.assertTrue(Certification.objects.filter(name='Microsoft Certified: Azure Fundamentals').exists())

    def test_api_delete_certification(self):
        self.client.force_login(self.user)
        response = self.client.delete(f'/api/talent/certifications/{self.cert1.id}/')
        self.assertIn(response.status_code, [200, 204])
        self.assertFalse(Certification.objects.filter(id=self.cert1.id).exists())

    def test_api_create_certification_with_file_upload(self):
        temp_media = tempfile.mkdtemp()
        try:
            with override_settings(MEDIA_ROOT=temp_media):
                self.client.force_login(self.user)
                cert_pdf = SimpleUploadedFile('aws_cert.pdf', b'%PDF-1.4 AWS Certified Developer', content_type='application/pdf')
                res = self.client.post('/api/talent/certifications/', {
                    'employee': self.profile.id,
                    'name': 'AWS Certified Developer - Associate',
                    'issuing_organization': 'Amazon Web Services',
                    'credential_id': 'AWS-DEV-5521',
                    'issue_date': '2024-06-01',
                    'does_not_expire': 'false',
                    'verification_status': 'ACTIVE',
                    'certificate_file': cert_pdf,
                })
                self.assertEqual(res.status_code, 201)
                data = res.json()
                self.assertIn('certificates/aws_cert', data.get('certificate_file', ''))
                created = Certification.objects.get(id=data['id'])
                self.assertTrue(bool(created.certificate_file))
        finally:
            shutil.rmtree(temp_media, ignore_errors=True)

    @override_settings(GEMINI_API_KEY='')
    def test_api_parse_certificate_endpoint_and_validation(self):
        self.client.force_login(self.user)
        sample = SimpleUploadedFile('AWS_Solutions_Architect.pdf', b'%PDF-1.4 sample cert bytes', content_type='application/pdf')
        res = self.client.post('/api/talent/certifications/parse/', {'certificate': sample})
        self.assertEqual(res.status_code, 200)
        parsed = res.json()
        self.assertEqual(parsed.get('status'), 'success')
        self.assertIn('name', parsed.get('data', {}))

        bad_res = self.client.post('/api/talent/certifications/parse/', {})
        self.assertEqual(bad_res.status_code, 400)
        junk = SimpleUploadedFile('random_notes.pdf', b'%PDF-1.4 unrelated notes', content_type='application/pdf')
        junk_res = self.client.post('/api/talent/certifications/parse/', {'certificate': junk})
        self.assertEqual(junk_res.status_code, 400)
