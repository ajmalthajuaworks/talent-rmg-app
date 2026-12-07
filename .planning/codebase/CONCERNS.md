# Codebase Concerns

**Analysis Date:** 2026-12-07

## Tech Debt

**Dual Legacy & DRF API Surface With Fallback Routing:**
- Issue: Both custom Django function views (`/projects/add/`, `/skills/add/`, `/profile/update/`, etc.) and DRF `ModelViewSet` endpoints (`/api/talent/experiences/`, `/api/talent/competencies/`, etc.) coexist, and the frontend client tries the custom endpoint first and silently falls back to the DRF router or client-side mock state on failure.
- Files: `backend/core_api/urls.py`, `backend/talent/urls.py`, `backend/talent/portal_views.py`, `backend/talent/viewsets.py`, `frontend/src/api.js`, `frontend/src/App.jsx`
- Impact: Business rules (such as resetting `validation_status` to `PENDING` on competency updates or triggering `touch_profile_update`) diverge between endpoints, and failed backend saves in `frontend/src/App.jsx` silently mutate local React state with fake `Date.now()` IDs while displaying success notifications.
- Fix approach: Consolidate writes onto authenticated DRF ViewSets/serializers, remove duplicate root and `/api/talent/` function-view endpoints, and surface API errors in the UI instead of faking persistence.

**Duplicated & Desynchronized Skill Taxonomy Data:**
- Issue: The 31-skill organization taxonomy is hardcoded in two separate files (`DEFAULT_SKILLS` in Python and `DEFAULT_SKILL_TAXONOMY` in JavaScript), with client-side resume extraction and competency mapping relying on the static JS copy.
- Files: `backend/talent/taxonomy_skill_data.py`, `frontend/src/data/initialData.js`, `frontend/src/App.jsx`
- Impact: Any skill added or modified via Django Admin or `/api/talent/skills/` goes out of sync with the frontend fallback data, and `mapExtractedCompetencies` generates synthetic `Date.now()` `skill_id` values for unrecognized skills.
- Fix approach: Treat `Skill` in the database as the single source of truth via `getSkillsApi` and remove hardcoded taxonomy/demo arrays (`INITIAL_DEMO_COMPETENCIES`, `INITIAL_DEMO_PROJECTS`) from runtime state.

**Unimplemented `rmg` App & Misconfigured Settings:**
- Issue: The `rmg` app (`InternalProject`, `ProjectDemand`, `ResourceAllocation`) exposes bare CRUD ViewSets with no business logic, matching engine, permissions, or frontend integration, while `backend/core_api/settings.py` defines an invalid `MAILERS` setting (Django uses `EMAIL_BACKEND`) and omits `corsheaders` from `INSTALLED_APPS`/`MIDDLEWARE` despite listing `django-cors-headers` in `backend/requirements.txt`.
- Files: `backend/rmg/models.py`, `backend/rmg/views.py`, `backend/rmg/urls.py`, `backend/core_api/settings.py`, `backend/requirements.txt`
- Impact: Cross-origin fallback requests to `http://127.0.0.1:8000` in `frontend/src/api.js` fail CORS checks, email notifications are non-functional, and RMG resource-matching features remain stubbed.
- Fix approach: Either configure `django-cors-headers` properly or remove the cross-origin fallback in `frontend/src/api.js`, replace `MAILERS` with `EMAIL_BACKEND`, and scope or implement `rmg` endpoints.

**Auto-Updated `last_substantive_update` Timestamp:**
- Issue: `EmployeeProfile.last_substantive_update` uses `auto_now=True` in the model while `touch_profile_update()` also updates it manually on project/skill/certification changes.
- Files: `backend/talent/models.py`, `backend/talent/profile_health_views.py`, `backend/talent/feedback_views.py`
- Impact: Non-substantive saves to `EmployeeProfile` (such as an admin sending feedback, toggling `is_profile_complete`, or withdrawing a reminder) automatically overwrite `last_substantive_update` to `now`, resetting the 90-day freshness timer.
- Fix approach: Replace `auto_now=True` with `default=timezone.now` (or `auto_now_add=True`) and rely strictly on `touch_profile_update()` during substantive portfolio updates.

