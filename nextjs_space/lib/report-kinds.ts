/** Tipos de relatório. Usado no servidor e na interface. */
export const REPORT_KINDS = {
  LINK: { label: 'Link externo', needsDatabase: false },
  MANIFESTOS_REPRESENTANTE: { label: 'Manifestos por representante', needsDatabase: true },
  TABELA_SQL: { label: 'Tabela de consulta (SQL)', needsDatabase: true },
} as const

export type ReportKind = keyof typeof REPORT_KINDS

export const isReportKind = (value: unknown): value is ReportKind =>
  typeof value === 'string' && Object.keys(REPORT_KINDS).includes(value)

/** Relatórios prontos abrem dentro do DocFlows; os demais abrem o endereço informado. */
export const isBuiltInReport = (kind: string) => kind !== 'LINK'
