package com.fieldops.backend.model;

import com.fieldops.backend.model.enums.Role;
import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/**
 * Core user account entity shared by customers, technicians, and admins.
 */
@Entity
@Table(name = "users")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;

    @Column(nullable = false, unique = true, length = 180)
    private String email;

    @Column(name = "password_hash", nullable = false, length = 255)
    private String passwordHash;

    // EnumType.STRING persists "CUSTOMER"/"TECHNICIAN" instead of fragile integer indexes
    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private Role role;

    @Column(length = 40)
    private String phone;

    @Column(name = "email_verified", nullable = false)
    @Builder.Default
    private boolean emailVerified = false;

    @Column(name = "email_alerts_enabled", nullable = false)
    @Builder.Default
    private boolean emailAlertsEnabled = true;

    @Column(name = "sms_alerts_enabled", nullable = false)
    @Builder.Default
    private boolean smsAlertsEnabled = true;

    @Column(name = "reset_token", length = 120)
    private String resetToken;

    @Column(name = "reset_token_expires_at")
    private Instant resetTokenExpiresAt;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @PrePersist
    void onCreate() {
        if (this.createdAt == null) {
            this.createdAt = Instant.now();
        }
    }
}
