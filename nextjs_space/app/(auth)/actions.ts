'use server'

import { signIn } from '@/auth'
import { AuthError } from 'next-auth'
import { isRedirectError } from 'next/dist/client/components/redirect-error'

export async function loginAction(formData: FormData) {
  const username = (formData.get('username') ?? formData.get('email')) as string
  const password = formData.get('password') as string
  if (!username || !password) {
    return { error: 'Usuário e senha são obrigatórios.' }
  }
  try {
    await signIn('credentials', {
      username,
      password,
      redirect: false,
    })
    return { success: true }
  } catch (error) {
    // NextAuth v5 signIn throws NEXT_REDIRECT on success — re-throw it
    if (isRedirectError(error)) {
      throw error
    }
    if (error instanceof AuthError) {
      return { error: 'Usuário ou senha incorretos.' }
    }
    return { error: 'Usuário ou senha incorretos.' }
  }
}
