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

    @Test
    void profileUpdateCancelAndStartRepairFlowsWork() throws Exception {
        String customerToken = demoLogin("CUSTOMER");
        String techToken = demoLogin("TECHNICIAN");

        // Update customer profile
        mockMvc.perform(put("/api/auth/profile")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"fullName\": \"Ananya Gupta Updated\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.fullName").value("Ananya Gupta Updated"));

        // Toggle technician availability off and back on
        mockMvc.perform(post("/api/dispatch/availability")
                        .header("Authorization", "Bearer " + techToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"available\": false}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(false));

        mockMvc.perform(post("/api/dispatch/availability")
                        .header("Authorization", "Bearer " + techToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"available\": true}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.available").value(true));

        // Create and cancel a ticket
        MvcResult createResult = mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "applianceType": "Refrigerator",
                                  "brand": "Samsung",
                                  "symptomDescription": "Freezer not cooling evenly",
                                  "issueLat": 28.6139,
                                  "issueLng": 77.2090
                                }
                                """))
                .andExpect(status().isCreated())
                .andReturn();
        long cancelId = objectMapper.readTree(createResult.getResponse().getContentAsString())
                .get("id").asLong();

        mockMvc.perform(post("/api/tickets/" + cancelId + "/cancel")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("CANCELLED"));

        // Create, claim, and start repair (IN_PROGRESS)
        String beforeImg = sampleJpegBase64();
        MvcResult createResult2 = mockMvc.perform(post("/api/tickets")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "applianceType": "Split AC",
                                  "brand": "Daikin",
                                  "symptomDescription": "Warm air blowing",
                                  "serviceAddress": "Flat 402, Lotus Towers",
                                  "contactPhone": "+91-9876543210",
                                  "preferredSlot": "Today 2-5 PM",
                                  "beforePhotoBase64": "%s",
                                  "issueLat": 28.6139,
                                  "issueLng": 77.2090
                                }
                                """.formatted(beforeImg)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.serviceAddress").value("Flat 402, Lotus Towers"))
                .andExpect(jsonPath("$.preferredSlot").value("Today 2-5 PM"))
                .andExpect(jsonPath("$.beforePhotoBase64").isNotEmpty())
                .andReturn();
        long startId = objectMapper.readTree(createResult2.getResponse().getContentAsString())
                .get("id").asLong();

        mockMvc.perform(post("/api/dispatch/tickets/" + startId + "/claim")
                        .header("Authorization", "Bearer " + techToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("ASSIGNED"));

        mockMvc.perform(post("/api/tickets/" + startId + "/messages")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\": \"Ring bell #402 at main gate\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.message").value("Ring bell #402 at main gate"));

        mockMvc.perform(get("/api/tickets/" + startId + "/messages")
                        .header("Authorization", "Bearer " + techToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].message").value("Ring bell #402 at main gate"));

        mockMvc.perform(post("/api/dispatch/tickets/" + startId + "/start")
                        .header("Authorization", "Bearer " + techToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("IN_PROGRESS"));

        mockMvc.perform(post("/api/dispatch/tickets/" + startId + "/complete")
                        .header("Authorization", "Bearer " + techToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "workSummary": "Replaced capacitor & cleaned coil",
                                  "visitingFeeAmount": 299.00,
                                  "partsAmount": 450.00,
                                  "laborAmount": 500.00,
                                  "totalAmount": 1249.00,
                                  "warrantyDays": 90,
                                  "afterPhotoBase64": "%s"
                                }
                                """.formatted(beforeImg)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("COMPLETED"))
                .andExpect(jsonPath("$.receipt.partsAmount").value(450.0));

        mockMvc.perform(post("/api/tickets/" + startId + "/rate")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"rating\": 5, \"review\": \"Quick and clean repair\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.customerRating").value(5));

        mockMvc.perform(post("/api/tickets/" + startId + "/pay")
                        .header("Authorization", "Bearer " + customerToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"method\": \"UPI\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.paymentStatus").value("PAID"))
                .andExpect(jsonPath("$.paymentMethod").value("UPI"))
                .andExpect(jsonPath("$.paidAmount").value(1249.0));

        mockMvc.perform(get("/api/notifications")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unreadCount").isNumber())
                .andExpect(jsonPath("$.items[0].title").isNotEmpty());

        mockMvc.perform(post("/api/notifications/read-all")
                        .header("Authorization", "Bearer " + customerToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.unreadCount").value(0));

        // Demo reset brings demo technicians back online & guarantees open request availability
        mockMvc.perform(post("/api/auth/demo-reset"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("reset"))
                .andExpect(jsonPath("$.openQueueCount").isNumber());
    }

    @Test
    void passwordRecoveryAccountLifecycleAndContactInquiryWork() throws Exception {
        mockMvc.perform(post("/api/public/contact")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "name": "Rohan Verma",
                                  "email": "rohan@example.com",
                                  "phone": "+91-9811122233",
                                  "topic": "Warranty Support",
                                  "message": "Need help downloading a service receipt."
                                }
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.status").value("RECEIVED"))
                .andExpect(jsonPath("$.referenceCode").isNotEmpty());

        String email = "lifecycle-user@fieldops.ai";
        MvcResult regResult = mockMvc.perform(post("/api/auth/register")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "fullName": "Lifecycle User",
                                  "email": "%s",
                                  "password": "password123",
                                  "role": "CUSTOMER"
                                }
                                """.formatted(email)))
                .andExpect(status().isCreated())
                .andReturn();
        String token = objectMapper.readTree(regResult.getResponse().getContentAsString()).get("token").asText();

        MvcResult forgotRes = mockMvc.perform(post("/api/auth/forgot-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + email + "\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.demoResetCode").isNotEmpty())
                .andReturn();
        String resetCode = objectMapper.readTree(forgotRes.getResponse().getContentAsString())
                .get("demoResetCode").asText();

        MvcResult resetRes = mockMvc.perform(post("/api/auth/reset-password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "email": "%s",
                                  "token": "%s",
                                  "newPassword": "newpassword123"
                                }
                                """.formatted(email, resetCode)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn();
        String newToken = objectMapper.readTree(resetRes.getResponse().getContentAsString()).get("token").asText();

        mockMvc.perform(post("/api/auth/change-password")
                        .header("Authorization", "Bearer " + newToken)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {
                                  "currentPassword": "newpassword123",
                                  "newPassword": "updatedpass123"
                                }
                                """))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UPDATED"));

        mockMvc.perform(post("/api/auth/verify-email")
                        .header("Authorization", "Bearer " + token))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.emailVerified").value(true));

        mockMvc.perform(delete("/api/auth/account")
                        .header("Authorization", "Bearer " + newToken))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("DELETED"));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"email\": \"" + email + "\", \"password\": \"updatedpass123\"}"))
                .andExpect(status().isBadRequest());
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
