package com.fieldops.backend.repository;

import com.fieldops.backend.model.RepairTicket;
import com.fieldops.backend.model.User;
import com.fieldops.backend.model.enums.Role;
import com.fieldops.backend.model.enums.TicketStatus;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.orm.jpa.DataJpaTest;

import static org.junit.jupiter.api.Assertions.*;

@DataJpaTest(properties = {
        "spring.datasource.url=jdbc:h2:mem:fieldops_jpa_test;DB_CLOSE_DELAY=-1",
        "spring.jpa.hibernate.ddl-auto=create-drop"
})
class RepairTicketRepositoryTest {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private RepairTicketRepository repairTicketRepository;

    @Test
    void persistsTicketAndInitializesOptimisticLockVersion() {
        User customer = userRepository.save(User.builder()
                .fullName("Rohan Mehta")
                .email("rohan@example.com")
                .passwordHash("bcrypt-hash")
                .role(Role.CUSTOMER)
                .build());

        RepairTicket saved = repairTicketRepository.saveAndFlush(RepairTicket.builder()
                .requester(customer)
                .applianceType("Split AC")
                .brand("Daikin")
                .symptomDescription("Blinking E4 code and water leak")
                .issueLat(28.6139)
                .issueLng(77.2090)
                .status(TicketStatus.OPEN)
                .build());

        assertNotNull(saved.getId());
        assertEquals(0L, saved.getVersion());
        assertNotNull(saved.getCreatedAt());
    }
}
