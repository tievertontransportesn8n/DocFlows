@echo off
REM DocFlows - inicializacao em Windows
setlocal
cd /d "%~dp0"
cd nextjs_space

if "%HOST%"=="" set HOST=0.0.0.0
if "%PORT%"=="" set PORT=3000

if not exist .env (
  echo [DocFlows] .env nao encontrado. Copiando .env.example...
  copy ..\.env.example .env
  echo [DocFlows] Edite nextjs_space\.env com DATABASE_URL e AUTH_SECRET antes de continuar.
  pause
  exit /b 1
)

where node >nul 2>nul
if errorlevel 1 (
  echo [DocFlows] Node.js nao encontrado. Instale Node 20+ em https://nodejs.org
  pause
  exit /b 1
)

echo [DocFlows] Conferindo dependencias...
call yarn install
if errorlevel 1 goto erro

echo [DocFlows] Gerando cliente Prisma...
call yarn prisma generate
if errorlevel 1 goto erro

echo [DocFlows] Atualizando o banco...
call yarn db:update
if errorlevel 1 goto erro

echo [DocFlows] Sincronizando schema...
call yarn prisma db push --skip-generate
if errorlevel 1 goto erro

echo [DocFlows] Build de producao...
call yarn build
if errorlevel 1 goto erro

echo [DocFlows] Iniciando em http://%HOST%:%PORT%
call yarn start -H %HOST% -p %PORT%
goto fim

:erro
echo [DocFlows] Falha na inicializacao. Verifique as mensagens acima.
pause
exit /b 1

:fim
endlocal
