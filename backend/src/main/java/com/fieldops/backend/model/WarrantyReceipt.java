package com.fieldops.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

/**
 * Automated warranty & service receipt created when a repair ticket transitions to COMPLETED.
 */
@Entity
@Table(name = "warranty_receipts")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class WarrantyReceipt {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "ticket_id", nullable = false, unique = true)
    private RepairTicket ticket;

    @Column(name = "receipt_number", nullable = false, unique = true, length = 50)
    private String receiptNumber;

    @Column(name = "warranty_days", nullable = false)
    @Builder.Default
    private Integer warrantyDays = 90;

    @Column(name = "valid_until", nullable = false)
    private LocalDate validUntil;

    @Column(name = "total_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal totalAmount;

    @Column(name = "visiting_fee_amount", precision = 10, scale = 2)
    private BigDecimal visitingFeeAmount;

    @Column(name = "parts_amount", precision = 10, scale = 2)
    private BigDecimal partsAmount;

    @Column(name = "labor_amount", precision = 10, scale = 2)
    private BigDecimal laborAmount;

    @Column(name = "work_summary", nullable = false, columnDefinition = "TEXT")
    private String workSummary;

    @Column(name = "after_photo_base64", columnDefinition = "TEXT")
    private String afterPhotoBase64;

    @Column(name = "issued_at", nullable = false, updatable = false)
    private Instant issuedAt;

    @PrePersist
    void onCreate() {
        if (this.issuedAt == null) {
            this.issuedAt = Instant.now();
        }
    }
}
