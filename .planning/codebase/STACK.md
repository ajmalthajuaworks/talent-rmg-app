# Technology Stack

**Analysis Date:** 2026-12-07

## Languages

**Primary:**
- Python 3.12.10 (local `backend/venv/pyvenv.cfg`) / Python 3.11 (container & CI in `backend/Dockerfile`, `.github/workflows/ci.yml`) - Django REST backend, AI/document parsing, data models, and server-rendered admin portal (`backend/core_api/`, `backend/talent/`, `backend/rmg/`)
- JavaScript (ES Modules / JSX) - React single-page employee portal (`frontend/src/`) and Vite/ESLint tooling (`frontend/vite.config.js`, `frontend/eslint.config.js`)

**Secondary:**
- Vanilla JavaScript (ES6) - Django Admin Portal interactive dashboard scripts (`backend/talent/static/talent/admin_dashboard.js`)
- HTML5 / CSS3 - Django templates (`backend/talent/templates/talent/dashboard.html`, `backend/talent/templates/talent/admin_login.html`), React entry (`frontend/index.html`), and stylesheets (`frontend/src/index.css`, `frontend/src/App.css`, `backend/talent/static/talent/admin_dashboard.css`, `backend/talent/static/talent/admin_login.css`)
- Nginx / Docker / YAML - Reverse proxy configuration (`frontend/nginx.conf`), container definitions (`backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml`), and CI workflow (`.github/workflows/ci.yml`)

## Runtime

**Environment:**
- Python `3.12.10` in local virtual environment (`backend/venv/pyvenv.cfg`); `python:3.11-slim` in `backend/Dockerfile` and Python `3.11` in `.github/workflows/ci.yml`
- Node.js `v26.13.1` locally; `node:20-alpine` in `frontend/Dockerfile` and Node.js `20` in `.github/workflows/ci.yml`
- Nginx (`nginx:alpine` in `frontend/Dockerfile`) serving the compiled React SPA and proxying `/api/` in containerized deployments

**Package Manager:**
- `pip` (`26.3` in `backend/venv`) consuming `backend/requirements.txt`
  - Lockfile: Missing (only unpinned lower-bound/range constraints in `backend/requirements.txt`)
- `npm` (`11.20.0` locally) consuming `frontend/package.json`
  - Lockfile: Present (`frontend/package-lock.json`, `lockfileVersion: 3`)

## Frameworks

**Core:**
- Django `>=5.0,<6.2` (installed `6.1.3` in `backend/venv`, noted in `backend/core_api/settings.py`) - ORM, migrations, session auth, URL routing (`backend/core_api/urls.py`), WSGI/ASGI entrypoints (`backend/core_api/wsgi.py`, `backend/core_api/asgi.py`), and server-rendered Admin & Management Portal (`backend/talent/portal_views.py`)
- Django REST Framework `>=3.14.0` (installed `3.18.3` in `backend/venv`) - ModelViewSets, `DefaultRouter`, serializers, and multipart/form/JSON parsers (`backend/talent/viewsets.py`, `backend/talent/serializers.py`, `backend/rmg/views.py`, `backend/rmg/serializers.py`)
- React `^19.3.1` (`react`, `react-dom` in `frontend/package.json`) - Component-based employee portal SPA (`frontend/src/App.jsx`, `frontend/src/main.jsx`, `frontend/src/components/`) without an external router or state-management library (tab state managed in `App.jsx`)

**Testing:**
- Django `TestCase` / `django.test.Client` (stdlib `unittest` runner via `manage.py test`) - backend unit and API tests in `backend/talent/tests/` (`test_admin_feedback.py`, `test_auth_positive_negative.py`, `test_certifications.py`, `test_competencies_evidence.py`, `test_projects_crud.py`, `test_resume_parser.py`, `test_week4_backend.py`) and `backend/rmg/tests.py`
- `coverage` (`7.18.0` in `backend/venv`) - test coverage reporting enforced in `.github/workflows/ci.yml` (`--source='talent'`, `--fail-under=60`)

**Build/Dev:**
- Vite `^8.3.6` with `@vitejs/plugin-react` `^6.1.2` (`frontend/vite.config.js`) - dev server on port `5173` with `/api` and `/media` proxies to `http://127.0.0.1:8000`, plus production bundler (`npm run build` -> `frontend/dist/`)
- ESLint `^10.14.0` (`@eslint/js` `^10.0.1`, `eslint-plugin-react-hooks` `^7.1.1`, `eslint-plugin-react-refresh` `^0.5.7`, `globals` `^17.13.0` in `frontend/eslint.config.js`) - JS/JSX linting
- Ruff (`0.17.6` in `backend/venv`, configured in `backend/ruff.toml`) - Python linter configured with `line-length = 120`, ignoring `RUF012` and `*/migrations/*`
- Flake8 - CI static analysis in `.github/workflows/ci.yml` (`--max-complexity=10 --max-line-length=120`)
- Docker Compose (`docker-compose.yml` schema `'3.8'`) - multi-container local orchestration

