# Architecture, Design Patterns & Engineering Defense Documentation
**Project:** Talent Resource Management System (TalentRMG) — Engineer & Admin Portals  
**Scope:** Objectives `ENG-O01` through `ENG-O19`, Admin Review & Feedback, and RMG Core API  
**Compliance Standard:** Engineering Knowledge & Code Quality Rubric (Rules 2.1–2.9)

---

## 1. UML Diagrams (Rule 2.1)

### 1.1 UML Use-Case Diagram (Engineer & Admin Actors)
```mermaid
flowchart LR
    Actor1((Engineer / Actor 1))
    Actor2((Admin / Manager))

    subgraph TalentRMG System Boundary
        UC1[UC-01: Authenticate / Register Account ENG-O01]
        UC2[UC-02: Upload Resume & AI Extraction ENG-O02]
        UC3[UC-03: Manage Projects & Certifications ENG-O04, O15]
        UC4[UC-04: Rate Competencies & Link Evidence ENG-O05..O10]
        UC5[UC-05: Gap Analysis, Adjacent Skills & Health ENG-O12..O14, O18..O19]
        UC6[UC-06: Generate & Export Customer PDF Resume ENG-O16, O17]
        UC7[UC-07: Validate Skills & Send Reminders ENG-O11]
    end

    Actor1 --> UC1
    Actor1 --> UC2
    Actor1 --> UC3
    Actor1 --> UC4
    Actor1 --> UC5
    Actor1 --> UC6

    Actor2 --> UC7
    UC2 -.->|extends| UC3
    UC2 -.->|extends| UC4
    UC4 -.->|requires| UC3
```

### 1.2 UML Sequence Diagram (Resume Ingestion & Evidence-Backed Skill Rating)
```mermaid
sequenceDiagram
    autonumber
    actor Eng as Engineer (Actor 1)
    participant UI as React Frontend (Vite / Nginx)
    participant API as Django REST API
    participant AI as Google Gemini API
    participant DB as PostgreSQL 16 (SQLite fallback)

    Eng->>UI: Uploads Resume (PDF/DOCX)
    UI->>API: POST /api/talent/resume/parse/
    API->>AI: Extract projects & taxonomy skills (with regex fallback)
    AI-->>API: Structured JSON extraction
    API-->>UI: Extraction preview & suggested 6-level ratings
    Eng->>UI: Clicks "Apply Selected" to import projects & skills

    Eng->>UI: Opens "Manage Skills" -> "Rate Single Skill"
    UI->>Eng: Displays taxonomy modal (Technical, Domain, Functional)
    Eng->>UI: Selects Skill, 6-level Rating & checks Project Evidence
    UI->>API: POST /api/talent/skills/add/ {skill_id, rating, project_evidence}
    API->>DB: INSERT / UPDATE CompetencyRating (status='PENDING')
    API->>DB: INSERT Project Evidence M2M links
    DB-->>API: Persisted CompetencyRating Record
    API-->>UI: HTTP 201 Created (JSON Response)
    UI-->>Eng: Displays updated rating badge & refreshes Profile Health
```

---

## 2. C4 Architecture Models (Rule 2.2)

### 2.1 C4 Level 1: System Context Diagram
```mermaid
flowchart TD
    Engineer["👤 Engineer / Employee\n[Actor 1]\nManages profile, projects, skills, certs & exports PDF CV"]
    Manager["👤 Admin / Resource Manager\n[Actor 2]\nValidates ratings, reviews projects & sends update reminders"]
    
    System["📦 TalentRMG Application\n[Software System]\nCentralized resource competency, resume & RMG platform"]
    
    Gemini["🤖 Google Gemini API\n[External AI System]\nParses resumes/certificates & powers AI Resume Coach"]
    ExternalStorage["🗄️ Media File Storage\n[Local Volume /media/]\nStores uploaded certificate PDFs/images & exports"]

    Engineer -->|"Logs in, submits self-assessments,\nuploads resume & generates PDF CV"| System
    Manager -->|"Logs into Admin Portal,\napproves/revises ratings & sends reminders"| System
    System -->|"Extracts entities & polishes text"| Gemini
    System -->|"Saves & serves certificate files"| ExternalStorage
```

### 2.2 C4 Level 2: Container Diagram
```mermaid
flowchart TD
    subgraph Browser
        SPA["💻 Single Page Application (SPA)\n[React 19 / Vite / CSS]\nEngineer Portal UI, state management & API client (Port 5173 / 3000)"]
        AdminUI["🖥️ Admin Web UI\n[Django Templates / Vanilla JS]\nAdmin Portal at /admin-login/ & /dashboard/"]
    end

    subgraph Docker Network / Backend Host
        WebProxy["🌐 Nginx Reverse Proxy\n[Web Server / Container]\nServes React dist/ & proxies /api/ to backend (Port 3000 -> 80)"]
        
        API["⚙️ Backend Web Service\n[Python 3.11+ / Django / DRF + ReportLab]\nREST APIs, Auth, AI Parsers, PDF Export & Admin Views (Port 8000)"]
        
        Database[("💾 Database Container\n[PostgreSQL 16 (postgres:16-alpine) / SQLite fallback]\nStores users, profiles, skills, competencies, projects, certs & RMG")]
    end

    SPA -->|"HTTP / REST JSON & FormData"| WebProxy
    WebProxy -->|"Proxies /api/ requests"| API
    AdminUI -->|"Session Auth & Form/AJAX requests"| API
    API -->|"Django ORM Queries (psycopg)"| Database
```

