# External Integrations

**Analysis Date:** 2026-12-07

## APIs & External Services

**AI & Document/Image Extraction:**
- Google Gemini API - Extracts structured project histories, skill taxonomy mappings, and professional summaries from uploaded resumes (`backend/talent/resume_parser.py`), as well as credential metadata from uploaded certificate PDFs and images (`backend/talent/cert_parser.py`)
  - SDK/Client: `google-generativeai>=0.8.0` (`0.8.6` in `backend/venv`)
  - Auth: `GEMINI_API_KEY` environment variable (loaded in `backend/core_api/settings.py`)
  - Endpoints: `POST /api/talent/resume/parse/` (and `/resume/parse/`) and `POST /api/talent/certifications/parse/` (and `/certifications/parse/`)
  - Model Fallback Chain: `['gemini-3.5-flash-lite', 'gemini-3.5-flash', 'gemini-3.1-flash-lite']` with a `25` second request timeout (`request_options={'timeout': 25}`)
  - Multimodal & Format Handling:
    - Resumes (`backend/talent/resume_parser.py`): extracts text from `.pdf` via `pypdf.PdfReader`, `.docx` via stdlib `zipfile` + `xml.etree.ElementTree` (`word/document.xml`), or raw UTF-8/Latin-1 text/JSON (`resume_text`), truncating prompt input to 12,000 characters
    - Certificates (`backend/talent/cert_parser.py`): accepts `.pdf`, `.png`, `.jpg`, `.jpeg`, `.webp`; sends extracted PDF text when >20 characters, or raw binary payload + MIME type directly to Gemini for images/scanned PDFs
  - Resilience / Offline Fallbacks:
    - Backend falls back to `fallback_regex_parse` (`backend/talent/resume_parser.py`) and `fallback_cert_parse` (`backend/talent/cert_parser.py`) if `GEMINI_API_KEY` is empty or all Gemini model calls fail
    - Frontend `parseResumeApi` (`frontend/src/api.js`) falls back to `simulateResumeExtraction` (`frontend/src/data/initialData.js`) if the backend request fails

**External Fonts & Static Assets:**
- Google Fonts CDN (`https://fonts.googleapis.com` / `https://fonts.gstatic.com`) - Loaded for the `Inter` font family in Django admin templates (`backend/talent/templates/talent/dashboard.html`, `backend/talent/templates/talent/admin_login.html`)
- React SPA (`frontend/src/index.css`) uses local system font stacks with no external CDN runtime dependencies

**Email:**
- Console-only backend (`MAILERS` in `backend/core_api/settings.py` configured with `django.core.mail.backends.console.EmailBackend`); no external SMTP or transactional email provider (SendGrid/SES) is integrated

## Data Storage

**Databases:**
- SQLite (`django.db.backends.sqlite3`)
  - Connection: Local file path `BASE_DIR / 'db.sqlite3'` (`backend/db.sqlite3`) configured in `backend/core_api/settings.py` (no database connection env var)
  - Client: Django ORM (`backend/talent/models.py` for `EmployeeProfile`, `Skill`, `ProjectExperience`, `CompetencyRating`, `Certification`; `backend/rmg/models.py` for `InternalProject`, `ProjectDemand`, `ResourceAllocation`)

**File Storage:**
- Local filesystem only (`MEDIA_URL = '/media/'`, `MEDIA_ROOT = BASE_DIR / 'media'` in `backend/core_api/settings.py`)
  - Persisted uploads: `Certification.certificate_file` (`models.FileField(upload_to='certificates/')` in `backend/talent/models.py`) stores files under `backend/media/certificates/`
  - Serving & Proxying: Served by Django in `DEBUG` mode (`backend/core_api/urls.py`) and proxied during frontend dev by Vite (`frontend/vite.config.js` `/media` -> `http://127.0.0.1:8000`)
  - Transient uploads: Resume files sent to `resume_parse_view` (`backend/talent/resume_parser.py`) and certificate files sent to `cert_parse_view` (`backend/talent/cert_parser.py`) are read in memory and not written to disk by the parser endpoints

**Caching:**
- None (no Redis, Memcached, or Django cache backend configured; frontend maintains transient React component state in `frontend/src/App.jsx` and clears `localStorage`/`sessionStorage` on mount and logout)

## Authentication & Identity

