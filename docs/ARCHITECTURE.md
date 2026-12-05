# FieldOps AI — System Architecture (Free-Tier Polyglot Design)

## 1. Architecture Strategy

**FieldOps AI** separates **transactional business logic** from **AI/ML workloads** using a two-service backend architecture behind a single unified PostgreSQL + `pgvector` database:

| Service | Tech Stack | Responsibility | Free-Tier Hosting |
| :--- | :--- | :--- | :--- |
| **Frontend** | React (Vite) + Tailwind CSS + Leaflet.js | Fault intake, customer-confirmed technician booking, simulated live map, RAG manual drawer, PDF warranty receipt | **Vercel** |
| **Core Backend** | Java 25 + Spring Boot 3.x + JPA/Hibernate | Auth (JWT), technician dispatch, simulated SSE location updates, photo-bearing PDF receipt export | **Render** (Web Service) |
| **AI Microservice** | Python + FastAPI + Gemini API | Multimodal photo diagnosis (structured JSON) + PDF repair manual RAG | **Render** (Web Service) |
| **Database & Vectors** | PostgreSQL 16 + `pgvector` | Users, tickets, technician locations (`lat`, `lng`), and PDF manual embeddings (`vector(768)`) | **Supabase** |

### Why Polyglot (Java + Python) Instead of One Monolith?
1. **Right tool for the job:** Java 25 / Spring Boot excels at strict type safety, concurrency-safe dispatch, SSE streaming, and enterprise auth. Python / FastAPI excels at PDF parsing, text chunking, and LLM/Gemini SDK orchestration.
2. **Independent scaling & memory budget:** Keeping heavy PDF parsing/AI calls out of the JVM prevents garbage-collection spikes on Render's 512MB free tier.
3. **Zero extra vector-DB cost:** Storing embeddings in **Supabase `pgvector`** avoids paying for Pinecone/Weaviate and lets us join relational ticket tables directly with vector chunks.
4. **Haversine over PostGIS:** Computing great-circle distance in Java/SQL (`6371 * acos(...)`) works identically on H2 (unit tests) and Supabase PostgreSQL without requiring PostGIS extensions.

---

## 2. High-Level System Diagram

```mermaid
flowchart LR
    UI["React + Vite + Leaflet\n(Vercel Free Tier)"]
    API["Java 25 + Spring Boot\nCore API & SSE Hub\n(Render Free Tier)"]
    AI["Python + FastAPI\nVision Triage & PDF RAG\n(Render Free Tier)"]
    DB[("PostgreSQL + pgvector\n(Supabase Free Tier)")]
    GEM["Google Gemini API\n(Free Tier)"]

    UI -->|"HTTPS REST + SSE"| API
    API -->|"Internal HTTP + Secret Header"| AI
    API -->|"JPA / JDBC"| DB
    AI -->|"SQL + pgvector Cosine Search"| DB
    AI -->|"Multimodal Vision & Embeddings"| GEM
```
