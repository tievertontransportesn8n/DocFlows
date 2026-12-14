'use client'

import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Check, Copy } from 'lucide-react'

export function CodeBlock({ code, language }: { code: string; language: string }) {
  const [copied, setCopied] = useState(false)

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(code ?? '')
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  return (
    <div className="relative group my-4 rounded-lg overflow-hidden bg-[#1e1e2e] dark:bg-[#11111b]">
      <div className="flex items-center justify-between px-4 py-2 bg-black/20">
        <span className="text-xs text-white/50 font-mono uppercase">{language}</span>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-white/50 hover:text-white hover:bg-white/10"
          onClick={handleCopy}
        >
          {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
        </Button>
      </div>
      <pre className="p-4 overflow-x-auto text-sm">
        <code className="text-[#cdd6f4] font-mono">{code}</code>
      </pre>
    </div>
  )
}
