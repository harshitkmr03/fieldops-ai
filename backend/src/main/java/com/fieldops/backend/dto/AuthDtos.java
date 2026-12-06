package com.fieldops.backend.dto;

import com.fieldops.backend.model.enums.Role;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/**
 * Request and response records for authentication endpoints.
 */
public final class AuthDtos {

    private AuthDtos() {}

    public record RegisterRequest(
            @NotBlank @Size(max = 120) String fullName,
            @NotBlank @Email @Size(max = 180) String email,
            @NotBlank @Size(min = 6, max = 100) String password,
            @NotNull Role role,
            // Optional fields when registering as a TECHNICIAN
            String specialty,
            Double currentLat,
            Double currentLng
    ) {}

    public record LoginRequest(
            @NotBlank @Email String email,
            @NotBlank String password
    ) {}

    public record DemoLoginRequest(
            @NotNull Role role
    ) {}

    public record AuthResponse(
            String token,
            Long userId,
            String fullName,
            String email,
            Role role,
            Long technicianId
    ) {}

    public record UpdateProfileRequest(
            @NotBlank @Size(max = 120) String fullName,
            @Size(max = 40) String phone,
            Boolean emailAlertsEnabled,
            Boolean smsAlertsEnabled,
            @Size(max = 60) String specialty,
            Boolean available,
            Double currentLat,
            Double currentLng
    ) {}

    public record ProfileResponse(
            Long userId,
            String fullName,
            String email,
            String phone,
            boolean emailVerified,
            boolean emailAlertsEnabled,
            boolean smsAlertsEnabled,
            Role role,
            Long technicianId,
            String specialty,
            Boolean available,
            Double currentLat,
            Double currentLng,
            java.math.BigDecimal rating,
            Integer completedJobs
    ) {}

    public record ForgotPasswordRequest(
            @NotBlank @Email @Size(max = 180) String email
    ) {}

    public record ResetPasswordRequest(
            @NotBlank @Email @Size(max = 180) String email,
            @NotBlank @Size(max = 120) String token,
            @NotBlank @Size(min = 6, max = 100) String newPassword
    ) {}

    public record ChangePasswordRequest(
            @NotBlank String currentPassword,
            @NotBlank @Size(min = 6, max = 100) String newPassword
    ) {}
}
