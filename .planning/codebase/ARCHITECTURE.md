<!-- refreshed: 2026-12-07 -->
# Architecture

**Analysis Date:** 2026-12-07

## System Overview

```text
┌────────────────────────────────────────────────────────────────────┐
│                       Presentation Layer                           │
├───────────────────────────┬────────────────────────────────────────┤
│  Engineer Portal (SPA)    │   Admin & RMG Portal (Server-Rendered) │
│ `frontend/src/App.jsx`    │  `backend/talent/templates/talent/`    │
│ `frontend/src/api.js`     │  `backend/talent/static/talent/`       │
└─────────────┬─────────────┴───────────────────┬────────────────────┘
              │ /api/talent/* (Vite / Nginx)    │ Django Form POST/GET
              ▼                                 ▼
┌────────────────────────────────────────────────────────────────────┐
│                      Django / DRF API & Views                      │
│  `backend/core_api/urls.py` → `backend/talent/urls.py`             │
│                             → `backend/rmg/urls.py`                │
├───────────────────────────┬───────────────────┬────────────────────┤
│  DRF ViewSets             │  Modular Views    │  AI Parsers        │
│ `backend/talent/          │ `backend/talent/  │ `backend/talent/   │
│  viewsets.py`             │  portal_views.py` │  resume_parser.py` │
│ `backend/rmg/views.py`    │ `auth_views.py`   │ `cert_parser.py`   │
│                           │ `feedback_views.py`                    │
└─────────────┬─────────────┴───────────────────┴─────────┬──────────┘
              │                                           │
              ▼                                           ▼
┌────────────────────────────────────┐   ┌───────────────────────────┐
│   Persistence & Media Storage      │   │  External AI Service      │
│  `backend/db.sqlite3` (Django ORM) │   │  Google Gemini SDK        │
│  `backend/media/certificates/`     │   │  (`google.generativeai`)  │
└────────────────────────────────────┘   └───────────────────────────┘
```

## Component Responsibilities

| Component | Responsibility | File |
|-----------|----------------|------|
| Engineer SPA Shell | Tab navigation, auth gating, top-level client state for profile, projects, competencies, and certifications | `frontend/src/App.jsx` |
| Frontend API Client | Fetch wrapper targeting `/api/talent/*` with direct `http://127.0.0.1:8000` fallback and endpoint fallback logic | `frontend/src/api.js` |
| Root URL Router | Maps root admin/portal URLs and includes `/api/talent/` and `/api/rmg/` API sub-routers | `backend/core_api/urls.py` |
| Talent Domain Models | Defines `EmployeeProfile`, `Skill`, `ProjectExperience`, `CompetencyRating`, and `Certification` | `backend/talent/models.py` |
| RMG Domain Models | Defines `InternalProject`, `ProjectDemand`, and `ResourceAllocation` linked to `talent` models | `backend/rmg/models.py` |
| Talent DRF ViewSets | REST CRUD endpoints for employees, skills, experiences, competencies, and certifications | `backend/talent/viewsets.py` |
| Talent Modular Controllers | Re-exports auth, portal, feedback, health, customer resume, and parser views | `backend/talent/views.py` |
| RMG DRF ViewSets | REST CRUD endpoints for internal projects, demands, and allocations | `backend/rmg/views.py` |
| AI Extraction Services | Extracts structured projects, skills, and certificate metadata via Gemini API with regex fallbacks | `backend/talent/resume_parser.py`, `backend/talent/cert_parser.py` |
| Profile Health & Resume Builder | Computes 90-day freshness/readiness scores and customer-ready resume JSON payloads | `backend/talent/profile_health_views.py`, `backend/talent/customer_resume_views.py` |

## Pattern Overview

**Overall:** Hybrid Decoupled React SPA + Server-Rendered Django Admin Monolith

**Key Characteristics:**
- **Dual UI Architecture:** Employees (Actor 1) interact with a React 19 + Vite Single Page Application (`frontend/src/App.jsx`), while administrators/managers use server-rendered Django templates (`backend/talent/templates/talent/dashboard.html`, `backend/talent/templates/talent/admin_login.html`) enhanced with vanilla JS (`backend/talent/static/talent/admin_dashboard.js`).
- **Dual API Surface in `talent`:** The `talent` app exposes both standard Django REST Framework `ModelViewSet` routes (`backend/talent/viewsets.py`) and legacy/hybrid `@csrf_exempt` function-based views (`backend/talent/portal_views.py`, `backend/talent/auth_views.py`, `backend/talent/feedback_views.py`) that handle both HTML form submissions and JSON API calls via `is_api_request()`.
- **Graceful Client & AI Fallbacks:** Both AI extraction (`backend/talent/resume_parser.py`, `backend/talent/cert_parser.py`) and frontend API/auth handlers (`frontend/src/api.js`, `frontend/src/components/auth/Auth.jsx`) degrade to regex/client heuristics or local demo state when external services or backend endpoints are unavailable.

