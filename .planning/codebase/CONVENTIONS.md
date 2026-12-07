# Coding Conventions

**Analysis Date:** 2026-12-07

## Naming Patterns

**Files:**
- Backend Python modules use `snake_case.py` split by domain responsibility under `backend/talent/`: `auth_views.py`, `admin_auth_views.py`, `portal_views.py`, `feedback_views.py`, `customer_resume_views.py`, `profile_health_views.py`, `resume_parser.py`, `cert_parser.py`, `taxonomy_skill_data.py`, `viewsets.py`, `serializers.py`, `models.py`.
- Frontend React components use `PascalCase.jsx` organized by feature directory under `frontend/src/components/`: `auth/`, `layout/`, `profile/`, `projects/`, `skills/`, `resume/`, `certification/`, `growth/`. One legacy component uses `snake_case` (`frontend/src/components/certification/certificate_manage.jsx`) and is aliased as `CertificationsManager` in `frontend/src/components/index.js`.
- Frontend service and static data modules use `camelCase.js`: `frontend/src/api.js`, `frontend/src/data/initialData.js`, `frontend/src/data/demoProjects.js`, `frontend/src/components/growth/careerProfilesData.js`, `frontend/src/components/growth/adjacencyRulesData.js`.

**Functions:**
- Backend helpers and view functions use `snake_case` (`parse_body`, `get_target_profile`, `resolve_profile`, `compute_profile_health`, `touch_profile_update`, `build_customer_resume_payload`, `ensure_skills_seeded`, `is_api_request`), with `_view` or `_page` suffixes on route handlers (`dashboard_view`, `customer_resume_view`, `profile_health_view`, `resume_parse_view`, `cert_parse_view`, `login_page`, `signup_page`, `admin_login_page`).
- Frontend event handlers use `camelCase` with `handle*` or `open*` prefixes (`handleAuthSuccess`, `handleSaveProfile`, `handleAddOrUpdateRating`, `openEditModal`), and API wrappers in `frontend/src/api.js` use a `*Api` suffix (`loginApi`, `signupApi`, `getProjectsApi`, `submitCompetencyRatingApi`, `parseResumeApi`, `parseCertificateApi`).

**Variables:**
- Module-level constants, Django choice tuples, and static taxonomy/benchmark datasets use `UPPER_SNAKE_CASE` in Python (`RATING_CHOICES`, `SKILL_DIMENSION_CHOICES`, `VALIDATION_STATUS_CHOICES`, `DEFAULT_SKILLS`, `GEMINI_MODELS`, `MIME_MAP`, `ORG_HINTS`) and JavaScript (`DEFAULT_SKILL_TAXONOMY`, `INITIAL_DEMO_COMPETENCIES`, `TARGET_CAREER_PROFILES`, `RATING_LEVELS`, `ADJACENCY_RULES`).
- Local variables follow `snake_case` in Python and `camelCase` in JavaScript; API request/response object keys preserve backend `snake_case` field names (`self_assessed_rating`, `project_name`, `does_not_expire`, `last_substantive_update`) across `frontend/src/`.

**Types:**
- Django models, DRF serializers, and DRF ViewSets use `PascalCase` (`EmployeeProfile`, `ProjectExperience`, `CompetencyRating`, `Skill`, `Certification`, `*Serializer`, `*ViewSet`).
- React components use default-exported `PascalCase` function declarations (`export default function GapAnalysis(...)`). The codebase uses plain JavaScript/JSX (no TypeScript).

## Code Style

**File Size & Modularization (<=200-line rule):**
- Every application source file in `backend/talent/`, `backend/rmg/`, and `frontend/src/` is kept at or below 200 lines (largest files: `backend/talent/portal_views.py` at 200 lines, `frontend/src/App.jsx` at 197 lines, `frontend/src/components/skills/ValidationStatus.jsx` at 193 lines, `frontend/src/api.js` at 193 lines, `frontend/src/components/skills/BulkSkillModal.jsx` at 191 lines).
- Backend endpoints are decomposed into focused controller modules (`portal_views.py`, `customer_resume_views.py`, `profile_health_views.py`, `feedback_views.py`, `auth_views.py`, `admin_auth_views.py`) and re-exported through `backend/talent/views.py`.
- Frontend components isolate static datasets into sibling `*Data.js` files (`frontend/src/components/growth/careerProfilesData.js`, `frontend/src/components/growth/adjacencyRulesData.js`, `frontend/src/data/initialData.js`, `frontend/src/data/demoProjects.js`) and split modals/cards into dedicated files (`ProjectFormModal.jsx`, `ProjectCard.jsx`, `SkillMappingModal.jsx`, `SkillRatingModal.jsx`, `BulkSkillModal.jsx`, `EvidenceActionModal.jsx`).

