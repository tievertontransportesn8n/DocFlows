-- Chamados e tipo de banco das conexões: estrutura no banco de metadados do DocFlows.
-- Idempotente e apenas aditivo. Na pasta nextjs_space:
--   yarn prisma db execute --file prisma/chamados.sql --schema prisma/schema.prisma

ALTER TABLE "data_sources" ADD COLUMN IF NOT EXISTS "type" VARCHAR(20) NOT NULL DEFAULT 'postgresql';

-- CreateTable
CREATE TABLE IF NOT EXISTS "ticket_categories" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "legacy_id" INTEGER,
    "internal" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ticket_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "tickets" (
    "id" SERIAL NOT NULL,
    "legacy_id" INTEGER,
    "legacy_code" VARCHAR(20),
    "title" VARCHAR(255) NOT NULL,
    "description" TEXT NOT NULL,
    "status" VARCHAR(30) NOT NULL DEFAULT 'NOVO',
    "priority" VARCHAR(20) NOT NULL DEFAULT 'MEDIA',
    "category_id" INTEGER,
    "sector_name" VARCHAR(200),
    "requester_id" INTEGER,
    "requester_name" VARCHAR(255) NOT NULL,
    "contact_email" VARCHAR(255),
    "anydesk" VARCHAR(255),
    "legacy_requester_id" INTEGER,
    "assignee_id" INTEGER,
    "assignee_name" VARCHAR(255),
    "legacy_files" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "requester_unread" BOOLEAN NOT NULL DEFAULT false,
    "staff_unread" BOOLEAN NOT NULL DEFAULT false,
    "local_changed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_activity_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "closed_at" TIMESTAMP(3),

    CONSTRAINT "tickets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ticket_messages" (
    "id" SERIAL NOT NULL,
    "ticket_id" INTEGER NOT NULL,
    "kind" VARCHAR(10) NOT NULL,
    "legacy_id" INTEGER,
    "author_id" INTEGER,
    "author_name" VARCHAR(255) NOT NULL,
    "from_staff" BOOLEAN NOT NULL DEFAULT false,
    "body" TEXT NOT NULL,
    "legacy_files" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "email_status" VARCHAR(10),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ticket_attachments" (
    "id" SERIAL NOT NULL,
    "ticket_id" INTEGER NOT NULL,
    "message_id" INTEGER,
    "name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ticket_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "legacy_requesters" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "email" VARCHAR(255) NOT NULL DEFAULT '',
    "user_id" INTEGER,

    CONSTRAINT "legacy_requesters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "ticket_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "last_import_at" TIMESTAMP(3),
    "last_import_info" VARCHAR(500),

    CONSTRAINT "ticket_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ticket_categories_name_key" ON "ticket_categories"("name");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ticket_categories_legacy_id_key" ON "ticket_categories"("legacy_id");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "tickets_legacy_id_key" ON "tickets"("legacy_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "tickets_requester_id_last_activity_at_idx" ON "tickets"("requester_id", "last_activity_at" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "tickets_status_last_activity_at_idx" ON "tickets"("status", "last_activity_at" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "tickets_legacy_requester_id_idx" ON "tickets"("legacy_requester_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "tickets_created_at_idx" ON "tickets"("created_at" DESC);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ticket_messages_ticket_id_created_at_idx" ON "ticket_messages"("ticket_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "ticket_messages_kind_legacy_id_key" ON "ticket_messages"("kind", "legacy_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "ticket_attachments_ticket_id_idx" ON "ticket_attachments"("ticket_id");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "legacy_requesters_email_name_key" ON "legacy_requesters"("email", "name");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "tickets" ADD CONSTRAINT "tickets_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "ticket_categories"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "tickets" ADD CONSTRAINT "tickets_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "tickets" ADD CONSTRAINT "tickets_assignee_id_fkey" FOREIGN KEY ("assignee_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "tickets" ADD CONSTRAINT "tickets_legacy_requester_id_fkey" FOREIGN KEY ("legacy_requester_id") REFERENCES "legacy_requesters"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "ticket_messages" ADD CONSTRAINT "ticket_messages_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "ticket_messages" ADD CONSTRAINT "ticket_messages_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "ticket_attachments" ADD CONSTRAINT "ticket_attachments_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "ticket_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "legacy_requesters" ADD CONSTRAINT "legacy_requesters_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Resumo do que o usuário descreveu
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "summary" VARCHAR(500);

-- Anydesk no cadastro do usuário
ALTER TABLE "users" ADD COLUMN IF NOT EXISTS "anydesk" VARCHAR(60);

-- Assuntos de cada categoria
CREATE TABLE IF NOT EXISTS "ticket_subjects" (
    "id" SERIAL NOT NULL,
    "category_id" INTEGER NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "ticket_subjects_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "ticket_subjects_category_id_name_key" ON "ticket_subjects"("category_id", "name");
ALTER TABLE "tickets" ADD COLUMN IF NOT EXISTS "subject_id" INTEGER;
DO $$ BEGIN
  ALTER TABLE "ticket_subjects" ADD CONSTRAINT "ticket_subjects_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "ticket_categories"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE "tickets" ADD CONSTRAINT "tickets_subject_id_fkey" FOREIGN KEY ("subject_id") REFERENCES "ticket_subjects"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Avisos de chamados no sininho: novo chamado (administradores) e retorno da equipe (solicitante).
CREATE TABLE IF NOT EXISTS "ticket_alerts" (
    "id" SERIAL NOT NULL,
    "ticket_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "title" VARCHAR(300) NOT NULL,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "ticket_alerts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ticket_alerts_ticket_id_fkey" FOREIGN KEY ("ticket_id") REFERENCES "tickets"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ticket_alerts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "ticket_alerts_user_id_read_at_idx" ON "ticket_alerts"("user_id", "read_at");
CREATE INDEX IF NOT EXISTS "ticket_alerts_ticket_id_idx" ON "ticket_alerts"("ticket_id");
