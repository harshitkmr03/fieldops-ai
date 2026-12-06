package com.fieldops.backend.dto;

import com.fieldops.backend.dto.TicketDtos.DiagnosisDto;
import com.fieldops.backend.model.enums.TicketStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.List;

/**
 * Request & response contracts between Spring Boot and the FastAPI AI/RAG microservice.
 */
public final class AiIntegrationDtos {

    private AiIntegrationDtos() {}

    public record DiagnoseTicketRequest(
            String imageBase64,
            String imageMimeType,
            String language
    ) {}

    public record QuickDiagnoseRequest(
            @NotBlank @Size(max = 80) String applianceType,
            @Size(max = 80) String brand,
            @NotBlank @Size(max = 1000) String symptomDescription,
            String imageBase64,
            String imageMimeType,
            String language
    ) {}

    public record QuickDiagnoseResponse(
            DiagnosisDto diagnosis,
            List<ManualCitationDto> matchedManualCitations,
            String aiProvider
    ) {}

    public record TtsRequest(
            @NotBlank @Size(max = 800) String text,
            @Size(max = 20) String language
    ) {}

    public record ManualCitationDto(
            String documentTitle,
            int pageNumber,
            int chunkIndex,
            double similarity,
            String excerpt
    ) {}

    public record DiagnoseTicketResponse(
            Long ticketId,
            TicketStatus ticketStatus,
            DiagnosisDto diagnosis,
            List<ManualCitationDto> matchedManualCitations,
            String aiProvider
    ) {}

    public record ManualAskRequest(
            @NotBlank String question,
            String brand,
            String applianceType,
            @Min(1) @Max(8) Integer topK
    ) {}

    public record ManualAskResponse(
            String answer,
            List<ManualCitationDto> citations,
            boolean groundedInManual,
            String aiProvider
    ) {}

    public record ManualSummaryDto(
            Long id,
            String brand,
            String applianceType,
            String title,
            Integer totalChunks
    ) {}

    public record ManualChunkDto(
            int chunkIndex,
            int pageNumber,
            String content
    ) {}

    public record ManualDetailDto(
            Long id,
            String brand,
            String applianceType,
            String title,
            Integer totalChunks,
            List<ManualChunkDto> sections
    ) {}

    public record ManualIngestResponseDto(
            Long documentId,
            String brand,
            String applianceType,
            String title,
            Integer totalChunks
    ) {}
}
