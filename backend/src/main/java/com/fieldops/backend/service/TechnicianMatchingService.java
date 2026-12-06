package com.fieldops.backend.service;

import com.fieldops.backend.dto.MatchedTechnicianDto;
import com.fieldops.backend.model.Technician;
import com.fieldops.backend.repository.TechnicianRepository;
import com.fieldops.backend.util.GeoDistanceUtil;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Comparator;
import java.util.List;

/**
 * Matches an incident's coordinates with the closest available certified technicians.
 */
@Service
public class TechnicianMatchingService {

    private static final int BASE_DISPATCH_PREP_MINUTES = 10;
    private static final int MINUTES_PER_KM = 3;

    private final TechnicianRepository technicianRepository;

    public TechnicianMatchingService(TechnicianRepository technicianRepository) {
        this.technicianRepository = technicianRepository;
    }

    /**
     * Finds available technicians within {@code maxRadiusKm}, optionally filtered by specialty,
     * sorted by shortest Haversine distance (and highest rating on distance ties).
     */
    @Transactional(readOnly = true)
    public List<MatchedTechnicianDto> findNearestTechnicians(
            double issueLat,
            double issueLng,
            double maxRadiusKm,
            String specialty) {
        if (maxRadiusKm <= 0) {
            throw new IllegalArgumentException("maxRadiusKm must be positive");
        }

        List<Technician> candidates = (specialty != null && !specialty.isBlank())
                ? technicianRepository.findByAvailableTrueAndSpecialtyIgnoreCase(specialty.trim())
                : technicianRepository.findByAvailableTrue();

        return candidates.stream()
                .map(tech -> toMatchedDto(tech, issueLat, issueLng))
                .filter(dto -> dto.distanceKm() <= maxRadiusKm)
                .sorted(Comparator
                        .comparingDouble(MatchedTechnicianDto::distanceKm)
                        .thenComparing(MatchedTechnicianDto::rating, Comparator.reverseOrder()))
                .toList();
    }

    private MatchedTechnicianDto toMatchedDto(Technician tech, double issueLat, double issueLng) {
        double rawKm = GeoDistanceUtil.haversineKm(
                issueLat, issueLng,
                tech.getCurrentLat(), tech.getCurrentLng()
        );
        double roundedKm = Math.round(rawKm * 100.0) / 100.0;
        int etaMinutes = BASE_DISPATCH_PREP_MINUTES + (int) Math.round(rawKm * MINUTES_PER_KM);

        return new MatchedTechnicianDto(
                tech.getId(),
                tech.getUser().getFullName(),
                tech.getSpecialty(),
                tech.getCurrentLat(),
                tech.getCurrentLng(),
                tech.getRating(),
                tech.getRatingCount() != null ? tech.getRatingCount() : 12,
                tech.getCompletedJobs(),
                tech.getVisitingFee() != null ? tech.getVisitingFee() : new java.math.BigDecimal("299.00"),
                true,
                roundedKm,
                etaMinutes
        );
    }
}
