'use client'

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { User, Lock, LogIn } from 'lucide-react'
import Link from 'next/link'
import Image from 'next/image'
import { loginAction } from '../actions'

export default function LoginPage() {
  const [error, setError] = useState('')
  const [isPending, startTransition] = useTransition()
  const router = useRouter()

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setError('')
    const form = e.currentTarget
    const formData = new FormData(form)
    startTransition(async () => {
      try {
        const result = await loginAction(formData)
        if (result?.error) {
          setError(result.error)
        } else {
          router.replace('/')
          router.refresh()
        }
      } catch {
        // signIn with redirect:false can still throw a redirect in some contexts
        // which is actually a success - redirect to home
        router.replace('/')
        router.refresh()
      }
    })
  }

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <div className="mx-auto mb-4 w-40 overflow-hidden rounded-xl bg-black p-2 ring-1 ring-border">
          <Image src="/rodoeverton-logo.png" alt="Rodoeverton Transportes" width={225} height={225} className="h-auto w-full" priority />
        </div>
        <CardTitle className="font-display text-2xl tracking-tight">Entrar</CardTitle>
        <CardDescription>Acesse a central de documentação da Rodoeverton</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <div className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">{error}</div>}
          <div className="space-y-2">
            <Label htmlFor="username">Usuário</Label>
            <div className="relative">
              <User className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input id="username" name="username" type="text" placeholder="seu.usuario" autoComplete="username" autoCapitalize="none" spellCheck={false} className="pl-10" required />
            </div>
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Senha</Label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input id="password" name="password" type="password" placeholder="••••••••" className="pl-10" required />
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={isPending}>
            {isPending ? 'Entrando...' : <><LogIn className="mr-2 h-4 w-4" /> Entrar</>}
          </Button>
          <p className="text-center text-sm text-muted-foreground">Não tem conta?{' '}<Link href="/signup" className="text-primary hover:underline font-medium">Criar conta</Link></p>
        </form>
      </CardContent>
    </Card>
  )
}
