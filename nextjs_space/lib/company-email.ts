/** E-mail corporativo do usuário. Usado no servidor e na interface. */
export const COMPANY_EMAIL_DOMAIN = 'evertontransportes.com.br'
const SUFFIX = `@${COMPANY_EMAIL_DOMAIN}`

/** Recebe só a parte antes do @ (ou o endereço inteiro da empresa). Devolve nulo se for inválido. */
export function toCompanyEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null
  const value = raw.trim().toLowerCase()
  const name = value.endsWith(SUFFIX) ? value.slice(0, -SUFFIX.length) : value
  return name.length <= 64 && /^[a-z0-9_-]+(\.[a-z0-9_-]+)*$/.test(name) ? name + SUFFIX : null
}

/** O e-mail do cadastro, se já foi confirmado no formato da empresa. */
export const registeredEmail = (email: string | null | undefined): string | null =>
  email?.toLowerCase().endsWith(SUFFIX) ? email.toLowerCase() : null

export const companyEmailName = (email: string | null | undefined) => registeredEmail(email)?.slice(0, -SUFFIX.length) ?? ''

/** Guarda o login em que a pessoa preferiu informar o e-mail depois. */
export const EMAIL_LATER_COOKIE = 'docflows-email-later'
