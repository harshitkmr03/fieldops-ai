package com.fieldops.backend.dto;

import com.fieldops.backend.model.enums.SeverityLevel;
import com.fieldops.backend.model.enums.TicketStatus;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/**
 * Request & response records for repair tickets, live dispatch, and warranty receipts.
 */
public final class TicketDtos {

    private TicketDtos() {}

    public record CreateTicketRequest(
            @NotBlank @Size(max = 80) String applianceType,
            @Size(max = 80) String brand,
            @NotBlank String symptomDescription,
            @Size(max = 500) String photoUrl,
            @NotNull @Min(-90) @Max(90) Double issueLat,
            @NotNull @Min(-180) @Max(180) Double issueLng
    ) {}

    public record LocationUpdateRequest(
            @NotNull @Min(-90) @Max(90) Double lat,
            @NotNull @Min(-180) @Max(180) Double lng
    ) {}

    public record CompleteTicketRequest(
            @NotBlank String workSummary,
            @NotNull @DecimalMin("0.00") BigDecimal totalAmount,
            @Min(0) @Max(1825) Integer warrantyDays,
            @Size(max = 4_000_000) String afterPhotoBase64
    ) {}

    public record SelectTechnicianRequest(
            @NotNull Long technicianId
    ) {}

    public record DiagnosisDto(
            String faultCategory,
            SeverityLevel severity,
            String probableCause,
            String safetyWarnings,
            String recommendedTools,
            BigDecimal estimatedCostMin,
            BigDecimal estimatedCostMax,
            Integer estimatedMinutes,
            Double confidenceScore,
            boolean diyEligible,
            java.util.List<String> diySteps
    ) {}

    public record ReceiptDto(
            String receiptNumber,
            Integer warrantyDays,
            LocalDate validUntil,
            BigDecimal totalAmount,
            String workSummary,
            boolean afterPhotoAttached,
            Instant issuedAt
    ) {}

    public record AssignedTechnicianDto(
            Long id,
            String fullName,
            String specialty,
            Double currentLat,
            Double currentLng,
            BigDecimal rating
    ) {}

    public record TicketResponse(
            Long id,
            Long requesterId,
            String requesterName,
            String applianceType,
            String brand,
            String symptomDescription,
            String photoUrl,
            Double issueLat,
            Double issueLng,
            TicketStatus status,
            AssignedTechnicianDto technician,
            DiagnosisDto diagnosis,
            ReceiptDto receipt,
            Instant createdAt,
            Instant updatedAt
    ) {}
}
