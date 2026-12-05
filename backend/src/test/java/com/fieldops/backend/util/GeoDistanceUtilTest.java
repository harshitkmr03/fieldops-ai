package com.fieldops.backend.util;

import org.junit.jupiter.api.Test;

import static org.junit.jupiter.api.Assertions.*;

class GeoDistanceUtilTest {

    @Test
    void sameCoordinatesReturnZeroDistance() {
        double distance = GeoDistanceUtil.haversineKm(28.6139, 77.2090, 28.6139, 77.2090);
        assertEquals(0.0, distance, 0.0001);
    }

    @Test
    void calculatesKnownDistanceBetweenConnaughtPlaceAndNoida() {
        // Connaught Place (28.6315, 77.2167) -> Noida Sector 18 (28.5708, 77.3261) ~ 12.6 km
        double distance = GeoDistanceUtil.haversineKm(28.6315, 77.2167, 28.5708, 77.3261);
        assertTrue(distance > 11.5 && distance < 14.0, "Expected ~12.6 km, got " + distance);
    }

    @Test
    void invalidLatitudeThrowsIllegalArgumentException() {
        assertThrows(IllegalArgumentException.class,
                () -> GeoDistanceUtil.haversineKm(95.0, 77.0, 28.6, 77.2));
    }
}
