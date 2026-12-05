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