## Known Bugs

**Missing Templates for HTML `/login/` and `/signup/` Routes:**
- Symptoms: Accessing `/login/` or `/signup/` via a browser (non-JSON request) raises `TemplateDoesNotExist` (`talent/login.html` or `talent/signup.html`).
- Files: `backend/talent/auth_views.py`, `backend/core_api/urls.py`, `backend/talent/templates/talent/`
- Trigger: Navigate to `/login/` or `/signup/` in a browser without an `Accept: application/json` header (only `admin_login.html` and `dashboard.html` exist in `backend/talent/templates/talent/`).
- Workaround: Use the React SPA (`frontend/`) which sends JSON `Accept`/`Content-Type` headers to `/api/talent/login/` and `/api/talent/signup/`.

**Nginx Container Does Not Proxy `/media/` Uploads:**
- Symptoms: Links to uploaded certification PDFs/images (`certificate_file` under `/media/certificates/`) return 404 or fall through to the SPA `index.html` when deployed via Docker Compose.
- Files: `frontend/nginx.conf`, `frontend/vite.config.js`, `backend/core_api/settings.py`, `frontend/src/components/certification/certificate_manage.jsx`
- Trigger: Upload a certificate file and click "View Certificate" through the Nginx frontend container on port 3000 (Vite proxies `/media`, but Nginx only proxies `/api/`).
- Workaround: Add a `location /media/` proxy/alias block in `frontend/nginx.conf`.

**`ResumePreview` Shows Hardcoded Fallback Name and Unfiltered Rejected Skills:**
- Symptoms: `ResumePreview.jsx` falls back to displaying `'Ajmal Thaju'` when user name fields are empty, renders `REJECTED` competencies, omits certifications, and ignores the backend `customer_resume_view` endpoint.
- Files: `frontend/src/components/resume/ResumePreview.jsx`, `backend/talent/customer_resume_views.py`
- Trigger: Open the Customer-Ready Resume tab for a profile with rejected skills, certifications, or missing user name fields.
- Workaround: Wire `ResumePreview.jsx` to `/api/talent/resume/customer/` or replicate the `REJECTED` filter and certification section.

**Imported Resume Items Use Temporary `Date.now()` IDs in React State:**
- Symptoms: After importing extracted resume projects/skills, React state holds synthetic `Date.now()` IDs while `addProjectApi`/`submitCompetencyRatingApi` run in fire-and-forget loops without updating state with persisted database IDs.
- Files: `frontend/src/App.jsx`, `frontend/src/data/initialData.js`
- Trigger: Import a parsed resume and immediately edit, delete, or attach one of the newly imported projects as skill evidence.
- Workaround: Await API responses in `handleImportExtractedData` and reload `loadUserData(user)` from the backend.

**Race Condition in Dynamic `skill_code` Generation:**
- Symptoms: Creating a custom skill in `skill_add` uses `f"SKL-{Skill.objects.count()+1:03d}"`, which collides with existing `unique=True` `skill_code` values if any skill was previously deleted or created concurrently.
- Files: `backend/talent/portal_views.py`, `backend/talent/models.py`
- Trigger: Delete a skill or submit two new custom skill names concurrently via `/api/talent/skills/add/`.
- Workaround: Generate unique codes using a sequence/UUID suffix or handle `IntegrityError` retries.

## Security Considerations

