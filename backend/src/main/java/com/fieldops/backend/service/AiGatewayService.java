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

        if (request != null && request.imageBase64() != null && !request.imageBase64().isBlank()
                && (ticket.getBeforePhotoBase64() == null || ticket.getBeforePhotoBase64().isBlank())) {
            ticket.setBeforePhotoBase64(request.imageBase64());
            ticketRepository.save(ticket);
        }

        FastApiDiagnoseResponse aiResult = callFastApiDiagnose(
                ticket.getApplianceType(),
                ticket.getBrand(),
                ticket.getSymptomDescription(),
                request != null ? request.imageBase64() : null,
                request != null ? request.imageMimeType() : null,
                request != null ? request.language() : "en"
        );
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

        DiagnosisDto dto = toDiagnosisDto(aiResult, severity);
        List<ManualCitationDto> citations = toCitationDtos(aiResult.citations());

        return new DiagnoseTicketResponse(
                ticket.getId(),
                ticket.getStatus(),
                dto,
                citations,
                aiResult.aiProvider()
        );
    }

    /**
     * Stateless public symptom check for first-time visitors before creating an account.
     */
    public QuickDiagnoseResponse quickDiagnose(QuickDiagnoseRequest request) {
        FastApiDiagnoseResponse aiResult = callFastApiDiagnose(
                request.applianceType().trim(),
                request.brand() != null ? request.brand().trim() : null,
                request.symptomDescription().trim(),
                request.imageBase64(),
                request.imageMimeType(),
                request.language() != null ? request.language() : "en"
        );
        SeverityLevel severity = parseSeverity(aiResult.severity());
        return new QuickDiagnoseResponse(
                toDiagnosisDto(aiResult, severity),
                toCitationDtos(aiResult.citations()),
                aiResult.aiProvider()
        );
    }

    private DiagnosisDto toDiagnosisDto(FastApiDiagnoseResponse aiResult, SeverityLevel severity) {
        return new DiagnosisDto(
                aiResult.faultCategory(),
                severity,
                aiResult.probableCause(),
                aiResult.safetyWarnings(),
                aiResult.recommendedTools(),
                BigDecimal.valueOf(aiResult.estimatedCostMin()),
                BigDecimal.valueOf(aiResult.estimatedCostMax()),
                aiResult.estimatedMinutes(),
                aiResult.confidenceScore(),
                aiResult.diyEligible(),
                aiResult.diySteps() != null ? aiResult.diySteps() : List.of()
        );
    }

    private List<ManualCitationDto> toCitationDtos(List<FastApiCitation> citations) {
        if (citations == null) {
            return List.of();
        }
        return citations.stream()
                .map(c -> new ManualCitationDto(c.documentTitle(), c.pageNumber(), c.chunkIndex(), c.similarity(), c.excerpt()))
                .toList();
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
        String providerLabel = "grounded-fallback".equalsIgnoreCase(resp.aiProvider())
                ? "Offline manual search"
                : resp.aiProvider();
        return new ManualAskResponse(resp.answer(), citations, resp.groundedInManual(), providerLabel);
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

    public ManualDetailDto getManualDetail(Long manualId) {
        FastApiManualDetail remote = restClient.get()
                .uri("/api/v1/manuals/{id}", manualId)
                .header(INTERNAL_SECRET_HEADER, internalSecret)
                .retrieve()
                .body(FastApiManualDetail.class);
        if (remote == null) {
            throw new EntityNotFoundException("Manual not found: #" + manualId);
        }
        List<ManualChunkDto> sections = remote.sections() == null ? List.of() : remote.sections().stream()
                .map(s -> new ManualChunkDto(s.chunkIndex(), s.pageNumber(), s.content()))
                .toList();
        return new ManualDetailDto(
                remote.id(), remote.brand(), remote.applianceType(), remote.title(), remote.totalChunks(), sections);
    }

    public void deleteManual(Long manualId) {
        restClient.delete()
                .uri("/api/v1/manuals/{id}", manualId)
                .header(INTERNAL_SECRET_HEADER, internalSecret)
                .retrieve()
                .toBodilessEntity();
    }

    public byte[] synthesizeSpeech(TtsRequest request) {
        String lang = request.language() != null && !request.language().isBlank() ? request.language() : "en";
        try {
            return restClient.post()
                    .uri("/api/v1/tts")
                    .header(INTERNAL_SECRET_HEADER, internalSecret)
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("text", request.text(), "language", lang))
                    .retrieve()
                    .body(byte[].class);
        } catch (Exception ex) {
            log.warn("AI TTS synthesis unavailable: {}", ex.getMessage());
            return null;
        }
    }

    private FastApiDiagnoseResponse callFastApiDiagnose(
            String applianceType,
            String brand,
            String symptomDescription,
            String imageBase64,
            String imageMimeType,
            String language) {
        FastApiDiagnosePayload payload = new FastApiDiagnosePayload(
                applianceType,
                brand,
                symptomDescription,
                imageBase64,
                imageMimeType != null && !imageMimeType.isBlank() ? imageMimeType : "image/jpeg",
                language != null && !language.isBlank() ? language : "en"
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
        return localFallback(applianceType, symptomDescription, language);
    }

    private static final java.util.regex.Pattern HVAC_PATTERN = java.util.regex.Pattern.compile(
            "\\b(ac|hvac|split ac|air conditioner|compressor|thermostat|condenser|e4|e5)\\b");

    private FastApiDiagnoseResponse localFallback(String applianceType, String symptomDescription, String language) {
        String text = (applianceType + " " + symptomDescription).toLowerCase();
        boolean isHi = language != null && (language.equalsIgnoreCase("hi")
                || language.equalsIgnoreCase("hinglish")
                || language.equalsIgnoreCase("hindi"));
        String category = HVAC_PATTERN.matcher(text).find() ? "HVAC" : "APPLIANCE";
        boolean hazardous = text.contains("spark") || text.contains("smoke") || text.contains("burn")
                || (text.contains("leak") && text.contains("switch"));
        String severity = hazardous ? "HIGH" : (text.contains("oe") || text.contains("filter") ? "LOW" : "MEDIUM");

        boolean diyEligible = !hazardous && (text.contains("oe") || text.contains("filter")
                || text.contains("not cooling") || text.contains("unbalanced") || text.contains("ue"));

        String tools = isHi ? "मल्टीमीटर, इंसुलेटेड टूलकिट" : "Multimeter, insulated screwdriver set";
        String cause = isHi
                ? applianceType + " की तकनीकी जांच के लिए प्रमाणित टेक्नीशियन की सलाह दी जाती है।"
                : "Preliminary local triage: certified technician inspection recommended for " + applianceType;
        List<String> diySteps = List.of();
        if (diyEligible && (text.contains("oe") || text.contains("coin trap"))) {
            cause = isHi
                    ? "वॉशिंग मशीन का ड्रेन फ़िल्टर (coin trap) कचरे से जाम है या ड्रेन पाइप मुड़ा है।"
                    : "Washing machine drain filter obstruction or kinked drain hose.";
            tools = isHi ? "छोटा कटोरा, सूखा कपड़ा" : "Shallow bowl, dry cloth";
            diySteps = isHi
                    ? List.of(
                            "सबसे पहले वॉशिंग मशीन का प्लग दीवार के सॉकेट से निकाल दें।",
                            "नीचे आगे की तरफ छोटे फ्लैप के नीचे एक कटोरा रखें और फ्लैप खोलें।",
                            "गोल फ़िल्टर कैप को धीरे से खोलकर सिक्के, धागे या कचरा साफ करें और पाइप सीधा करें।",
                            "कैप वापस कसकर बंद करें और 5 मिनट का Drain/Spin चलाकर जांचें।"
                    )
                    : List.of(
                            "Unplug the washing machine from the wall socket before inspection.",
                            "Place a shallow tray under the bottom-front flap and slowly unscrew the coin-trap filter.",
                            "Clear lint, coins, or debris from the filter and check the rear drain hose for kinks.",
                            "Re-tighten the cap and run a 5-minute Drain/Spin test; escalate to a technician only if OE persists."
                    );
        } else if (diyEligible && category.equals("HVAC")) {
            cause = isHi
                    ? "इनडोर AC का जाली फ़िल्टर धूल से जाम होने के कारण हवा और कूलिंग कम है।"
                    : "Dusty indoor AC mesh filter restricting airflow and cooling.";
            tools = isHi ? "साफ़ पानी, मुलायम ब्रश, सूखा कपड़ा" : "Soft brush or water rinse, dry microfiber cloth";
            diySteps = isHi
                    ? List.of(
                            "रिमोट से AC बंद करें और दीवार की MCB ऑफ करें।",
                            "सामने का कवर धीरे से उठाकर दोनों जाली फ़िल्टर बाहर निकालें।",
                            "फ़िल्टर को साफ़ पानी से धोकर पूरी तरह सुखाएं और वापस लगाकर 24°C पर चलाएं।"
                    )
                    : List.of(
                            "Switch off the AC and turn off the wall MCB before lifting the front panel.",
                            "Slide out the indoor mesh dust filters and rinse gently with clean water.",
                            "Let the filters dry completely, slide them back in, and restart in Cool mode."
                    );
        } else if (diyEligible && (text.contains("ue") || text.contains("unbalanced"))) {
            cause = isHi
                    ? "स्पिन के दौरान ड्रम में कपड़े एक तरफ इकट्ठा हैं या मशीन के पैर समतल नहीं हैं।"
                    : "Unbalanced drum load or uneven machine feet during spin.";
            tools = isHi ? "किसी टूल की ज़रूरत नहीं" : "None required";
            diySteps = isHi
                    ? List.of(
                            "मशीन को Pause करें और दीवार से प्लग निकाल दें।",
                            "ड्रम खोलकर भारी कपड़ों को चारों तरफ बराबर फैला दें।",
                            "मशीन के चारों पैर फ़र्श पर समतल जांचें और Spin चलाएं।"
                    )
                    : List.of(
                            "Pause the cycle and unplug the washing machine.",
                            "Redistribute heavy or tangled clothes evenly around the drum.",
                            "Verify all four feet sit flat on the floor and run a short Spin test."
                    );
        } else if (diyEligible) {
            cause = isHi
                    ? "सामान्य फ़िल्टर या पावर जांच से घर पर ठीक किया जा सकता है।"
                    : "Minor airflow or power check suitable before calling a technician.";
            tools = isHi ? "मुलायम ब्रश, सूखा कपड़ा" : "Soft brush, dry microfiber cloth";
            diySteps = isHi
                    ? List.of(
                            "कोई भी बाहरी कवर खोलने से पहले मेन स्विच/MCB बंद करें।",
                            "बाहरी धूल जाली या फ़िल्टर साफ करें और पूरी तरह सूखने दें।",
                            "5 मिनट बाद स्विच चालू करके फिर से चलाएं।"
                    )
                    : List.of(
                            "Switch off the appliance power before opening any external panel.",
                            "Clean removable dust filters gently and let them dry completely.",
                            "Verify the wall MCB/breaker is ON and restart after 5 minutes."
                    );
        }

        String safety = isHi
                ? (hazardous ? "यूनिट को छूने से पहले तुरंत मुख्य MCB बंद कर दें।" : "कोई भी जांच शुरू करने से पहले प्लग या पावर स्विच बंद करें।")
                : (hazardous ? "Switch off the dedicated MCB immediately and do not attempt DIY repairs." : "Unplug or switch off mains power before inspecting removable parts.");

        return new FastApiDiagnoseResponse(
                category,
                severity,
                cause,
                safety,
                tools,
                500.0,
                1500.0,
                45,
                0.62,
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
            @JsonProperty("image_mime_type") String imageMimeType,
            String language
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

    private record FastApiManualChunk(
            @JsonProperty("chunk_index") int chunkIndex,
            @JsonProperty("page_number") int pageNumber,
            String content
    ) {}

    private record FastApiManualDetail(
            Long id,
            String brand,
            @JsonProperty("appliance_type") String applianceType,
            String title,
            @JsonProperty("total_chunks") Integer totalChunks,
            List<FastApiManualChunk> sections
    ) {}
}
