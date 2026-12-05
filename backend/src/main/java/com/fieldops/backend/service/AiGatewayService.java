package com.fieldops.backend.service;

import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fieldops.backend.dto.AiIntegrationDtos.*;
import com.fieldops.backend.dto.TicketDtos.DiagnosisDto;
import com.fieldops.backend.model.AiDiagnosis;
import com.fieldops.backend.model.RepairTicket;
import com.fieldops.backend.model.enums.Role;
import com.fieldops.backend.model.enums.SeverityLevel;
import com.fieldops.backend.model.enums.TicketStatus;
import com.fieldops.backend.repository.AiDiagnosisRepository;
import com.fieldops.backend.repository.ManualDocumentRepository;
import com.fieldops.backend.repository.RepairTicketRepository;
import com.fieldops.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.http.MediaType;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.web.client.RestClient;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

/**
 * Bridges Spring Boot's transactional ticket engine with the Python FastAPI AI & RAG service.
 * Includes a deterministic resilience fallback so ticket triage never breaks even if
 * the Render free-tier AI container is cold-starting or offline.
 */
@Service
public class AiGatewayService {

    private static final Logger log = LoggerFactory.getLogger(AiGatewayService.class);
    private static final String INTERNAL_SECRET_HEADER = "X-Internal-Secret";

    private final RepairTicketRepository ticketRepository;
    private final AiDiagnosisRepository diagnosisRepository;
    private final ManualDocumentRepository manualDocumentRepository;
    private final RealtimeTelemetryService telemetryService;
    private final ObjectMapper objectMapper;
    private final RestClient restClient;
    private final String internalSecret;

    public AiGatewayService(
            RepairTicketRepository ticketRepository,
            AiDiagnosisRepository diagnosisRepository,
            ManualDocumentRepository manualDocumentRepository,
            RealtimeTelemetryService telemetryService,
            ObjectMapper objectMapper,
            RestClient.Builder restClientBuilder,
            @Value("${app.ai.service-url:http://localhost:8000}") String aiServiceUrl,
            @Value("${app.ai.internal-secret:dev-internal-secret}") String internalSecret) {
        this.ticketRepository = ticketRepository;
        this.diagnosisRepository = diagnosisRepository;
        this.manualDocumentRepository = manualDocumentRepository;
        this.telemetryService = telemetryService;
        this.objectMapper = objectMapper;
        this.internalSecret = internalSecret;

        SimpleClientHttpRequestFactory rf = new SimpleClientHttpRequestFactory();
        rf.setConnectTimeout(4000);
        rf.setReadTimeout(25000);

        this.restClient = restClientBuilder
                .baseUrl(aiServiceUrl)
                .requestFactory(rf)
                .build();
    }

    @Transactional
    public DiagnoseTicketResponse diagnoseTicket(
            Long ticketId,
            DiagnoseTicketRequest request,
            UserPrincipal principal) {
        RepairTicket ticket = ticketRepository.findById(ticketId)
                .orElseThrow(() -> new EntityNotFoundException("Repair ticket not found: #" + ticketId));
        verifyRequesterOrAdmin(ticket, principal);

        FastApiDiagnoseResponse aiResult = callFastApiDiagnose(ticket, request);
        SeverityLevel severity = parseSeverity(aiResult.severity());

        AiDiagnosis diagnosis = diagnosisRepository.findByTicketId(ticketId)
                .orElseGet(() -> AiDiagnosis.builder().ticket(ticket).build());

        diagnosis.setFaultCategory(aiResult.faultCategory());
        diagnosis.setSeverity(severity);
        diagnosis.setProbableCause(aiResult.probableCause());
        diagnosis.setSafetyWarnings(aiResult.safetyWarnings());
        diagnosis.setRecommendedTools(aiResult.recommendedTools());
        diagnosis.setEstimatedCostMin(BigDecimal.valueOf(aiResult.estimatedCostMin()));
        diagnosis.setEstimatedCostMax(BigDecimal.valueOf(aiResult.estimatedCostMax()));
        diagnosis.setEstimatedMinutes(aiResult.estimatedMinutes());
        diagnosis.setConfidenceScore(aiResult.confidenceScore());
        diagnosis.setDiyEligible(aiResult.diyEligible());
        diagnosis.setDiyStepsJson(serializeSafe(aiResult.diySteps() != null ? aiResult.diySteps() : List.of()));
        diagnosis.setRawJson(serializeSafe(aiResult));
        diagnosisRepository.save(diagnosis);

        if (ticket.getStatus() == TicketStatus.OPEN) {
            ticket.setStatus(TicketStatus.AI_DIAGNOSED);
            ticketRepository.saveAndFlush(ticket);
        }

        telemetryService.publishTicketEvent(ticket.getId(), "ticket_triaged", Map.of(
                "ticketId", ticket.getId(),
                "status", ticket.getStatus().name(),
                "severity", severity.name(),
                "faultCategory", aiResult.faultCategory(),
                "diyEligible", aiResult.diyEligible()
        ));

        DiagnosisDto dto = new DiagnosisDto(
                diagnosis.getFaultCategory(),
                diagnosis.getSeverity(),
                diagnosis.getProbableCause(),
                diagnosis.getSafetyWarnings(),
                diagnosis.getRecommendedTools(),
                diagnosis.getEstimatedCostMin(),
                diagnosis.getEstimatedCostMax(),
                diagnosis.getEstimatedMinutes(),
                diagnosis.getConfidenceScore(),
                diagnosis.isDiyEligible(),
                aiResult.diySteps() != null ? aiResult.diySteps() : List.of()
        );

        List<ManualCitationDto> citations = aiResult.citations() == null ? List.of() : aiResult.citations().stream()
                .map(c -> new ManualCitationDto(c.documentTitle(), c.pageNumber(), c.chunkIndex(), c.similarity(), c.excerpt()))
                .toList();

        return new DiagnoseTicketResponse(
                ticket.getId(),
                ticket.getStatus(),
                dto,
                citations,
                aiResult.aiProvider()
        );
    }