## Layers

**Presentation Layer (React SPA):**
- Purpose: Renders the Engineer Portal UI (authentication, profile setup, project portfolio, 3-dimension skill rating, AI resume upload, gap analysis, certifications, and resume preview).
- Location: `frontend/src/App.jsx`, `frontend/src/components/`
- Contains: Feature-grouped React components, domain benchmark data (`frontend/src/data/`, `frontend/src/components/growth/`), and CSS (`frontend/src/index.css`, `frontend/src/App.css`).
- Depends on: `frontend/src/api.js`, `frontend/src/data/initialData.js`.
- Used by: End-user browser via Vite dev server (port `5173`) or Nginx container (port `3000`/`80`).

**Presentation Layer (Django Admin Portal):**
- Purpose: Renders the staff/superuser management console for validating pending competencies/projects, sending employee reminders, inspecting certifications, and viewing RMG demands.
- Location: `backend/talent/templates/talent/`, `backend/talent/static/talent/`
- Contains: HTML templates (`admin_login.html`, `dashboard.html`) and DOM tab/filter scripts (`admin_dashboard.js`).
- Depends on: Context injected by `dashboard_view` in `backend/talent/portal_views.py`.
- Used by: Staff and superusers at `/admin-login/` and `/dashboard/`.

**Service / API Transport Layer:**
- Purpose: Routes HTTP requests, performs session authentication, parses JSON/multipart payloads, and delegates to views or DRF serializers.
- Location: `backend/core_api/urls.py`, `backend/core_api/auth.py`, `backend/talent/urls.py`, `backend/rmg/urls.py`, `frontend/src/api.js`
- Contains: URL patterns, `DefaultRouter` registrations, `CsrfExemptSessionAuthentication`, and `request()` fetch wrapper.
- Depends on: Django middleware (`backend/core_api/settings.py`), Vite/Nginx `/api/` proxy (`frontend/vite.config.js`, `frontend/nginx.conf`).
- Used by: SPA client and Admin HTML forms.

**Domain & Business Logic Layer:**
- Purpose: Enforces profile completeness, validation status transitions (`DRAFT`/`PENDING`/`APPROVED`/`REJECTED`/`REVISED`), freshness/health scoring, taxonomy seeding, and AI document parsing.
- Location: `backend/talent/viewsets.py`, `backend/talent/portal_views.py`, `backend/talent/feedback_views.py`, `backend/talent/profile_health_views.py`, `backend/talent/customer_resume_views.py`, `backend/talent/resume_parser.py`, `backend/talent/cert_parser.py`, `backend/talent/taxonomy_skill_data.py`
- Contains: ViewSets, view controllers, `compute_profile_health()`, `build_customer_resume_payload()`, `ensure_skills_seeded()`, and Gemini prompts/fallbacks.
- Depends on: `talent.models`, `talent.serializers`, `google.generativeai`, `pypdf`.
- Used by: API and portal URL routes.

**Data & Serialization Layer:**
- Purpose: Maps domain entities to SQLite via Django ORM and transforms records into JSON payloads.
- Location: `backend/talent/models.py`, `backend/talent/serializers.py`, `backend/rmg/models.py`, `backend/rmg/serializers.py`
- Contains: ORM models, `ModelSerializer` subclasses, computed `SerializerMethodField` metrics, and `to_internal_value` normalizations.
- Depends on: `django.db.models`, `django.contrib.auth.models.User`, `rest_framework.serializers`.
- Used by: Views, ViewSets, and Django Admin (`backend/talent/admin.py`, `backend/rmg/admin.py`).

## Data Flow

### Primary Request Path (Engineer SPA → Django API → SQLite)

