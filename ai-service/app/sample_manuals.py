from app.gemini_client import embed_text
from app.pdf_chunker import extract_and_chunk_pdf


def build_minimal_pdf(pages: list[str]) -> bytes:
    """
    Pure-Python minimal valid PDF generator (zero extra dependencies).
    Produces real multi-page PDF documents readable by pypdf.PdfReader
    for seeding sample repair manuals and running Pytest RAG specs.
    """
    objects: list[bytes] = []

    # 1: Catalog, 2: Pages (kids filled after page objects are built)
    objects.append(b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n")
    page_obj_ids = [3 + i * 2 for i in range(len(pages))]
    kids = " ".join(f"{pid} 0 R" for pid in page_obj_ids)
    objects.append(f"2 0 obj\n<< /Type /Pages /Kids [{kids}] /Count {len(pages)} >>\nendobj\n".encode("latin-1"))

    font_obj_id = 3 + len(pages) * 2
    for i, text in enumerate(pages):
        page_id = 3 + i * 2
        content_id = page_id + 1
        escaped = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        stream = f"BT /F1 11 Tf 40 740 Td ({escaped}) Tj ET".encode("latin-1", errors="replace")
        objects.append(
            f"{page_id} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 {font_obj_id} 0 R >> >> /Contents {content_id} 0 R >>\nendobj\n".encode("latin-1")
        )
        objects.append(
            f"{content_id} 0 obj\n<< /Length {len(stream)} >>\nstream\n".encode("latin-1")
            + stream
            + b"\nendstream\nendobj\n"
        )

    objects.append(
        f"{font_obj_id} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n".encode("latin-1")
    )

    body = bytearray(b"%PDF-1.4\n")
    offsets: list[int] = [0]
    for obj in objects:
        offsets.append(len(body))
        body.extend(obj)

    xref_pos = len(body)
    body.extend(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode("latin-1"))
    for off in offsets[1:]:
        body.extend(f"{off:010d} 00000 n \n".encode("latin-1"))

    body.extend(
        f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref_pos}\n%%EOF\n".encode("latin-1")
    )
    return bytes(body)


SAMPLE_MANUALS = [
    {
        "brand": "Daikin",
        "appliance_type": "Split AC",
        "title": "Daikin Split AC Inverter Service Manual",
        "pages": [
            "Error Code E4: Indoor condensate drain pump float switch open or drain pipe blocked. "
            "Check drain tray for standing water, flush condensate hose with pump, and test float switch continuity (0 ohms when closed). "
            "Disconnect 230V mains breaker before opening indoor PCB cover.",
            "Error Code E5: Outdoor compressor inverter overload or high discharge temperature. "
            "Inspect condenser coils for heavy dust, verify outdoor fan motor rotation, and measure refrigerant suction pressure.",
        ],
    },
    {
        "brand": "LG",
        "appliance_type": "Washing Machine",
        "title": "LG Front-Load Washer Diagnostic Guide",
        "pages": [
            "Error Code OE: Water drainage timeout exceeding 10 minutes. "
            "Clean front coin trap debris filter, inspect corrugated drain hose for kinks, and check drain pump resistance (150-220 ohms).",
            "Error Code UE: Unbalanced drum load detected during spin cycle. "
            "Level adjustable feet with spirit level and check suspension shock absorbers for wear.",
        ],
    },
    {
        "brand": "Samsung",
        "appliance_type": "Refrigerator",
        "title": "Samsung Frost-Free Refrigerator Cooling Guide",
        "pages": [
            "Weak Cooling or Warm Compartment: Check door rubber gasket seal for cold air leaks, ensure 3-4 inch rear condenser clearance, and clear tall food containers blocking interior air vents.",
            "Frost Buildup on Evaporator Vents: Switch off mains power before defrosting naturally with doors open; check defrost heater thermal fuse and evaporator fan continuity (service technician only).",
        ],
    },
    {
        "brand": "Whirlpool",
        "appliance_type": "Dishwasher",
        "title": "Whirlpool Dishwasher Drain & Spray Care Guide",
        "pages": [
            "Water Not Draining or Standing in Sump: Disconnect power breaker, lift bottom cylinder mesh filter and rinse debris under running water, and inspect sink trap air-gap hose for blockages.",
            "Poor Wash Performance: Remove rotating spray arms safely and flush blocked water jets with warm water; check inlet water valve filter screen for sediment.",
        ],
    },
    {
        "brand": "IFB",
        "appliance_type": "Microwave",
        "title": "IFB Convection Microwave Safety & Care Manual",
        "pages": [
            "Turntable Not Spinning or Uneven Heating: Unplug power cord before cleaning glass tray roller ring and coupler hub; test only microwave-safe ceramic containers.",
            "HIGH-VOLTAGE HAZARD — Do NOT open outer cabinet: Capacitor and magnetron assembly retain lethal voltage even after unplugging. Sparks inside cavity (arcing) or no heating requires a verified Service Pro.",
        ],
    },
    {
        "brand": "Racold",
        "appliance_type": "Water Heater",
        "title": "Racold Storage Water Heater (Geyser) Service Guide",
        "pages": [
            "No Hot Water or Power Indicator Off: Check wall ELCB/MCB plug switch; thermal cutout reset requires technician inspection if tripped repeatedly. Keep 230V mains OFF before touching any outer housing.",
            "Pressure Relief Valve Drip or Leak Near Wiring: Never block multi-function safety valve; switch off mains MCB immediately if water drips near power cable or thermostat cover and dispatch a Pro.",
        ],
    },
]


async def seed_sample_manuals_if_empty(store) -> None:
    """Idempotently seeds baseline PDF manuals so every home appliance has grounded citations."""
    try:
        existing_titles = {m.title.strip().lower() for m in store.list_documents()}
    except Exception:
        return

    for manual in SAMPLE_MANUALS:
        if manual["title"].strip().lower() in existing_titles:
            continue
        pdf_bytes = build_minimal_pdf(manual["pages"])
        chunks = extract_and_chunk_pdf(pdf_bytes)
        embeddings = [await embed_text(c.content) for c in chunks]
        store.save_manual(
            brand=manual["brand"],
            appliance_type=manual["appliance_type"],
            title=manual["title"],
            chunks=chunks,
            embeddings=embeddings,
        )
