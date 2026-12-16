/** Informa ao servidor ações que só existem no navegador (Kanban e Lembretes). */
export function track(action: string, name?: string, details?: string) {
  fetch('/api/logs/activity', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, name, details }),
    keepalive: true,
  }).catch(() => {})
}
