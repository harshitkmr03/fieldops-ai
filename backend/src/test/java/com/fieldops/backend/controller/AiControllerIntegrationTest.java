package com.fieldops.backend.controller;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fieldops.backend.repository.AiDiagnosisRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:fieldops_ai_m4_test;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "app.demo-seed.enabled=true",
        // Point to an unused local port so resilience fallback is tested deterministically
        "app.ai.service-url=http://127.0.0.1:19999"
})
@AutoConfigureMockMvc
class AiControllerIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private AiDiagnosisRepository diagnosisRepository;

    @Test
    void diagnosePersistsDiagnosisAndTransitionsStatusWithFallback() throws Exception {
        String customerToken = demoLogin("CUSTOMER");

        MvcResult createResult = mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "applianceType": "Split AC",
                                  "brand": "Daikin",
                                  "symptomDescription": "Water leak and sparking switch",
                                  "issueLat": 28.6139,
                                  "issueLng": 77.2090
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();

        long ticketId = objectMapper.readTree(createResult.getResponse().getContentAsString())
                .get("id").asLong();

        mockMvc.perform(post("/api/tickets/" + ticketId + "/diagnose")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.ticketStatus").value("AI_DIAGNOSED"))
                .andExpect(jsonPath("$.diagnosis.faultCategory").value("HVAC"))
                .andExpect(jsonPath("$.diagnosis.severity").value("HIGH"))
                .andExpect(jsonPath("$.diagnosis.diyEligible").value(false))
                .andExpect(jsonPath("$.aiProvider").value("java-resilience-fallback"));

        var diagEntity = diagnosisRepository.findByTicketId(ticketId).orElseThrow();
        diagEntity.setRawJson("""
                {
                  "matched_manual_citations": [
                    {
                      "document_title": "Daikin Split AC Inverter Service Manual",
                      "page_number": 1,
                      "chunk_index": 0,
                      "similarity": 0.63,
                      "excerpt": "Error Code E4: Indoor condensate drain pump float switch open."
                    }
                  ]
                }
                """);
        diagnosisRepository.save(diagEntity);

        mockMvc.perform(get("/api/tickets/" + ticketId)
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.matchedManualCitations[0].documentTitle").value("Daikin Split AC Inverter Service Manual"))
                .andExpect(jsonPath("$.matchedManualCitations[0].pageNumber").value(1));

        // Customer cannot call technician-only manual RAG ask endpoint
        mockMvc.perform(post("/api/manuals/ask")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"question\": \"What is E4 error?\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void diyEligibleTicketCanBeResolvedByCustomerAndBlockedFromDispatch() throws Exception {
        String customerToken = demoLogin("CUSTOMER");
        String techToken = demoLogin("TECHNICIAN");

        MvcResult createResult = mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "applianceType": "Washing Machine",
                                  "brand": "LG",
                                  "symptomDescription": "Stopped mid-cycle with OE drain timeout",
                                  "issueLat": 28.6139,
                                  "issueLng": 77.2090
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();

        long ticketId = objectMapper.readTree(createResult.getResponse().getContentAsString())
                .get("id").asLong();

        mockMvc.perform(post("/api/tickets/" + ticketId + "/diagnose")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.diagnosis.diyEligible").value(true))
                .andExpect(jsonPath("$.diagnosis.diySteps").isArray())
                .andExpect(jsonPath("$.diagnosis.diySteps[0]").isNotEmpty());

        mockMvc.perform(post("/api/tickets/" + ticketId + "/resolve-diy")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("RESOLVED_BY_DIY"));

        // Resolved DIY tickets cannot be claimed by technicians
        mockMvc.perform(post("/api/dispatch/tickets/" + ticketId + "/claim")
                        .header("Authorization", "Bearer " + techToken))
                .andExpect(status().isConflict());
    }

    @Test
    void publicQuickDiagnoseWorksWithoutAuthentication() throws Exception {
        mockMvc.perform(post("/api/public/diagnose")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "applianceType": "Washing Machine",
                                  "brand": "LG",
                                  "symptomDescription": "Showing OE drain timeout error"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.diagnosis.faultCategory").value("APPLIANCE"))
                .andExpect(jsonPath("$.diagnosis.diyEligible").value(true))
                .andExpect(jsonPath("$.diagnosis.diySteps").isArray())
                .andExpect(jsonPath("$.aiProvider").value("java-resilience-fallback"));
    }

    private String demoLogin(String role) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/demo-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\": \"" + role + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        return objectMapper.readTree(result.getResponse().getContentAsString()).get("token").asText();
    }
}
