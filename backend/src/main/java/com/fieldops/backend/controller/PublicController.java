package com.fieldops.backend.controller;

import com.fieldops.backend.model.ContactInquiry;
import com.fieldops.backend.repository.ContactInquiryRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/api/public")
public class PublicController {

    private final ContactInquiryRepository inquiryRepository;

    public PublicController(ContactInquiryRepository inquiryRepository) {
        this.inquiryRepository = inquiryRepository;
    }

    public record ContactRequest(
            @NotBlank @Size(max = 120) String name,
            @NotBlank @Email @Size(max = 180) String email,
            @Size(max = 40) String phone,
            @NotBlank @Size(max = 80) String topic,
            @NotBlank @Size(max = 2000) String message
    ) {}

    @PostMapping("/contact")
    public ResponseEntity<Map<String, Object>> submitContact(@Valid @RequestBody ContactRequest request) {
        String refCode = "INQ-" + UUID.randomUUID().toString().substring(0, 8).toUpperCase();
        ContactInquiry saved = inquiryRepository.save(ContactInquiry.builder()
                .referenceCode(refCode)
                .name(request.name().trim())
                .email(request.email().trim().toLowerCase())
                .phone(request.phone() != null && !request.phone().isBlank() ? request.phone().trim() : null)
                .topic(request.topic().trim())
                .message(request.message().trim())
                .status("RECEIVED")
                .build());

        return ResponseEntity.status(HttpStatus.CREATED).body(Map.of(
                "id", saved.getId(),
                "referenceCode", saved.getReferenceCode(),
                "status", saved.getStatus(),
                "message", "Support inquiry received. Reference #" + saved.getReferenceCode()
        ));
    }
}
