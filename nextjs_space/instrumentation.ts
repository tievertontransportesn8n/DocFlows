export async function register() {
  // Atualização automática dos relatórios: só no servidor Node, nunca no navegador nem no edge
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { startReportScheduler } = await import('./lib/reports/scheduler')
    startReportScheduler()
  }
}
