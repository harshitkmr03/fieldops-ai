package com.fieldops.backend.model.enums;

/**
 * Defines authorization roles across the FieldOps AI platform.
 * Stored as readable strings in PostgreSQL (EnumType.STRING) so adding new roles
 * later never shifts numeric ordinal values.
 */
public enum Role {
    CUSTOMER,
    TECHNICIAN,
    ADMIN
}
