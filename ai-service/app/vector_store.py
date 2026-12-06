import math
import re
from dataclasses import dataclass
from typing import Optional

from app.config import get_settings
from app.pdf_chunker import PdfChunk
from app.schemas import ManualChunkDetail, ManualCitation, ManualDetailResponse, ManualSummary


def _keyword_boost(query_text: Optional[str], content: str) -> float:
    """Boosts exact error-code and meaningful token matches during vector retrieval."""
    if not query_text:
        return 0.0
    q_tokens = set(re.findall(r"[a-z0-9]+", query_text.lower()))
    c_tokens = set(re.findall(r"[a-z0-9]+", content.lower()))
    if not q_tokens or not c_tokens:
        return 0.0
    overlap = q_tokens & c_tokens
    boost = 0.0
    for tok in overlap:
        # Short alphanumeric codes like e4, e5, oe, ue, e15 carry strong diagnostic signal
        if any(ch.isdigit() for ch in tok) or tok in {"oe", "ue"}:
            boost += 0.35
        elif len(tok) >= 4:
            boost += 0.03
    return boost


MIN_RAW_SIMILARITY = 0.05
MIN_STRICT_RANK = 0.22
MIN_BROADENED_RANK = 0.28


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
        query_text: Optional[str] = None,
    ) -> list[ManualCitation]:
        scored: list[tuple[float, float, _StoredChunk]] = []
        for ch in self._chunks:
            if brand and ch.brand.lower() != brand.strip().lower():
                continue
            if appliance_type and appliance_type.strip().lower() not in ch.appliance_type.lower():
                continue
            sim = _cosine_similarity(query_embedding, ch.embedding)
            rank = sim + _keyword_boost(query_text, f"{ch.document_title} {ch.content}")
            scored.append((rank, sim, ch))

        broadened = False
        # If strict brand/appliance filter yielded nothing, broaden across all manuals
        if not scored and (brand or appliance_type):
            broadened = True
            for ch in self._chunks:
                sim = _cosine_similarity(query_embedding, ch.embedding)
                rank = sim + _keyword_boost(query_text, f"{ch.document_title} {ch.content}")
                scored.append((rank, sim, ch))

        min_rank = MIN_BROADENED_RANK if broadened else MIN_STRICT_RANK
        scored.sort(key=lambda item: item[0], reverse=True)
        results = []
        for rank, sim, ch in scored:
            boost = rank - sim
            if (sim >= MIN_RAW_SIMILARITY or boost >= 0.30) and rank >= min_rank:
                results.append(
                    ManualCitation(
                        document_title=ch.document_title,
                        page_number=ch.page_number,
                        chunk_index=ch.chunk_index,
                        similarity=round(min(0.99, max(float(sim), float(rank))), 4),
                        excerpt=ch.content,
                    )
                )
                if len(results) >= top_k:
                    break
        return results

    def get_manual_detail(self, doc_id: int) -> Optional[ManualDetailResponse]:
        doc = next((d for d in self._docs if d.id == doc_id), None)
        if not doc:
            return None
        sections = [
            ManualChunkDetail(
                chunk_index=ch.chunk_index,
                page_number=ch.page_number,
                content=ch.content,
            )
            for ch in sorted(
                (c for c in self._chunks if c.document_id == doc_id),
                key=lambda item: (item.page_number, item.chunk_index),
            )
        ]
        return ManualDetailResponse(
            id=doc.id,
            brand=doc.brand,
            appliance_type=doc.appliance_type,
            title=doc.title,
            total_chunks=doc.total_chunks,
            sections=sections,
        )

    def delete_manual(self, doc_id: int) -> bool:
        before = len(self._docs)
        self._docs = [d for d in self._docs if d.id != doc_id]
        if len(self._docs) == before:
            return False
        self._chunks = [c for c in self._chunks if c.document_id != doc_id]
        return True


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
        query_text: Optional[str] = None,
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
        fetch_limit = max(top_k * 4, 10)
        params.extend([vec_literal, fetch_limit])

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
            ranked = []
            for r in rows:
                sim = float(r[3])
                boost = _keyword_boost(query_text, f"{r[0]} {r[4]}")
                score = sim + boost
                if (sim < MIN_RAW_SIMILARITY and boost < 0.30) or score < MIN_STRICT_RANK:
                    continue
                ranked.append((
                    score,
                    ManualCitation(
                        document_title=r[0],
                        page_number=int(r[1] or 1),
                        chunk_index=int(r[2]),
                        similarity=round(min(0.99, max(sim, score)), 4),
                        excerpt=r[4],
                    ),
                ))
            ranked.sort(key=lambda item: item[0], reverse=True)
            return [cit for _score, cit in ranked[:top_k]]

    def get_manual_detail(self, doc_id: int) -> Optional[ManualDetailResponse]:
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute(
                "SELECT id, brand, appliance_type, title, total_chunks FROM manual_documents WHERE id = %s",
                (doc_id,),
            )
            row = cur.fetchone()
            if not row:
                return None
            cur.execute(
                "SELECT chunk_index, page_number, content FROM manual_chunks WHERE document_id = %s ORDER BY page_number ASC, chunk_index ASC",
                (doc_id,),
            )
            sections = [
                ManualChunkDetail(
                    chunk_index=int(r[0]),
                    page_number=int(r[1] or 1),
                    content=r[2],
                )
                for r in cur.fetchall()
            ]
            return ManualDetailResponse(
                id=int(row[0]),
                brand=row[1],
                appliance_type=row[2],
                title=row[3],
                total_chunks=int(row[4]),
                sections=sections,
            )

    def delete_manual(self, doc_id: int) -> bool:
        with self._connect() as conn, conn.cursor() as cur:
            cur.execute("DELETE FROM manual_documents WHERE id = %s", (doc_id,))
            deleted = cur.rowcount > 0
            conn.commit()
            return deleted


_MEMORY_SINGLETON = InMemoryVectorStore()


def get_vector_store():
    db_url = get_settings().database_url
    if db_url:
        return PgVectorStore(db_url)
    return _MEMORY_SINGLETON
