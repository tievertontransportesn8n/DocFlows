import { signOut } from 'next-auth/react'

/**
 * Sai do sistema e volta para o login no MESMO endereço que está no navegador.
 * O endereço que o Auth.js devolve vem do servidor e pode ser o de escuta
 * (ex.: http://0.0.0.0:3001), que não abre no navegador; por isso o redirecionamento
 * é feito aqui, com caminho relativo.
 */
export async function logout() {
  try {
    await signOut({ redirect: false })
  } finally {
    window.location.assign('/login')
  }
}
