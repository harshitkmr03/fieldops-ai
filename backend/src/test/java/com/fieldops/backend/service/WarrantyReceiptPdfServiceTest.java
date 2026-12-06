package com.fieldops.backend.service;

import com.fieldops.backend.model.RepairTicket;
import com.fieldops.backend.model.Technician;
import com.fieldops.backend.model.User;
import com.fieldops.backend.model.WarrantyReceipt;
import com.fieldops.backend.model.enums.Role;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;

import static org.junit.jupiter.api.Assertions.*;

class WarrantyReceiptPdfServiceTest {

    private final WarrantyReceiptPdfService pdfService = new WarrantyReceiptPdfService();

    @Test
    void generatesValidPdfHeaderAndNonEmptyDocument() {
        User customer = User.builder().id(1L).fullName("Ananya Gupta").role(Role.CUSTOMER).build();
        User techUser = User.builder().id(2L).fullName("Vikram Singh").role(Role.TECHNICIAN).build();
        Technician tech = Technician.builder().id(10L).user(techUser).specialty("HVAC").build();

        RepairTicket ticket = RepairTicket.builder()
                .id(42L)
                .requester(customer)
                .technician(tech)
                .applianceType("Split AC")
                .brand("Daikin")
                .symptomDescription("E4 error code")
                .build();

        WarrantyReceipt receipt = WarrantyReceipt.builder()
                .ticket(ticket)
                .receiptNumber("WR-42-TEST01")
                .warrantyDays(90)
                .validUntil(LocalDate.now().plusDays(90))
                .totalAmount(new BigDecimal("1499.00"))
                .workSummary("Cleared condensate drain and replaced thermistor sensor.")
                .issuedAt(Instant.now())
                .build();

        byte[] pdf = pdfService.renderReceiptPdf(ticket, receipt);

        assertNotNull(pdf);
        assertTrue(pdf.length > 500, "Expected substantial PDF byte output");
        String header = new String(pdf, 0, 5, StandardCharsets.US_ASCII);
        assertEquals("%PDF-", header);

        byte[] usdPdf = pdfService.renderReceiptPdf(ticket, receipt, "USD");
        assertNotNull(usdPdf);
        assertEquals("%PDF-", new String(usdPdf, 0, 5, StandardCharsets.US_ASCII));
    }
}
