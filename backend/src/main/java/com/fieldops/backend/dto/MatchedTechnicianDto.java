package com.fieldops.backend.dto;

import java.math.BigDecimal;

/**
 * Immutable record representing a technician ranked by Haversine distance.
 */
public record MatchedTechnicianDto(
        Long technicianId,
        String fullName,
        String specialty,
        Double currentLat,
        Double currentLng,
        BigDecimal rating,
        Integer ratingCount,
        Integer completedJobs,
        BigDecimal visitingFee,
        boolean verified,
        double distanceKm,
        int estimatedArrivalMinutes
) {}
