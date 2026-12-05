package com.fieldops.backend.controller;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fieldops.backend.model.User;
import com.fieldops.backend.model.enums.Role;
import com.fieldops.backend.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.MvcResult;

import javax.imageio.ImageIO;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.util.Base64;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:fieldops_m3_test;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop",
        "app.demo-seed.enabled=true"
})
@AutoConfigureMockMvc
class AuthAndTicketFlowIntegrationTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private PasswordEncoder passwordEncoder;

    @Test
    void adminAccountsCannotSignInThroughPublicAuthentication() throws Exception {
        String email = "internal-admin-test@fieldops.ai";
        String password = "internal-only-password";
        userRepository.save(User.builder()
                .fullName("Internal Admin")
                .email(email)
                .passwordHash(passwordEncoder.encode(password))
                .role(Role.ADMIN)
                .build());

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of("email", email, "password", password))))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Invalid email or password"));

        mockMvc.perform(post("/api/auth/demo-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\":\"ADMIN\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Only User and Technician demo accounts are available"));
    }

    @Test
    void fullRepairDispatchAndPdfReceiptFlowWorksEndToEnd() throws Exception {
        // 1. Unauthenticated request is rejected with JSON 401
        mockMvc.perform(get("/api/tickets/my"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error").value("UNAUTHORIZED"));

        // 2. Customer 1-click demo login
        String customerToken = demoLogin("CUSTOMER");

        // 3. Customer submits a repair ticket
        MvcResult createResult = mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "applianceType": "Split AC",
                                  "brand": "LG",
                                  "symptomDescription": "Compressor tripping after 5 minutes",
                                  "issueLat": 28.6139,
                                  "issueLng": 77.2090
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("OPEN"))
                .andReturn();

        long ticketId = objectMapper.readTree(createResult.getResponse().getContentAsString())
                .get("id").asLong();

        // 4. Customer searches nearby HVAC technicians via Haversine matching
        MvcResult matchesResult = mockMvc.perform(get("/api/technicians/nearby")
                        .header("Authorization", "Bearer " + customerToken)
                        .param("lat", "28.6139")
                        .param("lng", "77.2090")
                        .param("radiusKm", "15")
                        .param("specialty", "HVAC"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].specialty").value("HVAC"))
                .andReturn();
        long technicianId = objectMapper.readTree(matchesResult.getResponse().getContentAsString())
                .get(0).get("technicianId").asLong();

        mockMvc.perform(post("/api/tickets/" + ticketId + "/diagnose")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk());

        // 5. Customer cannot claim a dispatch ticket (RBAC 403)
        mockMvc.perform(post("/api/dispatch/tickets/" + ticketId + "/claim")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isForbidden());

        // 6. Customer confirms the matched technician
        mockMvc.perform(post("/api/tickets/" + ticketId + "/select-technician")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"technicianId\": " + technicianId + "}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ASSIGNED"))
                .andExpect(jsonPath("$.technician.fullName").value("Vikram Singh"));

        // 7. A technician cannot select a technician on the customer's behalf
        String techToken = demoLogin("TECHNICIAN");
        mockMvc.perform(post("/api/tickets/" + ticketId + "/select-technician")
                        .header("Authorization", "Bearer " + techToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"technicianId\": " + technicianId + "}"))
                .andExpect(status().isForbidden());

        // 8. The technician cannot replace the customer-selected assignment
        mockMvc.perform(post("/api/dispatch/tickets/" + ticketId + "/claim")
                        .header("Authorization", "Bearer " + techToken))
                .andExpect(status().isConflict());

        // 9. Technician pushes live GPS coordinate update -> status transitions to EN_ROUTE
        mockMvc.perform(post("/api/dispatch/tickets/" + ticketId + "/location")
                        .header("Authorization", "Bearer " + techToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                { "lat": 28.6180, "lng": 77.2110 }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("EN_ROUTE"));

        // 10. Technician completes the job -> photo-bearing warranty receipt created
        mockMvc.perform(post("/api/dispatch/tickets/" + ticketId + "/complete")
                        .header("Authorization", "Bearer " + techToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(Map.of(
                                "workSummary", "Replaced start capacitor and tested cooling cycle.",
                                "totalAmount", new BigDecimal("1250.00"),
                                "warrantyDays", 90,
                                "afterPhotoBase64", sampleJpegBase64()
                        ))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.receipt.receiptNumber").isNotEmpty())
                .andExpect(jsonPath("$.receipt.afterPhotoAttached").value(true));

        // 11. Customer downloads the generated PDF warranty receipt with the photo
        MvcResult pdfResult = mockMvc.perform(get("/api/tickets/" + ticketId + "/receipt/pdf")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isOk())
                .andExpect(content().contentType(MediaType.APPLICATION_PDF))
                .andReturn();

        byte[] pdfBytes = pdfResult.getResponse().getContentAsByteArray();
        assertTrue(pdfBytes.length > 500);
        assertEquals('%', (char) pdfBytes[0]);
        assertEquals('P', (char) pdfBytes[1]);
        assertEquals('D', (char) pdfBytes[2]);
        assertEquals('F', (char) pdfBytes[3]);
    }

    private String demoLogin(String role) throws Exception {
        MvcResult result = mockMvc.perform(post("/api/auth/demo-login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"role\": \"" + role + "\"}"))
                .andExpect(status().isOk())
                .andReturn();
        JsonNode json = objectMapper.readTree(result.getResponse().getContentAsString());
        return json.get("token").asText();
    }

    private String sampleJpegBase64() throws Exception {
        BufferedImage image = new BufferedImage(2, 2, BufferedImage.TYPE_INT_RGB);
        try (ByteArrayOutputStream output = new ByteArrayOutputStream()) {
            ImageIO.write(image, "jpg", output);
            return Base64.getEncoder().encodeToString(output.toByteArray());
        }
    }
}
