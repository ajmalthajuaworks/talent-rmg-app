# TalentRMG — Week 3 Project Report

> **Project:** Talent Resource Management System (TalentRMG)  
> **Actor:** Actor 1 — Engineer / Employee Portal (`ENG-O12` – `ENG-O15`)  
> **Engineer:** Ajmal Thaju  
> **Sprint / Date:** Week 3 of 4 · December 4, 2026  
> **Repository:** https://github.com/ajmalthajuaworks/talent-rmg-app  
> **Branch / Commit:** `feat/week3` · `f74bd3b` (builds on `8f218a8`)

---

## 1. Summary & Key Metrics

This week delivered all four Week 3 goals (`ENG-O12` to `ENG-O15`) across Django REST Framework and React 19: automated project gap detection, career benchmark analysis, adjacent skill suggestions, and full-stack certification tracking. On `feat/week3` (`f74bd3b`), we also added info-gap persistence, a skill re-approval rating fix, `SkillMappingModal`, `CsrfExemptSessionAuthentication`, migration `0008`, Ruff linting (`backend/ruff.toml`), and expanded the backend suite from 39 to **51 passing tests** at **78% coverage**.

| Metric | Target | Week 3 Result | Status |
| :--- | :--- | :--- | :--- |
| **Week 3 Features** | `ENG-O12` – `ENG-O15` | 4 / 4 delivered + `SkillMappingModal` + re-approval fix | **Done** |
| **Backend Tests** | >= 30 tests | **51 / 51 passed** (6 test suites, `86.1s` w/ coverage) | **Exceeded** |
| **Code Coverage (`talent`)** | >= 70% | **78%** (`918 / 1173` statements) | **Exceeded** |
| **CI/CD Pipeline** | All jobs green | **3 / 3 jobs passed** on `PR #1` (`8f218a8`, [Run #46404935496](https://github.com/ajmalthajuaworks/talent-rmg-app/actions/runs/46404935496)); `feat/week3` PR pending | **Green (PR #1)** |
| **Lint & Build** | 0 errors | ESLint: 0 errors · Vite build: `493ms` · Ruff: 2 `I001` sort notices | **Clean** |
| **Security Audit** | 0 critical issues | PyPI: 0 CVEs · npm: 1 critical dev dep (`cross-spawn`) · Django `--deploy`: dev defaults | **Action Needed** |
| **File Size Limit (Rule 2.7)** | <= 200 lines/file | 100% compliant (max `200` / `197` lines) | **Done** |
| **Open Blockers** | Documented | 0 PR conflicts; `feat/week3` PR + 2 Ruff `I001` notices pending | **Documented** |

---

## 2. Repository & Pull Request

| PR # | Title | Branch Flow | Link | Status |
| :--- | :--- | :--- | :--- | :--- |
| **#1** | `Feat/week2 modular feedback parser` | `feat/week2-modular-feedback-parser` → `main` | https://github.com/ajmalthajuaworks/talent-rmg-app/pull/1 | **Open** (`8f218a8`, `0` reviews) |
| **Pending** | Week 3 updates (`f74bd3b`) | `feat/week3` (pushed to remote) | https://github.com/ajmalthajuaworks/talent-rmg-app/tree/feat/week3 | **PR not opened yet** |

---

## 3. What Was Built (Week 3 Scope)

| ID | Feature | Summary & Key Files |
| :--- | :--- | :--- |
| **ENG-O12** | **Profile Gap Detection** | Flags missing `business_problem`, `individual_responsibilities`, `measurable_achievements`, or `technology_stack` on project cards and shows a live `N Info Gaps` / `✓ No Gaps` readiness badge with `Fix →` shortcuts ([ProjectCard.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/projects/ProjectCard.jsx), [ReadinessChecklist.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/profile/ReadinessChecklist.jsx)). |
| **ENG-O13** | **Career Benchmarks** | Compares verified/self-assessed ratings (`ZERO=0` to `EXPERT=5`, preferring `approved_rating`) against 4 target engineering roles to compute Target Role Fit % and `MET` / `GAP` / `MISSING` deltas ([GapAnalysis.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/growth/GapAnalysis.jsx), [careerProfilesData.js](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/growth/careerProfilesData.js)). |
| **ENG-O14** | **Adjacent Skills Radar** | Recommends 10 transferable skills from rated competencies and project tech stacks with category filters, transfer % scores, and one-click `+ Add to Profile` ([AdjacentSkills.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/growth/AdjacentSkills.jsx), [adjacencyRulesData.js](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/growth/adjacencyRulesData.js)). |
| **ENG-O15** | **Certifications Manager** | Added `Certification` model, migration `0007`, `/api/talent/certifications/` ViewSet with per-employee isolation, and React UI with issuer quick-picks, verify links, and `ACTIVE` / `LIFETIME` / `EXPIRED` badges ([models.py](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/backend/talent/models.py), [viewsets.py](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/backend/talent/viewsets.py), [certificate_manage.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/certification/certificate_manage.jsx), [CertificationModal.jsx](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/frontend/src/components/certification/CertificationModal.jsx)). |
| **ENG-O05+** | **Skill Mapping & Fixes** | Added `SkillMappingModal`, info-gap persistence & re-approval rating reset/adoption fix ([portal_views.py](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/backend/talent/portal_views.py)), `CsrfExemptSessionAuthentication` ([auth.py](file:///c:/Users/ajmal.thaju/Project/talent-rmg-app/backend/core_api/auth.py)), migration `0008`, and `backend/ruff.toml`. |

---

## 4. CI/CD, Coverage & Security

### 4.1 GitHub Actions CI/CD ([Run #46404935496](https://github.com/ajmalthajuaworks/talent-rmg-app/actions/runs/46404935496))

| Job | Trigger / Branch | Duration | Result |
| :--- | :--- | :---: | :--- |
| `Backend Unit Tests & Code Quality` (`flake8`, `coverage --fail-under=60`, tests) | `PR #1` (`8f218a8`) | `1m 32s` | **PASS** |
| `Frontend Build & Lint Validation` (`npm ci`, `npm run build`) | `PR #1` (`8f218a8`) | `0m 11s` | **PASS** |
| `Container Build & Compose Health Check` (`docker compose` + health check) | `PR #1` (`8f218a8`) | `1m 59s` | **PASS** |

*(Note: `feat/week3` (`f74bd3b`) was verified locally; CI will run on `f74bd3b` once a PR targeting `main` or `dev` is opened.)*

### 4.2 Code Coverage (`coverage.py`)

Command: `coverage run --source='talent' manage.py test talent && coverage report -m` — **51 / 51 tests passed** in `86.053s` (**78% overall**, `918 / 1173` statements).

| Module / Group | Stmts | Missed | Coverage |
| :--- | :---: | :---: | :---: |
| `talent/models.py` | 72 | 2 | **97%** |
| `talent/viewsets.py` & `talent/views.py` | 80 | 40 | **50%** |
| `talent/auth_views.py` & `talent/portal_views.py` | 267 | 111 | **58%** |
| `talent/serializers.py` & `talent/resume_parser.py` | 147 | 43 | **71%** |
| `feedback_views.py`, `admin_auth_views.py`, `admin.py`, `urls.py`, migrations & tests | 607 | 59 | **90%** |
| **Total (`backend/talent/`)** | **1173** | **255** | **78%** |

### 4.3 Security & Dependency Check

| Check | Result | Action |
| :--- | :--- | :--- |
| **Backend Ruff** | 0 logic errors; 2 `I001` import-sort notices (`core_api/urls.py`, `rmg/models.py`) | Run `ruff check --fix` |
| **Python Dependencies (OSV)** | 0 CVEs; `google-generativeai 0.8.6` is deprecated (EOL warning) | Plan migration to `google.genai` |
| **Frontend Dependencies (`npm audit`)** | 0 prod CVEs; 1 critical dev CVE (`cross-spawn`, `GHSA-ghv9-86vm-4v8m` / `GHSA-m6qr-m48x-3xhh`) | Run `npm audit fix` |
| **Django `--deploy` & Secrets** | 0 exposed secrets (`.env` & `db.sqlite3` gitignored); 1 error + 6 dev-setting warnings | Harden settings via env vars before prod |

---

## 5. Demo Video Walkthrough

* **Video Link:** `[Insert Google Drive / Loom / SharePoint Video Link]`
* **Duration & Setup:** `[Insert Duration]` · Local Windows (`:8000` Django + `:5173` Vite)

| Timestamp | Feature | Shown on Screen |
| :--- | :--- | :--- |
| `[00:00 – 01:25]` | **Gap Audit & Skill Mapping (`ENG-O12`)** | Readiness card `N Info Gaps` → fix missing project field → map skill → `✓ No Gaps` |
| `[01:25 – 02:15]` | **Career Benchmarks (`ENG-O13`)** | Switch target role profiles and view live `Target Role Fit %` and skill deltas |
| `[02:15 – 03:00]` | **Adjacent Skills (`ENG-O14`)** | Filter by category, click `+ Add to Profile`, confirm `PENDING` in Validation Status |
| `[03:00 – 03:55]` | **Certifications (`ENG-O15`)** | Add credential, check `ACTIVE` / `LIFETIME` badge & verify link, refresh to confirm DB save |

---

## 6. Open Blockers & Week 4 Plan

**Open Blockers:**
- **No functional or merge conflicts** (`51/51` backend tests, ESLint, and Vite build all pass on `f74bd3b`).
- **PR & CI trigger pending:** Open a PR for `feat/week3` (`f74bd3b`) into `dev`/`main` (and get `PR #1` reviewed/merged).
- **Code/dep hygiene:** Run `ruff check --fix` (2 `I001` sort notices) and `npm audit fix` (dev `cross-spawn`).
- **Pre-production only:** Harden Django deploy settings (`DEBUG`, `SECRET_KEY`, HTTPS/cookie flags, email backend) and migrate off `google-generativeai`.

**Week 4 Next (`ENG-O16` – `ENG-O19`):**
1. **`ENG-O16`:** Customer-ready detailed resume & 1-page summary (excluding internal codes/ratings per `SYS-08`).
2. **`ENG-O17`:** PDF and presentation (PPTX) exports.
3. **`ENG-O18`:** Profile freshness tracking (`last_substantive_update`) and automated reminders.
4. **`ENG-O19`:** Unified Profile Health metric and validation dashboard.