**Broken Authentication & Cross-Tenant IDOR Across ViewSets and Portal Views:**
- Risk: Unauthenticated callers can read, create, modify, or delete employee profiles, project experiences, competency ratings, certifications, global skills, and RMG projects/demands/allocations.
- Files: `backend/core_api/settings.py`, `backend/talent/viewsets.py`, `backend/talent/portal_views.py`, `backend/talent/customer_resume_views.py`, `backend/talent/profile_health_views.py`, `backend/rmg/views.py`
- Current mitigation: `REST_FRAMEWORK` defines authentication classes only (`DEFAULT_PERMISSION_CLASSES` defaults to `AllowAny`); `EmployeeProfileViewSet` bypasses auth if `?employee=` or `?id=` is supplied; `ProjectExperienceViewSet`, `CompetencyRatingViewSet`, and `CertificationViewSet` return `.all()` when unauthenticated; `get_target_profile` and `resolve_profile` fall back to `EmployeeProfile.objects.first()` or arbitrary `employee_id` params; `project_delete` and `skill_delete` omit owner filtering for anonymous requests.
- Recommendations: Set `'DEFAULT_PERMISSION_CLASSES': ['rest_framework.permissions.IsAuthenticated']` in `backend/core_api/settings.py`, enforce object-level ownership/staff checks in all ViewSets and views, and remove `.first()` / `.all()` anonymous fallbacks.

**Unauthenticated Access to Admin-Only Mutation Endpoints:**
- Risk: Anonymous users can approve/reject competencies and projects, send admin feedback, toggle profile completeness, and withdraw reminders, including via `GET` requests.
- Files: `backend/talent/feedback_views.py`, `backend/talent/portal_views.py`
- Current mitigation: `feedback_views.py` checks `if request.user.is_authenticated and not (request.user.is_staff or request.user.is_superuser):`, which evaluates to `False` when `request.user` is anonymous, allowing unauthenticated requests through; `competency_validate` and `project_validate` have no auth or staff check at all and accept `GET`.
- Recommendations: Require `@login_required` plus explicit `request.user.is_staff or request.user.is_superuser` checks (or DRF `IsAdminUser`), and restrict mutating actions to `POST`/`PATCH`.

**Global CSRF Bypass (`CsrfExemptSessionAuthentication` and `@csrf_exempt`):**
- Risk: Session cookies are used for authentication while CSRF protection is disabled across all DRF APIs and 14+ Django views, exposing authenticated users and admins to Cross-Site Request Forgery.
- Files: `backend/core_api/auth.py`, `backend/talent/auth_views.py`, `backend/talent/admin_auth_views.py`, `backend/talent/portal_views.py`, `backend/talent/feedback_views.py`, `backend/talent/resume_parser.py`, `backend/talent/cert_parser.py`
- Current mitigation: None for SPA/API calls; `CsrfExemptSessionAuthentication.enforce_csrf` is a no-op and views are decorated with `@csrf_exempt`.
- Recommendations: Remove `CsrfExemptSessionAuthentication` and `@csrf_exempt` on authenticated endpoints, issue/read Django's `csrftoken` cookie in `frontend/src/api.js` via `X-CSRFToken`, or adopt token/JWT auth without ambient cookies.

**Production-Unsafe Django Configuration & Exposed Secrets Hygiene:**
- Risk: Hardcoded fallback `SECRET_KEY`, `DEBUG = True`, and `ALLOWED_HOSTS = ['*']` expose stack traces, configuration details, and host-header attacks if deployed as-is; `.env` file present in `backend/.env` and mounted directly into the container via `volumes: - ./backend:/app`.
- Files: `backend/core_api/settings.py`, `docker-compose.yml`, `backend/Dockerfile`
- Current mitigation: `backend/.env` is listed in `.gitignore`.
- Recommendations: Read `SECRET_KEY`, `DEBUG`, and `ALLOWED_HOSTS` from environment variables with safe production defaults (`DEBUG = False`), run behind Gunicorn/Uvicorn instead of `manage.py runserver`, and stop bind-mounting the entire `./backend` directory in production.

**Unauthenticated AI Endpoints & Unrestricted File Uploads:**
- Risk: Anyone can post large or malformed files to `/api/talent/resume/parse/` and `/api/talent/certifications/parse/` (consuming Gemini API quota and reading entire files into memory via `.read()`) or upload arbitrary file types to `Certification.certificate_file`.
- Files: `backend/talent/resume_parser.py`, `backend/talent/cert_parser.py`, `backend/talent/viewsets.py`, `backend/talent/models.py`
- Current mitigation: `cert_parser.py` checks filename extension against `MIME_MAP`; `CertificationViewSet` has no file extension/size validator.
- Recommendations: Require authentication and rate limiting on AI parser endpoints, enforce max upload size (e.g., 5–10 MB), validate MIME magic bytes, and serve uploaded files with `Content-Disposition: attachment` or isolated storage.

