# TalentRMG — Complete Technical Viva & Code Walkthrough Guide

This guide documents the **actual codebase** in your workspace (`talent-rmg-app`) across the Django/DRF backend, React/Vite frontend, Docker + Nginx deployment, and GitHub Actions CI pipeline. Every file path, class, function, component, and endpoint listed below matches the exact implementation in the repository.

---

## High-Level System Architecture & Data Flow

TalentRMG has **two user-facing portals** backed by one Django server (`core_api`) and a dual-mode database setup (**PostgreSQL 16** when `POSTGRES_DB` is set, with **SQLite** `backend/db.sqlite3` fallback for local dev/CI):

1. **Engineer Portal (React SPA — `frontend/`)**:
   - Served by Vite (`http://localhost:5173`) in development or Nginx (`http://localhost:3000` -> container port `80`) in Docker.
   - Communicates via JSON / `FormData` over `/api/talent/*` (proxied by `vite.config.js` in dev or `frontend/nginx.conf` in Docker) using Django Session Cookies (`credentials: 'include'`).
2. **Admin & Management Portal (Django Templates — `backend/talent/templates/`)**:
   - Server-rendered HTML pages at `/admin-login/` and `/dashboard/` (plus `/admin/` for Django Admin), enhanced with vanilla JS fetch calls.
3. **RMG Core App (`backend/rmg/`)**:
   - Exposes REST CRUD endpoints at `/api/rmg/` (`projects/`, `demands/`, `allocations/`) linked to `talent.EmployeeProfile` and `talent.Skill`.

```mermaid
flowchart LR
    User["Engineer Browser"] -->|Port 5173 dev / 3000 Docker| Proxy["Vite Proxy / Nginx"]
    Proxy -->|"/api/* & /media/*"| Django["Django + DRF (:8000)"]
    Admin["Admin Browser"] -->|"/admin-login/, /dashboard/"| Django
    Django --> Auth["CsrfExemptSessionAuthentication"]
    Django --> Talent["talent app (Views, ViewSets, Parsers, PDF)"]
    Django --> RMG["rmg app (Projects, Demands, Allocations)"]
    Talent --> DB[("PostgreSQL 16 / SQLite fallback + /media/")]
    RMG --> DB
    Talent -->|"GEMINI_API_KEY (with local fallback)"| Gemini["Google Gemini API"]
```

---

## 1. Complete File-by-File Breakdown

### A. Root, CI/CD & Containerization

| File | Role | Key Directives / Jobs | Connections |
| :--- | :--- | :--- | :--- |
| `docker-compose.yml` | Orchestrates the 3-service stack (`db` + `backend` + `frontend`). | `db` (`talent_rmg_db`, `postgres:16-alpine`, port `5432:5432`, `postgres_data` volume, `pg_isready` healthcheck); `backend` (`talent_rmg_backend`, port `8000:8000`, runs `python manage.py migrate --noinput && python manage.py runserver 0.0.0.0:8000`, `POSTGRES_*` env vars, `depends_on: db: condition: service_healthy`); `frontend` (`talent_rmg_frontend`, port `3000:80`, `depends_on: backend: condition: service_healthy`). | Builds `backend/Dockerfile` and `frontend/Dockerfile`. |
| `.github/workflows/ci.yml` | GitHub Actions CI pipeline triggered on `push` / `pull_request` to `main` and `dev`. | 3 jobs:<br>1. `backend-test` (Python 3.11): installs `requirements.txt`, `coverage`, `flake8`; runs strict Flake8 syntax pass (`E9,F63,F7,F82`) + complexity/line-length pass (`--max-complexity=10 --max-line-length=120`); runs `coverage run --source='talent' manage.py test talent --verbosity=2` (uses SQLite fallback when `POSTGRES_DB` is unset) and enforces `--fail-under=60`; uploads `backend-coverage-report`.<br>2. `frontend-build` (Node 20): runs `npm ci` and `npm run build`; uploads `frontend-dist`.<br>3. `docker-build` (`needs: [backend-test, frontend-build]`): runs `docker compose build`, `docker compose up -d`, probes `http://localhost:8000/api/talent/dashboard/` with `curl --fail`, then tears down. | Validates backend, frontend, and container startup automatically. |
| `.gitignore` | Excludes build artifacts, secrets, and local environments from Git. | Ignores `__pycache__/`, `venv/`, `.venv/`, `db.sqlite3`, `media/`, `.env`, `node_modules/`, `dist/`, `.coverage`, `htmlcov/`, video files. | Protects `GEMINI_API_KEY` and `POSTGRES_*` credentials in `backend/.env`. |
| `.prettierignore` | Tells Prettier which paths not to format. | Configured for repo-wide formatting exclusions. | Tooling config. |

---

### B. Backend Root & `core_api/` (`backend/`)

- **`backend/manage.py`** (22 lines)
  - **Role:** Django CLI entry point (`runserver`, `makemigrations`, `migrate`, `test`).
  - **Key Function:** `main()` sets `DJANGO_SETTINGS_MODULE='core_api.settings'` and delegates to `execute_from_command_line(sys.argv)`.
- **`backend/requirements.txt`** (9 lines)
  - **Role:** Declares Python dependencies: `Django>=5.0,<6.2`, `djangorestframework>=3.14.0`, `django-cors-headers>=4.3.0`, `google-generativeai>=0.8.0`, `pydantic>=2.0.0`, `python-dotenv>=1.0.0`, `pypdf>=4.0.0`, `reportlab>=4.0.0`, `psycopg[binary]>=3.1.0`.
- **`backend/.env.example`** (6 lines)
  - **Role:** Template for local environment variables: `GEMINI_API_KEY`, `POSTGRES_DB`, `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_HOST`, `POSTGRES_PORT`.
- **`backend/ruff.toml`** (7 lines)
  - **Role:** Ruff linter config enforcing `line-length = 120`, ignoring `RUF012` (Django Meta / migration mutable class attributes) and skipping `*/migrations/*`.
- **`backend/Dockerfile`** (29 lines)
  - **Role:** Containerizes the Django backend on `python:3.11-slim`.
  - **Key Instructions:** Installs `curl` (for `HEALTHCHECK`), installs `requirements.txt`, copies backend code to `/app/`, exposes `8000`, runs `CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]` (overridden in `docker-compose.yml` to run `migrate --noinput` first).
- **`backend/core_api/settings.py`** (162 lines)
  - **Role:** Global Django & DRF configuration.
  - **Key Settings:** Loads `backend/.env` via `load_dotenv(BASE_DIR / '.env')` to read `GEMINI_API_KEY` and `POSTGRES_*` vars; registers `'rest_framework'`, `'talent'`, `'rmg'` in `INSTALLED_APPS`; configures `DATABASES` dynamically (`django.db.backends.postgresql` when `POSTGRES_DB` is set, otherwise `django.db.backends.sqlite3` at `BASE_DIR / 'db.sqlite3'`); sets `MEDIA_URL = '/media/'`, `MEDIA_ROOT = BASE_DIR / 'media'`, `SESSION_EXPIRE_AT_BROWSER_CLOSE = True`, `SESSION_COOKIE_AGE = 86400`, and DRF `DEFAULT_AUTHENTICATION_CLASSES` (`CsrfExemptSessionAuthentication`, `BasicAuthentication`).
- **`backend/core_api/auth.py`** (6 lines)
  - **Role:** Custom DRF authentication class for the React SPA.
  - **Key Class:** `CsrfExemptSessionAuthentication(SessionAuthentication)` overrides `enforce_csrf(self, request)` to no-op so session-authenticated SPA API calls do not fail CSRF checks.
