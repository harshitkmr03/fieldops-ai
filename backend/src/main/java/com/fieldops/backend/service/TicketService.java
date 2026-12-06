package com.fieldops.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fieldops.backend.dto.AiIntegrationDtos.ManualCitationDto;
import com.fieldops.backend.dto.TicketDtos.*;
import com.fieldops.backend.model.*;
import com.fieldops.backend.model.enums.Role;
import com.fieldops.backend.model.enums.TicketStatus;
import com.fieldops.backend.repository.*;
import com.fieldops.backend.security.UserPrincipal;
import com.fieldops.backend.util.GeoDistanceUtil;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Orchestrates the repair ticket lifecycle: intake, concurrency-safe claim,
 * live GPS telemetry updates, coordination messages, checkout payment, ratings, and warranty receipt issuance.
 */
@Service
public class TicketService {

    private static final Set<String> ALLOWED_PAYMENT_METHODS = Set.of("UPI", "CARD", "CASH_ON_VISIT");

    private final RepairTicketRepository ticketRepository;
    private final UserRepository userRepository;
    private final TechnicianRepository technicianRepository;
    private final AiDiagnosisRepository diagnosisRepository;
    private final WarrantyReceiptRepository receiptRepository;
    private final TicketMessageRepository messageRepository;
    private final RealtimeTelemetryService telemetryService;
    private final NotificationService notificationService;
    private final WarrantyReceiptPdfService pdfService;
    private final TechnicianMatchingService matchingService;
    private final ObjectMapper objectMapper;

