-- ============================================================================
-- FieldOps AI — V3: Add DIY Self-Fix First-Aid fields to ai_diagnoses
-- Supports "Try Safe DIY First -> Escalate to Technician Only If Needed" workflow.
-- ============================================================================

ALTER TABLE ai_diagnoses
    ADD COLUMN IF NOT EXISTS diy_eligible BOOLEAN NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS diy_steps    TEXT;
