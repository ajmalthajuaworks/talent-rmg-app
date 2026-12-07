# Codebase Structure

**Analysis Date:** 2026-12-07

## Directory Layout

```text
talent-rmg-app/
├── backend/                     # Django 6.1 + DRF backend & admin portal
│   ├── core_api/                # Project settings, root URLs, WSGI/ASGI, auth adapter
│   ├── talent/                  # Engineer & admin competency management app
│   │   ├── migrations/          # Schema migrations (0001_initial to 0009_certification_certificate_file)
│   │   ├── static/talent/       # Admin portal CSS & JS (`admin_dashboard.js`)
│   │   ├── templates/talent/    # Server-rendered admin templates (`admin_login.html`, `dashboard.html`)
│   │   └── tests/               # Django test suite (auth, CRUD, parsers, feedback, health)
│   ├── rmg/                     # Resource Management Group app (projects, demands, allocations)
│   │   └── migrations/          # RMG schema migrations (0001_initial, 0002_...)
│   ├── media/                   # Uploaded certificate files (`certificates/`)
│   ├── manage.py                # Django CLI entry point
│   ├── requirements.txt         # Python dependencies
│   ├── ruff.toml                # Python linter/formatter configuration
│   └── Dockerfile               # Backend container image definition
├── frontend/                    # React 19 + Vite Engineer Portal SPA
│   ├── public/                  # Static public assets (`favicon.svg`, `icons.svg`)
│   ├── src/                     # Application source code
│   │   ├── assets/              # Bundled image/SVG assets
│   │   ├── components/          # Feature-organized React UI modules + barrel `index.js`
│   │   │   ├── admin/           # Empty placeholder directory for future SPA admin views
│   │   │   ├── auth/            # Login & registration UI (`Auth.jsx`, `LoginForm.jsx`, `SignupForm.jsx`)
│   │   │   ├── certification/   # Certification manager & modal (`certificate_manage.jsx`, `CertificationModal.jsx`)
│   │   │   ├── growth/          # Gap analysis, adjacent skills & career profile data
│   │   │   ├── layout/          # Shell chrome (`Sidebar.jsx`, `TopNavbar.jsx`, `RoadmapModal.jsx`)
│   │   │   ├── profile/         # Overview, setup, checklist & manual entry forms
│   │   │   ├── projects/        # Project CRUD cards, modals & skill mapping
│   │   │   ├── resume/          # AI resume upload, extracted preview & customer CV preview
│   │   │   └── skills/          # 3-dimension skill tables, rating/bulk/evidence modals & status
│   │   ├── data/                # Static skill taxonomy & demo projects (`initialData.js`, `demoProjects.js`)
│   │   ├── api.js               # Centralized fetch client for `/api/talent/*`
│   │   ├── App.jsx              # Root SPA component & state container
│   │   └── main.jsx             # React DOM mount entry point
│   ├── nginx.conf               # Production Nginx static host & `/api/` reverse proxy
│   ├── vite.config.js           # Vite dev server & `/api`/`/media` proxy config
│   ├── package.json             # Node dependencies & npm scripts
│   └── Dockerfile               # Multi-stage frontend container build
├── docs/                        # Weekly project reports, demo scripts & architecture docs
│   ├── Week 1/                  # Week 1 progress report & demo script
│   ├── Week 2/                  # Week 2 progress/project reports & demo script
│   ├── Week 3/                  # Week 3 project report
│   ├── ARCHITECTURE.md          # UML & C4 engineering documentation
│   └── admin_dashboard_mock.html # Standalone admin UI mockup
├── scripts/                     # Repo search & GSD validation scripts (`.ps1` and `.sh`)
├── adapters/                    # Optional model-specific GSD adapters (`CLAUDE.md`, `GEMINI.md`, `GPT_OSS.md`)
├── .planning/                   # GSD codebase mapping & planning artifacts (`codebase/`)
├── .gsd/                        # GSD templates & workflow examples
├── .agent/                      # GSD agent definitions, hooks, skills & workflows
├── .agents/                     # Native subagent skills & workflow definitions
├── .github/workflows/           # CI workflow (`ci.yml`)
├── docker-compose.yml           # Local multi-container orchestration (`backend` + `frontend`)
├── PROJECT_RULES.md             # Canonical GSD engineering rules
└── GSD-STYLE.md                 # GSD formatting and style conventions
```

## Directory Purposes

**`backend/core_api/`:**
- Purpose: Django project configuration, root URL dispatching, and shared authentication classes.
- Contains: Settings, URL configuration, WSGI/ASGI entry points, and custom DRF authentication.
- Key files: `backend/core_api/settings.py`, `backend/core_api/urls.py`, `backend/core_api/auth.py`

**`backend/talent/`:**
- Purpose: Core talent profile, competency rating, project experience, certification, AI parsing, and admin portal logic.
- Contains: ORM models, DRF serializers and ViewSets, modular function-based views, taxonomy seeding data, admin templates/assets, and tests.
- Key files: `backend/talent/models.py`, `backend/talent/serializers.py`, `backend/talent/urls.py`, `backend/talent/views.py`, `backend/talent/viewsets.py`, `backend/talent/portal_views.py`, `backend/talent/resume_parser.py`, `backend/talent/cert_parser.py`

**`backend/rmg/`:**
- Purpose: Resource Management Group domain tracking internal projects, staffing demands, and employee allocations.
- Contains: ORM models, DRF serializers, ModelViewSets, router URLs, and Django Admin config.
- Key files: `backend/rmg/models.py`, `backend/rmg/serializers.py`, `backend/rmg/views.py`, `backend/rmg/urls.py`, `backend/rmg/admin.py`

**`frontend/src/components/`:**
- Purpose: Houses all React UI components partitioned by feature domain and re-exported from `frontend/src/components/index.js`.
- Contains: JSX components and growth/career reference data modules.
- Key files: `frontend/src/components/index.js`, `frontend/src/components/auth/Auth.jsx`, `frontend/src/components/skills/SkillsManager.jsx`, `frontend/src/components/projects/ProjectsManager.jsx`, `frontend/src/components/resume/ResumeUpload.jsx`, `frontend/src/components/certification/certificate_manage.jsx`, `frontend/src/components/growth/GapAnalysis.jsx`

**`docs/`:**
- Purpose: Stores project architecture documentation, weekly milestone reports, demo scripts, and HTML mockups.
- Contains: Markdown reports, UML/C4 documentation, and static HTML prototypes.
- Key files: `docs/ARCHITECTURE.md`, `docs/Week 1/WEEK1_PROGRESS_REPORT.md`, `docs/Week 2/WEEK2_PROJECT_REPORT.md`, `docs/Week 3/WEEK3_PROJECT_REPORT.md`

**`.planning/codebase/`:**
- Purpose: Stores GSD codebase analysis documents generated by `gsd-codebase-mapper` for planning phases.
- Contains: Architecture and structure mapping documents.
- Key files: `.planning/codebase/ARCHITECTURE.md`, `.planning/codebase/STRUCTURE.md`

## Key File Locations

**Entry Points:**
- `backend/manage.py`: Django management CLI (`runserver`, `migrate`, `test`)
- `backend/core_api/wsgi.py` / `backend/core_api/asgi.py`: WSGI/ASGI server entry points
- `frontend/src/main.jsx`: React SPA mount point into `frontend/index.html`
- `frontend/src/App.jsx`: Top-level SPA router/tab shell and state manager

**Configuration:**
- `backend/core_api/settings.py`: Installed apps, SQLite DB, session behavior, DRF auth classes, `GEMINI_API_KEY` loading from `backend/.env`
- `backend/ruff.toml`: Ruff linting and formatting rules
- `frontend/vite.config.js`: Vite dev server (`5173`) and `/api` + `/media` proxy to `127.0.0.1:8000`
- `frontend/nginx.conf`: Containerized SPA fallback routing and `/api/` proxy to `backend:8000`
- `frontend/eslint.config.js`: Frontend ESLint rules
- `docker-compose.yml`: Multi-service container setup (`backend` on `8000`, `frontend` on `3000`)

**Core Logic:**
- `backend/talent/models.py` & `backend/rmg/models.py`: Domain schema definitions
- `backend/talent/viewsets.py` & `backend/rmg/views.py`: DRF CRUD ViewSets
- `backend/talent/portal_views.py`, `backend/talent/auth_views.py`, `backend/talent/feedback_views.py`: Portal, auth, validation, and reminder controllers
- `backend/talent/profile_health_views.py` & `backend/talent/customer_resume_views.py`: Health scoring and customer CV payload generation
- `backend/talent/resume_parser.py` & `backend/talent/cert_parser.py`: Gemini + regex extraction pipelines
- `frontend/src/api.js`: Frontend HTTP client and fallback adapter

**Testing:**
- `backend/talent/tests/test_auth_positive_negative.py`: Auth positive/negative tests
- `backend/talent/tests/test_projects_crud.py`: Project experience CRUD tests
- `backend/talent/tests/test_competencies_evidence.py`: Competency rating and project evidence tests
- `backend/talent/tests/test_certifications.py`: Certification upload/CRUD tests
- `backend/talent/tests/test_resume_parser.py`: Resume extraction tests
- `backend/talent/tests/test_admin_feedback.py`: Admin feedback & reminder tests
- `backend/talent/tests/test_week4_backend.py`: Profile health, customer resume, and cert parser tests
- `backend/rmg/tests.py`: RMG app test module

## Naming Conventions

**Files:**
- Backend Python modules: `snake_case.py` grouped by concern (`auth_views.py`, `portal_views.py`, `feedback_views.py`, `profile_health_views.py`, `customer_resume_views.py`, `resume_parser.py`, `cert_parser.py`)
- Backend tests: `test_<feature>.py` inside `backend/talent/tests/`
- Frontend React components: `PascalCase.jsx` (`ProfileOverview.jsx`, `SkillsManager.jsx`), with one legacy exception (`frontend/src/components/certification/certificate_manage.jsx`)
- Frontend utilities & data modules: `camelCase.js` (`api.js`, `initialData.js`, `demoProjects.js`, `careerProfilesData.js`, `adjacencyRulesData.js`)

**Directories:**
- Backend apps & subpackages: lowercase `snake_case` (`core_api`, `talent`, `rmg`, `migrations`, `tests`)
- Frontend component groups: lowercase feature nouns (`auth`, `certification`, `growth`, `layout`, `profile`, `projects`, `resume`, `skills`)

## Where to Add New Code

**New Feature (Full Stack):**
- Backend models/migrations: `backend/talent/models.py` or `backend/rmg/models.py` (then `makemigrations`)
- Backend API endpoints: Add serializer in `backend/talent/serializers.py` (or `backend/rmg/serializers.py`), ViewSet/view in `backend/talent/viewsets.py` or a dedicated module re-exported by `backend/talent/views.py`, and route in `backend/talent/urls.py` or `backend/rmg/urls.py`
- Backend tests: `backend/talent/tests/test_<feature>.py` (or `backend/rmg/tests.py`)
- Frontend API wrapper: `frontend/src/api.js`
- Frontend UI: Feature directory under `frontend/src/components/<domain>/`, exported via `frontend/src/components/index.js` and wired into `frontend/src/App.jsx` and `frontend/src/components/layout/Sidebar.jsx`

**New Component/Module:**
- Implementation: `frontend/src/components/<feature>/<ComponentName>.jsx` (re-export from `frontend/src/components/index.js`)
- Admin UI enhancements: `backend/talent/templates/talent/dashboard.html` and `backend/talent/static/talent/admin_dashboard.js`

**Utilities & Reference Data:**
- Backend taxonomy/helpers: `backend/talent/taxonomy_skill_data.py` or concern-specific modules in `backend/talent/`
- Frontend static reference data: `frontend/src/data/` or feature-local `*Data.js` files (e.g., `frontend/src/components/growth/`)

## Special Directories

**`backend/media/`:**
- Purpose: Stores user-uploaded files such as certification PDFs/images (`backend/media/certificates/`).
- Generated: Yes (runtime file uploads)
- Committed: No (ignored via `.gitignore`)

**`backend/venv/`, `frontend/node_modules/`, `frontend/dist/`:**
- Purpose: Python virtual environment, Node dependencies, and Vite production build output.
- Generated: Yes
- Committed: No (ignored via `.gitignore`)

**`backend/db.sqlite3`, `backend/.env`, `backend/.coverage`:**
- Purpose: Local SQLite database, runtime secrets (`GEMINI_API_KEY`), and test coverage artifacts.
- Generated: Yes
- Committed: No (ignored via `.gitignore`)

**`.agent/`, `.agents/`, `.gsd/`, `.planning/`:**
- Purpose: GSD methodology workflows, subagent definitions, templates, and codebase mapping artifacts.
- Generated: Partially (`.planning/codebase/` is generated by codebase mapping)
- Committed: Yes (tooling/planning metadata)

---

*Structure analysis: 2026-12-07*
