# FieldOps AI — Intelligent Field Dispatch, DIY Triage & Repair RAG Platform

> **Guide customers safely. Dispatch available technicians. Document completed work with warranty receipts.**

**FieldOps AI** is a full-stack polyglot field-service operations platform built for appliance/HVAC service networks and commercial maintenance teams. Unlike conventional CRUD or e-commerce apps, it models a real-world **2-Tier AI Triage Funnel**:

1. **Tier 1 — AI Triage & Safe DIY Guidance:** Customers submit an equipment photo and symptom. Python FastAPI + Gemini Vision uses relevant repair-manual excerpts stored in **`pgvector`** to help assess the issue and return guidance. The repository seeds generated sample PDFs for demos; upload manuals you are authorized to use for your deployment. When an issue is resolved, the customer can close the ticket as `RESOLVED_BY_DIY`.
2. **Tier 2 — Safety Triage & Technician Dispatch:** For `HIGH` / `CRITICAL` diagnoses, the AI response omits DIY steps. For unresolved issues, Spring Boot ranks available technicians (optionally filtered by specialty) using **Haversine distance**. The app supports concurrency-safe ticket claiming (`@Version` optimistic locking → `409 Conflict`), live GPS updates over **Server-Sent Events (SSE)** on a **Leaflet** map, a technician-facing **PDF Manual RAG Assistant**, and **OpenPDF warranty receipts** for completed work.

---

## System Architecture

```mermaid
flowchart LR
    UI["React 19 + Vite + Tailwind + Leaflet\n(Vercel)"]
    API["Java 25 + Spring Boot 3.5\nAuth · Haversine · SSE · OpenPDF\n(Render)"]
    AI["Python 3.12 + FastAPI\nVision Triage · PDF Chunker · RAG\n(Render)"]
    DB[("PostgreSQL 16 + pgvector\n(Supabase)")]
    GEM["Google Gemini API\n(Vision + Embeddings)"]

    UI -->|"HTTPS REST + SSE (?token=)"| API
    API -->|"HTTP + X-Internal-Secret"| AI
    API -->|"JPA / Flyway V1-V3"| DB
    AI -->|"pgvector HNSW Cosine <=>"| DB
    AI -->|"Structured JSON + Vector"| GEM
```

---

## Engineering Highlights (Why It Stands Out)

* **Polyglot Microservice Boundary:** PDF parsing (`pypdf`) and Gemini calls run in the Python FastAPI service (`ai-service/`), separate from the Java 25 Spring Boot API (`backend/`). Internal calls are protected by constant-time `X-Internal-Secret` verification (`hmac.compare_digest`).
* **Deterministic AI Safety Guardrails + Resilience Fallback:** FastAPI strips `diy_steps` unconditionally whenever `severity` is `HIGH` or `CRITICAL`. If Gemini or FastAPI is offline/sleeping, Spring Boot falls back gracefully to deterministic local triage so customer intake never breaks.
* **Concurrency-Safe Ticket Claiming:** `@Version` optimistic locking on `RepairTicket` & `Technician` prevents double-claiming race conditions cleanly (`409 Conflict`) without holding long database row locks.
* **N+1 Query Prevention & Haversine Portability:** `@EntityGraph(attributePaths = "user")` fetches candidate technicians in a single SQL `JOIN`, while `GeoDistanceUtil` uses numerically stable `atan2` Haversine math that runs identically on H2 tests and Supabase Postgres.
* **Built-In Live Dev Trace Drawer:** A toggleable telemetry console in the React navbar surfaces live REST round-trip latencies, HTTP statuses, and real-time SSE frames right in the browser for interviewers.
* **Demo Accounts & Dispatch Simulation:** Seeded customer and technician accounts plus `"Simulate En-Route GPS Step"` let you explore the triage, dispatch, SSE map, RAG, and receipt flows. Admin demo login is not available.

---

## Technology Stack

