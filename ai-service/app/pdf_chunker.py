from dataclasses import dataclass
from io import BytesIO
from pypdf import PdfReader


@dataclass(frozen=True)
class PdfChunk:
    """Single overlapping text segment extracted from a PDF repair manual."""
    chunk_index: int
    page_number: int
    content: str


def extract_and_chunk_pdf(
    pdf_bytes: bytes,
    chunk_size: int = 550,
    overlap: int = 100,
) -> list[PdfChunk]:
    """
    Extracts text page-by-page using pypdf and splits into overlapping chunks.

    Why overlap?
      An error code title might sit at the end of one chunk while its fix sits at the
      start of the next. Overlapping ensures neither half loses context during vector search.
    """
    if overlap >= chunk_size:
        raise ValueError("overlap must be smaller than chunk_size")

    reader = PdfReader(BytesIO(pdf_bytes))
    chunks: list[PdfChunk] = []
    global_index = 0

    for page_idx, page in enumerate(reader.pages, start=1):
        raw_text = (page.extract_text() or "").strip()
        if not raw_text:
            continue

        # Normalize excessive whitespace while keeping readable spacing
        normalized = " ".join(raw_text.split())
        start = 0
        while start < len(normalized):
            end = min(len(normalized), start + chunk_size)
            # Snap to nearest word boundary when not at end of page
            if end < len(normalized):
                last_space = normalized.rfind(" ", start, end)
                if last_space > start + (chunk_size // 2):
                    end = last_space

            segment = normalized[start:end].strip()
            if segment:
                chunks.append(PdfChunk(
                    chunk_index=global_index,
                    page_number=page_idx,
                    content=segment,
                ))
                global_index += 1

            if end >= len(normalized):
                break
            start = max(end - overlap, start + 1)

    return chunks
