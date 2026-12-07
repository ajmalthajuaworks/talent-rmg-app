# TalentRMG — Week 4 Project Report

> **Project:** Talent Resource Management System (TalentRMG)  
> **Actor:** Actor 1 — Engineer / Employee Portal (`ENG-O15+`, `ENG-O16` – `ENG-O19`, `SYS-08`)  
> **Engineer:** Ajmal Thaju  
> **Sprint / Date:** Week 4 of 4 · December 7, 2026  
> **Repository:** https://github.com/ajmalthajuaworks/talent-rmg-app  
> **Branch / Commit:** `feat/week4-resume-export-freshness` · `48c0766` (builds on `b9a879f`)

---

## 1. Summary & Key Metrics

This final sprint delivered all four Week 4 objectives (`ENG-O16` to `ENG-O19`), strict `SYS-08` client-resume sanitization, and Option A Certificate Upload + Gemini AI Auto-Fill (`ENG-O15+`). Engineers can now upload PDF/image certificates for automatic extraction and proof viewing, monitor unified 4-pillar profile health (`0–100`) and 90-day freshness countdowns directly from the top navbar and Overview dashboard, toggle between Detailed and 1-Page customer-ready resumes, and export formatted client PDFs generated server-side with `reportlab`. Every backend and frontend source file remains strictly compliant with the `<= 200`-line modular limit.

| Metric | Target | Week 4 Result | Status |
| :--- | :--- | :--- | :--- |
| **Week 4 Features** | `ENG-O16` – `ENG-O19` | 4 / 4 delivered + **Option A (`ENG-O15+`)** Certificate Upload & AI Auto-Fill *(PPTX deferred; PDF + Print delivered)* | **Done** |
| **Backend Tests** | >= 51 tests | **57 / 57 passed** (`69.667s` w/ coverage, incl. `pypdf` PDF `SYS-08` binary assertions) | **Exceeded** |
| **Code Coverage (`talent`)** | >= 60% (`--fail-under=60`) | **81%** (`1293 / 1588` statements covered; `97%` on PDF export, `100%` on Week 4 tests) | **Exceeded** |
| **Static Analysis (`ruff` / `flake8`)** | 0 critical syntax/lint errors | `ruff check .` & `--select E9,F63,F7,F82`: **All checks passed!** · `manage.py check`: **0 issues** *(standalone `flake8` binary not installed in local venv)* | **Clean** |
| **Frontend Lint & Build** | 0 errors | `eslint .`: **0 errors, 0 warnings** · `vite build`: **52 modules, `198ms`** | **Clean** |
| **File Size Limit (Rule 2.7)** | <= 200 lines/file | 100% compliant across all 20 Week 4 files (max `200` / `194` / `188` lines) | **Done** |
| **Security & `SYS-08`** | Strict client isolation | Verified in JSON & `pypdf`-parsed PDF bytes (0 internal codes, ratings, `REJECTED` skills, or notes leaked) | **Verified** |

---

## 2. Repository & Pull Request

| PR # | Title | Branch Flow | Link | Status |
| :--- | :--- | :--- | :--- | :--- |
| **#1** | `Feat/week2 modular feedback parser` | `feat/week2-modular-feedback-parser` → `main` | https://github.com/ajmalthajuaworks/talent-rmg-app/pull/1 | **Open** |
| **Week 4** | `feat(week4): complete ENG-O16 to ENG-O19 with PDF export, freshness tracking, and health metrics` | `feat/week4-resume-export-freshness` (pushed to remote) | https://github.com/ajmalthajuaworks/talent-rmg-app/pull/new/feat/week4-resume-export-freshness | **Ready for PR** |

---

## 3. What Was Built (Week 4 Scope)

