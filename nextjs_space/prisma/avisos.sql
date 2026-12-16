-- Central de Avisos: estrutura no banco de metadados do DocFlows.
-- Idempotente e apenas aditivo. Na pasta nextjs_space:
--   yarn prisma db execute --file prisma/avisos.sql --schema prisma/schema.prisma
--   yarn prisma generate

CREATE TABLE IF NOT EXISTS "notices" (
    "id" SERIAL NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "message" TEXT NOT NULL,
    "type" VARCHAR(20) NOT NULL DEFAULT 'INFO',
    "author_id" INTEGER NOT NULL,
    "sector_id" INTEGER,
    "ends_at" TIMESTAMP(3),
    "closed_at" TIMESTAMP(3),
    "closed_by_id" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "notices_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "notices_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "notices_author_id_created_at_idx" ON "notices"("author_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "notices_closed_at_ends_at_idx" ON "notices"("closed_at", "ends_at");

CREATE TABLE IF NOT EXISTS "notice_recipients" (
    "id" SERIAL NOT NULL,
    "notice_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "read_at" TIMESTAMP(3),
    CONSTRAINT "notice_recipients_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "notice_recipients_notice_id_fkey" FOREIGN KEY ("notice_id") REFERENCES "notices"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "notice_recipients_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "notice_recipients_notice_id_user_id_key" ON "notice_recipients"("notice_id", "user_id");
CREATE INDEX IF NOT EXISTS "notice_recipients_user_id_read_at_idx" ON "notice_recipients"("user_id", "read_at");
