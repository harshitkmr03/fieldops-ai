package com.fieldops.backend.config;

import com.fieldops.backend.model.RepairTicket;
import com.fieldops.backend.model.Technician;
import com.fieldops.backend.model.User;
import com.fieldops.backend.model.enums.Role;
import com.fieldops.backend.model.enums.TicketStatus;
import com.fieldops.backend.repository.RepairTicketRepository;
import com.fieldops.backend.repository.TechnicianRepository;
import com.fieldops.backend.repository.UserRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;

/**
 * Idempotently seeds realistic demo accounts, nearby technicians, and an open ticket
 * so interviewers can explore FieldOps AI immediately with 1-Click Demo Login.
 */
@Component
public class DemoDataSeeder implements CommandLineRunner {

    private final UserRepository userRepository;
    private final TechnicianRepository technicianRepository;
    private final RepairTicketRepository ticketRepository;
    private final PasswordEncoder passwordEncoder;
    private final boolean enabled;
    private final String demoPassword;

    public DemoDataSeeder(
            UserRepository userRepository,
            TechnicianRepository technicianRepository,
            RepairTicketRepository ticketRepository,
            PasswordEncoder passwordEncoder,
            @Value("${app.demo-seed.enabled:true}") boolean enabled,
            @Value("${app.demo-seed.password:password}") String demoPassword) {
        this.userRepository = userRepository;
        this.technicianRepository = technicianRepository;
        this.ticketRepository = ticketRepository;
        this.passwordEncoder = passwordEncoder;
        this.enabled = enabled;
        this.demoPassword = demoPassword;
    }

    @Override
    @Transactional
    public void run(String... args) {
        if (!enabled || userRepository.count() > 0) {
            return;
        }

        String hash = passwordEncoder.encode(demoPassword);

        User customer = userRepository.save(User.builder()
                .fullName("Ananya Gupta")
                .email("customer@fieldops.ai")
                .passwordHash(hash)
                .role(Role.CUSTOMER)
                .emailVerified(true)
                .build());

        User hvacUser = userRepository.save(User.builder()
                .fullName("Vikram Singh")
                .email("tech.hvac@fieldops.ai")
                .passwordHash(hash)
                .role(Role.TECHNICIAN)
                .emailVerified(true)
                .build());

        User applianceUser = userRepository.save(User.builder()
                .fullName("Neha Kapoor")
                .email("tech.appliance@fieldops.ai")
                .passwordHash(hash)
                .role(Role.TECHNICIAN)
                .emailVerified(true)
                .build());

        technicianRepository.save(Technician.builder()
                .user(hvacUser)
                .specialty("HVAC")
                .currentLat(28.6280)
                .currentLng(77.2190)
                .available(true)
                .rating(new BigDecimal("4.92"))
                .ratingCount(42)
                .completedJobs(42)
                .visitingFee(new BigDecimal("299.00"))
                .build());

        technicianRepository.save(Technician.builder()
                .user(applianceUser)
                .specialty("APPLIANCE")
                .currentLat(28.6050)
                .currentLng(77.2270)
                .available(true)
                .rating(new BigDecimal("4.85"))
                .ratingCount(29)
                .completedJobs(29)
                .visitingFee(new BigDecimal("249.00"))
                .build());

        ticketRepository.save(RepairTicket.builder()
                .requester(customer)
                .applianceType("Split AC")
                .brand("Daikin")
                .symptomDescription("Indoor unit flashing E4 error code and dripping water.")
                .serviceAddress("B-14, Connaught Place, New Delhi")
                .preferredSlot("ASAP (within 1 hr)")
                .issueLat(28.6139)
                .issueLng(77.2090)
                .status(TicketStatus.OPEN)
                .build());
    }
}
