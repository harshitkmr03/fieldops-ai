-- ============================================================================
-- FieldOps AI — V4: Transparent Booking, Appliance Vault, Photos & Chat
-- ============================================================================

ALTER TABLE technicians
    ADD COLUMN IF NOT EXISTS visiting_fee NUMERIC(10,2) NOT NULL DEFAULT 299.00,
    ADD COLUMN IF NOT EXISTS rating_count INT           NOT NULL DEFAULT 12;

ALTER TABLE repair_tickets
    ADD COLUMN IF NOT EXISTS service_address          VARCHAR(300),
    ADD COLUMN IF NOT EXISTS contact_phone            VARCHAR(40),
    ADD COLUMN IF NOT EXISTS preferred_slot           VARCHAR(80),
    ADD COLUMN IF NOT EXISTS before_photo_base64      TEXT,
    ADD COLUMN IF NOT EXISTS cancel_reason            VARCHAR(255),
    ADD COLUMN IF NOT EXISTS customer_rating          INT,
    ADD COLUMN IF NOT EXISTS customer_review          VARCHAR(500),
    ADD COLUMN IF NOT EXISTS warranty_claim_source_id BIGINT;

ALTER TABLE warranty_receipts
    ADD COLUMN IF NOT EXISTS visiting_fee_amount NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS parts_amount        NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS labor_amount        NUMERIC(10,2);

CREATE TABLE IF NOT EXISTS ticket_messages (
    id          BIGSERIAL PRIMARY KEY,
    ticket_id   BIGINT       NOT NULL REFERENCES repair_tickets(id) ON DELETE CASCADE,
    sender_id   BIGINT       NOT NULL REFERENCES users(id),
    sender_name VARCHAR(120) NOT NULL,
    sender_role VARCHAR(30)  NOT NULL,
    message     TEXT         NOT NULL,
    created_at  TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_ticket_messages_ticket_created
    ON ticket_messages(ticket_id, created_at ASC);
