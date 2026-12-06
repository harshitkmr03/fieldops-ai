package com.fieldops.backend.service;

import com.fieldops.backend.dto.AuthDtos.*;
import com.fieldops.backend.model.RepairTicket;
import com.fieldops.backend.model.Technician;
import com.fieldops.backend.model.User;
import com.fieldops.backend.model.enums.Role;
import com.fieldops.backend.model.enums.TicketStatus;
import com.fieldops.backend.repository.RepairTicketRepository;
import com.fieldops.backend.repository.TechnicianRepository;
import com.fieldops.backend.repository.UserRepository;
import com.fieldops.backend.security.JwtTokenProvider;
import com.fieldops.backend.security.UserPrincipal;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.security.SecureRandom;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * Handles user registration, BCrypt credential verification, password recovery,
 * profile preferences, account verification/closure, and 1-click demo login.
 */
@Service
public class AuthService {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Set<String> PROTECTED_DEMO_EMAILS = Set.of(
            "customer@fieldops.ai",
            "tech.hvac@fieldops.ai",
            "tech.appliance@fieldops.ai"
    );

    private final UserRepository userRepository;
    private final TechnicianRepository technicianRepository;
    private final RepairTicketRepository repairTicketRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final boolean demoSeedEnabled;

    public AuthService(
            UserRepository userRepository,
            TechnicianRepository technicianRepository,
            RepairTicketRepository repairTicketRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            @Value("${app.demo-seed.enabled:true}") boolean demoSeedEnabled) {
        this.userRepository = userRepository;
        this.technicianRepository = technicianRepository;
        this.repairTicketRepository = repairTicketRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtTokenProvider = jwtTokenProvider;
        this.demoSeedEnabled = demoSeedEnabled;
    }

    @Transactional
    public AuthResponse register(RegisterRequest request) {
        if (userRepository.existsByEmailIgnoreCase(request.email())) {
            throw new IllegalArgumentException("Email is already registered: " + request.email());
        }
        // Prevent public self-registration as ADMIN
        Role targetRole = request.role() == Role.ADMIN ? Role.CUSTOMER : request.role();

        User user = userRepository.save(User.builder()
                .fullName(request.fullName().trim())
                .email(request.email().trim().toLowerCase())
                .passwordHash(passwordEncoder.encode(request.password()))
                .role(targetRole)
                .build());

        Long technicianId = null;
        if (targetRole == Role.TECHNICIAN) {
            String specialty = (request.specialty() == null || request.specialty().isBlank())
                    ? "APPLIANCE"
                    : request.specialty().trim().toUpperCase();
            double lat = request.currentLat() != null ? request.currentLat() : 28.6139;
            double lng = request.currentLng() != null ? request.currentLng() : 77.2090;

            Technician tech = technicianRepository.save(Technician.builder()
                    .user(user)
                    .specialty(specialty)
                    .currentLat(lat)
                    .currentLng(lng)
                    .available(true)
                    .build());
            technicianId = tech.getId();
        }

        return buildAuthResponse(user, technicianId);
    }

    @Transactional(readOnly = true)
    public AuthResponse login(LoginRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        if (normalizedEmail.startsWith("deleted-") && normalizedEmail.endsWith("@deleted.fieldops.ai")) {
            throw new IllegalArgumentException("Invalid email or password");
        }
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
                .orElseThrow(() -> new IllegalArgumentException("Invalid email or password"));

        if (user.getRole() == Role.ADMIN
                || !passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new IllegalArgumentException("Invalid email or password");
        }

        Long techId = technicianRepository.findByUserId(user.getId())
                .map(Technician::getId)
                .orElse(null);

        return buildAuthResponse(user, techId);
    }

    @Transactional(readOnly = true)
    public AuthResponse demoLogin(Role role) {
        if (!demoSeedEnabled) {
            throw new IllegalStateException("Demo login is disabled in this environment");
        }
        if (role == Role.ADMIN) {
            throw new IllegalArgumentException("Only User and Technician demo accounts are available");
        }
        String demoEmail = switch (role) {
            case CUSTOMER -> "customer@fieldops.ai";
            case TECHNICIAN -> "tech.hvac@fieldops.ai";
            case ADMIN -> throw new IllegalArgumentException("Only User and Technician demo accounts are available");
        };

        User user = userRepository.findByEmailIgnoreCase(demoEmail)
                .orElseThrow(() -> new IllegalStateException("Demo account not seeded for role: " + role));

        Long techId = technicianRepository.findByUserId(user.getId())
                .map(Technician::getId)
                .orElse(null);

        return buildAuthResponse(user, techId);
    }

