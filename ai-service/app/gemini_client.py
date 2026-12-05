import hashlib
import json
import math
import re
from typing import Optional
import httpx

from app.config import get_settings
from app.schemas import DiagnosisResult, DiagnoseRequest, ManualCitation

GEMINI_BASE_URL = "https://generativelanguage.googleapis.com/v1beta/models"
EMBEDDING_DIM = 768


def deterministic_embedding(text: str, dim: int = EMBEDDING_DIM) -> list[float]:
    """
    Creates a normalized 768-dimension bag-of-tokens embedding for offline dev/tests
    when GEMINI_API_KEY is unset. Similar keywords/error codes retain high cosine similarity.
    """
    vec = [0.0] * dim
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    if not tokens:
        vec[0] = 1.0
        return vec

    for tok in tokens:
        digest = hashlib.sha256(tok.encode("utf-8")).digest()
        idx = int.from_bytes(digest[:4], "big") % dim
        sign = 1.0 if (digest[4] & 1) == 0 else -1.0
        vec[idx] += sign

    norm = math.sqrt(sum(v * v for v in vec)) or 1.0
    return [v / norm for v in vec]


async def embed_text(text: str) -> list[float]:
    """Generates a 768-dim vector using Gemini Embeddings, falling back safely offline."""
    settings = get_settings()
    if not settings.gemini_api_key:
        return deterministic_embedding(text)

    url = f"{GEMINI_BASE_URL}/{settings.gemini_embedding_model}:embedContent"
    payload = {
        "model": f"models/{settings.gemini_embedding_model}",
        "content": {"parts": [{"text": text[:6000]}]},
    }

    try:
        async with httpx.AsyncClient(timeout=15.0) as client:
            resp = await client.post(url, params={"key": settings.gemini_api_key}, json=payload)
            resp.raise_for_status()
            values = resp.json().get("embedding", {}).get("values")
            if isinstance(values, list) and len(values) == EMBEDDING_DIM:
                return [float(x) for x in values]
    except Exception:
        pass

    return deterministic_embedding(text)


async def diagnose_fault(
    req: DiagnoseRequest,
    citations: list[ManualCitation],
) -> DiagnosisResult:
    """
    Runs multimodal Gemini diagnosis (image + symptom + retrieved repair manual context)
    enforcing structured JSON output, with a smart rule-based fallback if offline.
    """
    settings = get_settings()
    if settings.gemini_api_key:
        gemini_result = await _call_gemini_diagnosis(req, citations, settings.gemini_api_key, settings.gemini_model)
        if gemini_result is not None:
            return gemini_result

    return _fallback_diagnosis(req, citations)


async def answer_rag_question(question: str, citations: list[ManualCitation]) -> tuple[str, str]:
    """
    Generates a manual-grounded technician answer from retrieved pgvector chunks.
    Returns (answer_text, ai_provider).
    """
    if not citations:
        return (
            "No matching repair manual sections were found in the knowledge base for this query. "
            "Please verify the appliance brand/model or upload the official PDF service manual.",
            "manual-guard-empty",
        )

    settings = get_settings()
    context_block = "\n\n".join(
        f"[{c.document_title} | Page {c.page_number} | Relevance {c.similarity:.2f}]\n{c.excerpt}"
        for c in citations
    )

    if settings.gemini_api_key:
        prompt = (
            "You are FieldOps AI's Senior Technical Manual Assistant. "
            "Answer the technician's question using ONLY the retrieved repair manual excerpts below. "
            "Cite the exact document title and page number. If the excerpts do not contain the answer, say so clearly.\n\n"
            f"MANUAL EXCERPTS:\n{context_block}\n\n"
            f"TECHNICIAN QUESTION: {question}"
        )
        url = f"{GEMINI_BASE_URL}/{settings.gemini_model}:generateContent"
        payload = {"contents": [{"parts": [{"text": prompt}]}]}
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(url, params={"key": settings.gemini_api_key}, json=payload)
                resp.raise_for_status()
                text = (
                    resp.json()
                    .get("candidates", [{}])[0]
                    .get("content", {})
                    .get("parts", [{}])[0]
                    .get("text")
                )
                if text:
                    return text.strip(), f"gemini:{settings.gemini_model}"
        except Exception:
            pass

    # Deterministic grounded summary when running without an API key
    top = citations[0]
    return (
        f"Based on {top.document_title} (Page {top.page_number}): {top.excerpt}",
        "grounded-fallback",
    )