## Performance Bottlenecks

**Synchronous AI Extraction & Sequential Model Fallback in HTTP Request Cycle:**
- Problem: `call_gemini_extraction` and `call_gemini_cert_extraction` iterate synchronously through up to 3 Gemini models with 25-second timeouts (`request_options={'timeout': 25}`), blocking Django worker threads for up to 75 seconds before falling back to regex parsing.
- Files: `backend/talent/resume_parser.py`, `backend/talent/cert_parser.py`
- Cause: External LLM HTTP calls execute inline inside synchronous Django views without background tasks or caching, and `GEMINI_MODELS` lists `gemini-3.5-flash-lite`, `gemini-3.5-flash`, `gemini-3.1-flash-lite` which may fail sequentially if unavailable on the configured API key.
- Improvement path: Verify valid supported model names, move extraction to an async worker/task queue (or cap total retry time), and fail fast on non-transient API errors.

**Repeated Database Seeding & Unindexed Lookups on Request Path:**
- Problem: `dashboard_view` and `enrich_skills_with_codes` call `ensure_skills_seeded()`, which executes 31 `Skill.objects.get_or_create()` queries per call, and `EmployeeProfileSerializer` invokes `get_freshness_metrics` 3 times per serialized profile.
- Files: `backend/talent/taxonomy_skill_data.py`, `backend/talent/portal_views.py`, `backend/talent/resume_parser.py`, `backend/talent/serializers.py`
- Cause: Seeding is triggered inline in views rather than via a data migration or management command, and `SerializerMethodField` methods recompute freshness independently.
- Improvement path: Move skill seeding to a Django data migration/command, cache the taxonomy lookup map, and add pagination to ViewSets (currently unpaginated in `backend/core_api/settings.py`).

## Fragile Areas

**Frontend Silent Fallbacks & State Synchronization:**
- Files: `frontend/src/App.jsx`, `frontend/src/api.js`
- Why fragile: `App.jsx` starts with `INITIAL_DEMO_COMPETENCIES` in state, swallows fetch errors in `loadUserData`, and catches write errors to mutate local state with fake IDs while still showing success banners.
- Safe modification: Remove demo initial state, propagate errors from `api.js` to error banners in `App.jsx`, and reconcile React state strictly from server responses.
- Test coverage: Zero automated frontend unit or integration tests exist to catch state drift or API contract breaks.

**Dual View + ViewSet Request Parsing:**
- Files: `backend/talent/portal_views.py`, `backend/talent/feedback_views.py`, `backend/talent/auth_views.py`
- Why fragile: Function views manually switch between `json.loads(request.body)` and `request.POST`, inspect `Accept`/`Content-Type` headers via `is_api_request()`, and return redirects vs. JSON inconsistently (`project_validate` only returns JSON on `X-Requested-With`, ignoring `is_api_request`).
- Safe modification: Standardize on DRF `@api_view` / `APIView` / `ViewSet` classes with consistent JSON error formatting.
- Test coverage: Existing tests mostly test happy-path JSON or `XMLHttpRequest` calls and do not cover mixed HTML/API edge cases or unauthenticated negative paths.

## Scaling Limits

**SQLite Local File Database:**
- Current capacity: Single-file `backend/db.sqlite3` suited only for local single-process development.
- Limit: Concurrent writes (resume imports, multi-user skill updates, admin validations) contend on SQLite file locks (`database is locked`), and `backend/Dockerfile` runs `manage.py runserver` with a single container volume.
- Scaling path: Migrate `DATABASES` in `backend/core_api/settings.py` to PostgreSQL via environment variables, add `psycopg`, and deploy with Gunicorn + Nginx/object storage for `MEDIA_ROOT`.