**Formatting:**
- Backend max line length is 120 characters (`line-length = 120` in `backend/ruff.toml`; `--max-line-length=120` in `.github/workflows/ci.yml`), 4-space indentation, and predominantly single-quoted strings.
- Frontend uses 2-space indentation, single quotes, and no trailing semicolons in `.js`/`.jsx` files.
- `.prettierignore` excludes `backend/talent/templates/**` and `backend/**/*.html`.

**Linting:**
- Backend Ruff config in `backend/ruff.toml`:
  - `line-length = 120`
  - `extend-ignore = ["RUF012"]` (allows mutable class attributes on Django migrations and DRF `Meta` classes)
  - `"*/migrations/*" = ["ALL"]`
- Backend Flake8 checks in `.github/workflows/ci.yml`:
  - Fatal syntax/undefined-name gate: `flake8 . --count --select=E9,F63,F7,F82 --show-source --statistics`
  - Complexity & line-length report: `flake8 . --count --exit-zero --max-complexity=10 --max-line-length=120 --statistics`
- Frontend ESLint flat config in `frontend/eslint.config.js` (`npm run lint` -> `eslint .`):
  - Extends `@eslint/js` `recommended`, `eslint-plugin-react-hooks` (`flat.recommended`), and `eslint-plugin-react-refresh` (`vite`), ignoring `dist`.

**React State Initialization (`key` Prop Pattern):**
- Instead of syncing props into local `useState` via `useEffect` (which violates `react-hooks` lint guidance), parent components pass a deterministic `key` prop to remount modals and forms with fresh initial state:
  - `frontend/src/App.jsx`: `key` props on `<ProfileOverview>`, `<ProfileSetup>`, and `<SkillsManager key={currentTab} ... />`
  - `frontend/src/components/projects/ProjectsManager.jsx`: `<ProjectFormModal key={\`${editingProject?.id || 'new'}-${modalOpen}\`} ... />` and `<SkillMappingModal key={mappingProject?.id || 'closed'} ... />`
  - `frontend/src/components/skills/SkillsManager.jsx`: `<SkillRatingModal key={\`${editingCompetency?.id || 'new'}-${activeDimension}-${modalOpen}\`} ... />`
  - `frontend/src/components/skills/ValidationStatus.jsx`: `<EvidenceActionModal key={\`${modalState.comp?.id || 'none'}-${modalState.mode}-${modalState.isOpen}\`} ... />`
  - `frontend/src/components/certification/certificate_manage.jsx`: `<CertificationModal key={modalOpen ? 'cert-open' : 'cert-closed'} ... />`
  - `frontend/src/components/profile/ProfileSetup.jsx`: `<ManualEntryForm key={...} ... />`
  - `frontend/src/components/resume/ResumeUpload.jsx`: `<ExtractedPreview key={...} ... />`

## Import Organization

**Order:**
1. Standard library imports (`io`, `json`, `logging`, `re`, `datetime`) in Python; React hooks (`react`) first in JSX (`import { useState, useMemo } from 'react'`).
2. Third-party frameworks/SDKs (`django.*`, `rest_framework.*`, `google.generativeai`, `pypdf`) in Python.
3. Local relative imports (`from .models import ...`, `from .serializers import ...`, `import { ... } from '../../api'`, sibling components and `*Data.js` files).

**Path Aliases:**
- No path aliases are configured in `frontend/vite.config.js` or `frontend/eslint.config.js`; frontend modules use relative imports (`./`, `../`, `../../`) and the `frontend/src/components/index.js` barrel.

## Error Handling

