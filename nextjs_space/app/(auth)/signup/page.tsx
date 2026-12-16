'use client'

import { useState } from 'react'
import { signIn } from 'next-auth/react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { User, AtSign, Lock, UserPlus } from 'lucide-react'
import Link from 'next/link'

export default function SignupPage() {
  const [name, setName] = useState('')
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    setError('')
    setLoading(true)
    try {
      const res = await fetch('/api/signup', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, username, password }),
      })
      const data = await res.json()
      if (!res.ok) { setError(data?.error ?? 'Erro ao criar conta.'); return }
      const loginRes = await signIn('credentials', { username, password, redirect: false })
      if (loginRes?.error) { router.push('/login') } else { router.replace('/') }
    } catch { setError('Erro ao conectar.') } finally { setLoading(false) }
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-primary-foreground font-display font-bold text-lg">DF</div>
        <CardTitle className="font-display text-2xl tracking-tight">Criar Conta</CardTitle>
        <CardDescription>Junte-se à central de documentação</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
          <div className="space-y-2">
            <Label htmlFor="name">Nome completo</Label>
            <div className="relative"><User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input id="name" placeholder="Seu nome" value={name} onChange={(e: any) => setName(e.target.value)} className="pl-10" required /></div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="username">Usuário</Label>
            <div className="relative"><AtSign className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input id="username" placeholder="seu.usuario" autoComplete="username" autoCapitalize="none" spellCheck={false} value={username} onChange={(e: any) => setUsername(e.target.value)} className="pl-10" required minLength={3} maxLength={60} /></div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Senha</Label>
            <div className="relative"><Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" /><Input id="password" type="password" placeholder="Mínimo 6 caracteres" value={password} onChange={(e: any) => setPassword(e.target.value)} className="pl-10" required minLength={6} /></div>
          </div>
          <Button type="submit" className="w-full" disabled={loading}>{loading ? 'Criando...' : <><UserPlus className="mr-2 h-4 w-4" /> Criar conta</>}</Button>
          <p className="text-center text-sm text-muted-foreground">Já tem conta?{' '}<Link href="/login" className="text-primary hover:underline font-medium">Entrar</Link></p>
        </form>
      </CardContent>
    </Card>
  )
}
