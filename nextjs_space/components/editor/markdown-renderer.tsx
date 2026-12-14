'use client'

import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import rehypeRaw from 'rehype-raw'
import { CodeBlock } from '@/components/editor/code-block'

export function MarkdownRenderer({ content }: { content: string }) {
  return (
    <ReactMarkdown
      remarkPlugins={[remarkGfm]}
      rehypePlugins={[rehypeRaw]}
      components={{
        code({ className, children, ...props }: any) {
          const match = /language-(\w+)/.exec(className || '')
          const inline = !match && !className
          if (inline) {
            return <code className="bg-muted px-1.5 py-0.5 rounded text-sm font-mono" {...props}>{children}</code>
          }
          return <CodeBlock language={match?.[1] ?? 'text'} code={String(children ?? '').replace(/\n$/, '')} />
        },
        // Callout support via blockquote with [!NOTE] etc.
        blockquote({ children }: any) {
          const text = String(children?.props?.children ?? children ?? '')
          let type = 'info'
          let cleanText = text
          if (text.includes('[!WARNING]') || text.includes('[!AVISO]')) { type = 'warning'; cleanText = text.replace(/\[!WARNING\]|\[!AVISO\]/g, '').trim() }
          else if (text.includes('[!DANGER]') || text.includes('[!PERIGO]')) { type = 'danger'; cleanText = text.replace(/\[!DANGER\]|\[!PERIGO\]/g, '').trim() }
          else if (text.includes('[!NOTE]') || text.includes('[!NOTA]')) { type = 'info'; cleanText = text.replace(/\[!NOTE\]|\[!NOTA\]/g, '').trim() }
          else if (text.includes('[!TIP]') || text.includes('[!DICA]')) { type = 'success'; cleanText = text.replace(/\[!TIP\]|\[!DICA\]/g, '').trim() }
          else return <blockquote className="border-l-4 border-primary/30 pl-4 italic text-muted-foreground my-4">{children}</blockquote>

          return (
            <div className={`callout callout-${type}`}>
              <p>{cleanText || children}</p>
            </div>
          )
        },
        h2({ children, ...props }: any) {
          const id = String(children ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
          return <h2 id={id} {...props}>{children}</h2>
        },
        h3({ children, ...props }: any) {
          const id = String(children ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
          return <h3 id={id} {...props}>{children}</h3>
        },
      }}
    >
      {content ?? ''}
    </ReactMarkdown>
  )
}
