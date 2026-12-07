# Testing Patterns

**Analysis Date:** 2026-12-07

## Test Framework

**Runner:**
- Backend: Django built-in test runner (`manage.py test`) backed by Python `unittest` (`Django>=5.0,<6.2` in `backend/requirements.txt`, Python `3.11` in `.github/workflows/ci.yml`), executed with `coverage` (`coverage run --source='talent' manage.py test talent --verbosity=2`).
- Frontend: No unit/component or E2E test runner is configured in `frontend/package.json` (`scripts` defines `dev`, `build`, `lint`, `preview`). CI validates compilation via `npm run build` in `.github/workflows/ci.yml`.
- Config: Test settings inherit from `backend/core_api/settings.py` (SQLite database, `CsrfExemptSessionAuthentication` in `REST_FRAMEWORK`).

**Assertion Library:**
- `django.test.TestCase` / `unittest.TestCase` assertions (`assertEqual`, `assertIn`, `assertNotIn`, `assertTrue`, `assertFalse`, `assertIsNone`, `assertIsNotNone`, `assertLess`, `assertRaises`).

**Run Commands:**
```bash
cd backend && python manage.py test talent --verbosity=2              # Run all talent app tests
cd backend && coverage run --source='talent' manage.py test talent --verbosity=2  # Run with coverage
cd backend && coverage report -m --fail-under=60                      # Check >=60% coverage gate
cd frontend && npm run lint                                           # Run ESLint check
cd frontend && npm run build                                          # Validate production Vite bundle
```

## Test File Organization

**Location:**
- Backend `talent` tests live in a dedicated `backend/talent/tests/` package split by feature/domain rather than a monolithic `tests.py`.
- Backend `rmg` app contains an unpopulated placeholder at `backend/rmg/tests.py`.

**Naming:**
- Test modules follow `test_<feature_or_scope>.py`:
  - `backend/talent/tests/test_auth_positive_negative.py`
  - `backend/talent/tests/test_projects_crud.py`
  - `backend/talent/tests/test_competencies_evidence.py`
  - `backend/talent/tests/test_certifications.py`
  - `backend/talent/tests/test_admin_feedback.py`
  - `backend/talent/tests/test_resume_parser.py`
  - `backend/talent/tests/test_week4_backend.py`
- Test methods frequently include outcome classification suffixes (`_positive`, `_negative`, `_boundary`) in `test_auth_positive_negative.py`, `test_projects_crud.py`, `test_competencies_evidence.py`, and `test_certifications.py`.

**Structure:**
```text
backend/
├── rmg/
│   └── tests.py                            # Empty placeholder
└── talent/
    └── tests/
        ├── __init__.py
        ├── test_admin_feedback.py          # Admin reminders, completeness toggle, validation notes
        ├── test_auth_positive_negative.py  # Signup, login, logout, /me/ positive/negative/boundary
        ├── test_certifications.py          # Model CRUD, DRF API, file upload, AI parse fallback
        ├── test_competencies_evidence.py   # 6-level ratings, M2M evidence, resubmit & downgrade flows
        ├── test_projects_crud.py           # ProjectExperience model CRUD, ordering, cascade deletes
        ├── test_resume_parser.py           # Resume parse endpoint success, empty input, 405 guard
        └── test_week4_backend.py           # Customer resume sanitization, health score, freshness
```

## Test Structure

**Suite Organization:**
```python
# Pattern from backend/talent/tests/test_admin_feedback.py
class AdminFeedbackAndReviewTests(TestCase):
    def setUp(self):
        self.client = Client()
        ensure_skills_seeded()
        self.admin_user = User.objects.create_superuser('admin', 'admin@example.com', 'adminpass123')
        self.engineer_user = User.objects.create_user('john', 'john@example.com', 'johnpass123')
        self.profile = EmployeeProfile.objects.create(
            user=self.engineer_user, employee_id='EMP-0099', designation='Senior Developer', department='Engineering'
        )
        self.skill = Skill.objects.filter(dimension='TECHNICAL').first()
        self.comp = CompetencyRating.objects.create(
            employee=self.profile, skill=self.skill, self_assessed_rating='INTERMEDIATE', validation_status='PENDING'
        )

    def test_competency_validate_with_manager_notes_and_rating(self):
        self.client.force_login(self.admin_user)
        url = reverse('competency_validate', kwargs={'pk': self.comp.id})
        res = self.client.post(url, {
            'action': 'approve',
            'approved_rating': 'ADVANCED',
            'feedback': 'Sprint achievements verified. Approved as Advanced.'
        }, HTTP_X_REQUESTED_WITH='XMLHttpRequest')
        self.assertEqual(res.status_code, 200)
        self.comp.refresh_from_db()
        self.assertEqual(self.comp.validation_status, 'APPROVED')
        self.assertEqual(self.comp.approved_rating, 'ADVANCED')
```