1. User authenticates in `Auth` (`frontend/src/components/auth/Auth.jsx:11-24`), calling `loginApi()` (`frontend/src/api.js:43-45`) which sends `POST /api/talent/login/` with `credentials: 'include'`.
2. Vite (`frontend/vite.config.js:9-13`) or Nginx (`frontend/nginx.conf:11-17`) proxies `/api/*` to Django (`backend/core_api/urls.py:36`), invoking `login_page` (`backend/talent/auth_views.py:23-69`), which calls `django.contrib.auth.login()` to set a session cookie and returns serialized `EmployeeProfile` JSON.
3. `App.jsx` (`frontend/src/App.jsx:21-34`) stores `user` and `profile` in React state and triggers `loadUserData(d)` to fetch `/api/talent/experiences/?employee=<id>`, `/api/talent/competencies/?employee=<id>`, and `/api/talent/certifications/?employee=<id>` from `backend/talent/viewsets.py`.
4. Subsequent mutations (e.g., adding a competency rating via `handleAddOrUpdateRating` in `frontend/src/App.jsx:88-111`) call `submitCompetencyRatingApi()` (`frontend/src/api.js:117-126`), hitting `skill_add` (`backend/talent/portal_views.py:160-186`) or `CompetencyRatingViewSet` (`backend/talent/viewsets.py:73-98`), updating `CompetencyRating`, linking `ProjectExperience` M2M rows, calling `touch_profile_update()`, and returning JSON.

### AI Resume & Certificate Ingestion Flow

1. User uploads a PDF/DOCX/text resume in `ResumeUpload` (`frontend/src/components/resume/ResumeUpload.jsx:30-42`), calling `parseResumeApi()` (`frontend/src/api.js:172-191`) → `POST /api/talent/resume/parse/`.
2. `resume_parse_view` (`backend/talent/resume_parser.py:112-136`) extracts text via `pypdf`/`zipfile` XML parsing (`extract_text_from_file`), invokes `call_gemini_extraction()` with `TAXONOMY_NAMES` (or `fallback_regex_parse()` if `GEMINI_API_KEY` is missing or all `GEMINI_MODELS` fail), and enriches skill codes via `enrich_skills_with_codes()`.
3. For certificates, `parseCertificateApi()` (`frontend/src/api.js:142-146`) posts multipart form data to `cert_parse_view` (`backend/talent/cert_parser.py:103-118`), which extracts PDF text or sends raw image/PDF bytes to Gemini, falling back to `fallback_cert_parse()`.

### Admin Validation & Feedback Flow

1. Staff logs in at `/admin-login/` (`backend/talent/admin_auth_views.py:21-53`) and loads `/dashboard/` (`backend/talent/portal_views.py:34-53`), which seeds the 31 default taxonomy skills via `ensure_skills_seeded()` and renders `dashboard.html`.
2. Admin actions POST to `competency_validate`, `project_validate` (`backend/talent/portal_views.py:56-96`), `send_employee_feedback`, `toggle_profile_completeness`, or `withdraw_employee_reminder` (`backend/talent/feedback_views.py:21-164`), updating `EmployeeProfile`, `CompetencyRating`, or `ProjectExperience` in SQLite.

**State Management:**
- Frontend state is held in top-level React `useState` hooks inside `App.jsx` (`user`, `profile`, `projects`, `competencies`, `certifications`, `currentTab`, `feedbackMsg`). `App.jsx:19` explicitly clears `localStorage` and `sessionStorage` for `talent_rmg_user` on mount to force manual sign-in, matching `SESSION_EXPIRE_AT_BROWSER_CLOSE = True` in `backend/core_api/settings.py:142`.
- Backend state persists in `backend/db.sqlite3` and uploaded certificate files under `backend/media/certificates/`.

## Key Abstractions

**`CsrfExemptSessionAuthentication`:**
- Purpose: Preserves Django session cookie authentication for SPA `fetch` requests without requiring CSRF token headers on DRF endpoints.
- Examples: `backend/core_api/auth.py`, configured in `backend/core_api/settings.py:145-150`.
- Pattern: Subclasses DRF `SessionAuthentication` and overrides `enforce_csrf()` as a no-op.

**Dual-Mode Request Handlers (`is_api_request`):**
- Purpose: Allows single controller functions to serve both Django template form submissions (redirecting with `messages`) and React SPA calls (returning `JsonResponse`).
- Examples: `backend/talent/auth_views.py:17-20`, `backend/talent/portal_views.py`, `backend/talent/feedback_views.py`.
- Pattern: Inspects `Accept`, `Content-Type`, and `/api/` path prefix via `is_api_request(request)` and `parse_body(request)`.

