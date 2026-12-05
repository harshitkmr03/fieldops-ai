package com.fieldops.backend.repository;

import com.fieldops.backend.model.AiDiagnosis;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface AiDiagnosisRepository extends JpaRepository<AiDiagnosis, Long> {
    Optional<AiDiagnosis> findByTicketId(Long ticketId);
}
