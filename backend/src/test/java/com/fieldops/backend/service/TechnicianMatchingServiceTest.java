package com.fieldops.backend.service;

import com.fieldops.backend.dto.MatchedTechnicianDto;
import com.fieldops.backend.model.Technician;
import com.fieldops.backend.model.User;
import com.fieldops.backend.model.enums.Role;
import com.fieldops.backend.repository.TechnicianRepository;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.InjectMocks;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class TechnicianMatchingServiceTest {

    @Mock
    private TechnicianRepository technicianRepository;

    @InjectMocks
    private TechnicianMatchingService matchingService;

    @Test
    void filtersByRadiusAndSortsNearestFirst() {
        double issueLat = 28.6139;
        double issueLng = 77.2090;

        Technician nearTech = buildTechnician(1L, "Aarav Sharma", "HVAC", 28.6200, 77.2150, "4.80");
        Technician closerHigherRated = buildTechnician(2L, "Priya Verma", "HVAC", 28.6145, 77.2100, "4.95");
        Technician tooFarTech = buildTechnician(3L, "Far Tech", "HVAC", 28.4595, 77.0266, "5.00"); // ~25 km away

        when(technicianRepository.findByAvailableTrueAndSpecialtyIgnoreCase("HVAC"))
                .thenReturn(List.of(nearTech, tooFarTech, closerHigherRated));

        List<MatchedTechnicianDto> results = matchingService.findNearestTechnicians(
                issueLat, issueLng, 10.0, "HVAC");

        assertEquals(2, results.size());
        assertEquals("Priya Verma", results.get(0).fullName());
        assertEquals("Aarav Sharma", results.get(1).fullName());
        assertTrue(results.get(0).distanceKm() < results.get(1).distanceKm());
    }

    @Test
    void rejectsNonPositiveRadius() {
        assertThrows(IllegalArgumentException.class,
                () -> matchingService.findNearestTechnicians(28.6, 77.2, 0.0, "HVAC"));
    }

    private Technician buildTechnician(Long id, String name, String specialty,
                                       double lat, double lng, String rating) {
        User user = User.builder()
                .id(id)
                .fullName(name)
                .email(name.toLowerCase().replace(" ", ".") + "@fieldops.ai")
                .passwordHash("hashed")
                .role(Role.TECHNICIAN)
                .build();

        return Technician.builder()
                .id(id)
                .user(user)
                .specialty(specialty)
                .currentLat(lat)
                .currentLng(lng)
                .available(true)
                .rating(new BigDecimal(rating))
                .completedJobs(15)
                .build();
    }
}
