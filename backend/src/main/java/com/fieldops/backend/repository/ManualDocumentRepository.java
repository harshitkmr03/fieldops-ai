package com.fieldops.backend.repository;

import com.fieldops.backend.model.ManualDocument;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface ManualDocumentRepository extends JpaRepository<ManualDocument, Long> {
    List<ManualDocument> findByApplianceTypeIgnoreCase(String applianceType);
}
