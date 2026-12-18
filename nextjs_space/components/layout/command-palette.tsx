'use client'

import { useState, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { CommandDialog, CommandInput, CommandList, CommandEmpty, CommandGroup, CommandItem } from '@/components/ui/command'
import { FileText, Search, Hash, LayoutGrid, LifeBuoy, Banknote, FileBarChart, type LucideIcon } from 'lucide-react'
import type { SearchGroups, SearchHit } from '@/lib/global-search'

/** Ordem e nome dos grupos na lista. */
const GROUPS: { key: keyof SearchGroups; heading: string; icon: LucideIcon }[] = [
  { key: 'telas', heading: 'Telas', icon: LayoutGrid },
  { key: 'documentos', heading: 'Documentos', icon: FileText },
  { key: 'secoes', heading: 'Subtítulos', icon: Hash },
  { key: 'chamados', heading: 'Chamados', icon: LifeBuoy },
  { key: 'pagamentos', heading: 'Pagamentos', icon: Banknote },
  { key: 'relatorios', heading: 'Relatórios', icon: FileBarChart },
]

export function CommandPalette({ open, onOpenChange }: { open: boolean; onOpenChange: (v: boolean) => void }) {
  const [query, setQuery] = useState('')
  // Resultado guardado com o texto que o gerou. Enquanto o novo não chega, o anterior
  // continua na tela, para a lista ir mudando conforme a pessoa digita.
  const [found, setFound] = useState<{ q: string; groups: SearchGroups | null }>({ q: '', groups: null })
  const router = useRouter()
  const term = query.trim()
  const loading = !!term && found.q !== term
  const groups = term ? found.groups : null
  const total = groups ? GROUPS.reduce((n, g) => n + (groups[g.key]?.length ?? 0), 0) : 0

  useEffect(() => {
    if (!term) return
    let alive = true
    const timeout = setTimeout(() => {
      fetch(`/api/search?q=${encodeURIComponent(term)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d: SearchGroups | null) => { if (alive) setFound({ q: term, groups: d }) })
        .catch(() => { if (alive) setFound({ q: term, groups: null }) })
    }, 120)
    return () => { alive = false; clearTimeout(timeout) }
  }, [term])

  function close() {
    onOpenChange(false)
    setQuery('')
  }

  function go(hit: SearchHit) {
    if (/^https?:\/\//.test(hit.href)) window.open(hit.href, '_blank', 'noopener,noreferrer')
    else router.push(hit.href)
    close()
  }

  return (
    // Os itens já chegam filtrados do servidor: o filtro do cmdk esconderia resultados
    // achados por um campo que não aparece no texto do item.
    <CommandDialog open={open} onOpenChange={(v) => { if (!v) setQuery(''); onOpenChange(v) }} shouldFilter={false}>
      <CommandInput placeholder="Buscar em tudo..." value={query} onValueChange={setQuery} />
      <CommandList>
        {total === 0 && (
          <CommandEmpty className="py-6 text-center text-sm text-muted-foreground">
            <Search className="mx-auto mb-2 h-6 w-6 opacity-40" />
            {!term ? 'Digite para buscar telas, documentos, chamados, pagamentos e relatórios.' : loading ? 'Buscando...' : 'Nenhum resultado encontrado.'}
          </CommandEmpty>
        )}
        {groups && GROUPS.filter((g) => (groups[g.key]?.length ?? 0) > 0).map(({ key, heading, icon: Icon }) => (
          <CommandGroup key={key} heading={heading}>
            {groups[key].map((hit) => (
              <CommandItem key={`${key}:${hit.href}:${hit.title}`} value={`${key}:${hit.href}:${hit.title}`} onSelect={() => go(hit)} className="cursor-pointer">
                <Icon className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{hit.title}</p>
                  {hit.subtitle && <p className="truncate text-xs text-muted-foreground">{hit.subtitle}</p>}
                </div>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
      </CommandList>
    </CommandDialog>
  )
}
