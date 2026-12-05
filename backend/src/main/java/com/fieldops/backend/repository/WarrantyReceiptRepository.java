package com.fieldops.backend.repository;

import com.fieldops.backend.model.WarrantyReceipt;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface WarrantyReceiptRepository extends JpaRepository<WarrantyReceipt, Long> {
    Optional<WarrantyReceipt> findByTicketId(Long ticketId);
    Optional<WarrantyReceipt> findByReceiptNumber(String receiptNumber);
}