    public TicketService(
            RepairTicketRepository ticketRepository,
            UserRepository userRepository,
            TechnicianRepository technicianRepository,
            AiDiagnosisRepository diagnosisRepository,
            WarrantyReceiptRepository receiptRepository,
            TicketMessageRepository messageRepository,
            RealtimeTelemetryService telemetryService,
            NotificationService notificationService,
            WarrantyReceiptPdfService pdfService,
            TechnicianMatchingService matchingService,
            ObjectMapper objectMapper) {
        this.ticketRepository = ticketRepository;
        this.userRepository = userRepository;
        this.technicianRepository = technicianRepository;
        this.diagnosisRepository = diagnosisRepository;
        this.receiptRepository = receiptRepository;
        this.messageRepository = messageRepository;
        this.telemetryService = telemetryService;
        this.notificationService = notificationService;
        this.pdfService = pdfService;
        this.matchingService = matchingService;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public TicketResponse createTicket(CreateTicketRequest req, UserPrincipal principal) {
        User requester = userRepository.findById(principal.id())
                .orElseThrow(() -> new EntityNotFoundException("User not found"));

        String beforePhoto = validateJpegBase64(req.beforePhotoBase64(), "Before-repair photo");
        RepairTicket ticket = ticketRepository.save(RepairTicket.builder()
                .requester(requester)
                .applianceType(req.applianceType().trim())
                .brand(req.brand() != null ? req.brand().trim() : null)
                .symptomDescription(req.symptomDescription().trim())
                .photoUrl(req.photoUrl())
                .beforePhotoBase64(beforePhoto)
                .serviceAddress(trimOrNull(req.serviceAddress()))
                .contactPhone(trimOrNull(req.contactPhone()))
                .preferredSlot(trimOrNull(req.preferredSlot()))
                .warrantyClaimSourceId(req.warrantyClaimSourceId())
                .issueLat(req.issueLat())
                .issueLng(req.issueLng())
                .status(TicketStatus.OPEN)
                .build());

        return toResponse(ticket);
    }

    @Transactional(readOnly = true)
    public List<TicketResponse> getMyTickets(UserPrincipal principal) {
        List<RepairTicket> tickets = switch (principal.role()) {
            case CUSTOMER -> ticketRepository.findByRequesterIdOrderByCreatedAtDesc(principal.id());
            case TECHNICIAN -> {
                Technician tech = technicianRepository.findByUserId(principal.id())
                        .orElseThrow(() -> new EntityNotFoundException("Technician profile not found"));
                yield ticketRepository.findByTechnicianIdOrderByUpdatedAtDesc(tech.getId());
            }
            case ADMIN -> ticketRepository.findAll();
        };
        return tickets.stream().map(this::toResponse).toList();
    }

    @Transactional(readOnly = true)
    public TicketResponse getTicket(Long ticketId, UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        verifyTicketParticipant(ticket, principal);
        return toResponse(ticket);
    }

    @Transactional(readOnly = true)
    public List<TicketResponse> getOpenTickets() {
        return ticketRepository.findByStatusInAndTechnicianIsNullOrderByCreatedAtDesc(
                        List.of(TicketStatus.OPEN, TicketStatus.AI_DIAGNOSED))
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @Transactional
    public TicketResponse claimTicket(Long ticketId, UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        if (ticket.getStatus() != TicketStatus.OPEN && ticket.getStatus() != TicketStatus.AI_DIAGNOSED) {
            throw new IllegalStateException("Ticket is no longer open for claim (status=" + ticket.getStatus() + ")");
        }

        Technician tech = technicianRepository.findByUserId(principal.id())
                .orElseThrow(() -> new EntityNotFoundException("Technician profile not found"));

        ticket.setTechnician(tech);
        ticket.setStatus(TicketStatus.ASSIGNED);
        tech.setAvailable(false);

        RepairTicket saved = ticketRepository.saveAndFlush(ticket);
        telemetryService.publishTicketEvent(saved.getId(), "ticket_status", Map.of(
                "ticketId", saved.getId(),
                "status", saved.getStatus().name(),
                "technicianName", tech.getUser().getFullName()
        ));
        notificationService.notifyUser(
                saved.getRequester(),
                saved,
                "Service Pro Assigned — Ticket #" + saved.getId(),
                tech.getUser().getFullName() + " accepted your " + saved.getApplianceType() + " repair request.",
                "DISPATCH"
        );

        return toResponse(saved);
    }

    @Transactional
    public TicketResponse selectTechnician(
            Long ticketId,
            SelectTechnicianRequest req,
            UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        if (principal.role() != Role.CUSTOMER
                || !ticket.getRequester().getId().equals(principal.id())) {
            throw new AccessDeniedException("Only the ticket requester can select a technician");
        }
        if (ticket.getStatus() != TicketStatus.OPEN && ticket.getStatus() != TicketStatus.AI_DIAGNOSED) {
            throw new IllegalStateException("Ticket is no longer available for technician selection");
        }

        double searchRadiusKm = req.radiusKm() != null ? req.radiusKm() : 15.0;
        boolean eligible = matchingService.findNearestTechnicians(
                        ticket.getIssueLat(), ticket.getIssueLng(), searchRadiusKm, null)
                .stream()
                .anyMatch(candidate -> candidate.technicianId().equals(req.technicianId()));
        if (!eligible) {
            throw new IllegalStateException("Selected technician is no longer available for this request");
        }

        Technician technician = technicianRepository.findById(req.technicianId())
                .orElseThrow(() -> new EntityNotFoundException("Technician not found"));
        technician.setAvailable(false);
        ticket.setTechnician(technician);
        if (req.preferredSlot() != null && !req.preferredSlot().isBlank()) {
            ticket.setPreferredSlot(req.preferredSlot().trim());
        }
        if (req.serviceAddress() != null && !req.serviceAddress().isBlank()) {
            ticket.setServiceAddress(req.serviceAddress().trim());
        }
        if (req.contactPhone() != null && !req.contactPhone().isBlank()) {
            ticket.setContactPhone(req.contactPhone().trim());
        }
        ticket.setStatus(TicketStatus.ASSIGNED);

        RepairTicket saved = ticketRepository.saveAndFlush(ticket);
        telemetryService.publishTicketEvent(saved.getId(), "ticket_status", Map.of(
                "ticketId", saved.getId(),
                "status", saved.getStatus().name(),
                "technicianName", technician.getUser().getFullName()
        ));
        notificationService.notifyUser(
                saved.getRequester(),
                saved,
                "Pro Booked — Ticket #" + saved.getId(),
                "Confirmed " + technician.getUser().getFullName() + " for your " + saved.getApplianceType() + ".",
                "DISPATCH"
        );
        notificationService.notifyUser(
                technician.getUser(),
                saved,
                "New Assigned Job — Ticket #" + saved.getId(),
                saved.getRequester().getFullName() + " requested repair for " + saved.getApplianceType() + ".",
                "DISPATCH"
        );
        return toResponse(saved);
    }

    @Transactional
    public TicketResponse updateTechnicianLocation(Long ticketId, LocationUpdateRequest req, UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        Technician assigned = verifyAssignedTechnicianOrAdmin(ticket, principal);

        assigned.setCurrentLat(req.lat());
        assigned.setCurrentLng(req.lng());
        if (ticket.getStatus() == TicketStatus.ASSIGNED) {
            ticket.setStatus(TicketStatus.EN_ROUTE);
        }

        RepairTicket saved = ticketRepository.saveAndFlush(ticket);
        double remainingKm = GeoDistanceUtil.haversineKm(
                req.lat(), req.lng(), saved.getIssueLat(), saved.getIssueLng());
        int etaMinutes = Math.max(1, (int) Math.round(remainingKm * 3.0));

        telemetryService.publishTicketEvent(saved.getId(), "technician_location", Map.of(
                "ticketId", saved.getId(),
                "status", saved.getStatus().name(),
                "lat", req.lat(),
                "lng", req.lng(),
                "remainingKm", Math.round(remainingKm * 100.0) / 100.0,
                "etaMinutes", etaMinutes
        ));

        return toResponse(saved);
    }

    @Transactional
    public TicketResponse completeTicket(Long ticketId, CompleteTicketRequest req, UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        Technician assigned = verifyAssignedTechnicianOrAdmin(ticket, principal);

        if (ticket.getStatus() != TicketStatus.ASSIGNED
                && ticket.getStatus() != TicketStatus.EN_ROUTE
                && ticket.getStatus() != TicketStatus.IN_PROGRESS) {
            throw new IllegalStateException("Cannot complete ticket in status: " + ticket.getStatus());
        }

        String afterPhotoBase64 = validateJpegBase64(req.afterPhotoBase64(), "After-repair photo");
        int warrantyDays = req.warrantyDays() != null ? req.warrantyDays() : 90;
        WarrantyReceipt receipt = receiptRepository.save(WarrantyReceipt.builder()
                .ticket(ticket)
                .receiptNumber("WR-" + ticket.getId() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase())
                .warrantyDays(warrantyDays)
                .validUntil(LocalDate.now().plusDays(warrantyDays))
                .totalAmount(req.totalAmount())
                .visitingFeeAmount(req.visitingFeeAmount())
                .partsAmount(req.partsAmount())
                .laborAmount(req.laborAmount())
                .workSummary(req.workSummary().trim())
                .afterPhotoBase64(afterPhotoBase64)
                .build());

        ticket.setStatus(TicketStatus.COMPLETED);
        assigned.setAvailable(true);
        assigned.setCompletedJobs(assigned.getCompletedJobs() + 1);

        RepairTicket saved = ticketRepository.saveAndFlush(ticket);
        telemetryService.publishTicketEvent(saved.getId(), "receipt_issued", Map.of(
                "ticketId", saved.getId(),
                "status", saved.getStatus().name(),
                "receiptNumber", receipt.getReceiptNumber(),
                "validUntil", receipt.getValidUntil().toString()
        ));
        notificationService.notifyUser(
                saved.getRequester(),
                saved,
                "Repair Completed & Warranty Ready",
                "Receipt " + receipt.getReceiptNumber() + " (" + receipt.getWarrantyDays() + "-day warranty) is ready for download.",
                "RECEIPT"
        );

        return toResponse(saved);
    }

    private String validateJpegBase64(String photoBase64, String label) {
        if (photoBase64 == null || photoBase64.isBlank()) {
            return null;
        }
        byte[] image;
        try {
            image = Base64.getDecoder().decode(photoBase64);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException(label + " must be valid JPEG base64");
        }
        if (image.length < 3 || (image[0] & 0xFF) != 0xFF
                || (image[1] & 0xFF) != 0xD8 || (image[2] & 0xFF) != 0xFF) {
            throw new IllegalArgumentException(label + " must be a JPEG image");
        }
        return Base64.getEncoder().encodeToString(image);
    }

    private String trimOrNull(String val) {
        return val != null && !val.isBlank() ? val.trim() : null;
    }

    @Transactional
    public TicketResponse resolveByDiy(Long ticketId, UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        verifyTicketParticipant(ticket, principal);

        if (ticket.getStatus() != TicketStatus.OPEN && ticket.getStatus() != TicketStatus.AI_DIAGNOSED) {
            throw new IllegalStateException("Ticket cannot be resolved via DIY in status: " + ticket.getStatus());
        }

        ticket.setStatus(TicketStatus.RESOLVED_BY_DIY);
        RepairTicket saved = ticketRepository.saveAndFlush(ticket);
        telemetryService.publishTicketEvent(saved.getId(), "ticket_resolved_diy", Map.of(
                "ticketId", saved.getId(),
                "status", saved.getStatus().name()
        ));
        return toResponse(saved);
    }

    @Transactional
    public TicketResponse cancelTicket(Long ticketId, CancelTicketRequest req, UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        if (principal.role() != Role.ADMIN && !ticket.getRequester().getId().equals(principal.id())) {
            throw new AccessDeniedException("Only the requester can cancel this repair request");
        }
        if (ticket.getStatus() == TicketStatus.IN_PROGRESS
                || ticket.getStatus() == TicketStatus.COMPLETED
                || ticket.getStatus() == TicketStatus.RESOLVED_BY_DIY
                || ticket.getStatus() == TicketStatus.CANCELLED) {
            throw new IllegalStateException("Cannot cancel request in status: " + ticket.getStatus());
        }

        if (ticket.getTechnician() != null) {
            Technician tech = ticket.getTechnician();
            tech.setAvailable(true);
            technicianRepository.save(tech);
            ticket.setTechnician(null);
        }

        ticket.setCancelReason(req != null ? trimOrNull(req.reason()) : null);
        ticket.setStatus(TicketStatus.CANCELLED);
        RepairTicket saved = ticketRepository.saveAndFlush(ticket);
        telemetryService.publishTicketEvent(saved.getId(), "ticket_status", Map.of(
                "ticketId", saved.getId(),
                "status", saved.getStatus().name()
        ));
        return toResponse(saved);
    }

    @Transactional
    public TicketResponse payTicket(Long ticketId, PayTicketRequest req, UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        if (principal.role() != Role.ADMIN && !ticket.getRequester().getId().equals(principal.id())) {
            throw new AccessDeniedException("Only the ticket requester can complete payment");
        }
        if (ticket.getStatus() == TicketStatus.CANCELLED || ticket.getStatus() == TicketStatus.RESOLVED_BY_DIY) {
            throw new IllegalStateException("Payment is not applicable for ticket status: " + ticket.getStatus());
        }

        String method = req.method().trim().toUpperCase();
        if (!ALLOWED_PAYMENT_METHODS.contains(method)) {
            throw new IllegalArgumentException("Payment method must be one of: UPI, CARD, CASH_ON_VISIT");
        }

        WarrantyReceipt receipt = receiptRepository.findByTicketId(ticketId).orElse(null);
        BigDecimal payableAmount;
        if (receipt != null && receipt.getTotalAmount() != null) {
            payableAmount = receipt.getTotalAmount();
        } else if (ticket.getTechnician() != null) {
            payableAmount = ticket.getTechnician().getVisitingFee() != null
                    ? ticket.getTechnician().getVisitingFee()
                    : new BigDecimal("299.00");
        } else {
            throw new IllegalStateException("Assign a Service Pro or complete the repair before paying");
        }

        String nextStatus = "CASH_ON_VISIT".equals(method) ? "PAY_ON_VISIT" : "PAID";
        String refPrefix = "CASH_ON_VISIT".equals(method) ? "COD-" : "PAY-";
        String paymentRef = refPrefix + ticket.getId() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase();

        ticket.setPaymentStatus(nextStatus);
        ticket.setPaymentMethod(method);
        ticket.setPaymentReference(paymentRef);
        ticket.setPaidAmount(payableAmount);
        ticket.setPaidAt(Instant.now());

        RepairTicket saved = ticketRepository.saveAndFlush(ticket);
        telemetryService.publishTicketEvent(saved.getId(), "ticket_payment", Map.of(
                "ticketId", saved.getId(),
                "paymentStatus", nextStatus,
                "paymentMethod", method,
                "paymentReference", paymentRef
        ));
        notificationService.notifyUser(
                saved.getRequester(),
                saved,
                "CASH_ON_VISIT".equals(method) ? "Pay on Visit Selected" : "Payment Confirmed — #" + paymentRef,
                "Recorded " + method.replace('_', ' ') + " for Ticket #" + saved.getId() + ".",
                "PAYMENT"
        );
        if (saved.getTechnician() != null) {
            notificationService.notifyUser(
                    saved.getTechnician().getUser(),
                    saved,
                    "Customer Payment Update — Ticket #" + saved.getId(),
                    "Payment status updated to " + nextStatus + " (" + method.replace('_', ' ') + ").",
                    "PAYMENT"
            );
        }
        return toResponse(saved);
    }

    @Transactional
    public TicketResponse rateTicket(Long ticketId, RateTicketRequest req, UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        if (principal.role() != Role.ADMIN && !ticket.getRequester().getId().equals(principal.id())) {
            throw new AccessDeniedException("Only the requester can rate this completed repair");
        }
        if (ticket.getStatus() != TicketStatus.COMPLETED || ticket.getTechnician() == null) {
            throw new IllegalStateException("Only completed repairs with an assigned technician can be rated");
        }
        if (ticket.getCustomerRating() != null) {
            throw new IllegalStateException("This repair has already been rated");
        }

        Technician tech = ticket.getTechnician();
        int prevCount = tech.getRatingCount() != null ? tech.getRatingCount() : Math.max(1, tech.getCompletedJobs());
        BigDecimal prevTotal = tech.getRating().multiply(BigDecimal.valueOf(prevCount));
        BigDecimal nextRating = prevTotal.add(BigDecimal.valueOf(req.rating()))
                .divide(BigDecimal.valueOf(prevCount + 1), 2, RoundingMode.HALF_UP);
        tech.setRating(nextRating);
        tech.setRatingCount(prevCount + 1);
        technicianRepository.save(tech);

        ticket.setCustomerRating(req.rating());
        ticket.setCustomerReview(trimOrNull(req.review()));
        RepairTicket saved = ticketRepository.saveAndFlush(ticket);
        return toResponse(saved);
    }

    @Transactional(readOnly = true)
    public List<TicketMessageDto> getMessages(Long ticketId, UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        verifyTicketParticipant(ticket, principal);
        return messageRepository.findByTicketIdOrderByCreatedAtAsc(ticketId)
                .stream()
                .map(m -> new TicketMessageDto(
                        m.getId(),
                        ticketId,
                        m.getSender().getId(),
                        m.getSenderName(),
                        m.getSenderRole(),
                        m.getMessage(),
                        m.getCreatedAt()
                ))
                .toList();
    }

    @Transactional
    public TicketMessageDto postMessage(Long ticketId, TicketMessageRequest req, UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        verifyTicketParticipant(ticket, principal);
        User sender = userRepository.findById(principal.id())
                .orElseThrow(() -> new EntityNotFoundException("User not found"));

        TicketMessage saved = messageRepository.save(TicketMessage.builder()
                .ticket(ticket)
                .sender(sender)
                .senderName(sender.getFullName())
                .senderRole(principal.role())
                .message(req.message().trim())
                .build());

        TicketMessageDto dto = new TicketMessageDto(
                saved.getId(),
                ticketId,
                sender.getId(),
                saved.getSenderName(),
                saved.getSenderRole(),
                saved.getMessage(),
                saved.getCreatedAt()
        );
        telemetryService.publishTicketEvent(ticketId, "ticket_message", Map.of(
                "ticketId", ticketId,
                "messageId", saved.getId(),
                "senderName", saved.getSenderName(),
                "senderRole", saved.getSenderRole().name(),
                "message", saved.getMessage()
        ));
        if (sender.getId().equals(ticket.getRequester().getId()) && ticket.getTechnician() != null) {
            notificationService.notifyUser(
                    ticket.getTechnician().getUser(),
                    ticket,
                    "New Message on Ticket #" + ticketId,
                    saved.getSenderName() + ": " + saved.getMessage(),
                    "CHAT"
            );
        } else if (!sender.getId().equals(ticket.getRequester().getId())) {
            notificationService.notifyUser(
                    ticket.getRequester(),
                    ticket,
                    "Message from Service Pro — Ticket #" + ticketId,
                    saved.getSenderName() + ": " + saved.getMessage(),
                    "CHAT"
            );
        }
        return dto;
    }

    @Transactional
    public TicketResponse startRepair(Long ticketId, UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        verifyAssignedTechnicianOrAdmin(ticket, principal);

        if (ticket.getStatus() != TicketStatus.ASSIGNED && ticket.getStatus() != TicketStatus.EN_ROUTE) {
            throw new IllegalStateException("Cannot start repair in status: " + ticket.getStatus());
        }

        ticket.setStatus(TicketStatus.IN_PROGRESS);
        RepairTicket saved = ticketRepository.saveAndFlush(ticket);
        telemetryService.publishTicketEvent(saved.getId(), "ticket_status", Map.of(
                "ticketId", saved.getId(),
                "status", saved.getStatus().name(),
                "technicianName", saved.getTechnician().getUser().getFullName()
        ));
        return toResponse(saved);
    }

    @Transactional
    public Map<String, Object> updateAvailability(AvailabilityUpdateRequest req, UserPrincipal principal) {
        Technician tech = technicianRepository.findByUserId(principal.id())
                .orElseThrow(() -> new EntityNotFoundException("Technician profile not found"));
        tech.setAvailable(req.available());
        if (req.currentLat() != null && req.currentLng() != null) {
            tech.setCurrentLat(req.currentLat());
            tech.setCurrentLng(req.currentLng());
        }
        technicianRepository.saveAndFlush(tech);
        return Map.of(
                "technicianId", tech.getId(),
                "available", tech.isAvailable(),
                "currentLat", tech.getCurrentLat(),
                "currentLng", tech.getCurrentLng()
        );
    }

    @Transactional(readOnly = true)
    public byte[] generateReceiptPdf(Long ticketId, UserPrincipal principal) {
        return generateReceiptPdf(ticketId, principal, "INR");
    }

    @Transactional(readOnly = true)
    public byte[] generateReceiptPdf(Long ticketId, UserPrincipal principal, String currencyCode) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        verifyTicketParticipant(ticket, principal);
        WarrantyReceipt receipt = receiptRepository.findByTicketId(ticketId)
                .orElseThrow(() -> new EntityNotFoundException("Warranty receipt not issued yet for ticket #" + ticketId));
        return pdfService.renderReceiptPdf(ticket, receipt, currencyCode);
    }

    @Transactional(readOnly = true)
    public void verifySubscriptionAccess(Long ticketId, UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        verifyTicketParticipant(ticket, principal);
    }

    private RepairTicket findTicketOrThrow(Long ticketId) {
        return ticketRepository.findById(ticketId)
                .orElseThrow(() -> new EntityNotFoundException("Repair ticket not found: #" + ticketId));
    }

    private void verifyTicketParticipant(RepairTicket ticket, UserPrincipal principal) {
        if (principal.role() == Role.ADMIN) {
            return;
        }
        boolean isRequester = ticket.getRequester().getId().equals(principal.id());
        boolean isAssignedTech = ticket.getTechnician() != null
                && ticket.getTechnician().getUser().getId().equals(principal.id());
        if (!isRequester && !isAssignedTech) {
            throw new AccessDeniedException("You do not have access to ticket #" + ticket.getId());
        }
    }

    private Technician verifyAssignedTechnicianOrAdmin(RepairTicket ticket, UserPrincipal principal) {
        if (ticket.getTechnician() == null) {
            throw new IllegalStateException("Ticket #" + ticket.getId() + " has no assigned technician");
        }
        if (principal.role() != Role.ADMIN
                && !ticket.getTechnician().getUser().getId().equals(principal.id())) {
            throw new AccessDeniedException("Only the assigned technician can update this dispatch");
        }
        return ticket.getTechnician();
    }

    private TicketResponse toResponse(RepairTicket ticket) {
        AssignedTechnicianDto techDto = null;
        if (ticket.getTechnician() != null) {
            Technician t = ticket.getTechnician();
            techDto = new AssignedTechnicianDto(
                    t.getId(),
                    t.getUser().getFullName(),
                    t.getSpecialty(),
                    t.getCurrentLat(),
                    t.getCurrentLng(),
                    t.getRating(),
                    t.getVisitingFee() != null ? t.getVisitingFee() : new BigDecimal("299.00")
            );
        }

        AiDiagnosis diagnosisEntity = diagnosisRepository.findByTicketId(ticket.getId()).orElse(null);
        DiagnosisDto diagnosisDto = diagnosisEntity == null ? null : new DiagnosisDto(
                diagnosisEntity.getFaultCategory(),
                diagnosisEntity.getSeverity(),
                diagnosisEntity.getProbableCause(),
                diagnosisEntity.getSafetyWarnings(),
                diagnosisEntity.getRecommendedTools(),
                diagnosisEntity.getEstimatedCostMin(),
                diagnosisEntity.getEstimatedCostMax(),
                diagnosisEntity.getEstimatedMinutes(),
                diagnosisEntity.getConfidenceScore(),
                diagnosisEntity.isDiyEligible(),
                parseDiySteps(diagnosisEntity.getDiyStepsJson())
        );
        List<ManualCitationDto> citations = diagnosisEntity == null
                ? List.of()
                : parseCitations(diagnosisEntity.getRawJson());

        ReceiptDto receiptDto = receiptRepository.findByTicketId(ticket.getId())
                .map(r -> new ReceiptDto(
                        r.getReceiptNumber(),
                        r.getWarrantyDays(),
                        r.getValidUntil(),
                        r.getTotalAmount(),
                        r.getVisitingFeeAmount(),
                        r.getPartsAmount(),
                        r.getLaborAmount(),
                        r.getWorkSummary(),
                        r.getAfterPhotoBase64() != null,
                        r.getAfterPhotoBase64(),
                        r.getIssuedAt()
                ))
                .orElse(null);

        return new TicketResponse(
                ticket.getId(),
                ticket.getRequester().getId(),
                ticket.getRequester().getFullName(),
                ticket.getApplianceType(),
                ticket.getBrand(),
                ticket.getSymptomDescription(),
                ticket.getPhotoUrl(),
                ticket.getBeforePhotoBase64(),
                ticket.getServiceAddress(),
                ticket.getContactPhone(),
                ticket.getPreferredSlot(),
                ticket.getCancelReason(),
                ticket.getCustomerRating(),
                ticket.getCustomerReview(),
                ticket.getWarrantyClaimSourceId(),
                ticket.getIssueLat(),
                ticket.getIssueLng(),
                ticket.getStatus(),
                ticket.getPaymentStatus(),
                ticket.getPaymentMethod(),
                ticket.getPaymentReference(),
                ticket.getPaidAmount(),
                ticket.getPaidAt(),
                techDto,
                diagnosisDto,
                citations,
                receiptDto,
                ticket.getCreatedAt(),
                ticket.getUpdatedAt()
        );
    }

    private List<ManualCitationDto> parseCitations(String rawJson) {
        if (rawJson == null || rawJson.isBlank()) {
            return List.of();
        }
        try {
            JsonNode root = objectMapper.readTree(rawJson);
            JsonNode arr = root.get("matched_manual_citations");
            if (arr == null || !arr.isArray()) {
                arr = root.get("citations");
            }
            if (arr == null || !arr.isArray()) {
                return List.of();
            }
            List<ManualCitationDto> out = new ArrayList<>();
            for (JsonNode node : arr) {
                out.add(new ManualCitationDto(
                        node.path("document_title").asText(node.path("documentTitle").asText("Repair Manual")),
                        node.path("page_number").asInt(node.path("pageNumber").asInt(1)),
                        node.path("chunk_index").asInt(node.path("chunkIndex").asInt(0)),
                        node.path("similarity").asDouble(0.0),
                        node.path("excerpt").asText("")
                ));
            }
            return out;
        } catch (Exception ex) {
            return List.of();
        }
    }

    private List<String> parseDiySteps(String json) {
        if (json == null || json.isBlank()) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<>() {});
        } catch (Exception ex) {
            return List.of();
        }
    }
}