| Layer | Technologies | Example hosting option |
| :--- | :--- | :--- |
| **Frontend** | React 19, Vite 7, Tailwind CSS 3, Leaflet / React-Leaflet 5, Lucide Icons | Vercel |
| **Core Backend** | Java 25, Spring Boot 3.5.16, Spring Security 6 (Stateless JWT + BCrypt), Spring Data JPA, `SseEmitter`, OpenPDF | Render (Docker) |
| **AI & RAG Service** | Python 3.12, FastAPI, `pypdf`, `httpx`, `psycopg`, Google Gemini API | Render (Docker) |
| **Database & Vectors** | PostgreSQL 16 + `pgvector` (HNSW `vector(768)`), Flyway (`V1`–`V3`); H2 in-memory for fast JUnit tests | Supabase |
| **Testing & CI/CD** | JUnit 5, Mockito, `MockMvc`, Pytest, ESLint 9, Docker Compose, GitHub Actions | **GitHub Actions** |

---

## Repository Structure

```text
fieldops-ai/
├── .github/workflows/ci.yml       # Java 25 Maven + Python 3.12 Pytest + Node 22 ESLint/Build CI
├── ai-service/                    # Python + FastAPI Vision Triage & PDF Manual RAG
│   ├── app/                       # main.py, gemini_client.py, pdf_chunker.py, vector_store.py, sample_manuals.py
│   ├── tests/                     # test_ai_service.py, test_pdf_chunker.py
│   └── Dockerfile
├── backend/                       # Java 25 + Spring Boot Core API
│   ├── src/main/java/com/fieldops/backend/
│   │   ├── config/                # DemoDataSeeder, GlobalExceptionHandler
│   │   ├── controller/            # AuthController, TicketController, AiController, HealthController
│   │   ├── model/                 # User, Technician, RepairTicket, AiDiagnosis, WarrantyReceipt, ManualDocument
│   │   ├── security/              # SecurityConfig, JwtTokenProvider, JwtAuthenticationFilter
│   │   └── service/               # AuthService, TicketService, TechnicianMatchingService, AiGatewayService,
│   │                              # RealtimeTelemetryService, WarrantyReceiptPdfService
│   ├── src/main/resources/db/migration/  # Flyway V1 (core + pgvector), V2 (after-photo), V3 (DIY triage)
│   └── src/test/java/             # Integration, repository, matching & PDF unit suites
├── docker/postgres/init/          # Enables pgvector on local Docker boot
├── docs/
│   ├── ARCHITECTURE.md            # System & sequence diagrams
│   └── DEPLOYMENT.md              # Step-by-step Supabase + Render + Vercel deployment guide
├── frontend/                      # React + Vite + Tailwind + Leaflet Control Tower UI
├── docker-compose.yml             # Full local stack orchestration
└── render.yaml                    # Render Blueprint for backend + ai-service
```

---

## Local Development & Verification

### Option A: Quick Local Run (No Docker Required)
1. **Backend (`http://localhost:7070`, uses H2 + local fallback AI):**
   ```powershell
   cd backend
   .\mvnw spring-boot:run
   ```
2. **AI Microservice (`http://localhost:8000`, optional — Spring Boot degrades gracefully if stopped):**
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

### Option B: Full Docker Stack (with `pgvector`)
```powershell
copy .env.example .env
docker compose up --build
```

### Run Test Suites
```powershell
# Backend (JUnit 5 + Mockito + MockMvc)
mvn -f backend/pom.xml test

# AI Service (Python 3.12+)
pytest ai-service/tests -v

# Frontend (ESLint + Production Build)
npm --prefix frontend run lint
npm --prefix frontend run build
```

---

## Cloud Deployment
**Current status:** The project is published on GitHub; it has not been deployed as a live application. The linked guide is for a future deployment and uses example providers that may offer free tiers. Pricing, quotas, cold-start behavior, and availability can change, so check each provider's current terms before deploying. See [`docs/DEPLOYMENT.md`](./docs/DEPLOYMENT.md) for the Supabase (`pgvector`), Render (`render.yaml`), and Vercel (`frontend/`) setup.
