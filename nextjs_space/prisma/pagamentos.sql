-- Pagamentos (PIX e boleto): ambiente separado dos chamados.
-- Idempotente e apenas aditivo. Aplicado por scripts/update-db.mjs ao iniciar.

-- Quem atende os pedidos de pagamento. Escolhido pelo administrador.
CREATE TABLE IF NOT EXISTS "payment_agents" (
    "user_id" INTEGER NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_agents_pkey" PRIMARY KEY ("user_id"),
    CONSTRAINT "payment_agents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);

CREATE TABLE IF NOT EXISTS "payment_requests" (
    "id" SERIAL NOT NULL,
    -- PIX ou BOLETO
    "method" VARCHAR(10) NOT NULL,
    -- CPF, CNPJ, EMAIL, TELEFONE ou ALEATORIA (só no PIX)
    "pix_key_type" VARCHAR(12),
    "pix_key" VARCHAR(120),
    "payee" VARCHAR(150),
    "amount" DECIMAL(14,2) NOT NULL,
    "notes" TEXT NOT NULL,
    "has_invoice" BOOLEAN NOT NULL,
    "authorized_by" VARCHAR(150) NOT NULL,
    -- Valores em lib/payments.ts (PAYMENT_STATUSES)
    "status" VARCHAR(30) NOT NULL DEFAULT 'EM_ANALISE',
    "requester_id" INTEGER NOT NULL,
    "requester_name" VARCHAR(255) NOT NULL,
    "sector_name" VARCHAR(200),
    -- Atendente que mudou a situação por último
    "handler_id" INTEGER,
    "handler_name" VARCHAR(255),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMP(3),
    CONSTRAINT "payment_requests_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payment_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "payment_requests_handler_id_fkey" FOREIGN KEY ("handler_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "payment_requests_requester_id_created_at_idx" ON "payment_requests"("requester_id", "created_at" DESC);
CREATE INDEX IF NOT EXISTS "payment_requests_status_created_at_idx" ON "payment_requests"("status", "created_at" DESC);

-- Histórico: abertura, mudanças de situação e comentários.
CREATE TABLE IF NOT EXISTS "payment_events" (
    "id" SERIAL NOT NULL,
    "payment_id" INTEGER NOT NULL,
    -- CREATED, STATUS ou COMMENT
    "kind" VARCHAR(10) NOT NULL,
    "status" VARCHAR(30),
    "body" TEXT,
    "author_id" INTEGER,
    "author_name" VARCHAR(255) NOT NULL,
    "from_agent" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_events_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payment_events_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payment_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payment_events_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "payment_events_payment_id_created_at_idx" ON "payment_events"("payment_id", "created_at");

CREATE TABLE IF NOT EXISTS "payment_attachments" (
    "id" SERIAL NOT NULL,
    "payment_id" INTEGER NOT NULL,
    -- BOLETO, NOTA, COMPROVANTE ou OUTRO
    "kind" VARCHAR(12) NOT NULL,
    "name" VARCHAR(255) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "size" INTEGER NOT NULL,
    "data" BYTEA NOT NULL,
    "uploaded_by_id" INTEGER,
    "uploaded_by_name" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_attachments_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payment_attachments_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payment_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payment_attachments_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "payment_attachments_payment_id_idx" ON "payment_attachments"("payment_id");

-- Aviso no sininho para atendentes e solicitante (ver lib/payment-alerts.ts).
CREATE TABLE IF NOT EXISTS "payment_alerts" (
    "id" SERIAL NOT NULL,
    "payment_id" INTEGER NOT NULL,
    "user_id" INTEGER NOT NULL,
    "title" VARCHAR(300) NOT NULL,
    "read_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_alerts_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "payment_alerts_payment_id_fkey" FOREIGN KEY ("payment_id") REFERENCES "payment_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "payment_alerts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE INDEX IF NOT EXISTS "payment_alerts_user_id_read_at_idx" ON "payment_alerts"("user_id", "read_at");
CREATE INDEX IF NOT EXISTS "payment_alerts_payment_id_idx" ON "payment_alerts"("payment_id");

-- Centros de custo, usados só nos pagamentos. Cadastrados pelos atendentes na tela do pedido.
-- "key" é o nome normalizado (minúsculas, sem espaços repetidos): impede cadastro duplicado.
CREATE TABLE IF NOT EXISTS "payment_cost_centers" (
    "id" SERIAL NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "key" VARCHAR(120) NOT NULL,
    "created_by_id" INTEGER,
    "created_by_name" VARCHAR(255) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "payment_cost_centers_pkey" PRIMARY KEY ("id")
);
CREATE UNIQUE INDEX IF NOT EXISTS "payment_cost_centers_key_key" ON "payment_cost_centers"("key");

ALTER TABLE "payment_requests" ADD COLUMN IF NOT EXISTS "cost_center_id" INTEGER;
DO $$ BEGIN
  ALTER TABLE "payment_requests" ADD CONSTRAINT "payment_requests_cost_center_id_fkey" FOREIGN KEY ("cost_center_id") REFERENCES "payment_cost_centers"("id") ON DELETE SET NULL ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
CREATE INDEX IF NOT EXISTS "payment_requests_cost_center_id_idx" ON "payment_requests"("cost_center_id");
