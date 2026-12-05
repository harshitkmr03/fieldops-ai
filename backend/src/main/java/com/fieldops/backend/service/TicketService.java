package com.fieldops.backend.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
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

import java.time.LocalDate;
import java.util.Base64;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Orchestrates the repair ticket lifecycle: intake, concurrency-safe claim,
 * live GPS telemetry updates, and automated warranty receipt issuance.
 */
@Service
public class TicketService {

    private final RepairTicketRepository ticketRepository;
    private final UserRepository userRepository;
    private final TechnicianRepository technicianRepository;
    private final AiDiagnosisRepository diagnosisRepository;
    private final WarrantyReceiptRepository receiptRepository;
    private final RealtimeTelemetryService telemetryService;
    private final WarrantyReceiptPdfService pdfService;
    private final TechnicianMatchingService matchingService;
    private final ObjectMapper objectMapper;

    public TicketService(
            RepairTicketRepository ticketRepository,
            UserRepository userRepository,
            TechnicianRepository technicianRepository,
            AiDiagnosisRepository diagnosisRepository,
            WarrantyReceiptRepository receiptRepository,
            RealtimeTelemetryService telemetryService,
            WarrantyReceiptPdfService pdfService,
            TechnicianMatchingService matchingService,
            ObjectMapper objectMapper) {
        this.ticketRepository = ticketRepository;
        this.userRepository = userRepository;
        this.technicianRepository = technicianRepository;
        this.diagnosisRepository = diagnosisRepository;
        this.receiptRepository = receiptRepository;
        this.telemetryService = telemetryService;
        this.pdfService = pdfService;
        this.matchingService = matchingService;
        this.objectMapper = objectMapper;
    }

    @Transactional
    public TicketResponse createTicket(CreateTicketRequest req, UserPrincipal principal) {
        User requester = userRepository.findById(principal.id())
                .orElseThrow(() -> new EntityNotFoundException("User not found"));

        RepairTicket ticket = ticketRepository.save(RepairTicket.builder()
                .requester(requester)
                .applianceType(req.applianceType().trim())
                .brand(req.brand() != null ? req.brand().trim() : null)
                .symptomDescription(req.symptomDescription().trim())
                .photoUrl(req.photoUrl())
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
        return ticketRepository.findByStatusOrderByCreatedAtDesc(TicketStatus.OPEN)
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

        String specialty = diagnosisRepository.findByTicketId(ticketId)
                .map(AiDiagnosis::getFaultCategory)
                .orElse(null);
        boolean eligible = matchingService.findNearestTechnicians(
                        ticket.getIssueLat(), ticket.getIssueLng(), 15, specialty)
                .stream()
                .anyMatch(candidate -> candidate.technicianId().equals(req.technicianId()));
        if (!eligible) {
            throw new IllegalStateException("Selected technician is no longer available for this request");
        }

        Technician technician = technicianRepository.findById(req.technicianId())
                .orElseThrow(() -> new EntityNotFoundException("Technician not found"));
        technician.setAvailable(false);
        ticket.setTechnician(technician);
        ticket.setStatus(TicketStatus.ASSIGNED);

        RepairTicket saved = ticketRepository.saveAndFlush(ticket);
        telemetryService.publishTicketEvent(saved.getId(), "ticket_status", Map.of(
                "ticketId", saved.getId(),
                "status", saved.getStatus().name(),
                "technicianName", technician.getUser().getFullName()
        ));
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

        String afterPhotoBase64 = validateAfterPhoto(req.afterPhotoBase64());
        int warrantyDays = req.warrantyDays() != null ? req.warrantyDays() : 90;
        WarrantyReceipt receipt = receiptRepository.save(WarrantyReceipt.builder()
                .ticket(ticket)
                .receiptNumber("WR-" + ticket.getId() + "-" + UUID.randomUUID().toString().substring(0, 6).toUpperCase())
                .warrantyDays(warrantyDays)
                .validUntil(LocalDate.now().plusDays(warrantyDays))
                .totalAmount(req.totalAmount())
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

        return toResponse(saved);
    }

    private String validateAfterPhoto(String photoBase64) {
        if (photoBase64 == null || photoBase64.isBlank()) {
            return null;
        }
        byte[] image;
        try {
            image = Base64.getDecoder().decode(photoBase64);
        } catch (IllegalArgumentException ex) {
            throw new IllegalArgumentException("After-repair photo must be valid JPEG base64");
        }
        if (image.length < 3 || (image[0] & 0xFF) != 0xFF
                || (image[1] & 0xFF) != 0xD8 || (image[2] & 0xFF) != 0xFF) {
            throw new IllegalArgumentException("After-repair photo must be a JPEG image");
        }
        return Base64.getEncoder().encodeToString(image);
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

    @Transactional(readOnly = true)
    public byte[] generateReceiptPdf(Long ticketId, UserPrincipal principal) {
        RepairTicket ticket = findTicketOrThrow(ticketId);
        verifyTicketParticipant(ticket, principal);
        WarrantyReceipt receipt = receiptRepository.findByTicketId(ticketId)
                .orElseThrow(() -> new EntityNotFoundException("Warranty receipt not issued yet for ticket #" + ticketId));
        return pdfService.renderReceiptPdf(ticket, receipt);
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
                    t.getRating()
            );
        }

        DiagnosisDto diagnosisDto = diagnosisRepository.findByTicketId(ticket.getId())
                .map(d -> new DiagnosisDto(
                        d.getFaultCategory(),
                        d.getSeverity(),
                        d.getProbableCause(),
                        d.getSafetyWarnings(),
                        d.getRecommendedTools(),
                        d.getEstimatedCostMin(),
                        d.getEstimatedCostMax(),
                        d.getEstimatedMinutes(),
                        d.getConfidenceScore(),
                        d.isDiyEligible(),
                        parseDiySteps(d.getDiyStepsJson())
                ))
                .orElse(null);

        ReceiptDto receiptDto = receiptRepository.findByTicketId(ticket.getId())
                .map(r -> new ReceiptDto(
                        r.getReceiptNumber(),
                        r.getWarrantyDays(),
                        r.getValidUntil(),
                        r.getTotalAmount(),
                        r.getWorkSummary(),
                        r.getAfterPhotoBase64() != null,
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
                ticket.getIssueLat(),
                ticket.getIssueLng(),
                ticket.getStatus(),
                techDto,
                diagnosisDto,
                receiptDto,
                ticket.getCreatedAt(),
                ticket.getUpdatedAt()
        );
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