---

## 3. SOLID Principles & Concrete Applications (Rule 2.3)

| Principle | Meaning & Definition | Applied in TalentRMG Codebase |
| :--- | :--- | :--- |
| **S — Single Responsibility (SRP)** | A class/module should have only one reason to change. | **Applied in Component Deconstruction:** Separated monolithic `App.jsx` and `views.py` into dedicated, cohesive units: `auth_views.py` (auth only), `portal_views.py` (business CRUD only), `SkillsTable.jsx` (display only), `SkillRatingModal.jsx` (input modal only). |
| **O — Open / Closed (OCP)** | Software entities should be open for extension, but closed for modification. | **Applied in `DEFAULT_SKILL_TAXONOMY` & Dimension Routing:** Adding new dimensions or skill domains requires appending taxonomy items without altering table rendering logic or rating calculation functions. |
| **L — Liskov Substitution (LSP)** | Subtypes must be substitutable for their base types without altering correctness. | **Applied in DRF `ModelViewSet`:** Custom viewsets in `viewsets.py` inherit from DRF `ModelViewSet`, preserving full compatibility with Django router, serializer validation, and HTTP verb dispatch. |
| **I — Interface Segregation (ISP)** | Clients should not be forced to depend on interfaces they do not use. | **Applied in Modular React Props:** `SkillsTable` receives only `competencies`, `onEdit`, `onDelete`, instead of full application state or authentication tokens. |
| **D — Dependency Inversion (DIP)** | High-level modules should depend on abstractions, not low-level implementations. | **Applied in `api.js` Fallback Abstraction:** React UI components call standard async API signatures (`getProjectsApi()`, `submitCompetencyRatingApi()`); the client transparently handles live backend responses or mock fallbacks without leaking HTTP transport details to the UI. |

---

## 4. Design Patterns Implemented (Rule 2.4)

### 4.1 Facade Pattern
- **Location:** `backend/talent/views.py` & `frontend/src/api.js`
- **Purpose:** 
  - In `backend/talent/views.py`: Acts as a unified structural Facade that aggregates and exposes the decomposed sub-controllers (`auth_views.py`, `admin_auth_views.py`, `portal_views.py`, `feedback_views.py`, `profile_health_views.py`, `customer_resume_views.py`, `resume_export_views.py`, `viewsets.py`). This gives `urls.py` a stable single entry point while keeping every Python module `<= 200` lines.
  - In `frontend/src/api.js`: Provides a high-level client facade over `fetch()`, session credentials, proxy/direct-host fallback, and `resumeApi.js`. React components never construct raw `fetch` headers directly.

### 4.2 Strategy / Graceful Fallback Pattern
- **Location:** `backend/talent/resume_parser.py`, `backend/talent/cert_parser.py`, `backend/talent/ai_resume_assistant.py`
- **Purpose:** Encapsulates interchangeable extraction/coaching strategies—trying `GEMINI_MODELS` via `google-generativeai` when `GEMINI_API_KEY` is configured and transparently falling back to deterministic local parsers (`fallback_regex_parse`, `fallback_cert_parse`, `_fallback_ai_assist`) when offline or on API errors.

---

## 5. Linux Practical Operations Guide (Rule 2.5)

The following 5 standard Linux operations cover the required operational competencies:

1. **Processes (`ps`, `top`, `kill`, `pkill`):**
   ```bash
   # Inspect running application processes
   ps aux | grep -E "python|nginx|postgres"
   # Gracefully terminate a process
   kill -15 <PID>
   ```

2. **Permissions (`chmod`, `chown`, `umask`):**
   ```bash
   # Restrict secret credentials (GEMINI_API_KEY, POSTGRES_PASSWORD)
   chmod 600 backend/.env
   # Set executable permissions & web root ownership
   chmod +x manage.py
   chown -R www-data:www-data /usr/share/nginx/html
   ```

3. **Networking (`netstat`, `ss`, `curl`, `ip`):**
   ```bash
   # Verify server port listening state (Django 8000, PostgreSQL 5432, Nginx 80)
   ss -tulpn | grep -E "8000|5432|80"
   # Probe API health endpoint
   curl -I http://localhost:8000/api/talent/dashboard/
   ```