async def _call_gemini_diagnosis(
    req: DiagnoseRequest,
    citations: list[ManualCitation],
    api_key: str,
    model: str,
) -> Optional[DiagnosisResult]:
    manual_notes = "\n".join(
        f"- ({c.document_title}, Page {c.page_number}): {c.excerpt}"
        for c in citations
    ) or "No brand manual matched in database; rely on general diagnostic knowledge."

    prompt = (
        "Analyze this appliance/equipment fault and respond ONLY with valid JSON matching these keys: "
        "fault_category (string, e.g. HVAC, APPLIANCE, ELECTRICAL, PLUMBING), "
        "severity (one of LOW, MEDIUM, HIGH, CRITICAL), "
        "probable_cause (string), safety_warnings (string), recommended_tools (string), "
        "estimated_cost_min (number in INR), estimated_cost_max (number in INR), "
        "estimated_minutes (integer), confidence_score (number between 0.0 and 1.0), "
        "diy_eligible (boolean: true ONLY if a homeowner can safely try non-invasive steps like cleaning a filter, "
        "resetting a tripped MCB, or clearing a washer coin trap; false for sparking, gas/refrigerant leaks, or live wiring), "
        "diy_steps (array of 3-4 short safe step strings when diy_eligible is true, or empty array [] when false).\n\n"
        f"Appliance: {req.appliance_type} | Brand: {req.brand or 'Unknown'}\n"
        f"Customer Symptom: {req.symptom_description}\n"
        f"Matched Repair Manual Context:\n{manual_notes}"
    )

    parts: list[dict] = [{"text": prompt}]
    if req.image_base64:
        parts.append({
            "inline_data": {
                "mime_type": req.image_mime_type or "image/jpeg",
                "data": req.image_base64,
            }
        })

    url = f"{GEMINI_BASE_URL}/{model}:generateContent"
    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {"responseMimeType": "application/json"},
    }

    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(url, params={"key": api_key}, json=payload)
            resp.raise_for_status()
            raw_text = (
                resp.json()["candidates"][0]["content"]["parts"][0]["text"]
            )
            data = json.loads(raw_text)
            severity = str(data.get("severity", "MEDIUM")).upper()
            if severity not in {"LOW", "MEDIUM", "HIGH", "CRITICAL"}:
                severity = "MEDIUM"

            raw_steps = data.get("diy_steps")
            diy_steps = [str(s) for s in raw_steps] if isinstance(raw_steps, list) else []
            # Safety guardrail: never expose DIY instructions for HIGH or CRITICAL hazards
            diy_eligible = bool(data.get("diy_eligible", False)) and severity not in {"HIGH", "CRITICAL"}
            if not diy_eligible:
                diy_steps = []

            return DiagnosisResult(
                fault_category=str(data.get("fault_category", "APPLIANCE")).upper(),
                severity=severity,
                probable_cause=str(data.get("probable_cause", "Diagnostic inspection required.")),
                safety_warnings=str(data.get("safety_warnings", "Disconnect power before inspecting unit.")),
                recommended_tools=str(data.get("recommended_tools", "Multimeter, Insulated Screwdriver Set")),
                estimated_cost_min=float(data.get("estimated_cost_min", 500)),
                estimated_cost_max=float(data.get("estimated_cost_max", 1500)),
                estimated_minutes=int(data.get("estimated_minutes", 45)),
                confidence_score=float(data.get("confidence_score", 0.85)),
                diy_eligible=diy_eligible,
                diy_steps=diy_steps,
                matched_manual_citations=citations,
                ai_provider=f"gemini:{model}",
            )
    except Exception:
        return None


