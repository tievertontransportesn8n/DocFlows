'use client'

import { useEffect, useRef, useState } from 'react'
import {
  AlignCenter, AlignLeft, AlignRight, Bold, Eraser, Highlighter, ImagePlus, Italic, Link2, List, ListOrdered,
  Loader2, Minus, Palette, Quote, Redo2, Strikethrough, Trash2, Underline, Undo2, type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { ALLOWED_TAGS, IMAGE_PATH, IMAGE_TYPES, cleanStyle, isOwnImage, isSafeLink } from '@/lib/announcements'
import { uploadImage } from '@/components/announcements/upload-image'
import { cn } from '@/lib/utils'

const COLORS = ['#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#2563eb', '#9333ea', '#737373']
const HIGHLIGHTS = ['#eab30866', '#22c55e55', '#3b82f655', '#ef444455', '#a855f755']
const INLINE = ['bold', 'italic', 'underline', 'strikeThrough']
const STATES = [...INLINE, 'insertUnorderedList', 'insertOrderedList', 'justifyCenter', 'justifyRight']
const readStates = (): Record<string, boolean> => Object.fromEntries(STATES.map((c) => [c, document.queryCommandState(c)]))
const PASTE_STYLES = new Set(['font-weight', 'font-style', 'text-decoration', 'text-decoration-line', 'text-align'])

/**
 * Deixa só a formatação permitida. Ao colar, descarta também cores, tamanhos e
 * larguras da origem, que ficariam ilegíveis no outro tema.
 */
function cleanHtml(html: string, pasted = false): string {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  doc.querySelectorAll('script,style,meta,link,title,template,iframe,object,svg').forEach((n) => n.remove())
  for (const el of [...doc.body.querySelectorAll('*')]) {
    const tag = el.tagName.toLowerCase()
    if (tag === 'h1') {
      const h2 = doc.createElement('h2')
      h2.append(...el.childNodes)
      el.replaceWith(h2)
      continue
    }
    if (!ALLOWED_TAGS.includes(tag)) { el.replaceWith(...el.childNodes); continue }
    if (tag === 'img' && !isOwnImage(el.getAttribute('src'))) { el.remove(); continue }
    for (const { name, value } of [...el.attributes]) {
      if (name === 'style') {
        const style = cleanStyle(value, pasted ? PASTE_STYLES : undefined)
        if (style) el.setAttribute('style', style)
        else el.removeAttribute('style')
      } else if (!(
        (tag === 'a' && name === 'href' && isSafeLink(value)) ||
        (tag === 'img' && (name === 'src' || name === 'alt')) ||
        (['td', 'th'].includes(tag) && (name === 'colspan' || name === 'rowspan')) ||
        (!pasted && ((tag === 'font' && (name === 'color' || name === 'size')) || name === 'align'))
      )) el.removeAttribute(name)
    }
  }
  // Comentários do Word e afins
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_COMMENT)
  const comments: Node[] = []
  while (walker.nextNode()) comments.push(walker.currentNode)
  comments.forEach((c) => c.parentNode?.removeChild(c))
  return doc.body.innerHTML
}

function Tool({ icon: Icon, label, onClick, pressed = false }: { icon: LucideIcon; label: string; onClick: () => void; pressed?: boolean }) {
  // mousedown sem efeito padrão: o botão não tira a seleção do texto.
  return (
    <Button type="button" variant="ghost" size="icon" title={label} aria-label={label} aria-pressed={pressed}
      className={cn('h-8 w-8', pressed && 'bg-accent')} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>
      <Icon className="h-4 w-4" />
    </Button>
  )
}

type Props = { initial: string; onChange: (html: string) => void; onUploading: (busy: boolean) => void }