**Taxonomy Seeding & Normalization:**
- Purpose: Guarantees a canonical 31-skill taxonomy across `TECHNICAL`, `DOMAIN`, and `FUNCTIONAL` dimensions on both client and server.
- Examples: `backend/talent/taxonomy_skill_data.py`, `frontend/src/data/initialData.js`.
- Pattern: `ensure_skills_seeded()` idempotently runs `Skill.objects.get_or_create(skill_code=...)`, mirrored by `DEFAULT_SKILL_TAXONOMY` on the frontend.

**Profile Health & Freshness Engine:**
- Purpose: Calculates weighted readiness (`0.40 * completeness + 0.25 * validation + 0.20 * evidence + 0.15 * freshness`) and 90-day staleness thresholds.
- Examples: `backend/talent/profile_health_views.py:16-107`, `backend/talent/serializers.py:23-38`.
- Pattern: Pure helper functions (`get_freshness_metrics`, `compute_profile_health`) consumed by both `EmployeeProfileSerializer` fields and `profile_health_view`.

## Entry Points

**Backend CLI / Management Entry:**
- Location: `backend/manage.py`
- Triggers: `python manage.py runserver`, `migrate`, `test`.
- Responsibilities: Sets `DJANGO_SETTINGS_MODULE='core_api.settings'` and dispatches Django CLI commands.

**Backend WSGI / ASGI Applications:**
- Location: `backend/core_api/wsgi.py`, `backend/core_api/asgi.py`
- Triggers: Production/container WSGI or ASGI servers.
- Responsibilities: Exposes `application` callable configured with `core_api.settings`.

**Frontend SPA Entry:**
- Location: `frontend/src/main.jsx` → `frontend/src/App.jsx`
- Triggers: Browser load of `frontend/index.html`.
- Responsibilities: Mounts React `StrictMode` root into `#root` and renders `<Auth />` until authenticated, then renders the portal shell.

**Containerized Entry (`docker-compose.yml`):**
- Location: `docker-compose.yml`, `backend/Dockerfile`, `frontend/Dockerfile`, `frontend/nginx.conf`
- Triggers: `docker compose up`.
- Responsibilities: Runs Django backend on port `8000` (healthchecked at `/api/talent/dashboard/`) and Nginx-served frontend on port `3000` (proxying `/api/` to `backend:8000`).

## Architectural Constraints

- **Session & Proxy Coupling:** The SPA relies on `credentials: 'include'` session cookies (`frontend/src/api.js:12`) and same-origin `/api/` proxying (`frontend/vite.config.js:10-13`, `frontend/nginx.conf:11-17`); `frontend/src/api.js:27-32` falls back to `http://127.0.0.1:8000/api/talent` if `/api/talent` returns `404` or fails, though `django-cors-headers` (listed in `backend/requirements.txt:3`) is not enabled in `INSTALLED_APPS` or `MIDDLEWARE` in `backend/core_api/settings.py`.
- **SQLite Concurrency:** `backend/core_api/settings.py:85-90` configures local `sqlite3` (`backend/db.sqlite3`), which limits concurrent write throughput compared to PostgreSQL.
- **RMG App Isolation:** `backend/rmg/` provides models, serializers, ViewSets, and admin registration (`InternalProject`, `ProjectDemand`, `ResourceAllocation`) mounted at `/api/rmg/`, but `frontend/src/api.js` and `frontend/src/App.jsx` do not yet call `/api/rmg/` endpoints.
- **AI Model Configuration:** `backend/talent/resume_parser.py:19` and `backend/talent/cert_parser.py:14` hardcode `GEMINI_MODELS = ['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.1-flash-lite']` and read `settings.GEMINI_API_KEY` from `backend/.env` (`backend/core_api/settings.py:32-33`).

## Anti-Patterns

### Weak Authentication & Implicit First-Profile Fallback

**What happens:** Several views are decorated with `@csrf_exempt` without `@login_required` or DRF permission classes, and `get_target_profile()` (`backend/talent/portal_views.py:22-31`), `resolve_profile()` (`backend/talent/customer_resume_views.py:7-25`), and unauthenticated ViewSet `get_queryset()` branches (`backend/talent/viewsets.py:45-54,77-86,106-115`) fall back to `EmployeeProfile.objects.first()` or `.all()` when `request.user` is anonymous. Similarly, `send_employee_feedback` and `withdraw_employee_reminder` (`backend/talent/feedback_views.py:29,139`) only block non-staff users if `request.user.is_authenticated` is true.
**Why it's wrong:** Unauthenticated callers can read or mutate another employee's projects, competencies, feedback, or reminders if they hit endpoints directly without a valid session.
**Do this instead:** Enforce explicit authentication and role checks (`@login_required` or DRF `permission_classes = [IsAuthenticated]` / `IsAdminUser` as used in `me_view` at `backend/talent/auth_views.py:158-166`) and return `401`/`EmployeeProfile.objects.none()` instead of falling back to `EmployeeProfile.objects.first()` or `.all()`.