4. **Logs & Monitoring (`journalctl`, `tail`, `grep`):**
   ```bash
   # Follow live backend container logs in real-time
   docker compose logs -f --tail 100 backend
   # Filter logs for HTTP 500 errors or exceptions
   grep -iE "error|exception" /var/log/talent_app.log
   ```

5. **Environment Variables (`export`, `env`, `.env`):**
   ```bash
   # Set operational runtime configuration
   export DJANGO_SETTINGS_MODULE=core_api.settings
   export POSTGRES_DB=talent_rmg
   # Print active environment values
   printenv | grep -E "DJANGO|POSTGRES|NODE"
   ```

---

## 6. 200-Line Source File Rule & Justifications (Rule 2.7)

All **application logic source files** (`.py`, `.js`, and `.jsx` across `backend/` and `frontend/src/`, excluding auto-generated Django migrations) strictly comply with the **200-line limit** (largest: `backend/talent/portal_views.py` at 200 lines, `frontend/src/api.js` at 194 lines, `ValidationStatus.jsx` and `ResumeUpload.jsx` at 193 lines). Modular splitting (`views.py` facade + `resumeApi.js`) keeps files concise and single-responsibility.

**Documented Technical Justifications for Non-Logic Assets (> 200 lines):**
1. **`frontend/src/index.css` (579 lines) & `backend/talent/static/talent/admin_dashboard.css` (1,157 lines):** Central CSS stylesheets containing design-system tokens, layout grids, tables, badges, modal styles, and `@media print` rules; keeping styles centralized avoids duplicating CSS rules across 25+ React components.
2. **`backend/talent/templates/talent/dashboard.html` (702 lines):** Django server-rendered Admin Portal template combining semantic HTML tables/modals with Django template tags (`{% for %}`, `{% url %}`) and scoped inline modal handlers.
3. **`admin_dashboard_mock.html` & `docs/admin_dashboard_mock.html`:** Standalone static HTML design prototypes retained as visual reference artifacts, not executed by Django or React at runtime.

---

## 7. Viva Defense Guide (Rules 2.8 & 2.9)

### 7.1 Key Classes for Explanation

1. **`EmployeeProfile` (`backend/talent/models.py`)**:
   - One-to-one relationship with Django `User`.
   - Stores enterprise identifiers (`employee_id`), job title (`designation`), organizational unit (`department`), bio/contact metadata, `last_substantive_update`, and admin reminder fields (`admin_feedback`, `needs_project_update`, `reminder_status`).
   - Serves as the foreign key anchor for project experiences, competency ratings, certifications, and RMG allocations.

2. **`CompetencyRating` (`backend/talent/models.py`)**:
   - Represents an employee's proficiency level on a specific `Skill` (`unique_together = ('employee', 'skill')`).
   - Uses the standard 6-level rating choices (`ZERO`, `TRAINED`, `BEGINNER`, `INTERMEDIATE`, `ADVANCED`, `EXPERT`).
   - Separates `self_assessed_rating` from manager `approved_rating`, tracks `validation_status` (`DRAFT`, `PENDING`, `APPROVED`, `REJECTED`, `REVISED`), and maintains a `ManyToManyField` relation with `ProjectExperience` (`project_evidence`).

### 7.2 Key Functions for Explanation

1. **`signup_page()` (`backend/talent/auth_views.py`)**:
   - Parses incoming JSON/form payload from `SignupForm.jsx`.
   - Validates password length/confirmation, unique `username`, and mandatory unique `employee_id`.
   - Creates the Django `User` and linked `EmployeeProfile`, starts a session, and returns `201 Created`.

2. **`competency_validate()` (`backend/talent/portal_views.py`)**:
   - Handles admin review actions (`approve`, `reject`, `revise`) on a `CompetencyRating`.
   - Updates `validation_status`, `approved_rating`, and `manager_feedback`, returning JSON for AJAX calls or redirecting to the review queue tab.

3. **`compute_profile_health()` (`backend/talent/profile_health_views.py`)**:
   - Computes weighted profile health (`0.40 * completeness + 0.25 * validation + 0.20 * evidence + 0.15 * freshness`), 90-day freshness status, and grade (`EXCELLENT`, `GOOD`, `NEEDS_ATTENTION`).

4. **`handleImportExtractedData()` (`frontend/src/App.jsx`)**:
   - Receives structured projects and skills from `ExtractedPreview.jsx`.
   - Maps skills to `DEFAULT_SKILL_TAXONOMY`, persists projects and competencies via `api.js`, and refreshes profile health.

5. **`ResumePreview()` (`frontend/src/components/resume/ResumePreview.jsx`)**:
   - Renders a customer-ready CV adhering to compliance rule `SYS-08` (excluding `REJECTED` items, skill codes, and internal rating/feedback fields) in both Detailed and 1-Page Executive Summary modes, with ReportLab PDF export via `downloadResumePdfApi()`.
