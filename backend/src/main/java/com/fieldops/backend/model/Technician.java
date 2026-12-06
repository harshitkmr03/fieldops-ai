package com.fieldops.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;

/**
 * Field technician profile linked 1-to-1 with a User account.
 * Stores live coordinates (currentLat, currentLng) used by Haversine dispatch matching
 * and SSE real-time map tracking.
 */
@Entity
@Table(name = "technicians")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Technician {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    // LAZY avoids loading User rows unnecessarily during high-frequency GPS scans
    @OneToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id", nullable = false, unique = true)
    private User user;

    @Column(nullable = false, length = 60)
    private String specialty; // e.g., HVAC, APPLIANCE, ELECTRICAL, PLUMBING

    @Column(name = "current_lat", nullable = false)
    private Double currentLat;

    @Column(name = "current_lng", nullable = false)
    private Double currentLng;

    @Column(nullable = false)
    @Builder.Default
    private boolean available = true;

    // BigDecimal avoids binary floating-point rounding bugs in ratings/money
    @Column(nullable = false, precision = 3, scale = 2)
    @Builder.Default
    private BigDecimal rating = new BigDecimal("5.00");

    @Column(name = "completed_jobs", nullable = false)
    @Builder.Default
    private Integer completedJobs = 0;

    @Column(name = "visiting_fee", nullable = false, precision = 10, scale = 2)
    @Builder.Default
    private BigDecimal visitingFee = new BigDecimal("299.00");

    @Column(name = "rating_count", nullable = false)
    @Builder.Default
    private Integer ratingCount = 12;

    // Optimistic locking prevents conflicting concurrent updates to availability
    @Version
    @Column(nullable = false)
    private Long version;
}
