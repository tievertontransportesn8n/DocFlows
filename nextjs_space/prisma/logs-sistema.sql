-- Logs do sistema: estrutura no banco de metadados do DocFlows.
-- Idempotente e apenas aditivo. Na pasta nextjs_space:
--   yarn prisma db execute --file prisma/logs-sistema.sql --schema prisma/schema.prisma

ALTER TABLE "audit_logs" ADD COLUMN IF NOT EXISTS "screen" VARCHAR(60);
CREATE INDEX IF NOT EXISTS "audit_logs_created_at_idx" ON "audit_logs"("created_at" DESC);
CREATE INDEX IF NOT EXISTS "audit_logs_screen_created_at_idx" ON "audit_logs"("screen", "created_at" DESC);

CREATE TABLE IF NOT EXISTS "user_sessions" (
    "id" SERIAL NOT NULL,
    "user_id" INTEGER NOT NULL,
    "login_id" VARCHAR(64) NOT NULL,
    "started_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ended_at" TIMESTAMP(3),
    "end_reason" VARCHAR(20),
    "ip_address" TEXT,
    "user_agent" VARCHAR(300),
    CONSTRAINT "user_sessions_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "user_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "user_sessions_login_id_started_at_idx" ON "user_sessions"("login_id", "started_at" DESC);
CREATE INDEX IF NOT EXISTS "user_sessions_user_id_started_at_idx" ON "user_sessions"("user_id", "started_at" DESC);
CREATE INDEX IF NOT EXISTS "user_sessions_started_at_idx" ON "user_sessions"("started_at" DESC);
CREATE INDEX IF NOT EXISTS "user_sessions_ended_at_last_seen_at_idx" ON "user_sessions"("ended_at", "last_seen_at");

CREATE TABLE IF NOT EXISTS "log_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "retention_days" INTEGER NOT NULL DEFAULT 7,
    "session_timeout_minutes" INTEGER NOT NULL DEFAULT 15,
    "record_kanban" BOOLEAN NOT NULL DEFAULT true,
    "record_reminders" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "log_settings_pkey" PRIMARY KEY ("id")
);
