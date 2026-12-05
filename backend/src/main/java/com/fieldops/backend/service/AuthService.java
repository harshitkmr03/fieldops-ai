package com.fieldops.backend.service;

import com.fieldops.backend.dto.AuthDtos.*;
import com.fieldops.backend.model.Technician;
import com.fieldops.backend.model.User;
import com.fieldops.backend.model.enums.Role;
import com.fieldops.backend.repository.TechnicianRepository;
import com.fieldops.backend.repository.UserRepository;
import com.fieldops.backend.security.JwtTokenProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Handles user registration, BCrypt credential verification, and 1-click demo login.
 */
@Service
public class AuthService {

    private final UserRepository userRepository;
    private final TechnicianRepository technicianRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtTokenProvider jwtTokenProvider;
    private final boolean demoSeedEnabled;

    public AuthService(
            UserRepository userRepository,
            TechnicianRepository technicianRepository,
            PasswordEncoder passwordEncoder,
            JwtTokenProvider jwtTokenProvider,
            @Value("${app.demo-seed.enabled:true}") boolean demoSeedEnabled) {
        this.userRepository = userRepository;
        this.technicianRepository = technicianRepository;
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
        User user = userRepository.findByEmailIgnoreCase(request.email().trim())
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
