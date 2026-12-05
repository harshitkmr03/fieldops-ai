package com.fieldops.backend.model;

import com.fieldops.backend.model.enums.TicketStatus;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/**
 * Represents a customer's repair request and its full dispatch lifecycle.
 * Uses @Version optimistic locking so two technicians cannot claim the same ticket
 * simultaneously (a classic Uber-style race condition).
 */
@Entity
@Table(name = "repair_tickets")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class RepairTicket {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "requester_id", nullable = false)
    private User requester;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "technician_id")
    private Technician technician;

    @Column(name = "appliance_type", nullable = false, length = 80)
    private String applianceType;

    @Column(length = 80)
    private String brand;

    @Column(name = "symptom_description", nullable = false, columnDefinition = "TEXT")
    private String symptomDescription;

    @Column(name = "photo_url", length = 500)
    private String photoUrl;

    @Column(name = "issue_lat", nullable = false)
    private Double issueLat;

    @Column(name = "issue_lng", nullable = false)
    private Double issueLng;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    @Builder.Default
    private TicketStatus status = TicketStatus.OPEN;

    // Optimistic lock: Hibernate increments version on UPDATE and throws
    // OptimisticLockingFailureException if another transaction modified this row first.
    @Version
    @Column(nullable = false)
    private Long version;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;

    @PrePersist
    void onCreate() {
        Instant now = Instant.now();
        this.createdAt = now;
        this.updatedAt = now;
    }

    @PreUpdate
    void onUpdate() {
        this.updatedAt = Instant.now();
    }
}
