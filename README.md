# FieldOps AI — Safety-First DIY Triage, Verified Appliance Repair & Warranty Platform

> **Fix small appliance issues yourself with visual & voice guidance — or dispatch a verified pro with upfront pricing and digital warranty records only when truly needed.**

**FieldOps AI** is a full-stack polyglot appliance repair & field-service operations platform built around a **Safety-First 2-Stage DIY + Verified Pro Funnel**:

1. **No-Login Instant DIY Triage (`/`):** Homeowners tap an appliance/scenario or explain the issue using voice input (English or हिन्दी / Hinglish) and optionally attach a photo. Python FastAPI + Google Gemini (`gemini-3.5-flash-lite`) paired with **`pgvector`** retrieval (`gemini-embedding-001`) diagnoses the fault and returns either:
   * **Work-Based 2-Stage Visual & Voice DIY Guide** (animated SVG scenes + Indian English/Hindi Edge Neural TTS audio + Stage 1 quick checks -> Stage 2 deeper safe homeowner checks -> explicit Safety Boundary), or
   * **Immediate Safety Block (`HIGH` / `CRITICAL`):** Strips all DIY steps automatically in Python/Java whenever sparking, burning smell, gas/refrigerant leaks, or wet electrical hazards are detected, directing the user straight to a verified technician.
2. **Verified Pro Dispatch, Checkout & Warranty Vault:** When DIY isn't enough, saved symptoms/photos/tried steps flow into a booking with **Haversine technician ranking**, upfront inspection fees, preferred visit slots, concurrency-safe claiming (`@Version` optimistic locking → `409 Conflict`), live **SSE** GPS tracking on a **Leaflet** map, real-time customer–technician chat, **UPI / Card / Cash on Visit checkout**, **OpenPDF itemized warranty certificates** (`INR` / `USD` / `EUR` / `GBP`), post-repair ratings, and a **Home Appliance & Warranty Vault** with preventive care reminders and 1-tap warranty claims.
3. **Bilingual & Production-Ready Website UX:**
   * Centered DIY-first landing page with a **Top-Right Header Sign In / Account Modal** (`Forgot password?` 6-digit recovery, Create Account, Email Verification, Password Update, Notification Preferences, Account Closure, and 1-click Customer / Service Pro demos).
   * **Left-Aligned Role Menu Bar** (desktop bar + left slide-out mobile drawer) separating `Check & Book`, `My Repairs` (`All` / `Active` / `History`), and `Appliances` for Customers, and `Job Queue`, `Active Dispatch`, `Job History & Payouts`, and `Manuals` for Service Pros.
   * Built-in Legal/Support routes (`/faq`, `/safety-disclaimer`, `/refund-policy`, `/privacy`, `/terms`, `/contact`, and `404`), React `ErrorBoundary`, `robots.txt`, `sitemap.xml`, PWA `manifest.json`, Open Graph tags, and per-IP rate limiting.

---

## System Architecture

```mermaid
flowchart LR
    UI["React 19 + Vite + Tailwind + Leaflet\n(Nginx / Vercel)"]
    API["Java 25 + Spring Boot 3.5\nAuth · Haversine · SSE · Pay · OpenPDF\n(Render / Docker)"]
    AI["Python 3.12 + FastAPI\nVision · RAG Cutoffs · Edge TTS\n(Render / Docker)"]
    DB[("PostgreSQL 16 + pgvector\nFlyway V1-V5 (Supabase)")]
    GEM["Google Gemini API\ngemini-3.5-flash-lite + gemini-embedding-001"]

    UI -->|"HTTPS REST + SSE (?token=)"| API
    API -->|"HTTP + X-Internal-Secret"| AI
    API -->|"JPA / Flyway V1-V5"| DB
    AI -->|"pgvector HNSW Cosine <=>"| DB
    AI -->|"Structured JSON + 768-d Vector"| GEM
```

---

## Engineering & Safety Highlights

