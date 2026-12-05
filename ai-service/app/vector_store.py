import math
from dataclasses import dataclass
from typing import Optional

from app.config import get_settings
from app.pdf_chunker import PdfChunk
from app.schemas import ManualCitation, ManualSummary


@dataclass
class _StoredDoc:
    id: int
    brand: str
    appliance_type: str
    title: str
    total_chunks: int


@dataclass
class _StoredChunk:
    document_id: int
    document_title: str
    brand: str
    appliance_type: str
    chunk_index: int
    page_number: int
    content: str
    embedding: list[float]


def _cosine_similarity(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    norm_a = math.sqrt(sum(x * x for x in a)) or 1.0
    norm_b = math.sqrt(sum(y * y for y in b)) or 1.0
    return dot / (norm_a * norm_b)


class InMemoryVectorStore:
    """
    Pure-Python cosine similarity store used automatically when DATABASE_URL is unset
    (fast Pytest runs and zero-Docker local development).
    """

    def __init__(self) -> None:
        self._docs: list[_StoredDoc] = []
        self._chunks: list[_StoredChunk] = []
        self._next_doc_id = 1

    def count_documents(self) -> int:
        return len(self._docs)

    def list_documents(self) -> list[ManualSummary]:
        return [
            ManualSummary(
                id=d.id,
                brand=d.brand,
                appliance_type=d.appliance_type,
                title=d.title,
                total_chunks=d.total_chunks,
            )
            for d in self._docs
        ]

    def save_manual(
        self,
        brand: str,
        appliance_type: str,
        title: str,
        chunks: list[PdfChunk],
        embeddings: list[list[float]],
    ) -> int:
        doc_id = self._next_doc_id
        self._next_doc_id += 1
        self._docs.append(_StoredDoc(doc_id, brand, appliance_type, title, len(chunks)))
        for chunk, vec in zip(chunks, embeddings):
            self._chunks.append(_StoredChunk(
                document_id=doc_id,
                document_title=title,
                brand=brand,
                appliance_type=appliance_type,
                chunk_index=chunk.chunk_index,
                page_number=chunk.page_number,
                content=chunk.content,
                embedding=vec,
            ))
        return doc_id

    def search(
        self,
        query_embedding: list[float],
        top_k: int = 3,
        brand: Optional[str] = None,
        appliance_type: Optional[str] = None,
    ) -> list[ManualCitation]:
        scored: list[tuple[float, _StoredChunk]] = []
        for ch in self._chunks:
            if brand and ch.brand.lower() != brand.strip().lower():
                continue
            if appliance_type and appliance_type.strip().lower() not in ch.appliance_type.lower():
                continue
            sim = _cosine_similarity(query_embedding, ch.embedding)
            scored.append((sim, ch))

        # If strict brand/appliance filter yielded nothing, broaden across all manuals
        if not scored and (brand or appliance_type):
            for ch in self._chunks:
                sim = _cosine_similarity(query_embedding, ch.embedding)
                scored.append((sim, ch))

        scored.sort(key=lambda item: item[0], reverse=True)
        return [
            ManualCitation(
                document_title=ch.document_title,
                page_number=ch.page_number,
                chunk_index=ch.chunk_index,
                similarity=round(float(sim), 4),
                excerpt=ch.content,
            )
            for sim, ch in scored[:top_k]
            if sim > 0.05
        ]


class PgVectorStore:
    """
    Production PostgreSQL + pgvector store (Docker & Supabase Free Tier).
    Uses `<=>` cosine distance operator backed by the HNSW index in V1__init_fieldops_schema.sql.
    """

    def __init__(self, database_url: str) -> None:
        self.database_url = database_url

    def _connect(self):
        import psycopg
        return psycopg.connect(self.database_url)

    def _to_vector_literal(self, vec: list[float]) -> str:
        return "[" + ",".join(f"{v:.6f}" for v in vec) + "]"

    def count_documents(self) -> int:
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute("SELECT COUNT(*) FROM manual_documents")
            return int(cur.fetchone()[0])

    def list_documents(self) -> list[ManualSummary]:
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(
                "SELECT id, brand, appliance_type, title, total_chunks FROM manual_documents ORDER BY id DESC"
            )
            return [
                ManualSummary(id=r[0], brand=r[1], appliance_type=r[2], title=r[3], total_chunks=r[4])
                for r in cur.fetchall()
            ]

    def save_manual(
        self,
        brand: str,
        appliance_type: str,
        title: str,
        chunks: list[PdfChunk],
        embeddings: list[list[float]],
    ) -> int:
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(
                """
                INSERT INTO manual_documents (brand, appliance_type, title, total_chunks)
                VALUES (%s, %s, %s, %s)
                RETURNING id
                """,
                (brand, appliance_type, title, len(chunks)),
            )
            doc_id = int(cur.fetchone()[0])

            for chunk, vec in zip(chunks, embeddings):
                cur.execute(
                    """
                    INSERT INTO manual_chunks (document_id, chunk_index, page_number, content, embedding)
                    VALUES (%s, %s, %s, %s, %s::vector)
                    """,
                    (doc_id, chunk.chunk_index, chunk.page_number, chunk.content, self._to_vector_literal(vec)),
                )
            conn.commit()
            return doc_id

    def search(
        self,
        query_embedding: list[float],
        top_k: int = 3,
        brand: Optional[str] = None,
        appliance_type: Optional[str] = None,
    ) -> list[ManualCitation]:
        vec_literal = self._to_vector_literal(query_embedding)
        filters = []
        params: list = [vec_literal]

        if brand:
            filters.append("LOWER(d.brand) = LOWER(%s)")
            params.append(brand.strip())
        if appliance_type:
            filters.append("LOWER(d.appliance_type) LIKE LOWER(%s)")
            params.append(f"%{appliance_type.strip()}%")

        where_clause = ("WHERE " + " AND ".join(filters)) if filters else ""
        params.extend([vec_literal, top_k])

        sql = f"""
            SELECT d.title, c.page_number, c.chunk_index,
                   1 - (c.embedding <=> %s::vector) AS similarity,
                   c.content
            FROM manual_chunks c
            JOIN manual_documents d ON d.id = c.document_id
            {where_clause}
            ORDER BY c.embedding <=> %s::vector
            LIMIT %s
        """
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(sql, params)
            rows = cur.fetchall()
            return [
                ManualCitation(
                    document_title=r[0],
                    page_number=int(r[1] or 1),
                    chunk_index=int(r[2]),
                    similarity=round(float(r[3]), 4),
                    excerpt=r[4],
                )
                for r in rows
                if float(r[3]) > 0.05
            ]


_MEMORY_SINGLETON = InMemoryVectorStore()


def get_vector_store():
    db_url = get_settings().database_url
    if db_url:
        return PgVectorStore(db_url)
    return _MEMORY_SINGLETON
