-- ============================================================================
-- FieldOps AI — V5: Auth Recovery, Payments, Notifications & Contact Support
-- ============================================================================

ALTER TABLE users
    ADD COLUMN IF NOT EXISTS phone                  VARCHAR(40),
    ADD COLUMN IF NOT EXISTS email_verified         BOOLEAN      NOT NULL DEFAULT FALSE,
    ADD COLUMN IF NOT EXISTS email_alerts_enabled   BOOLEAN      NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS sms_alerts_enabled     BOOLEAN      NOT NULL DEFAULT TRUE,
    ADD COLUMN IF NOT EXISTS reset_token            VARCHAR(120),
    ADD COLUMN IF NOT EXISTS reset_token_expires_at TIMESTAMPTZ;

UPDATE users
   SET email_verified = TRUE
 WHERE LOWER(email) LIKE '%@fieldops.ai';

ALTER TABLE repair_tickets
    ADD COLUMN IF NOT EXISTS payment_status    VARCHAR(30)   NOT NULL DEFAULT 'UNPAID',
    ADD COLUMN IF NOT EXISTS payment_method    VARCHAR(30),
    ADD COLUMN IF NOT EXISTS payment_reference VARCHAR(120),
    ADD COLUMN IF NOT EXISTS paid_amount       NUMERIC(10,2),
    ADD COLUMN IF NOT EXISTS paid_at           TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS notifications (
    id         BIGSERIAL    PRIMARY KEY,
    user_id    BIGINT       NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    ticket_id  BIGINT       REFERENCES repair_tickets(id) ON DELETE CASCADE,
    title      VARCHAR(160) NOT NULL,
    body       VARCHAR(600) NOT NULL,
    category   VARCHAR(40)  NOT NULL,
    channel    VARCHAR(30)  NOT NULL DEFAULT 'IN_APP',
    read_flag  BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
    ON notifications(user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS contact_inquiries (
    id             BIGSERIAL    PRIMARY KEY,
    reference_code VARCHAR(40)  NOT NULL,
    name           VARCHAR(120) NOT NULL,
    email          VARCHAR(180) NOT NULL,
    phone          VARCHAR(40),
    topic          VARCHAR(80)  NOT NULL,
    message        TEXT         NOT NULL,
    status         VARCHAR(30)  NOT NULL DEFAULT 'RECEIVED',
    created_at     TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
