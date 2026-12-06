package com.fieldops.backend.dto;

import com.fieldops.backend.dto.AiIntegrationDtos.ManualCitationDto;
import com.fieldops.backend.model.enums.Role;
import com.fieldops.backend.model.enums.SeverityLevel;
import com.fieldops.backend.model.enums.TicketStatus;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;

/**
 * Request & response records for repair tickets, live dispatch, coordination chat, and warranty receipts.
 */
public final class TicketDtos {

    private TicketDtos() {}

    public record CreateTicketRequest(
            @NotBlank @Size(max = 80) String applianceType,
            @Size(max = 80) String brand,
            @NotBlank String symptomDescription,
            @Size(max = 500) String photoUrl,
            @Size(max = 4_000_000) String beforePhotoBase64,
            @Size(max = 300) String serviceAddress,
            @Size(max = 40) String contactPhone,
            @Size(max = 80) String preferredSlot,
            Long warrantyClaimSourceId,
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
            @DecimalMin("0.00") BigDecimal visitingFeeAmount,
            @DecimalMin("0.00") BigDecimal partsAmount,
            @DecimalMin("0.00") BigDecimal laborAmount,
            @Min(0) @Max(1825) Integer warrantyDays,
            @Size(max = 4_000_000) String afterPhotoBase64
    ) {}

    public record SelectTechnicianRequest(
            @NotNull Long technicianId,
            @DecimalMin("1.0") @DecimalMax("200.0") Double radiusKm,
            @Size(max = 80) String preferredSlot,
            @Size(max = 300) String serviceAddress,
            @Size(max = 40) String contactPhone
    ) {}

    public record CancelTicketRequest(
            @Size(max = 255) String reason
    ) {}

    public record PayTicketRequest(
            @NotBlank @Size(max = 30) String method
    ) {}

    public record RateTicketRequest(
            @NotNull @Min(1) @Max(5) Integer rating,
            @Size(max = 500) String review
    ) {}

    public record TicketMessageRequest(
            @NotBlank @Size(max = 1000) String message
    ) {}

    public record TicketMessageDto(
            Long id,
            Long ticketId,
            Long senderId,
            String senderName,
            Role senderRole,
            String message,
            Instant createdAt
    ) {}

    public record AvailabilityUpdateRequest(
            @NotNull Boolean available,
            @Min(-90) @Max(90) Double currentLat,
            @Min(-180) @Max(180) Double currentLng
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
            List<String> diySteps
    ) {}

    public record ReceiptDto(
            String receiptNumber,
            Integer warrantyDays,
            LocalDate validUntil,
            BigDecimal totalAmount,
            BigDecimal visitingFeeAmount,
            BigDecimal partsAmount,
            BigDecimal laborAmount,
            String workSummary,
            boolean afterPhotoAttached,
            String afterPhotoBase64,
            Instant issuedAt
    ) {}

    public record AssignedTechnicianDto(
            Long id,
            String fullName,
            String specialty,
            Double currentLat,
            Double currentLng,
            BigDecimal rating,
            BigDecimal visitingFee
    ) {}

    public record TicketResponse(
            Long id,
            Long requesterId,
            String requesterName,
            String applianceType,
            String brand,
            String symptomDescription,
            String photoUrl,
            String beforePhotoBase64,
            String serviceAddress,
            String contactPhone,
            String preferredSlot,
            String cancelReason,
            Integer customerRating,
            String customerReview,
            Long warrantyClaimSourceId,
            Double issueLat,
            Double issueLng,
            TicketStatus status,
            String paymentStatus,
            String paymentMethod,
            String paymentReference,
            BigDecimal paidAmount,
            Instant paidAt,
            AssignedTechnicianDto technician,
            DiagnosisDto diagnosis,
            List<ManualCitationDto> matchedManualCitations,
            ReceiptDto receipt,
            Instant createdAt,
            Instant updatedAt
    ) {}
}