**Unbounded Queries & Local Disk Media Storage:**
- Current capacity: Small employee/skill counts loaded via unpaginated `ModelViewSet` list endpoints and `dashboard_view` (`EmployeeProfile.objects.all()`, `ProjectExperience.objects.all()`).
- Limit: Large employee directories or heavy certificate PDF uploads exhaust worker memory, browser rendering, and container disk (`backend/media/certificates/`).
- Scaling path: Enable DRF `PageNumberPagination`, filter/paginate admin dashboard queries, and offload `MEDIA_ROOT` to S3-compatible object storage.

## Dependencies at Risk

**Deprecated `google-generativeai` Python Package:**
- Risk: `backend/requirements.txt` pins `google-generativeai>=0.8.0`, which Google has deprecated in favor of the `google-genai` SDK; additionally, `GEMINI_MODELS` references `gemini-3.5-flash-lite`, `gemini-3.5-flash`, and `gemini-3.1-flash-lite`.
- Impact: Future Gemini API endpoints or new model releases may break or return 404s, silently degrading all AI resume and certificate extraction to basic regex fallbacks.
- Migration plan: Migrate `backend/talent/resume_parser.py` and `backend/talent/cert_parser.py` to the official `google-genai` package (`from google import genai`) and validate current model IDs.

**React 19 / Vite 8 Bleeding-Edge Frontend Stack Without Tests:**
- Risk: `frontend/package.json` uses `react@^19.3.1` and `vite@^8.3.6` with no lock-step CI checks or test suite.
- Impact: Dependency upgrades or third-party React library additions risk runtime/build incompatibilities caught only by manual clicking.
- Migration plan: Add `vitest` + `@testing-library/react` and wire `npm run lint`, `npm run build`, and tests into CI.

## Missing Critical Features

**RMG Allocation & Skill-Matching Workflows:**
- Problem: `InternalProject`, `ProjectDemand`, and `ResourceAllocation` exist in `backend/rmg/models.py` and `/api/rmg/`, but there is no skill-matching query, availability calculation, validation (e.g., preventing >100% allocation), or UI in `frontend/`.
- Blocks: End-to-end resource management (matching validated employee profiles to open project demands).

**Password Reset, Account Verification & Role Management:**
- Problem: `backend/talent/auth_views.py` and `frontend/src/components/auth/` provide basic username/password signup and login with no email verification, password reset flow, or self-service password change.
- Blocks: Production onboarding and account recovery for employees and admins.

## Test Coverage Gaps

**Frontend Unit, Component & E2E Tests:**
- What's not tested: All React components, auth flows, `api.js` fallback logic, resume upload/import state reconciliation, and Gap Analysis / Adjacent Skills calculations.
- Files: `frontend/package.json`, `frontend/src/App.jsx`, `frontend/src/api.js`, `frontend/src/components/`
- Risk: UI regressions, broken API payload shapes, and silent fallback bugs ship undetected.
- Priority: High

**Authorization & Unauthenticated Negative Security Tests:**
- What's not tested: Unauthenticated and cross-user (IDOR) access attempts against `viewsets.py`, `portal_views.py`, `feedback_views.py`, `customer_resume_views.py`, and `profile_health_views.py`.
- Files: `backend/talent/tests/test_admin_feedback.py`, `backend/talent/tests/test_auth_positive_negative.py`, `backend/talent/tests/test_certifications.py`, `backend/talent/tests/test_week4_backend.py`
- Risk: All existing tests pass using `force_login(admin)` or `force_login(user)` while leaving wide-open anonymous and cross-tenant endpoints undetected.
- Priority: High

**`rmg` App & Live/Mocked Gemini Parser Tests:**
- What's not tested: `backend/rmg/tests.py` is empty (0 tests for `InternalProject`, `ProjectDemand`, `ResourceAllocation`), and `test_resume_parser.py` / `test_certifications.py` only exercise the regex fallback path without mocking `google.generativeai` responses or malformed LLM JSON.
- Files: `backend/rmg/tests.py`, `backend/talent/tests/test_resume_parser.py`, `backend/talent/tests/test_certifications.py`
- Risk: RMG API regressions and Gemini JSON parsing failures go unnoticed.
- Priority: Medium

---

*Concerns audit: 2026-12-07*
