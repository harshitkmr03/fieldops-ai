from io import BytesIO
from app.pdf_chunker import extract_and_chunk_pdf


def _minimal_pdf(pages: list[str]) -> bytes:
    objects: list[bytes] = [b"1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n"]
    page_ids = [3 + i * 2 for i in range(len(pages))]
    kids = " ".join(f"{pid} 0 R" for pid in page_ids)
    objects.append(f"2 0 obj\n<< /Type /Pages /Kids [{kids}] /Count {len(pages)} >>\nendobj\n".encode("latin-1"))
    font_id = 3 + len(pages) * 2
    for i, text in enumerate(pages):
        pid = 3 + i * 2
        cid = pid + 1
        esc = text.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")
        stream = f"BT /F1 11 Tf 40 740 Td ({esc}) Tj ET".encode("latin-1")
        objects.append(
            f"{pid} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] "
            f"/Resources << /Font << /F1 {font_id} 0 R >> >> /Contents {cid} 0 R >>\nendobj\n".encode("latin-1")
        )
        objects.append(
            f"{cid} 0 obj\n<< /Length {len(stream)} >>\nstream\n".encode("latin-1")
            + stream + b"\nendstream\nendobj\n"
        )
    objects.append(f"{font_id} 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n".encode("latin-1"))

    body = bytearray(b"%PDF-1.4\n")
    offsets = [0]
    for obj in objects:
        offsets.append(len(body))
        body.extend(obj)
    xref = len(body)
    body.extend(f"xref\n0 {len(objects) + 1}\n0000000000 65535 f \n".encode("latin-1"))
    for off in offsets[1:]:
        body.extend(f"{off:010d} 00000 n \n".encode("latin-1"))
    body.extend(f"trailer\n<< /Size {len(objects) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode("latin-1"))
    return bytes(body)


def test_extract_and_chunk_pdf_tracks_pages_and_overlap():
    pdf = _minimal_pdf([
        "Daikin Error E4 indicates condensate drain float switch open or drain hose blockage.",
        "Always switch off the 230V MCB before inspecting the indoor unit PCB.",
    ])
    chunks = extract_and_chunk_pdf(pdf, chunk_size=55, overlap=15)
    assert len(chunks) >= 3
    assert chunks[0].page_number == 1
    assert any(c.page_number == 2 for c in chunks)
    assert "E4" in chunks[0].content
