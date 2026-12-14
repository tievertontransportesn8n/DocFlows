'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from '@/components/ui/command'
import { FileText, Search } from 'lucide-react'
import { CATEGORIES } from '@/lib/constants'

type SearchResult = { id: number; title: string; slug: string; category: string }

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SearchResult[]>([])
  const router = useRouter()

  useEffect(() => {
    if (!query || query.length < 2) { setResults([]); return }
    const timeout = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(query)}`)
        .then((r) => r.ok ? r.json() : [])
        .then((d: any) => setResults(d ?? []))
        .catch(() => setResults([]))
    }, 300)
    return () => clearTimeout(timeout)
  }, [query])

  function navigate(item: SearchResult) {
    const cat = CATEGORIES.find((c) => c.value === item.category)
    router.push(`/docs/${cat?.slug ?? 'projetos'}/${item.slug}`)
    onOpenChange(false)
    setQuery('')
  }

  return (
    <CommandDialog open={open} onOpenChange={onOpenChange}>
      <CommandInput
        placeholder="Buscar documentação..."
        value={query}
        onValueChange={setQuery}
      />
      <CommandList>
        <CommandEmpty className="py-6 text-center text-sm text-muted-foreground">
          <Search className="mx-auto mb-2 h-6 w-6 opacity-40" />
          {query.length < 2 ? 'Digite pelo menos 2 caracteres...' : 'Nenhum resultado encontrado.'}
        </CommandEmpty>
        {(results?.length ?? 0) > 0 && (
          <CommandGroup heading="Documentos">
            {results.map((r: SearchResult) => (
              <CommandItem key={r.id} onSelect={() => navigate(r)} className="cursor-pointer">
                <FileText className="mr-2 h-4 w-4 text-muted-foreground" />
                <div>
                  <p className="text-sm font-medium">{r.title}</p>
                  <p className="text-xs text-muted-foreground">{CATEGORIES.find((c) => c.value === r.category)?.label ?? r.category}</p>
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        )}
      </CommandList>
    </CommandDialog>
  )
}