    public ManualAskResponse askManual(ManualAskRequest request) {
        FastApiAskPayload payload = new FastApiAskPayload(
                request.question(),
                request.brand(),
                request.applianceType(),
                request.topK() != null ? request.topK() : 3
        );
        FastApiAskResponse resp = restClient.post()
                .uri("/api/v1/manuals/ask")
                .header(INTERNAL_SECRET_HEADER, internalSecret)
                .contentType(MediaType.APPLICATION_JSON)
                .body(payload)
                .retrieve()
                .body(FastApiAskResponse.class);

        if (resp == null) {
            throw new IllegalStateException("Empty response from AI RAG service");
        }
        List<ManualCitationDto> citations = resp.citations() == null ? List.of() : resp.citations().stream()
                .map(c -> new ManualCitationDto(c.documentTitle(), c.pageNumber(), c.chunkIndex(), c.similarity(), c.excerpt()))
                .toList();
        return new ManualAskResponse(resp.answer(), citations, resp.groundedInManual(), resp.aiProvider());
    }

    public ManualIngestResponseDto ingestManual(
            MultipartFile file,
            String brand,
            String applianceType,
            String title) {
        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw new IllegalArgumentException("Failed to read uploaded PDF file");
        }

        String filename = file.getOriginalFilename() != null ? file.getOriginalFilename() : "manual.pdf";
        MultiValueMap<String, Object> multipart = new LinkedMultiValueMap<>();
        multipart.add("file", new ByteArrayResource(bytes) {
            @Override
            public String getFilename() {
                return filename;
            }
        });
        multipart.add("brand", brand);
        multipart.add("appliance_type", applianceType);
        multipart.add("title", title);

        FastApiIngestResponse resp = restClient.post()
                .uri("/api/v1/manuals/ingest")
                .header(INTERNAL_SECRET_HEADER, internalSecret)
                .contentType(MediaType.MULTIPART_FORM_DATA)
                .body(multipart)
                .retrieve()
                .body(FastApiIngestResponse.class);