    @Transactional
    public Map<String, Object> resetDemoState() {
        if (!demoSeedEnabled) {
            throw new IllegalStateException("Demo reset is disabled in this environment");
        }

        resetDemoTechnician("tech.hvac@fieldops.ai", 28.6280, 77.2190);
        resetDemoTechnician("tech.appliance@fieldops.ai", 28.6050, 77.2270);

        List<RepairTicket> openQueue = repairTicketRepository
                .findByStatusInAndTechnicianIsNullOrderByCreatedAtDesc(
                        List.of(TicketStatus.OPEN, TicketStatus.AI_DIAGNOSED));

        if (openQueue.isEmpty()) {
            User customer = userRepository.findByEmailIgnoreCase("customer@fieldops.ai")
                    .orElseThrow(() -> new IllegalStateException("Demo customer account not seeded"));
            RepairTicket demoTicket = repairTicketRepository.save(RepairTicket.builder()
                    .requester(customer)
                    .applianceType("Split AC")
                    .brand("Daikin")
                    .symptomDescription("Indoor unit flashing E4 error code and dripping water.")
                    .issueLat(28.6139)
                    .issueLng(77.2090)
                    .status(TicketStatus.OPEN)
                    .build());
            openQueue = List.of(demoTicket);
        }

        return Map.of(
                "status", "reset",
                "openQueueCount", openQueue.size()
        );
    }

    private void resetDemoTechnician(String email, double lat, double lng) {
        userRepository.findByEmailIgnoreCase(email).ifPresent(user ->
                technicianRepository.findByUserId(user.getId()).ifPresent(tech -> {
                    tech.setAvailable(true);
                    tech.setCurrentLat(lat);
                    tech.setCurrentLng(lng);
                    technicianRepository.save(tech);
                })
        );
    }

    @Transactional(readOnly = true)
    public ProfileResponse getProfile(UserPrincipal principal) {
        User user = userRepository.findById(principal.id())
                .orElseThrow(() -> new EntityNotFoundException("User not found"));
        Technician tech = technicianRepository.findByUserId(user.getId()).orElse(null);
        return toProfileResponse(user, tech);
    }

    @Transactional
    public ProfileResponse updateProfile(UserPrincipal principal, UpdateProfileRequest request) {
        User user = userRepository.findById(principal.id())
                .orElseThrow(() -> new EntityNotFoundException("User not found"));
        user.setFullName(request.fullName().trim());
        user.setPhone(request.phone() != null && !request.phone().isBlank() ? request.phone().trim() : null);
        if (request.emailAlertsEnabled() != null) {
            user.setEmailAlertsEnabled(request.emailAlertsEnabled());
        }
        if (request.smsAlertsEnabled() != null) {
            user.setSmsAlertsEnabled(request.smsAlertsEnabled());
        }
        userRepository.save(user);

        Technician tech = technicianRepository.findByUserId(user.getId()).orElse(null);
        if (tech != null) {
            if (request.specialty() != null && !request.specialty().isBlank()) {
                tech.setSpecialty(request.specialty().trim().toUpperCase());
            }
            if (request.available() != null) {
                tech.setAvailable(request.available());
            }
            if (request.currentLat() != null && request.currentLng() != null) {
                tech.setCurrentLat(request.currentLat());
                tech.setCurrentLng(request.currentLng());
            }
            tech = technicianRepository.save(tech);
        }
        return toProfileResponse(user, tech);
    }

    @Transactional
    public Map<String, Object> requestPasswordReset(ForgotPasswordRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail).orElse(null);
        if (user == null || user.getRole() == Role.ADMIN
                || (user.getEmail().startsWith("deleted-") && user.getEmail().endsWith("@deleted.fieldops.ai"))) {
            return Map.of(
                    "status", "SENT",
                    "message", "If an account exists for that email, a 6-digit recovery code has been issued."
            );
        }

