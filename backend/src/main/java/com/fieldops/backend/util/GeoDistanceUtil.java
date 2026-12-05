package com.fieldops.backend.util;

/**
 * Pure-Java spherical distance calculator using the Haversine formula.
 *
 * Why Haversine in Java instead of PostGIS?
 *   Works identically on Supabase PostgreSQL in production and H2 in-memory
 *   databases during fast JUnit tests with zero extension lock-in.
 */
public final class GeoDistanceUtil {

    private static final double EARTH_RADIUS_KM = 6371.0;

    private GeoDistanceUtil() {}

    /**
     * Computes great-circle distance in kilometers between two (lat, lng) coordinates.
     * Uses atan2 instead of acos because atan2 remains numerically stable for tiny distances.
     */
    public static double haversineKm(double lat1, double lng1, double lat2, double lng2) {
        validateCoordinates(lat1, lng1);
        validateCoordinates(lat2, lng2);

        double dLat = Math.toRadians(lat2 - lat1);
        double dLng = Math.toRadians(lng2 - lng1);

        double radLat1 = Math.toRadians(lat1);
        double radLat2 = Math.toRadians(lat2);

        double sinHalfLat = Math.sin(dLat / 2.0);
        double sinHalfLng = Math.sin(dLng / 2.0);

        double a = (sinHalfLat * sinHalfLat)
                + Math.cos(radLat1) * Math.cos(radLat2) * (sinHalfLng * sinHalfLng);

        // Clamp `a` to <= 1.0 to guard against floating-point overshoot on antipodal points
        double c = 2.0 * Math.atan2(Math.sqrt(Math.min(1.0, a)), Math.sqrt(Math.max(0.0, 1.0 - a)));
        return EARTH_RADIUS_KM * c;
    }

    private static void validateCoordinates(double lat, double lng) {
        if (Double.isNaN(lat) || Double.isNaN(lng) || lat < -90.0 || lat > 90.0 || lng < -180.0 || lng > 180.0) {
            throw new IllegalArgumentException(
                    "Invalid coordinates: lat=" + lat + ", lng=" + lng);
        }
    }
}
