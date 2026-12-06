package com.fieldops.backend.service;

import com.fieldops.backend.model.RepairTicket;
import com.fieldops.backend.model.WarrantyReceipt;
import com.lowagie.text.*;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfWriter;
import org.springframework.stereotype.Service;

import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.Map;

/**
 * Generates downloadable PDF Warranty & Service Receipts using pure-Java OpenPDF.
 * No headless Chromium or external PDF microservice needed on Render's 512MB free tier.
 */
@Service
public class WarrantyReceiptPdfService {

    private static final DateTimeFormatter DATE_TIME_FMT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm 'UTC'").withZone(ZoneOffset.UTC);

    private static final Map<String, BigDecimal> RATE_FROM_INR = Map.of(
            "INR", BigDecimal.ONE,
            "USD", BigDecimal.ONE.divide(BigDecimal.valueOf(84), 6, RoundingMode.HALF_UP),
            "EUR", BigDecimal.ONE.divide(BigDecimal.valueOf(91), 6, RoundingMode.HALF_UP),
            "GBP", BigDecimal.ONE.divide(BigDecimal.valueOf(106), 6, RoundingMode.HALF_UP)
    );

    public byte[] renderReceiptPdf(RepairTicket ticket, WarrantyReceipt receipt) {
        return renderReceiptPdf(ticket, receipt, "INR");
    }

    public byte[] renderReceiptPdf(RepairTicket ticket, WarrantyReceipt receipt, String currencyCode) {
        String code = (currencyCode != null && RATE_FROM_INR.containsKey(currencyCode.toUpperCase()))
                ? currencyCode.toUpperCase()
                : "INR";
        try (ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
            Document doc = new Document(PageSize.A4, 40, 40, 40, 40);
            PdfWriter.getInstance(doc, baos);
            doc.open();

            Font brandFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 18, new Color(6, 182, 212));
            Font titleFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 13, new Color(15, 23, 42));
            Font labelFont = FontFactory.getFont(FontFactory.HELVETICA_BOLD, 10, new Color(51, 65, 85));
            Font bodyFont = FontFactory.getFont(FontFactory.HELVETICA, 10, new Color(30, 41, 59));

            Paragraph header = new Paragraph("FieldOps AI — Official Service & Warranty Receipt", brandFont);
            header.setSpacingAfter(6f);
            doc.add(header);

            Paragraph sub = new Paragraph("Receipt #: " + receipt.getReceiptNumber(), titleFont);
            sub.setSpacingAfter(14f);
            doc.add(sub);

            PdfPTable table = new PdfPTable(2);
            table.setWidthPercentage(100);
            table.setWidths(new float[]{35f, 65f});

            addRow(table, "Ticket ID", "#" + ticket.getId(), labelFont, bodyFont);
            addRow(table, "Customer", ticket.getRequester().getFullName(), labelFont, bodyFont);
            addRow(table, "Technician",
                    ticket.getTechnician() != null ? ticket.getTechnician().getUser().getFullName() : "N/A",
                    labelFont, bodyFont);
            addRow(table, "Appliance / Brand",
                    ticket.getApplianceType() + (ticket.getBrand() != null ? " (" + ticket.getBrand() + ")" : ""),
                    labelFont, bodyFont);
            addRow(table, "Work Summary", receipt.getWorkSummary(), labelFont, bodyFont);
            if (receipt.getVisitingFeeAmount() != null) {
                addRow(table, "Visiting / Inspection Fee", formatMoney(receipt.getVisitingFeeAmount(), code), labelFont, bodyFont);
            }
            if (receipt.getPartsAmount() != null) {
                addRow(table, "Parts Cost", formatMoney(receipt.getPartsAmount(), code), labelFont, bodyFont);
            }
            if (receipt.getLaborAmount() != null) {
                addRow(table, "Labor Cost", formatMoney(receipt.getLaborAmount(), code), labelFont, bodyFont);
            }
            addRow(table, "Total Amount", formatMoney(receipt.getTotalAmount(), code), labelFont, bodyFont);
            addRow(table, "Payment Status",
                    (ticket.getPaymentStatus() != null ? ticket.getPaymentStatus() : "UNPAID")
                            + (ticket.getPaymentMethod() != null ? " (" + ticket.getPaymentMethod() + ")" : ""),
                    labelFont, bodyFont);
            if (ticket.getPaymentReference() != null) {
                addRow(table, "Payment Reference", ticket.getPaymentReference(), labelFont, bodyFont);
            }
            addRow(table, "Warranty Period", receipt.getWarrantyDays() + " days", labelFont, bodyFont);
            addRow(table, "Valid Until", receipt.getValidUntil().toString(), labelFont, bodyFont);
            addRow(table, "Issued At", DATE_TIME_FMT.format(receipt.getIssuedAt()), labelFont, bodyFont);

            doc.add(table);

            if (ticket.getBeforePhotoBase64() != null) {
                Paragraph beforeHeading = new Paragraph("Before-Repair Photo (Submitted by Customer)", titleFont);
                beforeHeading.setSpacingBefore(14f);
                beforeHeading.setSpacingAfter(6f);
                doc.add(beforeHeading);

                Image beforePhoto = Image.getInstance(Base64.getDecoder().decode(ticket.getBeforePhotoBase64()));
                beforePhoto.scaleToFit(460, 220);
                beforePhoto.setAlignment(Element.ALIGN_CENTER);
                doc.add(beforePhoto);
            }

            if (receipt.getAfterPhotoBase64() != null) {
                Paragraph photoHeading = new Paragraph("After-Repair Photo", titleFont);
                photoHeading.setSpacingBefore(14f);
                photoHeading.setSpacingAfter(6f);
                doc.add(photoHeading);

                Image afterPhoto = Image.getInstance(Base64.getDecoder().decode(receipt.getAfterPhotoBase64()));
                afterPhoto.scaleToFit(460, 260);
                afterPhoto.setAlignment(Element.ALIGN_CENTER);
                doc.add(afterPhoto);
            }

            Paragraph footer = new Paragraph(
                    "\nThis digitally verified warranty receipt covers parts and labor performed under Ticket #"
                            + ticket.getId() + ".",
                    FontFactory.getFont(FontFactory.HELVETICA_OBLIQUE, 9, Color.GRAY));
            doc.add(footer);

            doc.close();
            return baos.toByteArray();
        } catch (Exception ex) {
            throw new IllegalStateException("Failed to generate warranty receipt PDF", ex);
        }
    }

    private void addRow(PdfPTable table, String key, String value, Font labelFont, Font bodyFont) {
        PdfPCell kCell = new PdfPCell(new Phrase(key, labelFont));
        kCell.setPadding(7f);
        kCell.setBackgroundColor(new Color(241, 245, 249));
        table.addCell(kCell);

        PdfPCell vCell = new PdfPCell(new Phrase(value != null ? value : "-", bodyFont));
        vCell.setPadding(7f);
        table.addCell(vCell);
    }

    private String formatMoney(BigDecimal inrAmount, String currencyCode) {
        if (inrAmount == null) {
            return currencyCode + " 0.00";
        }
        BigDecimal rate = RATE_FROM_INR.getOrDefault(currencyCode, BigDecimal.ONE);
        BigDecimal converted = inrAmount.multiply(rate).setScale(2, RoundingMode.HALF_UP);
        return currencyCode + " " + converted.toPlainString();
    }
}