**Auth Provider:**
- Custom Django Authentication (`django.contrib.auth` + `django.contrib.sessions`)
  - Implementation:
    - Cookie-backed Django sessions (`SESSION_EXPIRE_AT_BROWSER_CLOSE = True`, `SESSION_COOKIE_AGE = 86400` in `backend/core_api/settings.py`)
    - `CsrfExemptSessionAuthentication` (`backend/core_api/auth.py`) subclasses DRF's `SessionAuthentication` and disables CSRF enforcement for SPA API calls, paired with `BasicAuthentication` in `REST_FRAMEWORK['DEFAULT_AUTHENTICATION_CLASSES']`
    - Employee portal auth endpoints (`backend/talent/auth_views.py`): `/api/talent/login/`, `/api/talent/signup/`, `/api/talent/logout/`, and `/api/talent/me/` (`@permission_classes([IsAuthenticated])`), plus root aliases in `backend/core_api/urls.py`
    - Admin portal auth (`backend/talent/admin_auth_views.py`, `backend/talent/portal_views.py`): `/admin-login/` (supports username or email lookup and requires `is_staff` or `is_superuser`), `/admin-logout/`, and `/dashboard/` (`@login_required(login_url='/admin-login/')`)
    - Frontend `frontend/src/api.js` sends requests with `credentials: 'include'` to `/api/talent/...` (with fallback to `http://127.0.0.1:8000/api/talent/...`)
    - Per-user data isolation enforced in `backend/talent/viewsets.py` (`EmployeeProfileViewSet`, `ProjectExperienceViewSet`, `CompetencyRatingViewSet`, `CertificationViewSet`)

## Monitoring & Observability

**Error Tracking:**
- None (no Sentry, Datadog, or external error-reporting SDK)

**Logs:**
- Backend Python standard `logging` (`logger = logging.getLogger(__name__)` in `backend/talent/resume_parser.py` and `backend/talent/cert_parser.py` for Gemini model failures) written to stdout/stderr (`PYTHONUNBUFFERED=1` in `backend/Dockerfile` and `docker-compose.yml`)
- Frontend logs non-fatal warnings to browser `console.warn` (`frontend/src/api.js`, `frontend/src/App.jsx`)

## CI/CD & Deployment

**Hosting:**
- Containerized via Docker Compose (`docker-compose.yml`):
  - `backend` service (`backend/Dockerfile`): `python:3.11-slim` on port `8000`, bind-mounting `./backend:/app`, healthcheck probing `http://localhost:8000/api/talent/dashboard/`
  - `frontend` service (`frontend/Dockerfile`): multi-stage build (`node:20-alpine` -> `nginx:alpine`) on host port `3000` (container port `80`), proxying `/api/` to `http://backend:8000/api/` via `frontend/nginx.conf`

**CI Pipeline:**
- GitHub Actions (`.github/workflows/ci.yml`), triggered on `push` and `pull_request` to `main` and `dev`:
  - `backend-test`: Python 3.11, installs `backend/requirements.txt` + `coverage` + `flake8`, runs `flake8` complexity/syntax checks, runs `coverage run --source='talent' manage.py test talent` with `--fail-under=60`, uploads `backend-coverage-report` artifact
  - `frontend-build`: Node.js 20, `npm ci`, `npm run build`, uploads `frontend-dist` artifact
  - `docker-build`: builds and boots `docker compose`, waits 15s, probes `http://localhost:8000/api/talent/dashboard/`, then tears down the stack

## Environment Configuration

**Required env vars:**
- `GEMINI_API_KEY` - Google Gemini API key (optional at runtime; required only for live LLM resume/certificate extraction, otherwise regex/heuristic fallbacks are used)
- `DJANGO_DEBUG` - Set to `True` in `docker-compose.yml` for the `backend` container
- `PYTHONUNBUFFERED` - Set to `1` in `backend/Dockerfile` and `docker-compose.yml`

**Secrets location:**
- `backend/.env` (loaded via `python-dotenv` in `backend/core_api/settings.py`; ignored by Git via `.gitignore`)

## Webhooks & Callbacks

**Incoming:**
- None

**Outgoing:**
- None (manager feedback and profile update reminders are stored internally on `EmployeeProfile` in `backend/talent/models.py` and managed via `backend/talent/feedback_views.py` rather than pushed to external webhooks)

---

*Integration audit: 2026-12-07*