### Dual Routing & Silent Client State Fallbacks

**What happens:** `backend/core_api/urls.py:12-36` registers `talent` views at root paths while `backend/talent/urls.py` registers the same views plus DRF router endpoints under `/api/talent/`. Meanwhile, `frontend/src/api.js:83-134` attempts legacy endpoints (`/projects/add/`, `/skills/add/`) and silently catches errors to retry DRF ViewSet endpoints (`/experiences/`, `/competencies/`), and `App.jsx` (`frontend/src/App.jsx:68-71,105-109,151-153`) and `Auth.jsx` (`frontend/src/components/auth/Auth.jsx:26-38,70-81`) catch API failures and fabricate local/demo records in React state.
**Why it's wrong:** Backend validation errors, 4xx/5xx failures, or auth rejections are hidden from users (for example, failed signup falls through into a logged-in local profile in `Auth.jsx:70-80`), causing client state to diverge from SQLite.
**Do this instead:** Consolidate API endpoints behind a single canonical DRF router or controller per resource, and surface non-2xx API errors to the user instead of mutating local state on failure.

### Static Frontend Taxonomy & Benchmark Duplication

**What happens:** The 31 skills in `backend/talent/taxonomy_skill_data.py` are duplicated in `frontend/src/data/initialData.js`, and career benchmarks/adjacency rules are hardcoded in `frontend/src/components/growth/careerProfilesData.js` and `frontend/src/components/growth/adjacencyRulesData.js` rather than fetched from `/api/talent/skills/`.
**Why it's wrong:** Any skill added via Django Admin or `skill_add` (`backend/talent/portal_views.py:176`) causes ID/code drift between the backend `Skill` table and hardcoded frontend arrays.
**Do this instead:** Fetch the live taxonomy from `GET /api/talent/skills/` (`getSkillsApi` in `frontend/src/api.js:107-110`) on app initialization and treat the database `Skill` table as the single source of truth.

## Error Handling

**Strategy:** Try/catch wrappers with structured JSON error payloads on the backend and alert banners or fallback execution on the frontend.

**Patterns:**
- **Backend JSON/HTTP Errors:** Function-based views return `JsonResponse({'error': ...}, status=4xx/5xx)` for API requests or attach `django.contrib.messages` and redirect for HTML form requests (`backend/talent/auth_views.py`, `backend/talent/portal_views.py`, `backend/talent/feedback_views.py`).
- **AI Parser Resilience:** `resume_parser.py` and `cert_parser.py` catch `Exception` across ordered `GEMINI_MODELS`, log warnings via Python `logging`, and fall back to regex-based parsing (`fallback_regex_parse`, `fallback_cert_parse`).
- **Frontend Request Wrapper:** `request()` in `frontend/src/api.js:4-40` checks `res.ok`, parses `errData.error || errData.detail`, and throws an `Error`; individual callers in `App.jsx` either display `feedbackMsg` or log `console.warn`.

## Cross-Cutting Concerns

**Logging:** Backend uses Python's `logging.getLogger(__name__)` in `backend/talent/resume_parser.py` and `backend/talent/cert_parser.py`; frontend logs warnings/errors via `console.warn` and `console.error`.
**Validation:** Django `ModelSerializer` field validation and `to_internal_value` date normalization (`backend/talent/serializers.py:60-66`), `unique_together = ('employee', 'skill')` on `CompetencyRating` (`backend/talent/models.py:133`), and manual field checks in `auth_views.py` and `portal_views.py`.
**Authentication:** Django session-based authentication (`django.contrib.auth`), `SESSION_EXPIRE_AT_BROWSER_CLOSE = True`, `CsrfExemptSessionAuthentication` for DRF (`backend/core_api/auth.py`), `@login_required(login_url='/admin-login/')` + `is_staff`/`is_superuser` guard on `dashboard_view` (`backend/talent/portal_views.py:33-38`), and `@permission_classes([IsAuthenticated])` on `me_view` (`backend/talent/auth_views.py:159`).

---

*Architecture analysis: 2026-12-07*
