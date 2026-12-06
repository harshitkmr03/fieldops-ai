from fastapi.testclient import TestClient

from app.main import app
from app.pdf_chunker import extract_and_chunk_pdf
from app.sample_manuals import build_minimal_pdf

HEADERS = {"X-Internal-Secret": "dev-internal-secret"}


def test_pdf_chunking_preserves_page_numbers_and_text():
    pdf_bytes = build_minimal_pdf([
        "Page one discusses compressor thermal cutout.",
        "Page two covers fan capacitor replacement steps.",
    ])
    chunks = extract_and_chunk_pdf(pdf_bytes, chunk_size=120, overlap=20)
    assert len(chunks) >= 2
    assert chunks[0].page_number == 1
    assert "compressor" in chunks[0].content.lower()
    assert any(c.page_number == 2 for c in chunks)


def test_internal_secret_blocks_unauthorized_requests():
    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/manuals/ask",
            json={"question": "How to fix E4 error?"},
        )
        assert resp.status_code == 401


def test_diagnose_automatically_uses_seeded_manual_rag():
    with TestClient(app) as client:
        health = client.get("/health")
        assert health.status_code == 200
        assert health.json()["indexedManuals"] >= 2

        resp = client.post(
            "/api/v1/diagnose",
            headers=HEADERS,
            json={
                "appliance_type": "Split AC",
                "brand": "Daikin",
                "symptom_description": "Flashing E4 error code and water leak near power switch",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["fault_category"] == "HVAC"
        assert data["severity"] == "CRITICAL"
        assert data["diy_eligible"] is False
        assert data["diy_steps"] == []
        assert len(data["matched_manual_citations"]) >= 1
        assert "Daikin" in data["matched_manual_citations"][0]["document_title"]


def test_minor_washer_oe_issue_offers_safe_diy_steps():
    with TestClient(app) as client:
        resp = client.post(
            "/api/v1/diagnose",
            headers=HEADERS,
            json={
                "appliance_type": "Washing Machine",
                "brand": "LG",
                "symptom_description": "Stopped mid-cycle with OE drain timeout",
            },
        )
        assert resp.status_code == 200
        data = resp.json()
        assert data["diy_eligible"] is True
        assert len(data["diy_steps"]) >= 3


def test_ingest_new_pdf_manual_and_query_with_citation():
    custom_pdf = build_minimal_pdf([
        "Bosch Dishwasher Error E15 means water entered the base pan activating the aqua-stop float.",
        "Tilt unit 45 degrees carefully after unplugging mains to drain base pan before inspecting seal.",
    ])

    with TestClient(app) as client:
        ingest_resp = client.post(
            "/api/v1/manuals/ingest",
            headers=HEADERS,
            data={
                "brand": "Bosch",
                "appliance_type": "Dishwasher",
                "title": "Bosch SilencePlus Dishwasher Manual",
            },
            files={"file": ("bosch_dishwasher.pdf", custom_pdf, "application/pdf")},
        )
        assert ingest_resp.status_code == 201
        assert ingest_resp.json()["total_chunks"] >= 2

        ask_resp = client.post(
            "/api/v1/manuals/ask",
            headers=HEADERS,
            json={
                "question": "What does Bosch Dishwasher Error E15 mean?",
                "brand": "Bosch",
                "appliance_type": "Dishwasher",
                "top_k": 2,
            },
        )
        assert ask_resp.status_code == 200
        body = ask_resp.json()
        assert body["grounded_in_manual"] is True
        assert "aqua-stop" in body["answer"].lower()
        assert body["citations"][0]["page_number"] == 1


def test_washing_machine_not_misclassified_and_e4_ranks_first():
    with TestClient(app) as client:
        diag = client.post(
            "/api/v1/diagnose",
            headers=HEADERS,
            json={
                "appliance_type": "Washing Machine",
                "brand": "LG",
                "symptom_description": "Pipe leakage from rear hose",
            },
        )
        assert diag.status_code == 200
        assert diag.json()["fault_category"] == "APPLIANCE"

        oe_diag = client.post(
            "/api/v1/diagnose",
            headers=HEADERS,
            json={
                "appliance_type": "Washing Machine",
                "brand": "LG",
                "symptom_description": "Front-load washer stopped mid-cycle showing OE drain timeout error.",
            },
        )
        assert oe_diag.status_code == 200
        assert oe_diag.json()["diy_eligible"] is True
        assert len(oe_diag.json()["diy_steps"]) >= 3

        ac_diag = client.post(
            "/api/v1/diagnose",
            headers=HEADERS,
            json={
                "appliance_type": "Split AC",
                "brand": "Daikin",
                "symptom_description": "AC is not cooling well and the indoor mesh filter is dusty.",
            },
        )
        assert ac_diag.status_code == 200
        ac_data = ac_diag.json()
        assert ac_data["diy_eligible"] is True
        assert "spirit level" not in ac_data["recommended_tools"].lower()
        assert "load-balance" not in ac_data["probable_cause"].lower()

        ask = client.post(
            "/api/v1/manuals/ask",
            headers=HEADERS,
            json={
                "question": "Daikin Split AC flashing E4 error code — what should I inspect?",
                "top_k": 3,
            },
        )
        assert ask.status_code == 200
        assert "error code e4" in ask.json()["answer"].lower()

        hi_diag = client.post(
            "/api/v1/diagnose",
            headers=HEADERS,
            json={
                "appliance_type": "Washing Machine",
                "brand": "LG",
                "symptom_description": "Showing OE drain timeout error",
                "language": "hi",
            },
        )
        assert hi_diag.status_code == 200
        assert hi_diag.json()["diy_eligible"] is True
        assert any("\u0900" <= ch <= "\u097f" for ch in hi_diag.json()["probable_cause"])


def test_tts_normalizes_to_english_or_hindi():
    from app.tts_service import normalize_language

    assert normalize_language("en") == "en"
    assert normalize_language("hi") == "hi"
    assert normalize_language("hinglish") == "hi"
    assert normalize_language("ta") == "en"


def test_work_based_diy_step_counts_and_safety_stop():
    with TestClient(app) as client:
        # Thorough safe AC fix offers extended work-based steps (6 steps)
        ac_resp = client.post(
            "/api/v1/diagnose",
            headers=HEADERS,
            json={
                "appliance_type": "Split AC",
                "brand": "Daikin",
                "symptom_description": "AC is not cooling well and indoor mesh filter is dusty.",
            },
        )
        assert ac_resp.status_code == 200
        ac_data = ac_resp.json()
        assert ac_data["diy_eligible"] is True
        assert len(ac_data["diy_steps"]) >= 5

        # Simple washer imbalance fix stays concise (3 steps)
        ue_resp = client.post(
            "/api/v1/diagnose",
            headers=HEADERS,
            json={
                "appliance_type": "Washing Machine",
                "brand": "LG",
                "symptom_description": "Shaking and showing UE unbalanced load error.",
            },
        )
        assert ue_resp.status_code == 200
        ue_data = ue_resp.json()
        assert ue_data["diy_eligible"] is True
        assert len(ue_data["diy_steps"]) == 3

        # Safety risk (sparks/burning smell) strictly returns 0 DIY steps
        hazard_resp = client.post(
            "/api/v1/diagnose",
            headers=HEADERS,
            json={
                "appliance_type": "Split AC",
                "brand": "Daikin",
                "symptom_description": "Sparking and burning smell from indoor unit switch.",
            },
        )
        assert hazard_resp.status_code == 200
        hazard_data = hazard_resp.json()
        assert hazard_data["severity"] == "CRITICAL"
        assert hazard_data["diy_eligible"] is False
        assert hazard_data["diy_steps"] == []


def test_manual_preview_delete_and_citation_score():
    pdf_bytes = build_minimal_pdf([
        "Temporary Manual Page 1: Error Code E9 safety cutout reset.",
    ])
    with TestClient(app) as client:
        # Check boosted E4 citation score stays meaningfully high (>= E5)
        ask = client.post(
            "/api/v1/manuals/ask",
            headers=HEADERS,
            json={"question": "Daikin Split AC flashing E4 error code", "top_k": 3},
        )
        assert ask.status_code == 200
        cits = ask.json()["citations"]
        assert len(cits) >= 1
        assert "e4" in cits[0]["excerpt"].lower()
        assert cits[0]["similarity"] >= 0.35

        ingest_resp = client.post(
            "/api/v1/manuals/ingest",
            headers=HEADERS,
            files={"file": ("temp_manual.pdf", pdf_bytes, "application/pdf")},
            data={"brand": "TestBrand", "appliance_type": "AC", "title": "Temp Guide"},
        )
        assert ingest_resp.status_code == 201
        doc_id = ingest_resp.json()["document_id"]

        detail = client.get(f"/api/v1/manuals/{doc_id}", headers=HEADERS)
        assert detail.status_code == 200
        assert len(detail.json()["sections"]) >= 1

        deleted = client.delete(f"/api/v1/manuals/{doc_id}", headers=HEADERS)
        assert deleted.status_code == 204
        assert client.get(f"/api/v1/manuals/{doc_id}", headers=HEADERS).status_code == 404


def test_rag_relevance_cutoff_abstains_and_all_appliances_seeded():
    with TestClient(app) as client:
        manuals = client.get("/api/v1/manuals", headers=HEADERS).json()
        appliance_types = {m["appliance_type"] for m in manuals}
        assert {"Split AC", "Washing Machine", "Refrigerator", "Dishwasher", "Microwave", "Water Heater"}.issubset(
            appliance_types
        )

        # Completely unrelated query must hit relevance cutoff and refuse to hallucinate
        off_topic = client.post(
            "/api/v1/manuals/ask",
            headers=HEADERS,
            json={"question": "How to bake pepperoni pizza at 450 degrees?", "top_k": 3},
        )
        assert off_topic.status_code == 200
        body = off_topic.json()
        assert body["grounded_in_manual"] is False
        assert body["citations"] == []
        assert body["ai_provider"] == "manual-guard-empty"

        # Unmatched appliance fault caps self-reported confidence <= 0.65
        unmatched = client.post(
            "/api/v1/diagnose",
            headers=HEADERS,
            json={
                "appliance_type": "Espresso Machine",
                "brand": "UnknownBrand",
                "symptom_description": "Noisy espresso portafilter gasket squeak",
            },
        )
        assert unmatched.status_code == 200
        unmatched_data = unmatched.json()
        assert unmatched_data["matched_manual_citations"] == []
        assert unmatched_data["confidence_score"] <= 0.65

