import { memo } from 'react'
import ReactMarkdown from 'react-markdown'
import rehypeRaw from 'rehype-raw'
import rehypeSanitize from 'rehype-sanitize'
import { cn } from '@/lib/utils'
import { ALLOWED_TAGS, cleanStyle, isOwnImage } from '@/lib/announcements'

const schema = {
  tagNames: ALLOWED_TAGS,
  attributes: {
    '*': ['style', 'align'],
    a: ['href'],
    img: ['src', 'alt'],
    font: ['color', 'size'],
    td: ['colSpan', 'rowSpan'],
    th: ['colSpan', 'rowSpan'],
  },
  protocols: { href: ['http', 'https', 'mailto'] },
  strip: ['script', 'style'],
}

/** Filtra os estilos e remove imagens que não foram enviadas pelo editor. */
function restrict() {
  const visit = (node: any) => {
    if (!node.children) return
    node.children = node.children.filter((c: any) => c.tagName !== 'img' || isOwnImage(c.properties?.src))
    for (const child of node.children) {
      if (child.properties?.style) child.properties.style = cleanStyle(String(child.properties.style))
      visit(child)
    }
  }
  return visit
}

/** Exibe o HTML do editor de novidades com a formatação permitida. */
export const RichContent = memo(function RichContent({ html, className }: { html: string; className?: string }) {
  // O conteúdo já é HTML: entra como um único nó, sem interpretação de Markdown.
  const asHtml = () => (tree: any) => { tree.children = [{ type: 'html', value: html }] }
  return (
    <div className={cn('prose-docflows announcement-content', className)}>
      <ReactMarkdown
        remarkPlugins={[asHtml]}
        rehypePlugins={[rehypeRaw, [rehypeSanitize, schema], restrict]}
        components={{
          a: ({ node: _node, ...props }) => <a {...props} target="_blank" rel="noopener noreferrer" />,
          img: ({ node: _node, alt, ...props }) => <img {...props} alt={alt ?? ''} />,
        }}
      >
        {''}
      </ReactMarkdown>
    </div>
  )
})
