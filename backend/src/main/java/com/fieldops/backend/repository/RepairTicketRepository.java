package com.fieldops.backend.repository;

import com.fieldops.backend.model.RepairTicket;
import com.fieldops.backend.model.enums.TicketStatus;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface RepairTicketRepository extends JpaRepository<RepairTicket, Long> {
    List<RepairTicket> findByRequesterIdOrderByCreatedAtDesc(Long requesterId);
    List<RepairTicket> findByTechnicianIdOrderByUpdatedAtDesc(Long technicianId);
    List<RepairTicket> findByStatusOrderByCreatedAtDesc(TicketStatus status);
    List<RepairTicket> findByStatusInAndTechnicianIsNullOrderByCreatedAtDesc(Collection<TicketStatus> statuses);
}
