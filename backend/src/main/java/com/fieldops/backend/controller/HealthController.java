package com.fieldops.backend.controller;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.env.Environment;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.time.Instant;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class HealthController {

    private final Environment environment;
    private final String geminiApiKey;
    private final String geminiModel;

    public HealthController(
            Environment environment,
            @Value("${app.ai.gemini.api-key:}") String geminiApiKey,
            @Value("${app.ai.gemini.model:gemini-2.5-flash}") String geminiModel) {
        this.environment = environment;
        this.geminiApiKey = geminiApiKey;
        this.geminiModel = geminiModel;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        String[] activeProfiles = environment.getActiveProfiles();
        String dbMode = activeProfiles.length > 0 ? String.join(",", activeProfiles) : "h2-local";
        boolean aiConfigured = geminiApiKey != null && !geminiApiKey.isBlank();

        return ResponseEntity.ok(Map.of(
                "service", "FieldOPS AI Backend",
                "status", "UP",
                "phase", "Phase 0 - Architecture & Baseline Setup",
                "databaseMode", dbMode,
                "aiProvider", aiConfigured ? "gemini:" + geminiModel : "deterministic-fallback",
                "timestamp", Instant.now().toString()
        ));
    }
}