**Patterns:**
- **Setup pattern:** `setUp(self)` instantiates `django.test.Client()`, optionally seeds the skill taxonomy with `ensure_skills_seeded()`, and creates Django `User` and `EmployeeProfile` records directly via ORM.
- **Authentication in tests:** Uses `self.client.force_login(user)` for endpoint tests and `self.client.login(username=..., password=...)` when verifying session login (`test_auth_positive_negative.py`).
- **Teardown pattern:** Relies on `django.test.TestCase` automatic per-test database transaction rollback; temporary media directories created for file-upload tests are explicitly removed in `finally: shutil.rmtree(temp_media, ignore_errors=True)` (`backend/talent/tests/test_certifications.py`).
- **Assertion pattern:** Checks HTTP status codes, JSON response keys via `res.json()`, and database state via `model.refresh_from_db()` or `Model.objects.filter(...).exists()`.

## Mocking

**Framework:** Django `@override_settings` and `SimpleUploadedFile` (`unittest.mock` is not used).

**Patterns:**
```python
# Pattern from backend/talent/tests/test_certifications.py
@override_settings(GEMINI_API_KEY='')
def test_api_parse_certificate_endpoint_and_validation(self):
    self.client.force_login(self.user)
    sample = SimpleUploadedFile('AWS_Solutions_Architect.pdf', b'%PDF-1.4 sample cert bytes', content_type='application/pdf')
    res = self.client.post('/api/talent/certifications/parse/', {'certificate': sample})
    self.assertEqual(res.status_code, 200)
    parsed = res.json()
    self.assertEqual(parsed.get('status'), 'success')
    self.assertIn('name', parsed.get('data', {}))
```

```python
# Temporary media isolation from backend/talent/tests/test_certifications.py
temp_media = tempfile.mkdtemp()
try:
    with override_settings(MEDIA_ROOT=temp_media):
        ...
finally:
    shutil.rmtree(temp_media, ignore_errors=True)
```

**What to Mock / Override:**
- `GEMINI_API_KEY` via `@override_settings(GEMINI_API_KEY='')` so AI extraction endpoints exercise deterministic local regex/heuristic parsers without network calls.
- `MEDIA_ROOT` via `override_settings(MEDIA_ROOT=temp_media)` for `FileField` upload tests.
- Uploaded files via `django.core.files.uploadedfile.SimpleUploadedFile`.

**What NOT to Mock:**
- Django ORM models, migrations, serializers, URL routing, and authentication sessions—tests exercise the real SQLite test database and Django request/response pipeline.

## Fixtures and Factories

**Test Data:**
```python
# Pattern from backend/talent/tests/test_week4_backend.py
self.tech_skills = [
    Skill.objects.create(name=f'TechSkill{i}', skill_code=f'TEC-W4-{i}', dimension='TECHNICAL')
    for i in range(10)
]
```
- `ensure_skills_seeded()` from `backend/talent/taxonomy_skill_data.py` populates the 31 canonical skills when tests require realistic taxonomy entries (`test_admin_feedback.py`, `test_resume_parser.py`).

**Location:**
- No external fixture JSON files or factory libraries (`factory_boy`, `mixer`) are used; all test records are created inline per test class in `setUp()`.

## Coverage

**Requirements:** Minimum 60% line coverage on the `talent` app enforced in `.github/workflows/ci.yml` (`coverage report -m --fail-under=60`).

**View Coverage:**
```bash
cd backend
coverage run --source='talent' manage.py test talent --verbosity=2
coverage report -m --fail-under=60
coverage html -d coverage_html
```
- CI uploads `backend/coverage_html/` as the `backend-coverage-report` artifact.

## Test Types

**Unit Tests:**
- Model CRUD, uniqueness, `str()` formatting, cascade deletes, rating levels, serializer freshness properties, and profile health calculations (`test_projects_crud.py`, `test_competencies_evidence.py`, `test_certifications.py`, `test_week4_backend.py`).

**Integration Tests:**
- Full Django request/response and DRF ViewSet integration tests using `django.test.Client` against `/api/talent/...` and root alias URLs (`test_auth_positive_negative.py`, `test_admin_feedback.py`, `test_certifications.py`, `test_competencies_evidence.py`, `test_resume_parser.py`, `test_week4_backend.py`).
- CI `docker-build` job in `.github/workflows/ci.yml` performs a container smoke check (`docker compose up -d` followed by `curl --fail http://localhost:8000/api/talent/dashboard/`).

**E2E Tests:**
- Not used (no Playwright, Cypress, or frontend Jest/Vitest suite exists).

## Common Patterns

**Time & Timestamp Manipulation:**
```python
# Pattern from backend/talent/tests/test_week4_backend.py
EmployeeProfile.objects.filter(id=self.profile.id).update(
    last_substantive_update=timezone.now() - timedelta(days=95)
)
res_overdue = self.client.get(f'/api/talent/employees/{self.profile.id}/health/')
self.assertEqual(res_overdue.status_code, 200)
self.assertEqual(res_overdue.json()['freshness_status'], 'OVERDUE')
```
- Uses `QuerySet.update(...)` to bypass `auto_now=True` on `EmployeeProfile.last_substantive_update` when testing 90-day freshness thresholds.

**Error & Method Guard Testing:**
```python
# Pattern from backend/talent/tests/test_resume_parser.py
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
```

---

*Testing analysis: 2026-12-07*
