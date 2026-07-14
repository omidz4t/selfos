-- Reminder date to review / cancel before the next billing cycle.

ALTER TABLE subscriptions ADD COLUMN cancel_reminder_date TEXT;

CREATE INDEX idx_subscriptions_cancel_reminder_date ON subscriptions(cancel_reminder_date);