/** Editor de texto com formatação e imagens. Não controlado: `initial` vale só na montagem. */
export function RichEditor({ initial, onChange, onUploading }: Props) {
  const editor = useRef<HTMLDivElement>(null)
  const file = useRef<HTMLInputElement>(null)
  const range = useRef<Range | null>(null)
  const dragging = useRef(false)
  const [panel, setPanel] = useState<'color' | 'highlight' | 'link' | null>(null)
  const [url, setUrl] = useState('')
  const [image, setImage] = useState<HTMLImageElement | null>(null)
  const [uploading, setUploading] = useState(false)
  const [active, setActive] = useState<Record<string, boolean>>({})
  const [block, setBlock] = useState('p')

  useEffect(() => {
    if (editor.current) editor.current.innerHTML = cleanHtml(initial) || '<p><br></p>'
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Guarda a seleção: o campo de link e o envio de imagem tiram o foco do texto.
  useEffect(() => {
    const onSelection = () => {
      const sel = document.getSelection()
      if (!sel?.rangeCount || !editor.current?.contains(sel.anchorNode)) return
      range.current = sel.getRangeAt(0).cloneRange()
      setActive(readStates())
      const value = document.queryCommandValue('formatBlock').toLowerCase()
      setBlock(['h2', 'h3', 'blockquote'].includes(value) ? value : 'p')
    }
    document.addEventListener('selectionchange', onSelection)
    return () => document.removeEventListener('selectionchange', onSelection)
  }, [])

  const emit = () => onChange(editor.current?.innerHTML ?? '')

  function run(command: string, value?: string) {
    const el = editor.current
    if (!el) return
    const sel = document.getSelection()
    // Com o foco no texto a seleção já é a certa; refazê-la perderia o negrito recém-ligado ou desligado.
    const restore = document.activeElement !== el
    if (restore) {
      const saved = range.current
      el.focus({ preventScroll: true })
      if (saved && el.contains(saved.startContainer)) {
        sel?.removeAllRanges()
        sel?.addRange(saved)
      } else {
        sel?.selectAllChildren(el)
        sel?.collapseToEnd()
      }
    }
    document.execCommand('defaultParagraphSeparator', false, 'p')
    document.execCommand('styleWithCSS', false, 'true')
    // Restaurar o cursor perde o negrito ligado ou desligado sem texto digitado: reaplica antes do comando.
    if (restore && sel?.isCollapsed && command !== 'formatBlock') {
      for (const c of INLINE) if (document.queryCommandState(c) !== !!active[c]) document.execCommand(c)
    }
    document.execCommand(command, false, value)
    if (command === 'formatBlock' && sel?.isCollapsed) {
      // Parágrafo ainda vazio começa limpo, sem o negrito ou a cor da linha anterior.
      const node = sel.anchorNode
      const line = (node instanceof Element ? node : node?.parentElement)?.closest('p,h2,h3,blockquote')
      if (line && el.contains(line) && !line.textContent && !line.querySelector('img')) {
        line.innerHTML = '<br>'
        sel.collapse(line, 0)
      }
    }
    setActive(readStates())
    emit()
  }

  async function upload(files: File[]) {
    const images = files.filter((f) => f.type.startsWith('image/'))
    if (!images.length) return
    setUploading(true)
    onUploading(true)
    for (const f of images) {
      const id = await uploadImage(f)
      if (id) run('insertHTML', `<img src="${IMAGE_PATH}${id}" alt="">`)
    }
    setUploading(false)
    onUploading(false)
  }

  function onPaste(e: React.ClipboardEvent) {
    e.preventDefault()
    const html = e.clipboardData.getData('text/html')
    const text = e.clipboardData.getData('text/plain')
    const files = [...e.clipboardData.files]
    if (files.length && !text.trim()) { void upload(files); return }
    if (html) run('insertHTML', cleanHtml(html, true))
    else run('insertText', text)
  }

  function applyLink() {
    const href = /^[a-z]+:/i.test(url.trim()) ? url.trim() : `https://${url.trim()}`
    if (!url.trim() || !isSafeLink(href)) { toast.error('Informe um endereço válido.'); return }
    if (range.current?.collapsed ?? true) {
      const a = document.createElement('a')
      a.href = href
      a.textContent = url.trim()
      run('insertHTML', a.outerHTML)
    } else run('createLink', href)
    setPanel(null)
    setUrl('')
  }

  function resizeImage(width: string) {
    if (!image) return
    image.style.setProperty('width', width)
    emit()
  }

  const divider = <span className="mx-1 h-5 w-px bg-border" aria-hidden />
  const toggle = (p: typeof panel) => setPanel((v) => (v === p ? null : p))
  const selectClass = 'h-8 rounded-md border border-input bg-background px-2 text-sm'

  return (
    <div className="rounded-md border border-input focus-within:ring-1 focus-within:ring-ring">
      <div role="toolbar" aria-label="Formatação" className="sticky -top-5 z-10 rounded-t-md border-b bg-background p-1">
        <div className="flex flex-wrap items-center gap-0.5">
          <select aria-label="Estilo do texto" className={selectClass} value={block} onChange={(e) => { setBlock(e.target.value); run('formatBlock', `<${e.target.value}>`) }}>
            <option value="p">Texto</option>
            <option value="h2">Título</option>
            <option value="h3">Subtítulo</option>
            <option value="blockquote">Citação</option>
          </select>
          <select aria-label="Tamanho da letra" className={cn(selectClass, 'ml-1')} value="" onChange={(e) => run('fontSize', e.target.value)}>
            <option value="" disabled>Tamanho</option>
            <option value="2">Pequeno</option>
            <option value="3">Normal</option>
            <option value="5">Grande</option>
            <option value="6">Muito grande</option>
          </select>
          {divider}
          <Tool icon={Bold} label="Negrito" onClick={() => run('bold')} pressed={active.bold} />
          <Tool icon={Italic} label="Itálico" onClick={() => run('italic')} pressed={active.italic} />
          <Tool icon={Underline} label="Sublinhado" onClick={() => run('underline')} pressed={active.underline} />
          <Tool icon={Strikethrough} label="Tachado" onClick={() => run('strikeThrough')} pressed={active.strikeThrough} />
          <Tool icon={Palette} label="Cor do texto" onClick={() => toggle('color')} pressed={panel === 'color'} />
          <Tool icon={Highlighter} label="Marca-texto" onClick={() => toggle('highlight')} pressed={panel === 'highlight'} />
          {divider}
          <Tool icon={AlignLeft} label="Alinhar à esquerda" onClick={() => run('justifyLeft')} />
          <Tool icon={AlignCenter} label="Centralizar" onClick={() => run('justifyCenter')} pressed={active.justifyCenter} />
          <Tool icon={AlignRight} label="Alinhar à direita" onClick={() => run('justifyRight')} pressed={active.justifyRight} />
          <Tool icon={List} label="Lista" onClick={() => run('insertUnorderedList')} pressed={active.insertUnorderedList} />
          <Tool icon={ListOrdered} label="Lista numerada" onClick={() => run('insertOrderedList')} pressed={active.insertOrderedList} />
          <Tool icon={Quote} label="Citação" onClick={() => run('formatBlock', '<blockquote>')} pressed={block === 'blockquote'} />
          <Tool icon={Minus} label="Linha divisória" onClick={() => run('insertHorizontalRule')} />
          {divider}
          <Tool icon={Link2} label="Inserir link" onClick={() => toggle('link')} pressed={panel === 'link'} />
          <Button type="button" variant="ghost" size="sm" className="h-8 gap-1.5 px-2" disabled={uploading}
            onMouseDown={(e) => e.preventDefault()} onClick={() => file.current?.click()}>
            {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <ImagePlus className="h-4 w-4" />} Imagem
          </Button>
          {divider}
          <Tool icon={Eraser} label="Limpar formatação" onClick={() => run('removeFormat')} />
          <Tool icon={Undo2} label="Desfazer" onClick={() => run('undo')} />
          <Tool icon={Redo2} label="Refazer" onClick={() => run('redo')} />
        </div>

        {(panel === 'color' || panel === 'highlight') && (
          <div className="flex items-center gap-1.5 px-2 py-1.5">
            {(panel === 'color' ? COLORS : HIGHLIGHTS).map((c) => (
              <button key={c} type="button" aria-label={`Usar a cor ${c}`} className="h-6 w-6 rounded-full border"
                style={{ backgroundColor: c }} onMouseDown={(e) => e.preventDefault()}
                onClick={() => run(panel === 'color' ? 'foreColor' : 'hiliteColor', c)} />
            ))}
          </div>
        )}
        {panel === 'link' && (
          <div className="flex items-center gap-2 px-2 py-1.5">
            <Input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." aria-label="Endereço do link" className="h-8"
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); applyLink() } }} />
            <Button type="button" size="sm" className="h-8" onClick={applyLink}>Inserir</Button>
            <Button type="button" size="sm" variant="ghost" className="h-8" onClick={() => { run('unlink'); setPanel(null) }}>Remover link</Button>
          </div>
        )}
        {image && (
          <div className="flex flex-wrap items-center gap-1 px-2 py-1.5 text-sm">
            <span className="mr-1 text-muted-foreground">Largura da imagem</span>
            {['25%', '50%', '75%', '100%'].map((w) => (
              <Button key={w} type="button" size="sm" variant={image.style.width === w ? 'secondary' : 'ghost'} className="h-7 px-2"
                onMouseDown={(e) => e.preventDefault()} onClick={() => { resizeImage(w); setPanel(null) }}>{w}</Button>
            ))}
            <Button type="button" size="sm" variant="ghost" className="h-7 px-2" onMouseDown={(e) => e.preventDefault()} onClick={() => resizeImage('')}>Original</Button>
            <Tool icon={Trash2} label="Remover imagem" onClick={() => { image.remove(); setImage(null); emit() }} />
          </div>
        )}
      </div>

      <div
        ref={editor}
        contentEditable
        suppressContentEditableWarning
        role="textbox"
        aria-multiline="true"
        aria-label="Descrição"
        className="prose-docflows announcement-content min-h-[260px] px-4 py-3 outline-none"
        onFocus={() => document.execCommand('defaultParagraphSeparator', false, 'p')}
        onInput={() => { if (image && !image.isConnected) setImage(null); emit() }}
        onPaste={onPaste}
        onDragStart={() => { dragging.current = true }}
        onDragEnd={() => { dragging.current = false }}
        onDrop={(e) => {
          // Mover algo dentro do próprio texto é livre; de fora, só entram arquivos de imagem.
          if (dragging.current) return
          e.preventDefault()
          void upload([...e.dataTransfer.files])
        }}
        onClick={(e) => {
          const target = e.target as HTMLElement
          if (target instanceof HTMLImageElement) {
            const r = document.createRange()
            r.selectNode(target)
            const sel = document.getSelection()
            sel?.removeAllRanges()
            sel?.addRange(r)
            setImage(target)
          } else setImage(null)
        }}
      />
      <input ref={file} type="file" hidden multiple accept={IMAGE_TYPES.join(',')}
        onChange={(e) => { void upload([...(e.target.files ?? [])]); e.target.value = '' }} />
    </div>
  )
}