**Patterns:**
- **Backend HTTP & JSON guards:** Function-based views return `JsonResponse({'error': '...'}, status=...)` with `405` for wrong HTTP methods, `400` for missing/invalid input, `401`/`403` for auth failures, and `404` or `get_object_or_404(...)` for missing profiles (`backend/talent/customer_resume_views.py`, `backend/talent/profile_health_views.py`, `backend/talent/feedback_views.py`). JSON body parsers (`parse_body` in `portal_views.py`, `parse_feedback_data` in `feedback_views.py`, `parse_auth_data` in `admin_auth_views.py`) catch `(json.JSONDecodeError, TypeError, ValueError)` and return `{}`.
- **Dual HTML/JSON responses:** Controllers in `backend/talent/portal_views.py`, `backend/talent/auth_views.py`, and `backend/talent/feedback_views.py` check `is_api_request(request)` or `X-Requested-With == 'XMLHttpRequest'` to emit `JsonResponse` for SPA callers and `django.contrib.messages` + `redirect(...)` for server-rendered templates.
- **External AI fallback:** `backend/talent/resume_parser.py` and `backend/talent/cert_parser.py` iterate through `GEMINI_MODELS`, catch `Exception` (`# noqa: BLE001`), log a warning, and fall back to deterministic regex/heuristic extractors (`fallback_regex_parse`, `fallback_cert_parse`).
- **Frontend API resilience:** `request()` in `frontend/src/api.js` probes `/api/talent${endpoint}` (Vite dev proxy) and falls back to `http://127.0.0.1:8000/api/talent${endpoint}` on network error or `404`, throwing `new Error(errData.error || errData.detail || ...)`. CRUD wrappers (`addProjectApi`, `deleteProjectApi`, `submitCompetencyRatingApi`, `deleteCompetencyRatingApi`) fall back from custom portal routes to DRF ViewSet routes, and `App.jsx`/`Auth.jsx`/`parseResumeApi` gracefully degrade to client state or `simulateResumeExtraction` when offline.

## Logging

**Framework:** Python standard library `logging` on backend; browser `console` on frontend.

**Patterns:**
- Backend AI modules instantiate `logger = logging.getLogger(__name__)` and log model fallbacks with `logger.warning(...)` (`backend/talent/resume_parser.py`, `backend/talent/cert_parser.py`).
- Frontend logs non-fatal fallback/cleanup errors with `console.warn(...)` (`frontend/src/api.js`, `frontend/src/App.jsx`, `frontend/src/components/certification/CertificationModal.jsx`) and persisted-mutation failures with `console.error(...)` (`handleUpdateProject` in `frontend/src/App.jsx`).

## Comments

**When to Comment:**
- Top-of-file summary comments explain module purpose (`backend/talent/views.py`, `backend/talent/viewsets.py`, `backend/talent/auth_views.py`, `frontend/src/api.js`, `frontend/src/data/initialData.js`).
- Inline comments reference specification/ticket IDs (`ENG-O05`, `ENG-O10`, `ENG-O11`, `ENG-O13`, `ENG-O14`, `ENG-O15`, `SYS-08`) and justify linter suppressions (`# noqa: BLE001` in `resume_parser.py` and `cert_parser.py`; `# Django migrations & DRF Meta classes...` in `backend/ruff.toml`).

**JSDoc/TSDoc:**
- Not used in `frontend/src/`. Backend models and view functions use concise triple-quoted Python docstrings (`EmployeeProfile`, `dashboard_view`, `competency_validate`, `send_employee_feedback`, `me_view`).

## Function Design

**Size:** View handlers and React components stay concise to fit the <=200-line file cap; business calculations are extracted into pure helpers (`compute_profile_health`, `get_freshness_metrics`, `build_customer_resume_payload`, `fallback_regex_parse`, `fallback_cert_parse`).

**Parameters:** Backend views take `(request, pk=None)` or `(request, employee_id=None)`; React components destructure explicit named props with safe defaults (`competencies = []`, `projects = []`, `certifications = []`, `initialDimension = 'TECHNICAL'`).

**Return Values:** Backend helpers return plain dictionaries/tuples (`(prof, explicit_missing)` from `resolve_profile`); views return `JsonResponse`, DRF `Response`, or `redirect`/`render`; frontend API functions return parsed JSON promises.

## Module Design

**Exports:**
- Backend view modules export functions/classes cleanly with `backend/talent/views.py` acting as a central re-export facade with `__all__`.
- Frontend components use a single default export per `.jsx` file; data and API modules use named exports (`export const ...`, `export async function ...`).

**Barrel Files:**
- `backend/talent/views.py` aggregates all modular view functions and DRF ViewSets for `backend/talent/urls.py` and `backend/core_api/urls.py`.
- `frontend/src/components/index.js` re-exports feature components for `frontend/src/App.jsx`, and `frontend/src/api.js` re-exports `DEFAULT_SKILL_TAXONOMY` and `simulateResumeExtraction` from `frontend/src/data/initialData.js`.

---

*Convention analysis: 2026-12-07*
