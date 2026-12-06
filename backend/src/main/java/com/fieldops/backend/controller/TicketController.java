package com.fieldops.backend.controller;

import com.fieldops.backend.dto.MatchedTechnicianDto;
import com.fieldops.backend.dto.TicketDtos.*;
import com.fieldops.backend.security.UserPrincipal;
import com.fieldops.backend.service.RealtimeTelemetryService;
import com.fieldops.backend.service.TechnicianMatchingService;
import com.fieldops.backend.service.TicketService;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

import java.util.List;
import java.util.Map;

/**
 * REST + SSE endpoints for repair ticket intake, Haversine technician discovery,
 * concurrency-safe dispatch, live GPS updates, and warranty receipt PDF export.
 */
@RestController
@RequestMapping("/api")
public class TicketController {

    private final TicketService ticketService;
    private final TechnicianMatchingService matchingService;
    private final RealtimeTelemetryService telemetryService;

    public TicketController(
            TicketService ticketService,
            TechnicianMatchingService matchingService,
            RealtimeTelemetryService telemetryService) {
        this.ticketService = ticketService;
        this.matchingService = matchingService;
        this.telemetryService = telemetryService;
    }

    @PostMapping("/tickets")
    public ResponseEntity<TicketResponse> createTicket(
            @Valid @RequestBody CreateTicketRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ticketService.createTicket(request, principal));
    }

    @GetMapping("/tickets/my")
    public ResponseEntity<List<TicketResponse>> myTickets(
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ticketService.getMyTickets(principal));
    }

    @GetMapping("/tickets/{id}")
    public ResponseEntity<TicketResponse> getTicket(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ticketService.getTicket(id, principal));
    }

    @PostMapping("/tickets/{id}/select-technician")
    public ResponseEntity<TicketResponse> selectTechnician(
            @PathVariable Long id,
            @Valid @RequestBody SelectTechnicianRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ticketService.selectTechnician(id, request, principal));
    }

    @PostMapping("/tickets/{id}/resolve-diy")
    public ResponseEntity<TicketResponse> resolveByDiy(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ticketService.resolveByDiy(id, principal));
    }

    @PostMapping("/tickets/{id}/cancel")
    public ResponseEntity<TicketResponse> cancelTicket(
            @PathVariable Long id,
            @RequestBody(required = false) CancelTicketRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ticketService.cancelTicket(id, request, principal));
    }

    @PostMapping("/tickets/{id}/pay")
    public ResponseEntity<TicketResponse> payTicket(
            @PathVariable Long id,
            @Valid @RequestBody PayTicketRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ticketService.payTicket(id, request, principal));
    }

    @PostMapping("/tickets/{id}/rate")
    public ResponseEntity<TicketResponse> rateTicket(
            @PathVariable Long id,
            @Valid @RequestBody RateTicketRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ticketService.rateTicket(id, request, principal));
    }

    @GetMapping("/tickets/{id}/messages")
    public ResponseEntity<List<TicketMessageDto>> getMessages(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ticketService.getMessages(id, principal));
    }

    @PostMapping("/tickets/{id}/messages")
    public ResponseEntity<TicketMessageDto> postMessage(
            @PathVariable Long id,
            @Valid @RequestBody TicketMessageRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(ticketService.postMessage(id, request, principal));
    }

    @GetMapping("/tickets/{id}/receipt/pdf")
    public ResponseEntity<byte[]> downloadReceiptPdf(
            @PathVariable Long id,
            @RequestParam(defaultValue = "INR") String currency,
            @AuthenticationPrincipal UserPrincipal principal) {
        byte[] pdfBytes = ticketService.generateReceiptPdf(id, principal, currency);
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION,
                        "attachment; filename=\"fieldops-warranty-ticket-" + id + ".pdf\"")
                .body(pdfBytes);
    }

    @GetMapping("/technicians/nearby")
    public ResponseEntity<List<MatchedTechnicianDto>> nearbyTechnicians(
            @RequestParam double lat,
            @RequestParam double lng,
            @RequestParam(defaultValue = "15") double radiusKm,
            @RequestParam(required = false) String specialty) {
        return ResponseEntity.ok(matchingService.findNearestTechnicians(lat, lng, radiusKm, specialty));
    }

    @GetMapping("/dispatch/open")
    public ResponseEntity<List<TicketResponse>> openTickets() {
        return ResponseEntity.ok(ticketService.getOpenTickets());
    }

    @PostMapping("/dispatch/tickets/{id}/claim")
    public ResponseEntity<TicketResponse> claimTicket(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ticketService.claimTicket(id, principal));
    }

    @PostMapping("/dispatch/tickets/{id}/location")
    public ResponseEntity<TicketResponse> updateLocation(
            @PathVariable Long id,
            @Valid @RequestBody LocationUpdateRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ticketService.updateTechnicianLocation(id, request, principal));
    }

    @PostMapping("/dispatch/tickets/{id}/start")
    public ResponseEntity<TicketResponse> startRepair(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ticketService.startRepair(id, principal));
    }

    @PostMapping("/dispatch/availability")
    public ResponseEntity<Map<String, Object>> updateAvailability(
            @Valid @RequestBody AvailabilityUpdateRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ticketService.updateAvailability(request, principal));
    }

    @PostMapping("/dispatch/tickets/{id}/complete")
    public ResponseEntity<TicketResponse> completeTicket(
            @PathVariable Long id,
            @Valid @RequestBody CompleteTicketRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(ticketService.completeTicket(id, request, principal));
    }

    @GetMapping(value = "/realtime/tickets/{id}/stream", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    public SseEmitter streamTicketUpdates(
            @PathVariable Long id,
            @AuthenticationPrincipal UserPrincipal principal) {
        ticketService.verifySubscriptionAccess(id, principal);
        return telemetryService.subscribeToTicket(id);
    }
}
