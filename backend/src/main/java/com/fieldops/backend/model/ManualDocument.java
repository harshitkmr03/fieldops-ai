package com.fieldops.backend.model;

import jakarta.persistence.*;
import lombok.*;

import java.time.Instant;

/**
 * Metadata for an uploaded PDF appliance repair manual.
 * Note: Its child `manual_chunks` table (containing pgvector `vector(768)` embeddings)
 * is intentionally managed by the Python FastAPI RAG microservice so Java/H2 tests
 * never require pgvector drivers.
 */
@Entity
@Table(name = "manual_documents")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class ManualDocument {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false, length = 80)
    private String brand;

    @Column(name = "appliance_type", nullable = false, length = 80)
    private String applianceType;

    @Column(nullable = false, length = 200)
    private String title;

    @Column(name = "total_chunks", nullable = false)
    @Builder.Default
    private Integer totalChunks = 0;

    @Column(name = "uploaded_at", nullable = false, updatable = false)
    private Instant uploadedAt;

    @PrePersist
    void onCreate() {
        if (this.uploadedAt == null) {
            this.uploadedAt = Instant.now();
        }
    }
}
