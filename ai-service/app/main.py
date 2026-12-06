from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, File, Form, HTTPException, Response, UploadFile, status

from app.gemini_client import answer_rag_question, diagnose_fault, embed_text
from app.pdf_chunker import extract_and_chunk_pdf
from app.sample_manuals import seed_sample_manuals_if_empty
from app.schemas import (
    DiagnoseRequest,
    DiagnosisResult,
    ManualDetailResponse,
    ManualIngestResponse,
    ManualSummary,
    RagAskRequest,
    RagAskResponse,
    TtsRequest,
)
from app.security import verify_internal_secret
from app.tts_service import synthesize_speech_mp3
from app.vector_store import get_vector_store


@asynccontextmanager
async def lifespan(app: FastAPI):
    store = get_vector_store()
    await seed_sample_manuals_if_empty(store)
    yield


app = FastAPI(
    title="FieldOps AI — Vision & RAG Microservice",
    version="0.1.0",
    lifespan=lifespan,
)


@app.get("/health")
async def health():
    store = get_vector_store()
    return {
        "service": "FieldOps AI Python Service",
        "status": "UP",
        "indexedManuals": store.count_documents(),
    }


@app.post(
    "/api/v1/diagnose",
    response_model=DiagnosisResult,
    dependencies=[Depends(verify_internal_secret)],
)
async def diagnose(req: DiagnoseRequest):
    """
    Combines customer photo/symptom with automatic background RAG lookup
    against already-ingested repair manuals so customers get manual-backed triage
    without ever uploading a PDF themselves.
    """
    store = get_vector_store()
    query_text = f"{req.brand or ''} {req.appliance_type} {req.symptom_description}".strip()
    query_vec = await embed_text(query_text)
    citations = store.search(
        query_embedding=query_vec,
        top_k=2,
        brand=req.brand,
        appliance_type=req.appliance_type,
        query_text=query_text,
    )
    return await diagnose_fault(req, citations)


@app.post(
    "/api/v1/manuals/ingest",
    response_model=ManualIngestResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(verify_internal_secret)],
)
async def ingest_manual(
    file: UploadFile = File(...),
    brand: str = Form(...),
    appliance_type: str = Form(...),
    title: str = Form(...),
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=400, detail="Only .pdf repair manuals are supported")

    pdf_bytes = await file.read()
    chunks = extract_and_chunk_pdf(pdf_bytes)
    if not chunks:
        raise HTTPException(status_code=400, detail="No extractable text found in uploaded PDF")

    embeddings = [await embed_text(chunk.content) for chunk in chunks]
    store = get_vector_store()
    doc_id = store.save_manual(
        brand=brand.strip(),
        appliance_type=appliance_type.strip(),
        title=title.strip(),
        chunks=chunks,
        embeddings=embeddings,
    )
    return ManualIngestResponse(
        document_id=doc_id,
        brand=brand.strip(),
        appliance_type=appliance_type.strip(),
        title=title.strip(),
        total_chunks=len(chunks),
    )


@app.post(
    "/api/v1/manuals/ask",
    response_model=RagAskResponse,
    dependencies=[Depends(verify_internal_secret)],
)
async def ask_manual(req: RagAskRequest):
    store = get_vector_store()
    query_vec = await embed_text(req.question)
    citations = store.search(
        query_embedding=query_vec,
        top_k=req.top_k,
        brand=req.brand,
        appliance_type=req.appliance_type,
        query_text=req.question,
    )
    answer, provider = await answer_rag_question(req.question, citations)
    return RagAskResponse(
        answer=answer,
        citations=citations,
        grounded_in_manual=bool(citations),
        ai_provider=provider,
    )


@app.get(
    "/api/v1/manuals",
    response_model=list[ManualSummary],
    dependencies=[Depends(verify_internal_secret)],
)
async def list_manuals():
    return get_vector_store().list_documents()


@app.get(
    "/api/v1/manuals/{doc_id}",
    response_model=ManualDetailResponse,
    dependencies=[Depends(verify_internal_secret)],
)
async def get_manual_detail(doc_id: int):
    detail = get_vector_store().get_manual_detail(doc_id)
    if detail is None:
        raise HTTPException(status_code=404, detail="Manual not found")
    return detail


@app.delete(
    "/api/v1/manuals/{doc_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(verify_internal_secret)],
)
async def delete_manual(doc_id: int):
    if not get_vector_store().delete_manual(doc_id):
        raise HTTPException(status_code=404, detail="Manual not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.post(
    "/api/v1/tts",
    dependencies=[Depends(verify_internal_secret)],
)
async def text_to_speech(req: TtsRequest):
    try:
        mp3_bytes = await synthesize_speech_mp3(req.text, req.language)
        return Response(content=mp3_bytes, media_type="audio/mpeg")
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=503, detail="Voice synthesis unavailable") from exc