- **`backend/core_api/urls.py`** (44 lines)
  - **Role:** Root URL router.
  - **Key Routes:** Mounts `/admin/`, redirects `/` -> `admin_login`, exposes root-level shortcuts for talent portal endpoints (`/dashboard/`, `/admin-login/`, `/login/`, `/signup/`, `/projects/add/`, `/skills/add/`, etc.), mounts `/api/talent/` -> `talent.urls` and `/api/rmg/` -> `rmg.urls`, and serves `MEDIA_URL` when `DEBUG=True`.
- **`backend/core_api/wsgi.py`** & **`backend/core_api/asgi.py`** (16 lines each)
  - **Role:** Standard WSGI and ASGI application entry points exposing `application` for production servers.

---

### C. Backend `talent` App (`backend/talent/`)

#### 1. Data Models, Serializers, Admin & Taxonomy

- **`backend/talent/models.py`** (158 lines)
  - **Role:** Defines core talent management database schema and choice constants.
  - **Key Constants:** `RATING_CHOICES` (6 levels: `ZERO`, `TRAINED`, `BEGINNER`, `INTERMEDIATE`, `ADVANCED`, `EXPERT`), `SKILL_DIMENSION_CHOICES` (`TECHNICAL`, `DOMAIN`, `FUNCTIONAL`), `VALIDATION_STATUS_CHOICES` (`DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `REVISED`), `REMINDER_STATUS_CHOICES`, `CERTIFICATION_STATUS_CHOICES`.
  - **Key Models:**
    - `EmployeeProfile`: `OneToOneField` to Django `User`, `employee_id` (unique), `designation`, `department`, `phone`, `location`, `summary`, `years_of_experience`, `linkedin_url`, `is_profile_complete`, `last_substantive_update` (`auto_now=True`), `admin_feedback`, `needs_project_update`, `project_reminder_sent_at`, `reminder_status`.
    - `Skill`: Central skill taxonomy (`name`, `skill_code` unique, `dimension`, `description`).
    - `ProjectExperience`: ForeignKey `employee` (`related_name='project_experiences'`), `project_name`, `customer_or_employer`, `industry`, `start_date`, `end_date`, `business_problem`, `technology_stack`, `individual_responsibilities`, `measurable_achievements`, `validation_status`.
    - `CompetencyRating`: Maps `employee` + `skill` (`unique_together`), stores `is_ai_recommended`, `self_assessed_rating` separate from `approved_rating`, `validation_status`, `manager_feedback`, and `project_evidence` (`ManyToManyField` to `ProjectExperience`).
    - `Certification`: ForeignKey `employee` (`related_name='certifications'`), `name`, `issuing_organization`, `credential_id`, `credential_url`, `issue_date`, `expiration_date`, `does_not_expire`, `certificate_file` (`FileField(upload_to='certificates/')`), `verification_status`, `created_at`.
  - **Migrations (`backend/talent/migrations/0001_initial.py` through `0009_certification_certificate_file.py`):** Track incremental schema evolution from initial models to `validation_status`, `linkedin_url`, `admin_feedback`, `reminder_status`, `Certification`, nullable fields, and `certificate_file`.

- **`backend/talent/serializers.py`** (102 lines)
  - **Role:** Converts Django ORM instances to JSON and validates incoming API payloads.
  - **Key Classes:**
    - `UserSerializer`: Exposes `id`, `username`, `first_name`, `last_name`, `email`.
    - `EmployeeProfileSerializer`: Nests `UserSerializer(read_only=True)` + `username` + computed `days_since_update`, `days_until_due`, and `freshness_status` via `get_freshness_metrics(obj)` from `profile_health_views.py`.
    - `SkillSerializer`: Serializes all `Skill` fields.
    - `ProjectExperienceSerializer`: Makes `employee`, `end_date`, and text fields optional/nullable; `to_internal_value` converts `""` `end_date` to `None` and strips empty `start_date`.
    - `CompetencyRatingSerializer`: Nests read-only `SkillSerializer` and `ProjectExperienceSerializer(many=True)`, accepts write-only `skill_id`, and exposes flattened `skill_name`, `skill_code`, `dimension`, and `employee_name`.
    - `CertificationSerializer`: Exposes all `Certification` fields plus `employee_name`.

- **`backend/talent/admin.py`** (40 lines)
  - **Role:** Registers `EmployeeProfile`, `Skill`, `ProjectExperience`, `CompetencyRating`, and `Certification` with Django's built-in `/admin/` console (`EmployeeProfileAdmin`, `SkillAdmin`, `ProjectExperienceAdmin`, `CompetencyRatingAdmin`, `CertificationAdmin`) with list display, filters, and search fields.

- **`backend/talent/taxonomy_skill_data.py`** (46 lines)
  - **Role:** Holds `DEFAULT_SKILLS` (31 canonical Technical, Domain, and Functional skills with codes like `TEC-PY-001`, `DOM-HC-001`, `FUN-IC-001`).
  - **Key Function:** `ensure_skills_seeded()` idempotently seeds the `Skill` table using `Skill.objects.get_or_create(skill_code=...)`.

- **`backend/talent/apps.py`** (5 lines)
  - **Role:** Declares `TalentConfig(AppConfig)` with `name = 'talent'`.

#### 2. Routing, Views & ViewSets

- **`backend/talent/urls.py`** (73 lines)
  - **Role:** Maps all `/api/talent/*` endpoints.
  - **Router ViewSets:** `employees/`, `skills/`, `experiences/`, `competencies/`, `certifications/`.
  - **Function-Based Endpoints:**
    - Auth: `login/`, `signup/`, `logout/`, `me/`, `admin-login/`, `admin-logout/`, `dashboard/`.
    - Profile & Reminders: `profile/update/`, `profile/complete-reminder/`, `employees/<int:employee_id>/complete-reminder/`, `employees/<int:employee_id>/feedback/`, `employees/<int:employee_id>/toggle-complete/`, `employees/<int:employee_id>/withdraw-reminder/`.
    - Projects & Skills: `projects/add/`, `projects/<int:pk>/delete/`, `projects/<int:pk>/validate/`, `skills/add/`, `skills/<int:pk>/delete/`, `competencies/<int:pk>/validate/`.
    - AI, Resume & Health: `resume/parse/`, `resume/ai-assist/`, `certifications/parse/`, `resume/customer/`, `employees/<int:employee_id>/customer-resume/`, `profile/health/`, `employees/<int:employee_id>/health/`, `resume/export-pdf/`, `employees/<int:employee_id>/export-pdf/`.

- **`backend/talent/views.py`** (64 lines)
  - **Role:** Barrel re-export module importing controllers from modular view files (`admin_auth_views`, `ai_resume_assistant`, `auth_views`, `cert_parser`, `customer_resume_views`, `feedback_views`, `portal_views`, `profile_health_views`, `resume_export_views`, `resume_parser`, `viewsets`) to keep every file <= 200 lines while keeping `urls.py` imports clean.

- **`backend/talent/viewsets.py`** (127 lines)
  - **Role:** DRF `ModelViewSet` classes providing RESTful CRUD with user/staff scoping and profile freshness tracking.
  - **Key Classes & Methods:**
    - `EmployeeProfileViewSet`: `get_queryset()` filters by `?employee`/`?id`, returns all for staff/superusers, own profile for authenticated users, or `none()`.
    - `SkillViewSet`: Read/write taxonomy ordered by `dimension`, `name`.
    - `ProjectExperienceViewSet`: Scopes `get_queryset()` by authenticated user or `?employee`; `perform_create`, `perform_update`, and `perform_destroy` call `touch_profile_update(employee)`.
    - `CompetencyRatingViewSet`: `perform_create` forces `validation_status='PENDING'` and links `user.employeeprofile`; `perform_create`/`perform_update` call `touch_profile_update`.
    - `CertificationViewSet`: Configures `parser_classes = (MultiPartParser, FormParser, JSONParser)` so `certificate_file` multipart uploads and JSON requests both work; `perform_create`/`perform_update` call `touch_profile_update`.

- **`backend/talent/auth_views.py`** (166 lines)
  - **Role:** Engineer authentication and registration endpoints.
  - **Key Functions:**
    - `is_api_request(request)`: Checks `Accept`, `Content-Type`, or `/api/` prefix to decide between JSON and HTML redirect responses.
    - `login_page(request)`: Authenticates credentials via `authenticate`/`login` and returns `EmployeeProfileSerializer` payload on JSON API calls.
    - `signup_page(request)`: Validates unique `username`, password length (`>= 6`), password match, mandatory `employee_id`/`designation`/`department`, creates `User` + `EmployeeProfile`, logs user in, returns `201`. *(Note: `render(request, 'talent/login.html' / 'signup.html')` branches exist for legacy HTML form fallback, while the active Engineer UI uses the React SPA `Auth.jsx` via JSON.)*
    - `logout_view(request)`: Calls Django `logout(request)`.
    - `me_view(request)`: DRF `@api_view(['GET'])` with `@permission_classes([IsAuthenticated])` returning the logged-in user's `EmployeeProfile`.

- **`backend/talent/admin_auth_views.py`** (60 lines)
  - **Role:** Dedicated Admin/Management portal authentication.
  - **Key Functions:** `parse_auth_data(request)`, `admin_login_page(request)` (supports username or email lookup and enforces `user.is_staff or user.is_superuser`, returning `403` otherwise), `admin_logout_view(request)`.

- **`backend/talent/portal_views.py`** (200 lines)
  - **Role:** Core portal controllers for Admin Dashboard and Engineer/Admin mutations.
  - **Key Functions:**
    - `parse_body(request)` & `get_target_profile(request, data)`: Resolves JSON/POST body and target `EmployeeProfile`.
    - `dashboard_view(request)`: Protected by `@login_required` + staff/superuser check; seeds skills (`ensure_skills_seeded()`) and renders `talent/dashboard.html` with employees, projects, pending validations, and skills.
    - `competency_validate(request, pk)`: Approves (`APPROVED`), rejects (`REJECTED`), or revises (`REVISED`) a `CompetencyRating` with `approved_rating` and `manager_feedback`.
    - `project_validate(request, pk)`: Sets `ProjectExperience.validation_status` to `APPROVED` or `REJECTED`.
    - `profile_update(request)`: Updates `User` (`first_name`, `last_name`, `email`) and `EmployeeProfile` fields.
    - `project_add(request)` & `project_delete(request, pk)`: Creates/deletes `ProjectExperience` and calls `touch_profile_update`.
    - `skill_add(request)` & `skill_delete(request, pk)`: Finds or auto-creates `Skill`, upserts `CompetencyRating` (`validation_status='PENDING'`, `approved_rating=None`), links `project_evidence` M2M, and calls `touch_profile_update`.

- **`backend/talent/feedback_views.py`** (164 lines)
  - **Role:** Admin-to-employee feedback, profile completeness toggles, and project update reminder workflow.
  - **Key Functions:**
    - `send_employee_feedback(request, employee_id)`: Admin-only; updates `admin_feedback`, `needs_project_update`, `project_reminder_sent_at`, `reminder_status` (`ACTION_REQUIRED` / `NONE`), and `is_profile_complete`.
    - `toggle_profile_completeness(request, employee_id)`: Admin 1-click boolean toggle on `is_profile_complete`.
    - `employee_complete_reminder(request, employee_id=None)`: Employee marks reminder as `COMPLETED_BY_EMPLOYEE`.
    - `withdraw_employee_reminder(request, employee_id)`: Admin resets `reminder_status='NONE'` and `needs_project_update=False`.

- **`backend/talent/profile_health_views.py`** (118 lines)
  - **Role:** Computes profile freshness, completeness, and overall health metrics (ENG-O18, ENG-O19).
  - **Key Functions:**
    - `touch_profile_update(profile)`: Updates `last_substantive_update = timezone.now()`.
    - `get_freshness_metrics(profile)`: Computes `days_since_update`, `days_until_due` (90-day cycle), and `freshness_status` (`FRESH` <=30d, `DUE_SOON` <=75d, `WARNING` <=89d, `OVERDUE` >=90d).
    - `compute_profile_health(profile)`: Weighted score: `0.40 * completeness_score + 0.25 * validation_score + 0.20 * evidence_score + 0.15 * freshness_score` -> `health_grade` (`EXCELLENT` >=85, `GOOD` >=65, `NEEDS_ATTENTION` <65), plus `validation_stats` and `reminder_message`.
    - `profile_health_view(request, employee_id=None)`: `GET` JSON endpoint returning `compute_profile_health(profile)`.

- **`backend/talent/customer_resume_views.py`** (105 lines)
  - **Role:** Builds sanitized, customer-ready resume JSON (SYS-08 compliance).
  - **Key Functions:**
    - `resolve_profile(request, employee_id=None)`: Shared profile lookup helper used by health, customer resume, PDF export, and AI assistant views.
    - `build_customer_resume_payload(profile)`: Excludes `REJECTED` skills and strips internal fields (`skill_code`, `self_assessed_rating`, `approved_rating`, `validation_status`, `manager_feedback`, `admin_feedback`, `reminder_status`); builds both full payload and `one_page_summary` (top 8 technical skills, 3 projects, 3 certs).
    - `customer_resume_view(request, employee_id=None)`: `GET` JSON endpoint.

- **`backend/talent/resume_export_views.py`** (114 lines)
  - **Role:** Server-side PDF resume generator using ReportLab (ENG-O17).
  - **Key Functions:** `_build_styles()`, `_add_section()`, `_render_pdf_bytes(data)` (builds `SimpleDocTemplate` letter-sized PDF with `xml.sax.saxutils.escape` sanitization), `export_resume_pdf_view(request, employee_id=None)` (supports `?mode=detailed` or `?mode=onepage` and returns `HttpResponse(..., content_type='application/pdf')` with `Content-Disposition: attachment`).

#### 3. AI & Document Parsing Modules

- **`backend/talent/resume_parser.py`** (136 lines)
  - **Role:** Extracts projects, summary, and taxonomy-mapped skills from PDF, DOCX, TXT, or pasted text.
  - **Key Functions:**
    - `extract_text_from_file(uploaded_file)`: Uses `pypdf.PdfReader` for `.pdf`, `zipfile` + `xml.etree.ElementTree` (`word/document.xml`) for `.docx`, and UTF-8/Latin-1 decoding for plain text.
    - `fallback_regex_parse(text, filename)`: Regex word-boundary matching against `DEFAULT_SKILLS` when Gemini is unavailable.
    - `call_gemini_extraction(text, filename)`: Tries `GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.1-flash-lite']`, strips markdown fences, parses JSON, enriches via `enrich_skills_with_codes(data)`.
    - `resume_parse_view(request)`: `POST` endpoint accepting multipart file (`resume`/`file`), JSON (`resume_text`), or form data.

- **`backend/talent/ai_resume_assistant.py`** (149 lines)
  - **Role:** AI Resume Builder & Coach endpoint (`/api/talent/resume/ai-assist/`).
  - **Key Functions:**
    - `_pick_recommended_skills(comps, target_role)` & `_build_tips(...)`: Recommends up to 5 missing skills prioritized by `ROLE_KEYWORDS` (`cloud`, `devops`, `backend`, `full`, `architect`) and up to 4 coaching tips.
    - `_fallback_ai_assist(...)`: Deterministic summary/project polisher when `GEMINI_API_KEY` is unset or Gemini fails.
    - `_call_gemini_assist(...)`: Calls `genai.GenerativeModel` with structured JSON prompt; merges with fallback if partial.
    - `ai_resume_assist_view(request)`: `POST` endpoint validating `action` in `{'polish_summary', 'polish_project', 'tailor_resume'}`.

- **`backend/talent/cert_parser.py`** (118 lines)
  - **Role:** Extracts certification metadata from uploaded PDF or image files (`/api/talent/certifications/parse/`).
  - **Key Functions:** `detect_mime_type(filename)` (`.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`), `extract_pdf_text(raw)`, `fallback_cert_parse(text, filename)` (regex extraction of `credential_id`, URL, `YYYY-MM-DD` dates, and `ORG_HINTS`), `call_gemini_cert_extraction(...)` (uses extracted text for text PDFs or multimodal raw bytes + `mime_type` for scanned PDFs/images), `cert_parse_view(request)`.

#### 4. Admin Portal Templates, Static Assets & Backend Unit Tests

- **`backend/talent/templates/talent/admin_login.html`** (114 lines) + **`backend/talent/static/talent/admin_login.css`**
  - **Role:** Standalone Admin sign-in page using async `fetch` to `{% url 'admin_login' %}` with CSRF header and popup notifications.
- **`backend/talent/templates/talent/dashboard.html`** (702 lines) + **`backend/talent/static/talent/admin_dashboard.js`** (160 lines) + **`backend/talent/static/talent/admin_dashboard.css`**
  - **Role:** Server-rendered Admin Portal with 6 tabs (`admin-overview`, `admin-employees`, `admin-validations`, `admin-projects`, `admin-skills`, `my-profile`), 1-click completeness toggle (`/api/talent/employees/<id>/toggle-complete/`), feedback/reminder modal (`/employees/<id>/feedback/`), and competency review modal (`/competencies/<id>/validate/`).
- **`backend/talent/tests/`** (8 test modules run by `manage.py test talent`):
  - `test_auth_positive_negative.py` (102 lines): `AuthTests` — signup, duplicate username, password mismatch, missing fields, login positive/negative, logout, `/me/`.
  - `test_projects_crud.py` (91 lines): `ProjectCrudTests` — create, boundary fields, ordering, updates, cascade delete.
  - `test_competencies_evidence.py` (179 lines): `CompetencyEvidenceTests` — 3 dimensions, 6 rating levels, M2M project evidence, unique constraint, resubmit & downgrade re-approval flows.
  - `test_admin_feedback.py` (119 lines): `AdminFeedbackAndReviewTests` — feedback, completeness toggle, reminder complete/withdraw, approve/revise competency validation.
  - `test_certifications.py` (156 lines): `CertificationTests` — CRUD, lifetime validity, employee isolation, multipart `certificate_file` upload, `/certifications/parse/`.
  - `test_resume_parser.py` (44 lines): `ResumeParserApiTest` — text extraction, empty input `400`, `GET` `405`.
  - `test_ai_assistant.py` (137 lines): `AiResumeAssistantTests` — fallback `polish_summary` / `polish_project`, mocked `genai.GenerativeModel`, API exception fallback, `405`/`404`.
  - `test_week4_backend.py` (175 lines): `Week4BackendServicesTests` — customer resume redaction (SYS-08), `one_page_summary` caps, freshness thresholds (`FRESH`, `WARNING`, `OVERDUE`), `touch_profile_update`, PDF export (`detailed` & `onepage`) parsed back with `pypdf`.

---

### D. Backend `rmg` App (`backend/rmg/`)

- **`backend/rmg/models.py`** (74 lines): Defines `InternalProject`, `ProjectDemand` (with `required_skills` M2M to `talent.Skill`), and `ResourceAllocation` (FKs to `talent.EmployeeProfile`, `InternalProject`, `ProjectDemand`, plus `allocation_percentage` and `status`).
- **`backend/rmg/serializers.py`** (27 lines): `InternalProjectSerializer`, `ProjectDemandSerializer` (adds `project_name`), `ResourceAllocationSerializer` (adds `employee_name`, `project_name`).
- **`backend/rmg/views.py`** (21 lines): DRF `ModelViewSet`s (`InternalProjectViewSet`, `ProjectDemandViewSet`, `ResourceAllocationViewSet`).
- **`backend/rmg/urls.py`** (17 lines): Registers `projects`, `demands`, `allocations` on `DefaultRouter` under `/api/rmg/`.
- **`backend/rmg/admin.py`** (22 lines): Registers all 3 RMG models in Django Admin (`InternalProjectAdmin`, `ProjectDemandAdmin`, `ResourceAllocationAdmin`).
- **`backend/rmg/apps.py`** (5 lines) & **`backend/rmg/tests.py`** (2 lines): App config (`RmgConfig`) and placeholder test file.
- **`backend/rmg/migrations/0001_initial.py` & `0002_...py`**: Schema migrations for RMG models.

---

### E. Frontend Root, Config, Entry & API Layer (`frontend/`)

- **`frontend/package.json`** (27 lines): Scripts (`dev`, `build`, `lint`, `preview`), dependencies (`react`, `react-dom` `^19.3.1`), devDependencies (`vite`, `@vitejs/plugin-react`, `eslint`, `eslint-plugin-react-hooks`, `eslint-plugin-react-refresh`, `globals`, `@types/react*`).
- **`frontend/vite.config.js`** (20 lines): Runs dev server on port `5173` and proxies `/api` and `/media` to `http://127.0.0.1:8000` with `changeOrigin: true`.
- **`frontend/eslint.config.js`** (21 lines): Flat ESLint config for `**/*.{js,jsx}` extending JS recommended, React Hooks flat recommended, and React Refresh Vite rules.
- **`frontend/Dockerfile`** (23 lines): Multi-stage build — Stage 1 (`node:20-alpine`) runs `npm install` + `npm run build`; Stage 2 (`nginx:alpine`) copies `dist/` to `/usr/share/nginx/html` and `nginx.conf` to `/etc/nginx/conf.d/default.conf`, exposing port `80`.
- **`frontend/nginx.conf`** (18 lines): Serves static SPA with `try_files $uri $uri/ /index.html;` fallback and reverse-proxies `/api/` to `http://backend:8000/api/` with forwarding headers.
- **`frontend/index.html`** (13 lines): SPA HTML shell mounting `<div id="root"></div>` and loading `/src/main.jsx`.
- **`frontend/src/main.jsx`** (10 lines): Hydrates React 19 `createRoot` with `<StrictMode><App /></StrictMode>` and `index.css`.
- **`frontend/src/index.css`** (579 lines) & **`frontend/src/App.css`** (184 lines): Global design tokens (`--brand`, `--sidebar-bg`, cards, tables, badges, modals, print styles) and Vite template styles.

- **`frontend/src/App.jsx`** (188 lines)
  - **Role:** Top-level stateful orchestrator for the Engineer Portal.
  - **Key State & Handlers:**
    - Clears `localStorage`/`sessionStorage` on initial mount (`useEffect`) to enforce manual login.
    - State: `user`, `currentTab` (default `'validation-status'`), `roadmapOpen`, `feedbackMsg`, `projects`, `competencies`, `certifications`, `profileHealth`, `profile`.
    - Data loaders: `loadUserData(u)` fetches projects, competencies, certifications, and `refreshHealth(empId)` in parallel on login.
    - CRUD handlers: `handleAuthSuccess`, `handleLogout`, `handleSaveProfile`, `handleCompleteReminder`, `handleAddProject`, `handleUpdateProject`, `handleDeleteProject`, `handleAddOrUpdateRating`, `handleBulkAddRatings`, `handleDeleteRating`, `handleImportExtractedData`, `handleAddCertification`, `handleDeleteCertification`.
  - **Data Flow:** Child component event -> `App.jsx` handler -> `api.js` / `resumeApi.js` -> Django URL -> View/ViewSet -> Database (PostgreSQL / SQLite) -> state update + `refreshHealth()`.

- **`frontend/src/api.js`** (194 lines)
  - **Role:** Central HTTP client wrapping `fetch` with `credentials: 'include'`.
  - **Key Functions:**
    - `request(endpoint, options)`: Tries `/api/talent${endpoint}` first (proxied), falls back to `http://127.0.0.1:8000/api/talent${endpoint}` on network error or `404`.
    - Auth: `loginApi`, `signupApi`, `logoutApi`, `getMeApi`.
    - Profile: `updateProfileApi`, `completeReminderApi`.
    - Projects: `getProjectsApi`, `addProjectApi` (tries `/projects/add/` then `/experiences/`), `updateProjectApi` (`PATCH /experiences/:id/`), `deleteProjectApi`.
    - Skills/Competencies: `getSkillsApi`, `getCompetenciesApi`, `submitCompetencyRatingApi` (tries `/skills/add/` then `/competencies/`), `deleteCompetencyRatingApi`.
    - Certifications: `getCertificationsApi`, `parseCertificateApi` (`FormData` POST), `addCertificationApi` (uses `FormData` when `certificate_file instanceof File`, otherwise JSON), `deleteCertificationApi`.
    - Resume: `parseResumeApi` (falls back to `simulateResumeExtraction` on backend error).
    - Re-exports `aiResumeAssistApi`, `downloadResumePdfApi`, `getProfileHealthApi` from `./resumeApi` and `DEFAULT_SKILL_TAXONOMY`, `simulateResumeExtraction` from `./data/initialData`.

- **`frontend/src/resumeApi.js`** (49 lines)
  - **Role:** Extracted API module (keeps `api.js` under 200 lines) for Week 4 endpoints.
  - **Key Functions:** `fetchTalent`, `getProfileHealthApi(employeeId)`, `downloadResumePdfApi(employeeId, mode)` (downloads PDF blob via temporary `<a>` + `URL.createObjectURL`), `aiResumeAssistApi(payload)`.

- **`frontend/src/data/initialData.js`** (188 lines) & **`frontend/src/data/demoProjects.js`** (48 lines)
  - **Role:** Client-side skill taxonomy (`DEFAULT_SKILL_TAXONOMY` matching backend `DEFAULT_SKILLS`), `INITIAL_DEMO_PROJECTS`, `INITIAL_DEMO_COMPETENCIES`, `mapExtractedCompetencies`, `simulateResumeExtraction`, `SKILL_ALIASES`, and `parseSkillsFromText` (regex + delimiter tokenizer).

---

### F. Frontend Components (`frontend/src/components/`)

- **`frontend/src/components/index.js`** (41 lines): Barrel export file consumed by `App.jsx`.

#### Auth & Layout
- **`components/auth/Auth.jsx`** (110 lines): Switches between `LoginForm` and `SignupForm`, calls `loginApi`/`signupApi`, includes offline demo fallback on network failure.
- **`components/auth/LoginForm.jsx`** (47 lines): Controlled username/password form.
- **`components/auth/SignupForm.jsx`** (147 lines): Registration form capturing credentials + mandatory `employee_id`, `designation`, `department`.
- **`components/layout/Sidebar.jsx`** (86 lines): Left navigation rail with tab switching, pending validation badge (`pendingCount`), user avatar, and logout button.
- **`components/layout/TopNavbar.jsx`** (77 lines): Displays dynamic tab heading, 90-day freshness status pill (`FRESH`/`WARNING`/`OVERDUE`), `+ Update Profile` shortcut, and `Sign Out`.
- **`components/layout/RoadmapModal.jsx`** (107 lines): Modal displaying the 4-week `ENG-O01` to `ENG-O19` delivery roadmap.

#### Profile & Health
- **`components/profile/ProfileOverview.jsx`** (154 lines): Dashboard view showing admin feedback/reminder banner (`onCompleteReminder`), 4 KPI cards, `ProfileHealthCard`, editable identity form (`onSaveProfile`), and `ReadinessChecklist`.
- **`components/profile/ProfileHealthCard.jsx`** (88 lines): Renders 0–100 health score, grade badge (`EXCELLENT`/`GOOD`/`NEEDS ATTENTION`), 4 weighted progress bars (Completeness 40%, Validation 25%, Evidence 20%, Freshness 15%), and validation counts; computes client fallback if `health` API hasn't returned yet.
- **`components/profile/ReadinessChecklist.jsx`** (115 lines): Audits 5 readiness criteria including project-level information gaps (ENG-O12) and renders `Fix →` navigation links.
- **`components/profile/ProfileSetup.jsx`** (120 lines): Sub-tab container (`Upload Resume`, `Manual Entry`, `Personal Info`) coordinating `EmploymentHistoryCard` and `ManualEntryForm`.
- **`components/profile/EmploymentHistoryCard.jsx`** (86 lines) & **`components/profile/ManualEntryForm.jsx`** (63 lines): Forms for employment history and personal contact/bio fields.

#### Projects & Evidence Mapping
- **`components/projects/ProjectsManager.jsx`** (121 lines): Lists `ProjectCard` items and manages `ProjectFormModal` (add/edit) and `SkillMappingModal`.
- **`components/projects/ProjectCard.jsx`** (145 lines): Renders duration calculation, tech stack pills, ENG-O12 missing-field warnings (`infoGaps`), validation badge, and Edit/Map Skills/Delete buttons.
- **`components/projects/ProjectFormModal.jsx`** (150 lines): Modal form for creating/editing projects with quick taxonomy tag pills (ENG-O05) that toggle items in `technology_stack`.
- **`components/projects/SkillMappingModal.jsx`** (98 lines): Multi-select skill evidence modal pre-matched from `project.technology_stack`.

#### Skills & Validation
- **`components/skills/SkillsManager.jsx`** (180 lines): Manages Technical/Domain/Functional tabs, status filters (`ALL`, `PENDING`, `APPROVED`, `REJECTED`), `SkillsTable`, `SkillRatingModal`, and `BulkSkillModal`.
- **`components/skills/SkillsTable.jsx`** (89 lines): Displays skill code, name, self-assessed vs. approved rating, manager feedback callouts, linked project evidence, and Edit/Delete actions.
- **`components/skills/SkillRatingModal.jsx`** (160 lines): Single-skill rating modal showing previous manager feedback on `REJECTED`/`REVISED` skills, 6-level dropdown, project evidence checkboxes, and an inline warning if `ADVANCED`/`EXPERT` has 0 linked projects.
- **`components/skills/BulkSkillModal.jsx`** (191 lines): Batch-add modal with 2 modes — taxonomy checklist and LinkedIn/Naukri text paste with local `parseSkillsFromText` or Gemini `parseResumeApi` extraction.
- **`components/skills/ValidationStatus.jsx`** (193 lines): Default landing tab (`currentTab === 'validation-status'`); filters competencies (`All`, `Approved`, `Pending`, `Action Required`) and opens `EvidenceActionModal` for `Resubmit` or `+ Add Evidence`.
- **`components/skills/EvidenceActionModal.jsx`** (137 lines): Lets engineers adjust ratings, attach project evidence, and add clarification notes when resubmitting rejected/revised competencies.

#### Resume Ingestion, AI Coach & Customer Export
- **`components/resume/ResumeUpload.jsx`** (193 lines): Switches between `Extract from Existing Resume` (drag-and-drop file or paste text -> `parseResumeApi`) and `AI Resume Builder & Coach` (`AiResumeAssistant`).
- **`components/resume/ExtractedPreview.jsx`** (171 lines): Displays extracted projects and lets engineers accept/reject (`decisions` map) individual skills before clicking `Apply Selected`.
- **`components/resume/AiResumeAssistant.jsx`** (159 lines): Calls `aiResumeAssistApi` for `tailor_resume`, `polish_summary`, and `polish_project`; lets users apply polished summary to profile, save polished project fields, and add recommended skills.
- **`components/resume/ResumePreview.jsx`** (176 lines): Renders sanitized customer-ready resume in `Detailed` or `1-Page Executive Summary` mode (top 8 tech skills, 3 projects, 3 certs), triggers ReportLab PDF download via `downloadResumePdfApi`, and supports browser `window.print()`.

#### Certifications & Career Growth
- **`components/certification/certificate_manage.jsx`** (144 lines): Grid of certification cards showing `ACTIVE`/`LIFETIME`/`EXPIRED` status, file view link, verification URL, and delete action.
- **`components/certification/CertificationModal.jsx`** (164 lines): Add-certification modal supporting PDF/image upload with AI auto-fill (`parseCertificateApi`) and quick-select issuing organizations.
- **`components/growth/GapAnalysis.jsx`** (168 lines): Benchmarks current competencies (`approved_rating || self_assessed_rating`) against `TARGET_CAREER_PROFILES`, computing Role Fit % and per-skill level deltas (`MET`, `GAP`, `MISSING`), and toggles to `AdjacentSkills`.
- **`components/growth/AdjacentSkills.jsx`** (154 lines): Scans rated skills and project `technology_stack` against `ADJACENCY_RULES` to suggest transferable skills (with category filter and `+ Add to Profile`).
- **`components/growth/careerProfilesData.js`** (76 lines) & **`components/growth/adjacencyRulesData.js`** (133 lines): Static benchmark profiles, `RATING_LEVELS` (`0..5`), and skill adjacency graph data.

---

## 2. Tools, Libraries, Frameworks & Extensions Used

| Tool / Library / Extension | Where Used in Project | Why We Used It Here | Alternative Tools & 1-Line Viva Comparison |
| :--- | :--- | :--- | :--- |
| **Django (`>=5.0,<6.2`)** | `backend/core_api/`, `talent/`, `rmg/` | Batteries-included ORM, migrations, auth/sessions, admin panel, and server-side templates in one framework. | **FastAPI** or **Flask** — FastAPI is faster for pure async microservices, whereas Django gives us ORM, migrations, sessions, and `/admin/` out of the box. |
| **Django REST Framework (DRF)** | `serializers.py`, `viewsets.py`, `auth_views.py`, `rmg/views.py` | `ModelViewSet`, `DefaultRouter`, and `ModelSerializer` eliminate boilerplate CRUD code for 8 models. | **Django Ninja** — Django Ninja uses Pydantic-style type hints, while DRF is the industry standard with mature ViewSets and nested serializers. |
| **CsrfExemptSessionAuthentication** (`core_api/auth.py`) | `settings.py` (`REST_FRAMEWORK`) | Keeps Django session cookie auth working smoothly for SPA `fetch` calls without CSRF token mismatch across dev ports. | **JWT (`djangorestframework-simplejwt`)** — JWT is stateless for mobile/multi-domain APIs, whereas session cookies are simpler to revoke on logout (`SESSION_EXPIRE_AT_BROWSER_CLOSE`). |
| **django-cors-headers** | `backend/requirements.txt` | Listed for cross-origin support if frontend and backend run on separate origins without a reverse proxy. | **Vite Proxy / Nginx Reverse Proxy** — We rely primarily on same-origin proxying (`/api/*`), so CORS headers are an optional fallback. |
| **Google Gemini API (`google-generativeai`)** | `resume_parser.py`, `cert_parser.py`, `ai_resume_assistant.py` | Extracts structured JSON from unstructured resumes/certificates (including images) and tailors summaries/project impact text. | **OpenAI SDK** or **Local Ollama/SpaCy** — OpenAI has similar JSON prompting; Gemini offers native multimodal PDF/image input and fast `flash-lite` tiers, paired here with local regex fallbacks. |
| **pypdf** | `resume_parser.py`, `cert_parser.py`, `test_week4_backend.py` | Lightweight pure-Python PDF text extraction and test verification of exported PDFs. | **pdfplumber / PyMuPDF** — PyMuPDF is faster for complex layouts, while `pypdf` is pure Python with zero C-extension build issues in slim Docker images. |
| **ReportLab** | `resume_export_views.py` | Programmatically builds clean, deterministic, customer-ready PDFs (`detailed` and `onepage`) without needing a headless browser. | **WeasyPrint** or **Puppeteer** — WeasyPrint renders HTML/CSS to PDF but requires heavy system libraries (Cairo/Pango); ReportLab runs purely in Python. |
| **python-dotenv** | `backend/core_api/settings.py` | Loads `GEMINI_API_KEY` safely from `backend/.env` without hardcoding secrets in Git. | **django-environ** or **OS env vars only** — `python-dotenv` is minimal and works identically in local dev and Docker. |
| **Pydantic** | `backend/requirements.txt` | Installed as structured-data validation dependency (also a transitive requirement for modern AI/schema tooling). | **Marshmallow / DRF Serializers** — DRF serializers handle our HTTP layer, while Pydantic is used for typed schema validation. |
| **PostgreSQL 16 + `psycopg[binary]>=3.1.0`** | `backend/core_api/settings.py`, `backend/requirements.txt`, `docker-compose.yml` | Primary relational DB for containerized/production runs (`postgres:16-alpine` service + `psycopg` v3 binary driver) when `POSTGRES_DB` is set. | **SQLite** or **MySQL** — PostgreSQL handles concurrent multi-worker writes, stricter types, and production workloads cleanly compared to file-locked SQLite. |
| **SQLite (`db.sqlite3` fallback)** | `backend/core_api/settings.py` | Automatic zero-config fallback when `POSTGRES_DB` is unset, keeping unit tests and quick local runs fast without a DB server. | **PostgreSQL** — Same Django ORM models/migrations work across both engines seamlessly. |
| **Python `zipfile` + `xml.etree.ElementTree`** | `resume_parser.py` | Reads `word/document.xml` inside `.docx` archives directly using the Python stdlib, avoiding extra dependencies. | **python-docx** — `python-docx` gives richer paragraph/table formatting, whereas stdlib XML extraction keeps the image smaller and simpler. |
| **React 19 (`react`, `react-dom`)** | `frontend/src/` | Component-based UI with hooks (`useState`, `useMemo`, `useEffect`) for dynamic tabs, modals, and instant filtering. | **Vue 3** or **Angular** — Vue has a gentler template syntax and Angular is full-featured/opinionated; React has the largest ecosystem and clean unidirectional state flow. |
| **Vite (`^8.3.6`) + `@vitejs/plugin-react`** | `frontend/package.json`, `frontend/vite.config.js` | Instant HMR dev server with built-in `/api` & `/media` proxy and fast production ES bundling (`dist/`). | **Create React App (Webpack)** or **Next.js** — CRA is deprecated/slower; Next.js adds SSR we don't need since Django serves our API. |
| **Browser `fetch` API** | `frontend/src/api.js`, `frontend/src/resumeApi.js` | Zero-bundle-size HTTP client supporting JSON, `FormData` file uploads, and PDF `blob()` downloads. | **Axios** or **TanStack Query** — Axios adds automatic interceptors/timeouts; native `fetch` keeps `package.json` dependency-free. |
| **ESLint 10 + React Hooks/Refresh Plugins** | `frontend/eslint.config.js` | Catches React hook dependency bugs, unused vars, and Fast Refresh issues at lint time. | **Biome** or **TSLint (deprecated)** — Biome is faster in Rust, while ESLint has official React Hook and Vite plugins. |
| **Flake8** | `.github/workflows/ci.yml` | Enforces zero critical syntax/undefined-name errors (`E9,F63,F7,F82`) and flags functions exceeding McCabe complexity `10` or 120 chars. | **Pylint** or **Black** — Pylint is stricter/slower; Flake8 gives fast CI syntax + complexity gating. |
| **Ruff** | `backend/ruff.toml` | Fast Python linter configured for 120-char line length while ignoring Django migration boilerplate. | **Flake8 + isort** — Ruff replaces multiple Python linters in Rust with 10–100x faster local feedback. |
| **Coverage.py** | `.github/workflows/ci.yml` | Measures unit-test line coverage on `talent` and fails CI if coverage drops below `60%`. | **pytest-cov** — `pytest-cov` wraps Coverage.py for pytest; running `coverage` directly integrates cleanly with Django's `manage.py test`. |
| **Docker & Docker Compose** | `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile` | Packages backend and frontend with pinned runtimes (`python:3.11-slim`, `node:20-alpine`, `nginx:alpine`) and healthchecks. | **Podman** or **Kubernetes** — Podman is daemonless Docker; Kubernetes adds orchestration/auto-scaling when moving beyond single-host Compose. |
| **Nginx (`nginx:alpine`)** | `frontend/Dockerfile`, `frontend/nginx.conf` | Serves the built React static bundle efficiently and reverse-proxies `/api/` to `backend:8000` on the same origin. | **Caddy** or **Apache / Traefik** — Caddy gives automatic HTTPS; Nginx is lightweight, industry-standard, and tiny on Alpine. |
| **GitHub Actions** | `.github/workflows/ci.yml` | Automates Flake8, Django tests + Coverage, Vite build, and Docker Compose smoke healthchecks on every push/PR. | **GitLab CI** or **Jenkins** — Jenkins requires self-hosting; GitHub Actions integrates natively with GitHub PRs and artifact storage. |
| **Prettier (`.prettierignore`)** | `.prettierignore` | Ensures consistent JS/JSX/CSS/Markdown formatting in developer editors. | **Biome formatter** — Prettier is the widest standard across JS/HTML/CSS ecosystems. |

---

## 3. Examples of Modifying Existing Functions

### Example 1 — Backend (Django): `competency_validate(request, pk)` in `backend/talent/portal_views.py`

**What it currently does (lines 55–84):**
Accepts `POST` or `GET` to approve, reject, or revise a `CompetencyRating` by primary key (`pk`), updates `validation_status`, `approved_rating`, and `manager_feedback`, saves the record, and returns JSON (for AJAX/API) or redirects to `/dashboard/?tab=admin-validations`.

**Realistic Viva Change Request:**
> *"During a manager review, prevent non-staff users from hitting `/competencies/<pk>/validate/`, require a written `feedback` reason whenever a manager rejects a skill, and bump the employee's `last_substantive_update` timestamp so Profile Health reflects the review."*

**Before (`backend/talent/portal_views.py`):**
```python
@csrf_exempt
def competency_validate(request, pk):
    """Update competency validation status, manager notes, and accept approved_rating from admin."""
    if request.method in ['POST', 'GET']:
        comp = get_object_or_404(CompetencyRating, id=pk)
        data = parse_body(request) if request.method == 'POST' else request.GET
        action = str(data.get('action') or request.GET.get('action', 'approve')).lower()
        feedback = data.get('feedback') or data.get('manager_feedback') or request.GET.get('feedback', '')
        approved_rating = data.get('approved_rating') or request.GET.get('approved_rating', '')
        if action in ['approve', 'approved']:
            comp.validation_status = 'APPROVED'
            comp.approved_rating = approved_rating or comp.self_assessed_rating
            comp.manager_feedback = feedback or 'Approved by administrator.'
        elif action in ['reject', 'rejected']:
            comp.validation_status = 'REJECTED'
            comp.approved_rating = None
            comp.manager_feedback = feedback or 'Needs further project evidence.'
        elif action in ['revise', 'revised']:
            comp.validation_status = 'REVISED'
            comp.approved_rating = approved_rating or comp.self_assessed_rating
            comp.manager_feedback = feedback or 'Rating revised with manager feedback.'
        if feedback: comp.manager_feedback = feedback
        comp.save()
        messages.success(request, f'Skill "{comp.skill.name}" for {comp.employee.user.username} marked as {comp.validation_status}.')
        if request.headers.get('X-Requested-With') == 'XMLHttpRequest' or is_api_request(request):
            return JsonResponse({
                'message': f'Rating {comp.validation_status.lower()}.', 'status': comp.validation_status,
                'rating': comp.approved_rating, 'feedback': comp.manager_feedback, 'competency': CompetencyRatingSerializer(comp).data
            })
    return redirect('/dashboard/?tab=admin-validations')
```

**After (Modified Version):**
```python
@csrf_exempt
def competency_validate(request, pk):
    """Update competency validation status, manager notes, and accept approved_rating from admin."""
    if request.user.is_authenticated and not (request.user.is_staff or request.user.is_superuser):
        return JsonResponse({'error': 'Unauthorized: Manager/Admin access required.'}, status=403)
    if request.method in ['POST', 'GET']:
        comp = get_object_or_404(CompetencyRating, id=pk)
        data = parse_body(request) if request.method == 'POST' else request.GET
        action = str(data.get('action') or request.GET.get('action', 'approve')).lower()
        feedback = (data.get('feedback') or data.get('manager_feedback') or request.GET.get('feedback', '')).strip()
        approved_rating = data.get('approved_rating') or request.GET.get('approved_rating', '')
        if action in ['reject', 'rejected'] and not feedback:
            return JsonResponse({'error': 'Manager feedback is required when rejecting a skill.'}, status=400)
        if action in ['approve', 'approved']:
            comp.validation_status = 'APPROVED'
            comp.approved_rating = approved_rating or comp.self_assessed_rating
            comp.manager_feedback = feedback or 'Approved by administrator.'
        elif action in ['reject', 'rejected']:
            comp.validation_status = 'REJECTED'
            comp.approved_rating = None
            comp.manager_feedback = feedback
        elif action in ['revise', 'revised']:
            comp.validation_status = 'REVISED'
            comp.approved_rating = approved_rating or comp.self_assessed_rating
            comp.manager_feedback = feedback or 'Rating revised with manager feedback.'
        comp.save()
        touch_profile_update(comp.employee)
        messages.success(request, f'Skill "{comp.skill.name}" for {comp.employee.user.username} marked as {comp.validation_status}.')
        if request.headers.get('X-Requested-With') == 'XMLHttpRequest' or is_api_request(request):
            return JsonResponse({
                'message': f'Rating {comp.validation_status.lower()}.', 'status': comp.validation_status,
                'rating': comp.approved_rating, 'feedback': comp.manager_feedback, 'competency': CompetencyRatingSerializer(comp).data
            })
    return redirect('/dashboard/?tab=admin-validations')
```

**Why each line changed:**
1. **Role guard (`is_staff or is_superuser`):** Prevents a logged-in regular engineer from calling `/competencies/<id>/validate/` to self-approve their own rating (mirrors `send_employee_feedback` in `feedback_views.py`).
2. **`.strip()` + rejection validation (`400`):** Ensures whitespace-only feedback cannot bypass the rule and enforces actionable manager comments before setting `REJECTED`.
3. **`touch_profile_update(comp.employee)`:** Reuses the helper from `profile_health_views.py` so `last_substantive_update` stays in sync whenever a manager validates a competency.

---

### Example 2 — Frontend (React): `handleAddProject(p)` in `frontend/src/App.jsx`

**What it currently does (lines 73–77):**
Calls `addProjectApi(...)` with `employee` ID. If the API call fails, the `catch` block silently inserts a temporary object with `id: Date.now()` into React `projects` state and still displays `"Project ... added."` and calls `refreshHealth()`.

**Realistic Viva Change Request:**
> *"If the backend rejects a project submission (e.g., validation error or server offline), stop creating a fake client-side project with `Date.now()`—because editing/deleting that fake ID later will 404—and instead show an error message to the user."*

**Before (`frontend/src/App.jsx` lines 73–77):**
```jsx
  const handleAddProject = async (p) => {
    try { const c = await addProjectApi({ ...p, employee: profile?.id || user?.profile?.id }); setProjects([c, ...projects]) }
    catch { setProjects([{ ...p, id: Date.now() }, ...projects]) }
    notify(`Project "${p.project_name}" added.`); refreshHealth()
  }
```

**After (Modified Version):**
```jsx
  const handleAddProject = async (p) => {
    try {
      const created = await addProjectApi({ ...p, employee: profile?.id || user?.profile?.id })
      setProjects((prev) => [created, ...prev])
      notify(`Project "${created.project_name || p.project_name}" added.`)
      refreshHealth()
    } catch (err) {
      console.error('Failed to add project:', err)
      notify(err?.message || 'Failed to save project to server. Please try again.')
    }
  }
```

**Why each line changed:**
1. **Removed `catch { setProjects([{ ...p, id: Date.now() }, ...]) }`:** A `Date.now()` ID does not exist in the database, so subsequent `PATCH /api/talent/experiences/<id>/` calls would fail.
2. **Functional updater `setProjects((prev) => [created, ...prev])`:** Avoids stale closure bugs if two updates happen close together.
3. **Moved `notify(...)` and `refreshHealth()` inside `try`:** Success toast and `/profile/health/` refresh only trigger after the server confirms persistence (`201 Created`).
4. **Surfaced `err.message` in `catch`:** `request()` in `api.js` already parses `errData.error || errData.detail`, so passing `err.message` to `notify()` shows the real server validation error.

---

## 4. Step-by-Step Method to Add a New Feature (Under the 200-Line Rule)

Suppose an interviewer asks you to add an **Availability Status** feature (`AVAILABLE`, `PARTIALLY_AVAILABLE`, `ALLOCATED`, `ON_LEAVE`) to `EmployeeProfile` so engineers can update their bench availability and managers can see it.

> **Crucial Codebase Constraint (200-Line Rule):** Every `.py`, `.js`, and `.jsx` source file in this project is kept `<= 200` lines. Notice that `backend/talent/portal_views.py` is already at **200 lines** and `frontend/src/api.js` is at **194 lines**. Below is how you add the feature cleanly without breaking the 200-line limit.

### Step 1: Backend Model (`backend/talent/models.py`) + Migrations
1. In `backend/talent/models.py` (currently 158 lines -> ~166 lines after edit), add the choice tuple and field to `EmployeeProfile`:
   ```python
   AVAILABILITY_STATUS_CHOICES = [
       ('AVAILABLE', 'Available / On Bench'),
       ('PARTIALLY_AVAILABLE', 'Partially Available'),
       ('ALLOCATED', 'Fully Allocated'),
       ('ON_LEAVE', 'On Leave'),
   ]
   ```
   Inside `class EmployeeProfile(models.Model)`:
   ```python
   availability_status = models.CharField(
       max_length=25, choices=AVAILABILITY_STATUS_CHOICES, default='AVAILABLE'
   )
   ```
2. Generate and apply the database migration:
   ```powershell
   cd backend
   python manage.py makemigrations talent
   python manage.py migrate
   ```

### Step 2: Serializer & Validation (`backend/talent/serializers.py`)
`backend/talent/serializers.py` is 102 lines. `EmployeeProfileSerializer` already declares `fields = '__all__'`, so `availability_status` is automatically serialized. Add a readable label or explicit choice validation if desired:
```python
class EmployeeProfileSerializer(serializers.ModelSerializer):
    availability_label = serializers.CharField(source='get_availability_status_display', read_only=True)
    # ... existing fields ...

    def validate_availability_status(self, value):
        valid = {choice[0] for choice in AVAILABILITY_STATUS_CHOICES}
        if value not in valid:
            raise serializers.ValidationError('Invalid availability status.')
        return value
```

### Step 3: Backend View & Endpoint (`views.py` / `urls.py` / Modular Controller)
Because `backend/talent/portal_views.py` is already **200 lines**, **do not bloat it**—follow the project's modular pattern (`feedback_views.py`, `profile_health_views.py`) by creating a focused file or extending `EmployeeProfileViewSet`:
- **Option A (New controller file):** Create `backend/talent/availability_views.py` (~35 lines) with `update_availability_view(request)` that resolves the profile via `resolve_profile`, validates against `AVAILABILITY_STATUS_CHOICES`, saves, calls `touch_profile_update(profile)`, and returns `JsonResponse`.
- Re-export `update_availability_view` in `backend/talent/views.py` (64 lines), and register the route in `backend/talent/urls.py` (73 lines):
  ```python
  path('profile/availability/', update_availability_view, name='update_availability'),
  ```
- **Option B (Existing `portal_views.py` + `viewsets.py`):** Because `EmployeeProfileViewSet` (`viewsets.py`, 127 lines) is a `ModelViewSet`, `PATCH /api/talent/employees/<id>/` already supports updating `availability_status` out of the box if `perform_update` calls `touch_profile_update(obj)`.

### Step 4: Frontend API Call (`frontend/src/api.js` / `resumeApi.js`)
Because `frontend/src/api.js` is **194 lines** (only 6 lines of headroom), follow the same split pattern used when `resumeApi.js` was created:
1. Add `updateAvailabilityApi(employeeId, availabilityStatus)` in `frontend/src/resumeApi.js` (49 lines -> ~58 lines) or a new `frontend/src/profileApi.js`:
   ```javascript
   export async function updateAvailabilityApi(employeeId, availabilityStatus) {
     const res = await fetchTalent('/profile/availability/', {
       method: 'POST',
       headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
       body: JSON.stringify({ employee: employeeId, availability_status: availabilityStatus }),
     })
     return res.json()
   }
   ```
2. Re-export it on the existing export line in `frontend/src/api.js` (stays <= 195 lines):
   ```javascript
   export { aiResumeAssistApi, downloadResumePdfApi, getProfileHealthApi, updateAvailabilityApi } from './resumeApi'
   ```

### Step 5: Frontend UI Component (`frontend/src/components/...` & `App.jsx`)
Keep `App.jsx` (188 lines) and `ProfileOverview.jsx` (154 lines) under 200 lines by creating a small, reusable UI component:
1. Create `frontend/src/components/profile/AvailabilitySelector.jsx` (~50 lines) rendering a `<select>` or status pill (`AVAILABLE`, `PARTIALLY_AVAILABLE`, `ALLOCATED`, `ON_LEAVE`) and invoking an `onChangeStatus` callback.
2. Export it in `frontend/src/components/index.js` (41 lines).
3. Wire a compact handler `handleUpdateAvailability` in `frontend/src/App.jsx` (~5 lines, keeping `App.jsx` ~193 lines) and pass it to `ProfileOverview.jsx` (which renders `<AvailabilitySelector />`).

### Step 6: Unit Test & Full Verification
1. **Write targeted tests** in a new file `backend/talent/tests/test_availability.py` (< 200 lines) testing valid updates, invalid status `400`, and `last_substantive_update` refresh.
2. **Run backend tests, coverage & Flake8** (matching `.github/workflows/ci.yml`):
   ```powershell
   cd backend
   flake8 . --count --select=E9,F63,F7,F82 --show-source --statistics
   flake8 . --count --exit-zero --max-complexity=10 --max-line-length=120 --statistics
   coverage run --source='talent' manage.py test talent --verbosity=2
   coverage report -m --fail-under=60
   ```
3. **Run frontend lint & production build**:
   ```powershell
   cd frontend
   npm run lint
   npm run build
   ```
4. **Verify 200-line rule** across all `.py`, `.js`, and `.jsx` files before committing.
