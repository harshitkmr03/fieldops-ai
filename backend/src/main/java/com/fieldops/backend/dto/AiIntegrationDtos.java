package com.fieldops.backend.dto;

import com.fieldops.backend.dto.TicketDtos.DiagnosisDto;
import com.fieldops.backend.model.enums.TicketStatus;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;

import java.util.List;

/**
 * Request & response contracts between Spring Boot and the FastAPI AI/RAG microservice.
 */
public final class AiIntegrationDtos {

    private AiIntegrationDtos() {}

    public record DiagnoseTicketRequest(
            String imageBase64,
            String imageMimeType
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

    public record ManualIngestResponseDto(
            Long documentId,
            String brand,
            String applianceType,
            String title,
            Integer totalChunks
    ) {}
}
