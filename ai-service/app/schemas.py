from typing import Optional
from pydantic import BaseModel, Field


class DiagnoseRequest(BaseModel):
    appliance_type: str = Field(..., min_length=2, max_length=80)
    brand: Optional[str] = Field(default=None, max_length=80)
    symptom_description: str = Field(..., min_length=3)
    image_base64: Optional[str] = None
    image_mime_type: Optional[str] = "image/jpeg"
    language: Optional[str] = Field(default="en", max_length=20)


class ManualCitation(BaseModel):
    document_title: str
    page_number: int
    chunk_index: int
    similarity: float
    excerpt: str


class DiagnosisResult(BaseModel):
    fault_category: str
    severity: str  # LOW | MEDIUM | HIGH | CRITICAL
    probable_cause: str
    safety_warnings: str
    recommended_tools: str
    estimated_cost_min: float
    estimated_cost_max: float
    estimated_minutes: int
    confidence_score: float
    # DIY Self-Fix First Gate: blocks unsafe electrical/gas DIY while empowering safe minor fixes
    diy_eligible: bool = False
    diy_steps: list[str] = []
    matched_manual_citations: list[ManualCitation] = []
    ai_provider: str


class ManualIngestResponse(BaseModel):
    document_id: int
    brand: str
    appliance_type: str
    title: str
    total_chunks: int


class ManualSummary(BaseModel):
    id: int
    brand: str
    appliance_type: str
    title: str
    total_chunks: int


class RagAskRequest(BaseModel):
    question: str = Field(..., min_length=3)
    brand: Optional[str] = None
    appliance_type: Optional[str] = None
    top_k: int = Field(default=3, ge=1, le=8)


class RagAskResponse(BaseModel):
    answer: str
    citations: list[ManualCitation]
    grounded_in_manual: bool
    ai_provider: str


class TtsRequest(BaseModel):
    text: str = Field(..., min_length=1, max_length=800)
    language: Optional[str] = Field(default="en", max_length=20)


class ManualChunkDetail(BaseModel):
    chunk_index: int
    page_number: int
    content: str


class ManualDetailResponse(BaseModel):
    id: int
    brand: str
    appliance_type: str
    title: str
    total_chunks: int
    sections: list[ManualChunkDetail] = []
