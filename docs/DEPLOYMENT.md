# FieldOps AI — Cloud Deployment Guide

This guide walks through deploying **FieldOps AI** with **Supabase** (PostgreSQL + `pgvector`), **Render** (Java 25 Spring Boot + Python FastAPI), **Vercel** (React + Vite + Leaflet), and **Google AI Studio** (Gemini). Provider plans, pricing, quotas, and availability change; check current terms before deployment. Some providers may offer free tiers, with limits.

---

## Step 1: Supabase PostgreSQL + `pgvector` (Database)

1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor → New Query** and run:
   ```sql
   CREATE EXTENSION IF NOT EXISTS vector;
   ```
3. Go to **Connect → Connection String → Method: Session Pooler** (port `5432`).
   > **Why Session Pooler instead of Direct Connection?**  
   > Supabase's direct host uses IPv6, whereas Render's free web tier uses IPv4. The **Session Pooler** supports IPv4 connections cleanly and works with Flyway + Hibernate.
4. Note your values:
   - **JDBC URL for Spring Boot:**  
     `jdbc:postgresql://<pooler-host>:5432/postgres?sslmode=require&prepareThreshold=0`
   - **Username:** `postgres.<your-project-ref>`
   - **Password:** `<your-supabase-db-password>`
   - **PostgreSQL URI for FastAPI (`DATABASE_URL`):**  
     `postgresql://postgres.<your-project-ref>:<password>@<pooler-host>:5432/postgres?sslmode=require`

---

## Step 2: Google AI Studio API Key (Free Tier)

1. Go to [aistudio.google.com](https://aistudio.google.com) and create a free **Gemini API Key**.
2. Keep this key ready for `GEMINI_API_KEY` on `fieldops-ai-service`.  
   *(Even if the key hits rate limits or is omitted, FieldOps AI automatically falls back to deterministic triage so the demo never breaks.)*

---

## Step 3: Push Repository to GitHub

Make sure `.env` and local artifacts are ignored (`.gitignore` already excludes `.env`, `.venv/`, `target/`, `node_modules/`, `backend/data/`), then push:

```powershell
cd D:\fieldops-ai
git init
git add .
git commit -m "feat: FieldOps AI full-stack platform with AI DIY triage, RAG, SSE tracking & CI/CD"
git branch -M main
git remote add origin https://github.com/<your-username>/fieldops-ai.git
git push -u origin main
```

GitHub Actions (`.github/workflows/ci.yml`) will immediately run **Java 25 Maven tests**, **Python 3.12 Pytest**, and **React ESLint + Vite build**.

---

## Step 4: Deploy Backend & AI Service on Render (`render.yaml`)

1. Sign in to [render.com](https://render.com) → **New + → Blueprint**.
2. Connect your `fieldops-ai` GitHub repository; Render reads [`render.yaml`](../render.yaml) and provisions both `fieldops-ai-service` and `fieldops-backend`.
3. Fill in the `sync: false` environment variables:
   - On **`fieldops-ai-service`**:
     - `DATABASE_URL`: Supabase Session Pooler URI from Step 1
     - `GEMINI_API_KEY`: Your Gemini key from Step 2
     - `INTERNAL_SERVICE_SECRET`: Pick a random 32-char string (e.g., `fieldops-prod-secret-9xK2...`)
   - On **`fieldops-backend`**:
     - `SPRING_DATASOURCE_URL`: Supabase JDBC URL (`...?sslmode=require&prepareThreshold=0`)
     - `SPRING_DATASOURCE_USERNAME`: `postgres.<your-project-ref>`
     - `SPRING_DATASOURCE_PASSWORD`: Your Supabase password
     - `INTERNAL_SERVICE_SECRET`: **Exact same secret** you entered on `fieldops-ai-service`
     - `CORS_ALLOWED_ORIGINS`: Leave temporary placeholder first, then update to your Vercel URL in Step 5!
4. Deploy and wait for `fieldops-backend` Flyway migrations (`V1`–`V3`) to finish, then verify:
   - `https://<your-ai-service>.onrender.com/health`
   - `https://<your-backend>.onrender.com/api/health`

> **Note:** On first boot, start `fieldops-backend` first (or redeploy `fieldops-ai-service` once Flyway creates `manual_documents` / `manual_chunks`) so `sample_manuals.py` seeds the sample PDF manuals into Supabase `pgvector`.

---

## Step 5: Deploy Frontend on Vercel

1. Sign in to [vercel.com](https://vercel.com) → **Add New → Project** → import `fieldops-ai`.
2. Set **Root Directory** to `frontend` (Framework Preset: `Vite`).
3. Add Environment Variable:
   - `VITE_API_BASE_URL` = `https://<your-backend>.onrender.com` *(no trailing slash)*
4. Click **Deploy**.
5. Copy your live Vercel URL (e.g., `https://fieldops-ai.vercel.app`) and set it in Render under `fieldops-backend` → `CORS_ALLOWED_ORIGINS`.

> **Why connect Vercel directly to Render instead of proxying SSE through Vercel rewrites?**  
> Vercel free-tier serverless functions time out after ~10 seconds, which kills long-lived `EventSource` SSE streams. Direct HTTPS calls with strict CORS keep live GPS tracking streaming smoothly.
