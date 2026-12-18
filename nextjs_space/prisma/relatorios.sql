-- Relatórios: cadastro e liberação por usuário ou por setor.
-- Idempotente e apenas aditivo. Aplicado por scripts/update-db.mjs ao iniciar.

CREATE TABLE IF NOT EXISTS "reports" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(150) NOT NULL,
    "description" VARCHAR(500),
    "url" VARCHAR(1000),
    "sector_id" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "reports_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "reports_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "sectors"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "reports_sector_id_idx" ON "reports"("sector_id");

-- Cada linha libera o relatório para um usuário OU para um setor inteiro.
CREATE TABLE IF NOT EXISTS "report_access" (
    "id" SERIAL NOT NULL,
    "report_id" INTEGER NOT NULL,
    "user_id" INTEGER,
    "sector_id" INTEGER,
    CONSTRAINT "report_access_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "report_access_target_check" CHECK (("user_id" IS NULL) <> ("sector_id" IS NULL)),
    CONSTRAINT "report_access_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "report_access_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "report_access_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "sectors"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX IF NOT EXISTS "report_access_report_user_key" ON "report_access"("report_id", "user_id");
CREATE UNIQUE INDEX IF NOT EXISTS "report_access_report_sector_key" ON "report_access"("report_id", "sector_id");

-- Tipo do relatório e banco consultado (relatórios prontos do sistema).
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "kind" VARCHAR(30) NOT NULL DEFAULT 'LINK';
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "data_source_id" INTEGER;
DO $$ BEGIN
  ALTER TABLE "reports" ADD CONSTRAINT "reports_data_source_id_fkey" FOREIGN KEY ("data_source_id") REFERENCES "data_sources"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- SQL do relatório (editado com F2) e mapeamento das colunas.
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "base_sql" TEXT;
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "columns" JSONB;

-- Limite diário de consultas, atualização automática por horário e cópia dos dados.
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "refresh_limit" INTEGER NOT NULL DEFAULT 5;
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "auto_refresh" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "reports" ADD COLUMN IF NOT EXISTS "auto_times" JSONB;

CREATE TABLE IF NOT EXISTS "report_runs" (
  "id" SERIAL PRIMARY KEY,
  "report_id" INTEGER NOT NULL REFERENCES "reports"("id") ON DELETE CASCADE,
  "run_date" VARCHAR(10) NOT NULL,
  "origin" VARCHAR(10) NOT NULL,
  "slot" VARCHAR(5),
  "user_id" INTEGER,
  "period_from" VARCHAR(10),
  "period_to" VARCHAR(10),
  "ok" BOOLEAN NOT NULL DEFAULT true,
  "error" VARCHAR(400),
  "row_count" INTEGER,
  "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "report_runs_report_date_slot_key" ON "report_runs"("report_id", "run_date", "slot");
CREATE INDEX IF NOT EXISTS "report_runs_report_id_run_date_idx" ON "report_runs"("report_id", "run_date");

CREATE TABLE IF NOT EXISTS "report_snapshots" (
  "id" SERIAL PRIMARY KEY,
  "report_id" INTEGER NOT NULL REFERENCES "reports"("id") ON DELETE CASCADE,
  "period_from" VARCHAR(10) NOT NULL,
  "period_to" VARCHAR(10) NOT NULL,
  "columns" JSONB NOT NULL,
  "rows" JSONB NOT NULL,
  "limited" BOOLEAN NOT NULL DEFAULT false,
  "uses_period" BOOLEAN NOT NULL DEFAULT true,
  "fetched_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE UNIQUE INDEX IF NOT EXISTS "report_snapshots_report_period_key" ON "report_snapshots"("report_id", "period_from", "period_to");
