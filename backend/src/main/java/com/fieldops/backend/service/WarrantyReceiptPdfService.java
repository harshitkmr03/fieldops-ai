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
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Base64;

/**
 * Generates downloadable PDF Warranty & Service Receipts using pure-Java OpenPDF.
 * No headless Chromium or external PDF microservice needed on Render's 512MB free tier.
 */
@Service
public class WarrantyReceiptPdfService {

    private static final DateTimeFormatter DATE_TIME_FMT =
            DateTimeFormatter.ofPattern("yyyy-MM-dd HH:mm 'UTC'").withZone(ZoneOffset.UTC);

    public byte[] renderReceiptPdf(RepairTicket ticket, WarrantyReceipt receipt) {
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
            addRow(table, "Total Paid", "INR " + receipt.getTotalAmount().toPlainString(), labelFont, bodyFont);
            addRow(table, "Warranty Period", receipt.getWarrantyDays() + " days", labelFont, bodyFont);
            addRow(table, "Valid Until", receipt.getValidUntil().toString(), labelFont, bodyFont);
            addRow(table, "Issued At", DATE_TIME_FMT.format(receipt.getIssuedAt()), labelFont, bodyFont);

            doc.add(table);

            if (receipt.getAfterPhotoBase64() != null) {
                Paragraph photoHeading = new Paragraph("After-Repair Photo", titleFont);
                photoHeading.setSpacingBefore(16f);
                photoHeading.setSpacingAfter(8f);
                doc.add(photoHeading);

                Image afterPhoto = Image.getInstance(Base64.getDecoder().decode(receipt.getAfterPhotoBase64()));
                afterPhoto.scaleToFit(460, 300);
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
}
