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
