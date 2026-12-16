#!/usr/bin/env bash
# DocFlows - inicialização em Linux/Ubuntu
set -euo pipefail

cd "$(dirname "$0")"
APP_DIR="$(pwd)/nextjs_space"
cd "$APP_DIR"

HOST="${HOST:-0.0.0.0}"
PORT="${PORT:-3000}"

if [ ! -f .env ]; then
  echo "[DocFlows] .env não encontrado. Copiando .env.example..."
  cp ../.env.example .env
  echo "[DocFlows] Edite $APP_DIR/.env com DATABASE_URL e AUTH_SECRET antes de continuar."
  exit 1
fi

if ! command -v node >/dev/null 2>&1; then
  echo "[DocFlows] Node.js não encontrado. Instale Node 20+ (https://nodejs.org)."
  exit 1
fi

echo "[DocFlows] Node $(node -v)"

echo "[DocFlows] Conferindo dependências..."
yarn install

echo "[DocFlows] Gerando cliente Prisma..."
yarn prisma generate

echo "[DocFlows] Atualizando o banco..."
yarn db:update

echo "[DocFlows] Sincronizando schema (aditivo)..."
yarn prisma db push --skip-generate

echo "[DocFlows] Build de produção..."
yarn build

echo "[DocFlows] Iniciando em http://${HOST}:${PORT}"
exec yarn start -H "$HOST" -p "$PORT"
