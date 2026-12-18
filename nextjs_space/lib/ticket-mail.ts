import nodemailer from 'nodemailer'
import { prisma } from '@/lib/db'
import { isEmail, statusInfo } from '@/lib/tickets'

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const FOOTER = 'Mensagem automática: responda pelo DocFlows.'

/** Conta de envio, lida do .env (ver README, seção 8.1.6). Sem servidor e remetente, nenhum aviso sai. */
export function mailSettings() {
  const env = (key: string) => process.env[`CHAMADOS_${key}`]?.trim() || null
  const smtpHost = env('SMTP_HOST')
  const fromEmail = env('SMTP_FROM')
  if (!smtpHost || !fromEmail) return null
  return {
    smtpHost,
    fromEmail,
    smtpPort: Number(env('SMTP_PORT')) || 587,
    /** starttls | ssl | none */
    smtpSecurity: env('SMTP_SECURITY') ?? 'starttls',
    smtpUser: env('SMTP_USER'),
    smtpPass: env('SMTP_PASS') ?? '',
    fromName: env('SMTP_FROM_NAME') ?? 'Chamados TI',
    /** Caixa da equipe avisada sobre chamados novos e respostas de usuários. */
    teamEmail: env('EMAIL_EQUIPE'),
    appUrl: env('APP_URL'),
  }
}
export type MailSettings = NonNullable<ReturnType<typeof mailSettings>>

/** link: caminho dentro do sistema e texto do botão; sem ele, ticketId leva ao chamado. */
type Mail = { to: string; subject: string; heading: string; body: string; ticketId?: number; link?: { path: string; label: string }; footer?: string }

/** Lança erro se o envio falhar. */
export async function sendMail(s: MailSettings, mail: Mail) {
  if (!isEmail(mail.to)) throw new Error('Destinatário inválido.')
  const path = mail.link?.path ?? (mail.ticketId ? `/chamados/${mail.ticketId}` : null)
  const linkLabel = mail.link?.label ?? 'Ver o chamado'
  const footer = mail.footer ?? FOOTER
  const link = s.appUrl && path ? `${s.appUrl.replace(/\/+$/, '')}${path}` : null

  const client = nodemailer.createTransport({
    host: s.smtpHost,
    port: s.smtpPort,
    secure: s.smtpSecurity === 'ssl',
    requireTLS: s.smtpSecurity === 'starttls',
    ignoreTLS: s.smtpSecurity === 'none',
    auth: s.smtpUser ? { user: s.smtpUser, pass: s.smtpPass } : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
  })
  try {
    await client.sendMail({
      from: { name: s.fromName, address: s.fromEmail },
      to: mail.to,
      subject: mail.subject.replace(/[\r\n]+/g, ' ').slice(0, 250),
      text: [mail.heading, mail.body, link && `${linkLabel}: ${link}`, footer].filter(Boolean).join('\n\n'),
      html: `<div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;color:#171717">
<h2 style="font-size:18px;margin:0 0 12px">${escapeHtml(mail.heading)}</h2>
<div style="white-space:pre-wrap;border-left:3px solid #ebac05;padding:4px 0 4px 12px;line-height:1.5">${escapeHtml(mail.body)}</div>
${link ? `<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#ebac05;color:#111;padding:10px 16px;border-radius:8px;text-decoration:none;font-weight:600">${escapeHtml(linkLabel)}</a></p>` : ''}
<p style="color:#737373;font-size:12px">${escapeHtml(footer)}</p></div>`,
    })
  } finally {
    client.close()
  }
}

type Notice = 'created' | 'reply' | 'status' | 'update' | 'team-created' | 'team-reply'

/**
 * Avisa sobre um chamado por e-mail. Nunca interrompe a operação: a falha fica
 * registrada na mensagem (messageId), visível para a equipe.
 */
export async function notifyTicket(ticketId: number, notice: Notice, body: string, messageId?: number) {
  try {
    const settings = mailSettings()
    if (!settings) return
    const ticket = await prisma.ticket.findUnique({ where: { id: ticketId } })
    if (!ticket) return
    const to = notice.startsWith('team') ? settings.teamEmail : ticket.contactEmail
    if (!to) return

    const heading = {
      created: `Recebemos seu chamado #${ticket.id}`,
      reply: `Nova resposta no chamado #${ticket.id}`,
      status: `Chamado #${ticket.id}: ${statusInfo(ticket.status).label}`,
      update: `Atualização no chamado #${ticket.id}`,
      'team-created': `Novo chamado #${ticket.id} de ${ticket.requesterName}`,
      'team-reply': `${ticket.requesterName} respondeu o chamado #${ticket.id}`,
    }[notice]

    let emailStatus = 'SENT'
    try {
      await sendMail(settings, { to, subject: `[#${ticket.id}] ${ticket.title}`, heading, body, ticketId })
    } catch (e: any) {
      emailStatus = 'FAILED'
      console.error('TICKET_MAIL', ticketId, notice, e?.message)
    }
    if (messageId) await prisma.ticketMessage.update({ where: { id: messageId }, data: { emailStatus } })
  } catch (e: any) {
    console.error('TICKET_MAIL', ticketId, notice, e?.message)
  }
}