* **Anti-Hallucination & Grounding Guardrails:**
  * Enforces minimum relevance cutoffs (`MIN_RAW_SIMILARITY`, `MIN_STRICT_RANK`, `MIN_BROADENED_RANK`) in both `InMemoryVectorStore` and `PgVectorStore` so unrelated queries return `citations = []` and Service Pro RAG explicitly refuses to guess (`manual-guard-empty`).
  * Unmatched diagnoses prohibit invented brand/model codes, cap self-reported confidence (`<= 0.65`), and display transparent UI trust badges (`Verified OEM Manual Match` vs `General Guidance • Estimate Only`).
  * Seeds 6 baseline appliance PDFs (`Daikin Split AC`, `LG Washing Machine`, `Samsung Refrigerator`, `Whirlpool Dishwasher`, `IFB Microwave`, `Racold Water Heater`), plus Service Pro PDF upload/preview/delete.
* **Polyglot Microservice Boundary & Resilience Fallback:** FastAPI handles `pypdf` chunking, Gemini Vision/RAG, and Edge Neural TTS (`edge-tts` / `gTTS`), secured by constant-time `X-Internal-Secret` verification (`hmac.compare_digest`). If `GEMINI_API_KEY` is unset or FastAPI is unreachable, deterministic rule-based fallback keeps symptom triage and safety blocks operational.
* **Concurrency-Safe Dispatch & Live Telemetry:** `@Version` optimistic locking on `RepairTicket` & `Technician` prevents double-claiming race conditions (`409 Conflict`), paired with Nginx SSE proxy support (`proxy_buffering off`), 25s heartbeats, notification inbox persistence, and a toggleable **Developer Trace Drawer** (`?debug=1` or footer link).
* **Security & Website Operations:** Stateless JWT + BCrypt auth, per-IP rate limiting (`RateLimitFilter`) on auth/public routes, Nginx security headers, password recovery/change flows, and H2 compatibility for zero-setup JUnit tests.

---

## Technology Stack

| Layer | Technologies | Notes / Hosting |
| :--- | :--- | :--- |
| **Frontend** | React 19, Vite 7, React Router 7, Tailwind CSS 3, Leaflet / React-Leaflet 5, Lucide Icons, Web Speech API | Docker Nginx / Vercel |
| **Core Backend** | Java 25, Spring Boot 3.5.16, Spring Security 6 (Stateless JWT + BCrypt + Rate Limiting), Spring Data JPA, `SseEmitter`, OpenPDF | Render (Docker) |
| **AI, RAG & TTS** | Python 3.12, FastAPI, `pypdf`, `httpx`, `psycopg`, `edge-tts`, `gTTS`, Google Gemini (`gemini-3.5-flash-lite` + `gemini-embedding-001`) | Render (Docker) |
| **Database & Vectors** | PostgreSQL 16 + `pgvector` (HNSW `vector(768)`), Flyway (`V1`–`V5`); H2 in-memory for tests | Supabase / Docker |
| **Testing & CI/CD** | JUnit 5, Mockito, `MockMvc`, Pytest, Node native test runner (`node --test`), ESLint 9, GitHub Actions | **GitHub Actions** |

---

## Repository Structure

