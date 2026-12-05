package com.fieldops.backend.controller;

import com.fieldops.backend.dto.AiIntegrationDtos.*;
import com.fieldops.backend.security.UserPrincipal;
import com.fieldops.backend.service.AiGatewayService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.List;

/**
 * Exposes AI fault diagnosis and repair manual RAG endpoints through Spring Boot,
 * keeping JWT auth, ownership checks, and persistence inside the Java core API.
 */
@RestController
@RequestMapping("/api")
public class AiController {

    private final AiGatewayService aiGatewayService;

    public AiController(AiGatewayService aiGatewayService) {
        this.aiGatewayService = aiGatewayService;
    }

    @PostMapping("/tickets/{id}/diagnose")
    public ResponseEntity<DiagnoseTicketResponse> diagnoseTicket(
            @PathVariable Long id,
            @RequestBody(required = false) DiagnoseTicketRequest request,
            @AuthenticationPrincipal UserPrincipal principal) {
        return ResponseEntity.ok(aiGatewayService.diagnoseTicket(id, request, principal));
    }

    @PostMapping("/manuals/ask")
    public ResponseEntity<ManualAskResponse> askManual(@Valid @RequestBody ManualAskRequest request) {
        return ResponseEntity.ok(aiGatewayService.askManual(request));
    }

    @PostMapping(value = "/manuals/ingest", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public ResponseEntity<ManualIngestResponseDto> ingestManual(
            @RequestPart("file") MultipartFile file,
            @RequestParam String brand,
            @RequestParam String applianceType,
            @RequestParam String title) {
        return ResponseEntity.status(HttpStatus.CREATED)
                .body(aiGatewayService.ingestManual(file, brand, applianceType, title));
    }

    @GetMapping("/manuals")
    public ResponseEntity<List<ManualSummaryDto>> listManuals() {
        return ResponseEntity.ok(aiGatewayService.listManuals());
    }
}
