package com.fieldops.backend.model.enums;

/**
 * Finite state machine for a repair ticket from intake through warranty closure.
 */
public enum TicketStatus {
    OPEN,            // Ticket submitted, awaiting AI triage
    AI_DIAGNOSED,    // FastAPI + Gemini returned structured fault diagnosis (and optional DIY steps)
    RESOLVED_BY_DIY, // Customer fixed minor issue using AI DIY guide (no technician visit needed)
    ASSIGNED,        // Claimed by a matched technician
    EN_ROUTE,        // Technician streaming live GPS updates toward customer
    IN_PROGRESS,     // On-site repair underway
    COMPLETED,       // Repair finished & warranty receipt issued
    CANCELLED        // Cancelled before completion
}
