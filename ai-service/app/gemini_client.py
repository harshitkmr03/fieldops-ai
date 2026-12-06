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
        "outputDimensionality": EMBEDDING_DIM,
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
            "Answer the technician's question using ONLY facts printed in MANUAL EXCERPTS below. "
            "Do NOT extrapolate, invent model-specific voltage/resistance numbers, or cite outside knowledge. "
            "Cite the exact document title and page number. "
            "If the excerpts do not directly contain the answer, respond strictly with: "
            "'Insufficient detail in the matched manual excerpts to answer this confidently.'\n\n"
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
                    cleaned = text.strip()
                    lower_cleaned = cleaned.lower()
                    # Verify LLM response either explicitly abstains or references a retrieved citation title
                    has_ref = any(c.document_title.lower().split()[0] in lower_cleaned for c in citations)
                    if "insufficient detail" in lower_cleaned or has_ref:
                        return cleaned, f"gemini:{settings.gemini_model}"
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
    has_manuals = bool(citations)
    manual_notes = "\n".join(
        f"- ({c.document_title}, Page {c.page_number}): {c.excerpt}"
        for c in citations
    ) or (
        "NO BRAND MANUAL MATCHED IN DATABASE. Provide ONLY safe, general inspection guidance; "
        "NEVER invent brand-specific error codes, exact ohm/voltage measurements, or part numbers. "
        "Set confidence_score <= 0.65 and note clearly in probable_cause that it is a general estimate."
    )

    raw_lang = (req.language or "en").lower()
    is_hi = raw_lang in {"hi", "hinglish", "hindi"}
    lang_label = "simple everyday Hindi/Hinglish (Devanagari script with familiar words like AC, MCB, Filter, Plug)" if is_hi else "English"

    prompt = (
        "Analyze this appliance/equipment fault and respond ONLY with valid JSON matching these keys: "
        "fault_category (string, e.g. HVAC, APPLIANCE, ELECTRICAL, PLUMBING), "
        "severity (one of LOW, MEDIUM, HIGH, CRITICAL), "
        "probable_cause (string), safety_warnings (string), recommended_tools (string), "
        "estimated_cost_min (number in INR), estimated_cost_max (number in INR), "
        "estimated_minutes (integer), confidence_score (number between 0.0 and 1.0), "
        "diy_eligible (boolean: true ONLY if a homeowner can safely try non-invasive steps without opening sealed panels, live wiring, or refrigerant/gas parts; "
        "false for sparking, smoke, burning smell, gas/refrigerant leaks, electric shock, or live wiring), "
        "diy_steps (array of concise one-action safe homeowner steps sized strictly to the work required—2-3 steps for simple resets/balance checks, "
        "4-8 ordered steps from Stage 1 quick checks to Stage 2 deeper safe home checks when warranted; OR empty array [] when diy_eligible is false).\n"
        f"Write probable_cause, safety_warnings, and diy_steps in {lang_label}.\n"
        f"Grounding rule: {'Anchor causes and checks to the matched manual excerpts below.' if has_manuals else 'No manual matched; do NOT fabricate OEM codes or model specs.'}\n\n"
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
            # Safety guardrail: never expose DIY instructions for HIGH/CRITICAL hazards or electrical/gas risk keywords
            symptom_lower = f"{req.appliance_type} {req.brand or ''} {req.symptom_description}".lower()
            diy_eligible = (
                bool(data.get("diy_eligible", False))
                and severity not in {"HIGH", "CRITICAL"}
                and not _has_safety_risk(symptom_lower)
            )
            if not diy_eligible:
                diy_steps = []

            raw_conf = float(data.get("confidence_score", 0.75 if has_manuals else 0.6))
            calibrated_conf = min(0.95, max(0.2, raw_conf))
            if not has_manuals:
                calibrated_conf = min(calibrated_conf, 0.65)

            return DiagnosisResult(
                fault_category=str(data.get("fault_category", "APPLIANCE")).upper(),
                severity=severity,
                probable_cause=str(data.get("probable_cause", "Diagnostic inspection required.")),
                safety_warnings=str(data.get("safety_warnings", "Disconnect power before inspecting unit.")),
                recommended_tools=str(data.get("recommended_tools", "Multimeter, Insulated Screwdriver Set")),
                estimated_cost_min=float(data.get("estimated_cost_min", 500)),
                estimated_cost_max=float(data.get("estimated_cost_max", 1500)),
                estimated_minutes=int(data.get("estimated_minutes", 45)),
                confidence_score=round(calibrated_conf, 2),
                diy_eligible=diy_eligible,
                diy_steps=diy_steps,
                matched_manual_citations=citations,
                ai_provider=f"gemini:{model}",
            )
    except Exception:
        return None


def _has_safety_risk(text: str) -> bool:
    """Blocks DIY whenever electrical, fire, gas/refrigerant, or wet-power hazards exist."""
    if any(
        k in text
        for k in (
            "spark",
            "smoke",
            "burn",
            "shock",
            "short",
            "gas",
            "refrigerant",
            "स्पार्क",
            "धुआं",
            "जलने",
            "झटका",
            "गैस",
        )
    ):
        return True
    has_leak = "leak" in text or "टपक" in text or "लीक" in text
    return has_leak and any(
        k in text for k in ("wire", "breaker", "power", "socket", "switch", "e4", "स्विच", "बिजली", "तार")
    )


def _fallback_diagnosis(req: DiagnoseRequest, citations: list[ManualCitation]) -> DiagnosisResult:
    text = f"{req.appliance_type} {req.brand or ''} {req.symptom_description}".lower()
    is_hi = (req.language or "en").strip().lower() in {"hi", "hinglish", "hindi"}
    is_ac = bool(re.search(r"\b(ac|air conditioner|split ac|hvac|compressor|thermostat|condenser|e4|e5)\b", text)) or "स्प्लिट" in text
    is_washer = any(k in text for k in ("washer", "washing machine", "drum", "coin trap", "oe", "ue", "वॉशिंग", "ड्रम"))
    is_fridge = any(k in text for k in ("fridge", "refrigerator", "freezer", "gasket", "फ़्रिज"))
    is_safe_oe = (
        bool(re.search(r"\boe\b", text))
        or "coin trap" in text
        or "not draining" in text
        or "water standing" in text
        or "पानी बाहर नहीं" in text
        or "पानी जमा" in text
    )
    is_safe_ue = (
        bool(re.search(r"\bue\b", text))
        or "unbalanced" in text
        or "shaking" in text
        or "vibrat" in text
        or "हिल रही" in text
    )
    is_safe_filter = any(
        k in text
        for k in (
            "filter",
            "dust",
            "dusty",
            "weak airflow",
            "not cooling",
            "warm air",
            "frost",
            "ice buildup",
            "door seal",
            "फ़िल्टर",
            "धूल",
            "ठंडा नहीं",
            "गंदा",
            "बर्फ",
            "रबर सील",
        )
    )
    is_safe_power = any(
        k in text for k in ("tripped mcb", "wall mcb", "not turning on", "blank", "does not light up", "mcb बंद", "चालू नहीं")
    ) and not _has_safety_risk(text)

    has_water_electric_risk = _has_safety_risk(text)

    category = "HVAC" if is_ac else "APPLIANCE"
    if has_water_electric_risk:
        severity = "CRITICAL"
    elif "e4" in text or "e5" in text or "leak" in text or "pcb" in text:
        severity = "HIGH"
    elif is_safe_oe or is_safe_ue or is_safe_filter:
        severity = "LOW"
    else:
        severity = "MEDIUM"

    manual_hint = f" (Manual ref: {citations[0].document_title}, p.{citations[0].page_number})" if citations else ""

    if "e4" in text:
        probable_cause = (
            f"ड्रेनेज फ्लोट स्विच या ड्रेन पाइप ब्लॉक होने से पानी टपक रहा है।{manual_hint}"
            if is_hi
            else f"Drainage float switch triggered or blocked condensate drain line.{manual_hint}"
        )
        tools = "फ्लश पंप, मल्टीमीटर, स्क्रूड्राइवर सेट" if is_hi else "Wet/dry vacuum, condensate flush pump, multimeter, screwdriver set"
        cost_min, cost_max, mins = 700.0, 1600.0, 45
        diy_eligible = False
        diy_steps: list[str] = []
    elif is_safe_oe and not has_water_electric_risk:
        probable_cause = (
            f"वॉशिंग मशीन का ड्रेन फ़िल्टर (coin trap) कचरे से जाम है या ड्रेन पाइप मुड़ा है।{manual_hint}"
            if is_hi
            else f"Washing machine drain filter obstruction or kinked drain hose.{manual_hint}"
        )
        tools = "छोटा कटोरा, सूखा कपड़ा" if is_hi else "Shallow bowl, cloth towel"
        cost_min, cost_max, mins = 500.0, 1400.0, 25
        diy_eligible = True
        diy_steps = (
            [
                "सबसे पहले वॉशिंग मशीन का प्लग दीवार के सॉकेट से निकाल दें।",
                "नीचे आगे के फ्लैप के नीचे एक कटोरा और कपड़ा रखकर फ्लैप खोलें।",
                "गोल फ़िल्टर कैप को धीरे से घुमाकर खोलें और सिक्के, बाल या रेशे साफ करें।",
                "मशीन के पीछे का ड्रेन पाइप देखें कि कहीं मुड़ा या ऊँचा दबा हुआ तो नहीं है और सिंक नाली साफ करें।",
                "फ़िल्टर कैप कसकर वापस लगाएं और 5 मिनट का Drain/Spin टेस्ट चलाएं।",
            ]
            if is_hi
            else [
                "Unplug the washing machine from the mains wall socket.",
                "Place a shallow tray and towel under the bottom-front flap and open the access door.",
                "Unscrew the coin-trap filter slowly and clear lint, hair, or coins.",
                "Inspect the rear drain hose for kinks or blockage at the wall drain tip without opening internal panels.",
                "Tighten the cap firmly and run a 5-minute Drain/Spin test to verify water clears cleanly.",
            ]
        )
    elif is_safe_ue and not has_water_electric_risk:
        probable_cause = (
            f"स्पिन के दौरान ड्रम में कपड़े एक तरफ इकट्ठा हैं या मशीन के पैर समतल नहीं हैं।{manual_hint}"
            if is_hi
            else f"Unbalanced drum load or uneven washing machine feet during spin.{manual_hint}"
        )
        tools = "किसी टूल की ज़रूरत नहीं" if is_hi else "None required"
        cost_min, cost_max, mins = 400.0, 1000.0, 20
        diy_eligible = True
        diy_steps = (
            [
                "मशीन को Pause करें और दीवार से प्लग निकाल दें।",
                "ड्रम खोलें और भारी कपड़ों को चारों तरफ बराबर फैला दें।",
                "चारों रबर पैर फ़र्श पर समतल जांचकर छोटा Spin टेस्ट चलाएं।",
            ]
            if is_hi
            else [
                "Pause the cycle and unplug the washing machine.",
                "Open the door and untangle heavy clothes evenly around the drum.",
                "Verify all four rubber feet sit flat on the floor, shut the door, and run a Spin test.",
            ]
        )
    elif is_ac and is_safe_filter and not has_water_electric_risk:
        probable_cause = (
            f"इनडोर AC का जाली फ़िल्टर धूल से जाम होने, कॉइल पर बर्फ या बाहर ड्रेन पाइप में रुकावट से कूलिंग कम हो सकती है।{manual_hint}"
            if is_hi
            else f"Dusty indoor AC mesh filter, frosted coil, or outdoor fan/drain airflow restriction.{manual_hint}"
        )
        tools = "साफ़ पानी, मुलायम ब्रश, सूखा कपड़ा" if is_hi else "Soft brush or clean water rinse, dry microfiber cloth"
        cost_min, cost_max, mins = 400.0, 1000.0, 30
        diy_eligible = True
        diy_steps = (
            [
                "रिमोट से AC बंद करें और दीवार की MCB/स्विच ऑफ करें।",
                "सामने का कवर धीरे से उठाकर दोनों जाली फ़िल्टर बाहर निकालें और पानी से धोकर छांव में सुखाएं।",
                "सूखे फ़िल्टर वापस लगाकर कवर बंद करें और MCB चालू कर जांचें।",
                "अगर हवा अभी भी कम है, तो बाहर की यूनिट की जाली के पास पत्तियां/धूल या बंद पर्दा हटाकर खुली हवा की जगह सुनिश्चित करें (कवर न खोलें)।",
                "बाहरी ड्रेन पाइप का आखिरी सिरा देखें कि मिट्टी या मुड़ाव से बंद तो नहीं है।",
                "बर्फ जमी हो तो 20 मिनट सिर्फ़ Fan मोड चलाकर बर्फ पिघलाएं, फिर 24°C Cool मोड पर जांचें।",
            ]
            if is_hi
            else [
                "Switch off the AC with the remote and turn off the wall MCB/power switch.",
                "Lift the front indoor panel, slide out the mesh dust filters, rinse with clean water, and dry completely in shade.",
                "Slide the dry filters back in, shut the front cover, switch the MCB on, and check airflow.",
                "If cooling is still weak, clear leaves or curtains blocking the outdoor unit airflow grille without opening the sealed casing.",
                "Check the outdoor drain pipe outlet tip for mud clogs or sharp bends.",
                "Run Fan-only mode for 20 minutes to melt any frost on coils, then test Cool mode at 24°C.",
            ]
        )
    elif is_fridge and is_safe_filter and not has_water_electric_risk:
        probable_cause = (
            f"हवा के वेंट जाम होने, डायल सेटिंग, दरवाज़े की रबर सील या पीछे की धूल से कूलिंग कम है।{manual_hint}"
            if is_hi
            else f"Airflow vent blockage, thermostat setting, loose door gasket, or restricted rear ventilation.{manual_hint}"
        )
        tools = "साफ़ गीला कपड़ा, सूखा ब्रश" if is_hi else "Microfiber cloth, warm soapy water, soft dust brush"
        cost_min, cost_max, mins = 450.0, 1200.0, 30
        diy_eligible = True
        diy_steps = (
            [
                "फ़्रिज का प्लग और अंदर का कूलिंग डायल मीडियम सेटिंग पर जांचें।",
                "दरवाज़े की रबर सील को गीले कपड़े से पोंछकर साफ करें ताकि हवा बाहर न निकले।",
                "अंदर हवा के वेंट के सामने रखे बड़े डिब्बे थोड़ा हटा दें।",
                "दीवार से प्लग निकालकर देखें कि फ़्रिज के पीछे 3–4 इंच हवा की जगह है और बाहरी जाली की धूल हल्के ब्रश से साफ करें।",
                "अगर बर्फ ज़्यादा जमी हो तो दरवाज़ा खोलकर प्राकृतिक रूप से पिघलने दें (चाकू न लगाएं), फिर 2 घंटे बंद रखकर जांचें।",
            ]
            if is_hi
            else [
                "Check that the refrigerator plug is firmly seated and the thermostat dial is on medium-cool.",
                "Wipe the rubber door gasket clean and test if it holds a sheet of paper snugly when shut.",
                "Move tall food containers back from interior air vents so cold air circulates freely.",
                "Unplug safely and ensure 3–4 inches clearance behind the fridge while gently brushing dust from outer rear vents.",
                "If heavy frost blocks vents, let ice melt naturally with doors open (never use sharp knives), then keep shut for 2 hours to test.",
            ]
        )
    elif is_safe_power:
        probable_cause = (
            f"दीवार का MCB स्विच, प्लग सॉकेट या स्टेबलाइज़र देरी (delay) के कारण पावर नहीं आ रही है।{manual_hint}"
            if is_hi
            else f"Wall MCB trip, loose socket connection, or voltage stabilizer restart delay.{manual_hint}"
        )
        tools = "टेस्टर या दूसरा काम करने वाला प्लग (वैकल्पिक)" if is_hi else "No tools required"
        cost_min, cost_max, mins = 350.0, 900.0, 15
        diy_eligible = True
        diy_steps = (
            [
                "उपकरण का स्विच बंद करें और देखें कि दीवार की MCB/ब्रेकर नीचे तो नहीं गिरी है।",
                "प्लग सॉकेट और स्टेबलाइज़र की लाइट जांचें; अगर प्लग ढीला या काला है तो तुरंत रोक दें और टेक्नीशियन बुलाएं।",
                "MCB को एक बार ऊपर करें और 5 मिनट इंतजार करके उपकरण चालू करें (अगर दोबारा MCB गिरे तो आगे कोशिश न करें)।",
            ]
            if is_hi
            else [
                "Turn off the appliance switch first and check if the wall MCB breaker tripped down.",
                "Inspect the outer plug and stabilizer indicator; stop immediately if you see scorch marks or feel heat.",
                "Reset the MCB once and wait 5 minutes before powering on; if it trips again, stop DIY and book a technician.",
            ]
        )
    elif not is_washer and is_safe_filter and not has_water_electric_risk:
        probable_cause = (
            f"सामान्य फ़िल्टर या पावर जांच से घर पर ठीक किया जा सकता है।{manual_hint}"
            if is_hi
            else f"Minor airflow or removable filter blockage suitable for safe homeowner checks.{manual_hint}"
        )
        tools = "मुलायम ब्रश, सूखा कपड़ा" if is_hi else "Soft brush, dry microfiber cloth"
        cost_min, cost_max, mins = 400.0, 1000.0, 25
        diy_eligible = True
        diy_steps = (
            [
                "कोई भी बाहरी कवर खोलने से पहले मेन स्विच/MCB बंद करें।",
                "बाहरी धूल जाली या फ़िल्टर साफ करें और पूरी तरह सूखने दें।",
                "5 मिनट बाद स्विच चालू करके फिर से चलाएं।",
            ]
            if is_hi
            else [
                "Switch off the appliance power before opening any external cover.",
                "Clean removable dust filters or mesh screens gently and let them dry completely.",
                "Verify the wall power switch/MCB is ON and restart after 5 minutes.",
            ]
        )
    else:
        probable_cause = (
            f"{req.appliance_type} के अंदरूनी हिस्से में खराबी की जांच के लिए टेक्नीशियन की ज़रूरत है।{manual_hint}"
            if is_hi
            else f"Component fault requiring on-site diagnostic inspection for {req.appliance_type}.{manual_hint}"
        )
        tools = "मल्टीमीटर, इंसुलेटेड टूलकिट" if is_hi else "Digital multimeter, clamp meter, insulated toolkit"
        cost_min, cost_max, mins = 500.0, 1500.0, 45
        diy_eligible = False
        diy_steps = []

    if is_hi:
        safety = (
            "यूनिट को छूने से पहले तुरंत मुख्य MCB/ब्रेकर बंद कर दें।"
            if severity in {"HIGH", "CRITICAL"}
            else "कोई भी जांच शुरू करने से पहले प्लग या पावर स्विच बंद करें।"
        )
    else:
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
        confidence_score=0.88 if citations else 0.62,
        diy_eligible=diy_eligible,
        diy_steps=diy_steps,
        matched_manual_citations=citations,
        ai_provider="deterministic-fallback",
    )
