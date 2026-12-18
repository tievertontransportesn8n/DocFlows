/** E-mail corporativo do usuário. */
const SUFFIX = '@evertontransportes.com.br'

/** O e-mail do cadastro, se já foi confirmado no formato da empresa. */
export const registeredEmail = (email: string | null | undefined): string | null =>
  email?.toLowerCase().endsWith(SUFFIX) ? email.toLowerCase() : null