        if (resp == null) {
            throw new IllegalStateException("Empty response from AI manual ingestion service");
        }
        return new ManualIngestResponseDto(
                resp.documentId(), resp.brand(), resp.applianceType(), resp.title(), resp.totalChunks());
    }

    @Transactional(readOnly = true)
    public List<ManualSummaryDto> listManuals() {
        try {
            List<FastApiManualSummary> remote = restClient.get()
                    .uri("/api/v1/manuals")
                    .header(INTERNAL_SECRET_HEADER, internalSecret)
                    .retrieve()
                    .body(new ParameterizedTypeReference<>() {});
            if (remote != null) {
                return remote.stream()
                        .map(m -> new ManualSummaryDto(m.id(), m.brand(), m.applianceType(), m.title(), m.totalChunks()))
                        .toList();
            }
        } catch (Exception ex) {
            log.warn("AI service unreachable while listing manuals; falling back to JPA table: {}", ex.getMessage());
        }
        return manualDocumentRepository.findAll().stream()
                .map(d -> new ManualSummaryDto(d.getId(), d.getBrand(), d.getApplianceType(), d.getTitle(), d.getTotalChunks()))
                .toList();
    }

    private FastApiDiagnoseResponse callFastApiDiagnose(RepairTicket ticket, DiagnoseTicketRequest request) {
        FastApiDiagnosePayload payload = new FastApiDiagnosePayload(
                ticket.getApplianceType(),
                ticket.getBrand(),
                ticket.getSymptomDescription(),
                request != null ? request.imageBase64() : null,
                request != null && request.imageMimeType() != null ? request.imageMimeType() : "image/jpeg"
        );
        try {
            FastApiDiagnoseResponse resp = restClient.post()
                    .uri("/api/v1/diagnose")
                    .header(INTERNAL_SECRET_HEADER, internalSecret)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(payload)
                    .retrieve()
                    .body(FastApiDiagnoseResponse.class);
            if (resp != null) {
                return resp;
            }
        } catch (Exception ex) {
            log.warn("FastAPI AI service unavailable ({}); using resilient local fallback triage", ex.getMessage());
        }
        return localFallback(ticket);
    }

    private FastApiDiagnoseResponse localFallback(RepairTicket ticket) {
        String text = (ticket.getApplianceType() + " " + ticket.getSymptomDescription()).toLowerCase();
        String category = text.contains("ac") || text.contains("hvac") ? "HVAC" : "APPLIANCE";
        boolean hazardous = text.contains("spark") || text.contains("smoke") || text.contains("burn")
                || (text.contains("leak") && text.contains("switch"));
        String severity = hazardous ? "HIGH" : (text.contains("oe") || text.contains("filter") ? "LOW" : "MEDIUM");

        boolean diyEligible = !hazardous && (text.contains("oe") || text.contains("filter")
                || text.contains("not cooling") || text.contains("unbalanced") || text.contains("ue"));

        List<String> diySteps = List.of();
        if (diyEligible && text.contains("oe")) {
            diySteps = List.of(
                    "Unplug the washing machine from the wall socket before inspection.",
                    "Place a shallow tray under the bottom-front flap and slowly unscrew the coin-trap filter.",
                    "Clear lint, coins, or debris from the filter and check the rear drain hose for kinks.",
                    "Re-tighten the cap and run a 5-minute Drain/Spin test; escalate to a technician only if OE persists."
            );
        } else if (diyEligible) {
            diySteps = List.of(
                    "Switch off the appliance power before opening any external panel.",
                    "Clean removable dust filters gently and let them dry completely.",
                    "Verify the wall MCB/breaker is ON and restart after 5 minutes."
            );
        }

        return new FastApiDiagnoseResponse(
                category,
                severity,
                diyEligible
                        ? "Minor issue detected — safe DIY checks available before requesting a technician."
                        : "Preliminary local triage: certified technician inspection recommended for " + ticket.getApplianceType(),
                hazardous
                        ? "Switch off the dedicated MCB immediately and do not attempt DIY repairs."
                        : "Unplug or switch off mains power before inspecting removable parts.",
                "Multimeter, insulated screwdriver set",
                500.0,
                1500.0,
                45,
                0.78,
                diyEligible,
                diySteps,
                List.of(),
                "java-resilience-fallback"
        );
    }

    private void verifyRequesterOrAdmin(RepairTicket ticket, UserPrincipal principal) {
        if (principal.role() != Role.ADMIN && !ticket.getRequester().getId().equals(principal.id())) {
            throw new AccessDeniedException("Only the ticket requester or admin can trigger AI diagnosis");
        }
    }

    private SeverityLevel parseSeverity(String raw) {
        try {
            return SeverityLevel.valueOf(raw.trim().toUpperCase());
        } catch (Exception ex) {
            return SeverityLevel.MEDIUM;
        }
    }

    private String serializeSafe(Object obj) {
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (Exception ex) {
            return "{}";
        }
    }

    // Snake_case wire DTOs matching FastAPI Pydantic schemas
    private record FastApiDiagnosePayload(
            @JsonProperty("appliance_type") String applianceType,
            String brand,
            @JsonProperty("symptom_description") String symptomDescription,
            @JsonProperty("image_base64") String imageBase64,
            @JsonProperty("image_mime_type") String imageMimeType
    ) {}

    private record FastApiCitation(
            @JsonProperty("document_title") String documentTitle,
            @JsonProperty("page_number") int pageNumber,
            @JsonProperty("chunk_index") int chunkIndex,
            double similarity,
            String excerpt
    ) {}

    private record FastApiDiagnoseResponse(
            @JsonProperty("fault_category") String faultCategory,
            String severity,
            @JsonProperty("probable_cause") String probableCause,
            @JsonProperty("safety_warnings") String safetyWarnings,
            @JsonProperty("recommended_tools") String recommendedTools,
            @JsonProperty("estimated_cost_min") double estimatedCostMin,
            @JsonProperty("estimated_cost_max") double estimatedCostMax,
            @JsonProperty("estimated_minutes") int estimatedMinutes,
            @JsonProperty("confidence_score") double confidenceScore,
            @JsonProperty("diy_eligible") boolean diyEligible,
            @JsonProperty("diy_steps") List<String> diySteps,
            @JsonProperty("matched_manual_citations") List<FastApiCitation> citations,
            @JsonProperty("ai_provider") String aiProvider
    ) {}

    private record FastApiAskPayload(
            String question,
            String brand,
            @JsonProperty("appliance_type") String applianceType,
            @JsonProperty("top_k") int topK
    ) {}

    private record FastApiAskResponse(
            String answer,
            List<FastApiCitation> citations,
            @JsonProperty("grounded_in_manual") boolean groundedInManual,
            @JsonProperty("ai_provider") String aiProvider
    ) {}

    private record FastApiIngestResponse(
            @JsonProperty("document_id") Long documentId,
            String brand,
            @JsonProperty("appliance_type") String applianceType,
            String title,
            @JsonProperty("total_chunks") Integer totalChunks
    ) {}

    private record FastApiManualSummary(
            Long id,
            String brand,
            @JsonProperty("appliance_type") String applianceType,
            String title,
            @JsonProperty("total_chunks") Integer totalChunks
    ) {}
}