## Key Dependencies

**Critical:**
- `google-generativeai>=0.8.0` (installed `0.8.6` in `backend/venv`) - Google Gemini AI client used in `backend/talent/resume_parser.py` and `backend/talent/cert_parser.py` for structured JSON extraction from resumes and certificates
- `pypdf>=4.0.0` (installed `7.1.1` in `backend/venv`) - `PdfReader` text extraction for uploaded PDF resumes (`backend/talent/resume_parser.py`) and PDF certificates (`backend/talent/cert_parser.py`)
- `python-dotenv>=1.0.0` (installed `1.2.4` in `backend/venv`) - loads environment variables from `backend/.env` in `backend/core_api/settings.py`
- `pydantic>=2.0.0` (installed `2.14.4` in `backend/venv`) - listed in `backend/requirements.txt` as a core typing/schema dependency alongside `google-generativeai`
- Python stdlib `zipfile` + `xml.etree.ElementTree` - extracts text from `.docx` (`word/document.xml`) in `backend/talent/resume_parser.py` (note: `python-docx` is not installed or used)

**Infrastructure:**
- `django-cors-headers>=4.3.0` - declared in `backend/requirements.txt`, though not registered in `INSTALLED_APPS` or `MIDDLEWARE` in `backend/core_api/settings.py` (nor installed in `backend/venv`); cross-origin issues are avoided via Vite dev proxy (`frontend/vite.config.js`) and Nginx `/api/` proxy (`frontend/nginx.conf`)
- `google-api-core` (`2.33.0`), `google-ai-generativelanguage` (`0.6.15`), `grpcio` (`1.85.3`), `protobuf` (`5.29.6`), `requests` (`2.34.2`), `cryptography` (`50.0.2`) - supporting transport and security packages in `backend/venv`
- `@types/react` (`^19.3.0`), `@types/react-dom` (`^19.3.0`) - TypeScript declaration packages in `frontend/package.json` `devDependencies`

## Configuration

**Environment:**
- `backend/core_api/settings.py` loads `backend/.env` via `load_dotenv(BASE_DIR / '.env')` and reads `GEMINI_API_KEY` (`os.getenv('GEMINI_API_KEY', '')`)
- `docker-compose.yml` injects `PYTHONUNBUFFERED=1` and `DJANGO_DEBUG=True` into the `backend` container
- Development defaults currently hardcoded in `backend/core_api/settings.py`: `DEBUG = True`, `ALLOWED_HOSTS = ['*']`, `SESSION_EXPIRE_AT_BROWSER_CLOSE = True`, `SESSION_COOKIE_AGE = 86400`, and a development `SECRET_KEY`

**Build:**
- `frontend/vite.config.js` - Vite build, dev server port `5173`, and `/api` + `/media` proxy rules
- `frontend/eslint.config.js` - flat ESLint configuration for `**/*.{js,jsx}` ignoring `dist`
- `frontend/nginx.conf` - Nginx SPA routing (`try_files $uri $uri/ /index.html`) and `/api/` proxy to `http://backend:8000/api/`
- `backend/ruff.toml` - Ruff formatting/linting rules (`line-length = 120`)
- `backend/Dockerfile`, `frontend/Dockerfile`, `docker-compose.yml` - container build and healthcheck definitions
- `.github/workflows/ci.yml` - CI test, lint, build, and Docker Compose validation pipeline

## Platform Requirements

**Development:**
- Python 3.11+ (`3.12.10` in `backend/venv`) with `pip`
- Node.js 20+ (`v26.13.1` locally) with `npm`
- SQLite3 (bundled with Python; database file at `backend/db.sqlite3`)
- Optional `GEMINI_API_KEY` in `backend/.env` (applications gracefully fall back to regex/heuristic extraction when absent)

**Production:**
- Docker + Docker Compose (`docker-compose.yml`), running `talent_rmg_backend` (`python:3.11-slim`, Django server on port `8000`) and `talent_rmg_frontend` (`nginx:alpine`, exposed on host port `3000` -> container port `80`)
- Note: `backend/Dockerfile` currently launches `python manage.py runserver 0.0.0.0:8000` and `backend/core_api/settings.py` uses `DEBUG = True` and SQLite; production hardening would require a WSGI/ASGI server (e.g., Gunicorn/Uvicorn), externalized `SECRET_KEY`, and managed database/media storage

---

*Stack analysis: 2026-12-07*