        String code = String.format("%06d", RANDOM.nextInt(1_000_000));
        user.setResetToken(code);
        user.setResetTokenExpiresAt(Instant.now().plus(30, ChronoUnit.MINUTES));
        userRepository.save(user);

        return Map.of(
                "status", "SENT",
                "message", "Recovery code generated for " + normalizedEmail + " (valid for 30 minutes).",
                "demoResetCode", code
        );
    }

    @Transactional
    public AuthResponse resetPassword(ResetPasswordRequest request) {
        String normalizedEmail = request.email().trim().toLowerCase();
        User user = userRepository.findByEmailIgnoreCase(normalizedEmail)
                .orElseThrow(() -> new IllegalArgumentException("Invalid email or recovery code"));
        if (user.getRole() == Role.ADMIN
                || user.getResetToken() == null
                || user.getResetTokenExpiresAt() == null
                || user.getResetTokenExpiresAt().isBefore(Instant.now())
                || !user.getResetToken().equals(request.token().trim())) {
            throw new IllegalArgumentException("Recovery code is invalid or expired");
        }

        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        user.setResetToken(null);
        user.setResetTokenExpiresAt(null);
        user.setEmailVerified(true);
        userRepository.save(user);

        Long techId = technicianRepository.findByUserId(user.getId())
                .map(Technician::getId)
                .orElse(null);
        return buildAuthResponse(user, techId);
    }

    @Transactional
    public Map<String, Object> changePassword(UserPrincipal principal, ChangePasswordRequest request) {
        User user = userRepository.findById(principal.id())
                .orElseThrow(() -> new EntityNotFoundException("User not found"));
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new IllegalArgumentException("Current password is incorrect");
        }
        user.setPasswordHash(passwordEncoder.encode(request.newPassword()));
        userRepository.save(user);
        return Map.of("status", "UPDATED", "message", "Password updated successfully.");
    }

    @Transactional
    public ProfileResponse verifyEmail(UserPrincipal principal) {
        User user = userRepository.findById(principal.id())
                .orElseThrow(() -> new EntityNotFoundException("User not found"));
        user.setEmailVerified(true);
        userRepository.save(user);
        Technician tech = technicianRepository.findByUserId(user.getId()).orElse(null);
        return toProfileResponse(user, tech);
    }

    @Transactional
    public Map<String, Object> deactivateAccount(UserPrincipal principal) {
        User user = userRepository.findById(principal.id())
                .orElseThrow(() -> new EntityNotFoundException("User not found"));
        if (PROTECTED_DEMO_EMAILS.contains(user.getEmail().toLowerCase())) {
            throw new IllegalStateException("Seeded demo accounts cannot be deleted. Create a standard account to test deletion.");
        }

        technicianRepository.findByUserId(user.getId()).ifPresent(tech -> {
            tech.setAvailable(false);
            technicianRepository.save(tech);
        });

        user.setFullName("Deleted User");
        user.setEmail("deleted-" + user.getId() + "@deleted.fieldops.ai");
        user.setPhone(null);
        user.setPasswordHash(passwordEncoder.encode(UUID.randomUUID().toString()));
        user.setEmailAlertsEnabled(false);
        user.setSmsAlertsEnabled(false);
        user.setResetToken(null);
        user.setResetTokenExpiresAt(null);
        userRepository.save(user);

        return Map.of("status", "DELETED", "message", "Your account has been permanently closed.");
    }

    private ProfileResponse toProfileResponse(User user, Technician tech) {
        return new ProfileResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getPhone(),
                user.isEmailVerified(),
                user.isEmailAlertsEnabled(),
                user.isSmsAlertsEnabled(),
                user.getRole(),
                tech != null ? tech.getId() : null,
                tech != null ? tech.getSpecialty() : null,
                tech != null ? tech.isAvailable() : null,
                tech != null ? tech.getCurrentLat() : null,
                tech != null ? tech.getCurrentLng() : null,
                tech != null ? tech.getRating() : null,
                tech != null ? tech.getCompletedJobs() : null
        );
    }

    private AuthResponse buildAuthResponse(User user, Long technicianId) {
        String token = jwtTokenProvider.generateToken(user);
        return new AuthResponse(
                token,
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getRole(),
                technicianId
        );
    }
}