def _fallback_diagnosis(req: DiagnoseRequest, citations: list[ManualCitation]) -> DiagnosisResult:
    text = f"{req.appliance_type} {req.brand or ''} {req.symptom_description}".lower()
    is_ac = any(k in text for k in ("ac", "air conditioner", "split", "hvac", "compressor", "e4", "e5"))
    has_water_electric_risk = any(k in text for k in ("spark", "smoke", "burn", "shock", "short")) or (
        "leak" in text and any(k in text for k in ("wire", "breaker", "power", "socket", "e4"))
    )

    category = "HVAC" if is_ac else "APPLIANCE"
    severity = "CRITICAL" if has_water_electric_risk else ("HIGH" if "leak" in text or "error" in text else "MEDIUM")

    manual_hint = f" (Manual ref: {citations[0].document_title}, p.{citations[0].page_number})" if citations else ""

    if "e4" in text:
        probable_cause = f"Drainage float switch triggered or blocked condensate drain line.{manual_hint}"
        tools = "Wet/dry vacuum, condensate flush pump, multimeter, screwdriver set"
        cost_min, cost_max, mins = 700.0, 1600.0, 45
        diy_eligible = False
        diy_steps: list[str] = []
    elif "oe" in text:
        probable_cause = f"Washing machine drain pump filter obstruction or faulty drain pump motor.{manual_hint}"
        tools = "Drain pan, pliers, multimeter, replacement drain pump"
        cost_min, cost_max, mins = 600.0, 1800.0, 50
        diy_eligible = severity not in {"HIGH", "CRITICAL"}
        diy_steps = [
            "Unplug the washing machine from the mains wall socket.",
            "Place a shallow tray under the bottom-front flap and unscrew the coin-trap filter slowly to drain water.",
            "Remove lint, coins, or hair from the filter mesh, rinse it, and inspect the rear drain hose for kinks.",
            "Re-tighten the filter cap, run a short Drain/Spin cycle, and dispatch a technician only if OE returns.",
        ] if diy_eligible else []
    elif any(k in text for k in ("not cooling", "filter", "dust", "ue", "unbalanced", "remote")):
        probable_cause = f"Minor airflow/sensor or load-balance issue suitable for safe homeowner checks.{manual_hint}"
        tools = "Microfiber cloth, soft brush, spirit level"
        cost_min, cost_max, mins = 400.0, 1000.0, 30
        diy_eligible = severity not in {"HIGH", "CRITICAL"}
        diy_steps = [
            "Turn off the appliance power switch before opening any external cover.",
            "Clean removable dust filters or mesh screens gently and let them dry completely.",
            "Check that the wall MCB is ON and restart the appliance after waiting 5 minutes.",
        ] if diy_eligible else []
    else:
        probable_cause = f"Component fault requiring on-site diagnostic inspection for {req.appliance_type}.{manual_hint}"
        tools = "Digital multimeter, clamp meter, insulated toolkit"
        cost_min, cost_max, mins = 500.0, 1500.0, 45
        diy_eligible = False
        diy_steps = []

    safety = (
        "Switch off the dedicated MCB/circuit breaker immediately before touching the unit."
        if severity in {"HIGH", "CRITICAL"}
        else "Unplug or switch off power before performing any safe inspection steps."
    )

    return DiagnosisResult(
        fault_category=category,
        severity=severity,
        probable_cause=probable_cause,
        safety_warnings=safety,
        recommended_tools=tools,
        estimated_cost_min=cost_min,
        estimated_cost_max=cost_max,
        estimated_minutes=mins,
        confidence_score=0.88 if citations else 0.72,
        diy_eligible=diy_eligible,
        diy_steps=diy_steps,
        matched_manual_citations=citations,
        ai_provider="deterministic-fallback",
    )