| ID | Feature | Summary & Key Files |
| :--- | :--- | :--- |
| **ENG-O15+** *(Option A)* | **Certificate Upload, Gemini AI Auto-Fill & Proof Viewer** | Added `certificate_file` `FileField` (`upload_to='certificates/'`, migration `0009`), `/media/` dev proxy, `MultiPartParser` support in `CertificationViewSet`, and `/api/talent/certifications/parse/` (`cert_parser.py`) using `pypdf` + Gemini extraction (with regex/filename fallback) plus `📄 View Certificate ↗` viewer ([models.py](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/backend/talent/models.py), [cert_parser.py](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/backend/talent/cert_parser.py), [CertificationModal.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/certification/CertificationModal.jsx), [certificate_manage.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/certification/certificate_manage.jsx)). |
| **ENG-O16** (`SYS-08`) | **Customer-Ready Detailed & 1-Page Resume** | Implemented `build_customer_resume_payload` and `GET /api/talent/resume/customer/` (plus `/employees/<id>/customer-resume/`) returning sanitized candidate details, Technical/Domain/Functional skill names (excluding `REJECTED`), projects (`-start_date`), certifications (`-issue_date`), and condensed `one_page_summary` (top 8 technical skills, top 3 projects, top 3 certs). Dual-mode toolbar in `ResumePreview.jsx` switches seamlessly between Detailed and 1-Page Executive Summary ([customer_resume_views.py](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/backend/talent/customer_resume_views.py), [ResumePreview.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/resume/ResumePreview.jsx)). |
| **ENG-O17** | **Server-Side PDF Export & Print View** | Added `reportlab>=4.0.0` PDF generator (`export_resume_pdf_view` at `/api/talent/resume/export-pdf/` & `/employees/<id>/export-pdf/` supporting `?mode=detailed` and `?mode=onepage`) consuming `build_customer_resume_payload` so downloaded PDFs strictly uphold `SYS-08`, wired to `⬇️ Download PDF` and `🖨️ Print View` in React ([resume_export_views.py](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/backend/talent/resume_export_views.py), [resumeApi.js](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/resumeApi.js)). *(Note: PPTX export intentionally deferred; PDF + print delivered cleanly.)* |
| **ENG-O18** | **90-Day Profile Freshness & Reminders** | Implemented `touch_profile_update` and `get_freshness_metrics` tracking `days_since_update`, `days_until_due`, and status bands (`FRESH <=30d`, `DUE_SOON 31–75d`, `WARNING 76–89d`, `OVERDUE >=90d`), automatically touching `last_substantive_update` on profile, project, skill, and certification edits. `EmployeeProfileSerializer` exposes live freshness metadata rendered in the `TopNavbar.jsx` status pill ([profile_health_views.py](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/backend/talent/profile_health_views.py), [portal_views.py](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/backend/talent/portal_views.py), [serializers.py](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/backend/talent/serializers.py), [TopNavbar.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/layout/TopNavbar.jsx)). |
| **ENG-O19** | **Unified Profile Health Dashboard & Roadmap Completion** | Created `compute_profile_health` and `GET /api/talent/profile/health/` calculating weighted `overall_health_score` (`40%` Completeness + `25%` Validation + `20%` Evidence + `15%` Freshness) and `EXCELLENT`/`GOOD`/`NEEDS_ATTENTION` grades, surfaced in `ProfileHealthCard.jsx` inside `ProfileOverview.jsx` with `App.jsx` live state refresh and completed `RoadmapModal.jsx` ([ProfileHealthCard.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/profile/ProfileHealthCard.jsx), [ProfileOverview.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/profile/ProfileOverview.jsx), [App.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/App.jsx), [RoadmapModal.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/layout/RoadmapModal.jsx)). |

---

## 4. Verification, Coverage & Code Quality

### 4.1 Local Verification Suite (Executed on Final State)
- **Ruff (`backend/venv/Scripts/ruff.exe check .` and `--select E9,F63,F7,F82 .`):** `All checks passed!`
- **Flake8:** Standalone `flake8.exe` is not installed in `backend/venv`; the CI rule set (`E9,F63,F7,F82`) was checked via `ruff check --select E9,F63,F7,F82 .` with 0 issues.
- **Django Check (`python manage.py check`):** `System check identified no issues (0 silenced).`
- **Backend Tests (`coverage run --source='talent' manage.py test talent --verbosity=2`):** **57 / 57 tests passed** in `69.667s` (including `pypdf.PdfReader` PDF text assertions in [test_week4_backend.py](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/backend/talent/tests/test_week4_backend.py)).
- **Frontend Lint & Build (`npm run lint` & `npm run build`):** ESLint exited cleanly with `0` errors / `0` warnings; Vite production bundle built `52` modules in `198ms`.

### 4.2 Code Coverage (`coverage report -m --fail-under=60`)

| Module / Group | Stmts | Missed | Coverage |
| :--- | :---: | :---: | :---: |
| `talent/customer_resume_views.py` | 39 | 6 | **85%** |
| `talent/profile_health_views.py` | 69 | 11 | **84%** |
| `talent/resume_export_views.py` | 78 | 2 | **97%** |
| `talent/cert_parser.py` | 67 | 18 | **73%** |
| `talent/models.py` & `talent/serializers.py` | 138 | 10 | **93%** |
| `talent/tests/test_week4_backend.py` | 94 | 0 | **100%** |
| **Total (`backend/talent/`)** | **1588** | **295** | **81%** |

*(Note: `google.generativeai` emits a standard deprecation `FutureWarning` at import time in `cert_parser.py`; functional behavior and fallbacks pass cleanly.)*

---

## 5. Demo Video Walkthrough

See the full presenter script and shot-by-shot cues in [WEEK4_DEMO_VIDEO_SCRIPT.md](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/docs/Week%204/WEEK4_DEMO_VIDEO_SCRIPT.md).

| Timestamp | Feature | Shown on Screen |
| :--- | :--- | :--- |
| `[00:00 – 00:45]` | **Certificate PDF Upload & AI Auto-Fill (`ENG-O15+`)** | Upload `certificate.pdf` in `CertificationModal`, auto-fill metadata, save, and inspect via `📄 View Certificate ↗` |
| `[00:45 – 01:45]` | **Profile Health & Live Freshness Navbar (`ENG-O18` / `ENG-O19`)** | Top navbar 90-day freshness countdown pill + `ProfileHealthCard` 4 weighted progress bars & validation stats |
| `[01:45 – 02:45]` | **Customer-Ready Dual-Mode Resume (`ENG-O16` / `SYS-08`)** | Toggle Detailed vs. 1-Page Executive Summary confirming exclusion of internal codes, ratings, `REJECTED` skills, and manager notes |
| `[02:45 – 03:45]` | **Server-Generated PDF Export & Roadmap (`ENG-O17`)** | Download `detailed` and `onepage` `reportlab` PDFs, preview `Print View`, and inspect `RoadmapModal` (Weeks 1–4 `Complete`) |
