package com.fieldops.backend.controller;

import com.fieldops.backend.dto.AiIntegrationDtos.*;
import com.fieldops.backend.security.UserPrincipal;
import com.fieldops.backend.service.AiGatewayService;
import jakarta.validation.Valid;
import org.springframework.http.HttpHeaders;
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

    @PostMapping("/public/diagnose")
    public ResponseEntity<QuickDiagnoseResponse> quickDiagnose(@Valid @RequestBody QuickDiagnoseRequest request) {
        return ResponseEntity.ok(aiGatewayService.quickDiagnose(request));
    }

    @PostMapping("/public/tts")
    public ResponseEntity<byte[]> textToSpeech(@Valid @RequestBody TtsRequest request) {
        byte[] mp3 = aiGatewayService.synthesizeSpeech(request);
        if (mp3 == null || mp3.length == 0) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).build();
        }
        return ResponseEntity.ok()
                .contentType(MediaType.parseMediaType("audio/mpeg"))
                .header(HttpHeaders.CACHE_CONTROL, "public, max-age=3600")
                .body(mp3);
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

    @GetMapping("/manuals/{id}")
    public ResponseEntity<ManualDetailDto> getManualDetail(@PathVariable Long id) {
        return ResponseEntity.ok(aiGatewayService.getManualDetail(id));
    }

    @DeleteMapping("/manuals/{id}")
    public ResponseEntity<Void> deleteManual(@PathVariable Long id) {
        aiGatewayService.deleteManual(id);
        return ResponseEntity.noContent().build();
    }
}
