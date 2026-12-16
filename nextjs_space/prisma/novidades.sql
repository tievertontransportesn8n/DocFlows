-- Novidades: estrutura no banco de metadados do DocFlows.
-- Idempotente e apenas aditivo. Na pasta nextjs_space:
--   yarn prisma db execute --file prisma/novidades.sql --schema prisma/schema.prisma

CREATE TABLE IF NOT EXISTS "announcements" (
    "id" SERIAL NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "content" TEXT NOT NULL DEFAULT '',
    "image_id" VARCHAR(36),
    "link_url" VARCHAR(500),
    "starts_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMP(3),
    "display_seconds" INTEGER NOT NULL DEFAULT 10,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "announcements_pkey" PRIMARY KEY ("id")
);
CREATE INDEX IF NOT EXISTS "announcements_starts_at_idx" ON "announcements"("starts_at" DESC);

CREATE TABLE IF NOT EXISTS "announcement_images" (
    "id" VARCHAR(36) NOT NULL,
    "mime_type" VARCHAR(30) NOT NULL,
    "data" BYTEA NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "announcement_images_pkey" PRIMARY KEY ("id")
);