```text
fieldops-ai/
├── .github/workflows/ci.yml       # Java 25 Maven + Python 3.12 Pytest + Node 22 Test/ESLint/Build CI
├── ai-service/                    # Python + FastAPI Vision Triage, PDF RAG, Guardrails & Edge TTS
│   ├── app/                       # main.py, gemini_client.py, tts_service.py, pdf_chunker.py, vector_store.py, sample_manuals.py
│   ├── tests/                     # test_ai_service.py, test_pdf_chunker.py
│   └── Dockerfile
├── backend/                       # Java 25 + Spring Boot Core API
│   ├── src/main/java/com/fieldops/backend/
│   │   ├── config/                # DemoDataSeeder, GlobalExceptionHandler
│   │   ├── controller/            # AuthController, TicketController, AiController, NotificationController, PublicController, HealthController
│   │   ├── model/                 # User, Technician, RepairTicket, AiDiagnosis, WarrantyReceipt, TicketMessage, Notification, ContactInquiry, ManualDocument
│   │   ├── security/              # SecurityConfig, JwtTokenProvider, JwtAuthenticationFilter, RateLimitFilter
│   │   └── service/               # AuthService, TicketService, TechnicianMatchingService, AiGatewayService, NotificationService, RealtimeTelemetryService, WarrantyReceiptPdfService
│   ├── src/main/resources/db/migration/  # Flyway V1-V5 (core + pgvector, photos, DIY fields, booking/chat/vault, auth/pay/notifications/support)
│   └── src/test/java/             # Integration, repository, matching & PDF test suites
├── docker/postgres/init/          # Enables pgvector on local Docker boot
├── docs/
│   ├── ARCHITECTURE.md            # System & sequence diagrams
│   └── DEPLOYMENT.md              # Step-by-step Supabase + Render + Vercel deployment guide
├── frontend/                      # React + Vite + Tailwind + Leaflet + SEO/PWA assets
│   ├── public/                    # favicon.svg, manifest.json, robots.txt, sitemap.xml
│   ├── src/
│   │   ├── components/            # AuthGate, AuthModal, Navbar, CustomerWorkspace, TechnicianWorkspace, DiyVisualPlayer, ApplianceVaultPanel, AdminManualsPanel, LiveDispatchMap, LocationPicker, TicketChatPanel, ProfileModal, StaticInfoPages, ErrorBoundary, VoiceInputButton, SystemTelemetryDrawer
│   │   ├── services/              # api.js (REST, SSE telemetry, client image resize)
│   │   └── utils/                 # languages.js (en/hi), diyGuides.js, currency.js
│   └── tests/                     # frontend.test.mjs (Node built-in test runner)
├── docker-compose.yml             # Full local stack orchestration (postgres, backend, ai-service, frontend)
└── render.yaml                    # Render Blueprint for backend + ai-service
```

---

## Local Development & Verification

### Option A: Full Docker Stack (Recommended, with `pgvector` + Live Gemini)
1. Copy `.env.example` to `.env` and set your free Google AI Studio key (`GEMINI_API_KEY` from https://aistudio.google.com/apikey; leave blank to run deterministic fallback mode):
   ```powershell
   copy .env.example .env
   docker compose up -d --build
   ```
2. Open **`http://localhost:3000/`**.

### Option B: One-Command Local Quick Start (No Docker Required)
- **Windows (PowerShell):**
  ```powershell
  .\start.ps1
  ```
- **macOS / Linux:**
  ```bash
  ./start.sh
  ```
  Starts Spring Boot (`http://localhost:7070`, file-backed H2 DB + fallback AI), optional FastAPI (`http://localhost:8000`), and Vite (`http://localhost:5173`).

### Option C: Manual Terminal Startup
1. **Backend (`http://localhost:7070`):**
   ```powershell
   cd backend
   .\mvnw spring-boot:run
   ```
2. **AI Microservice (`http://localhost:8000`, optional):**
   ```powershell
   cd ai-service
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```
3. **Frontend (`http://localhost:5173`):**
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```

### Run All Automated Test Suites
```powershell
# Backend (JUnit 5 + Mockito + MockMvc)
mvn -f backend/pom.xml test

# AI Service (Python 3.12+ Pytest)
pytest ai-service/tests -v

# Frontend (Unit Tests + ESLint + Production Build)
npm --prefix frontend test
npm --prefix frontend run lint
npm --prefix frontend run build
```

---

## Cloud Deployment & Production Checklist
* **Current status:** Codebase verified locally across Docker Compose and test suites; see [`docs/DEPLOYMENT.md`](./docs/DEPLOYMENT.md) for Supabase (`pgvector`), Render (`render.yaml`), and Vercel (`frontend/`) setup.
* **Before commercial public launch:** Set `APP_DEMO_SEED_ENABLED=false` (to disable demo login/reset), wire SMTP/Resend email delivery instead of returning `demoResetCode`, connect Razorpay/Stripe webhooks for online payments, replace `og:image` in `frontend/index.html` with a hosted PNG preview, and add your domain URL to `sitemap.xml`.
