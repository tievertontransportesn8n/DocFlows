import { DM_Sans, Plus_Jakarta_Sans, JetBrains_Mono } from 'next/font/google'
import './globals.css'
import { ThemeProvider } from '@/components/theme-provider'
import { Toaster } from '@/components/ui/sonner'
import { ChunkLoadErrorHandler } from '@/components/chunk-load-error-handler'

export const dynamic = 'force-dynamic'

const dmSans = DM_Sans({ subsets: ['latin'], variable: '--font-sans' })
const jakartaSans = Plus_Jakarta_Sans({ subsets: ['latin'], variable: '--font-display' })
const jetbrainsMono = JetBrains_Mono({ subsets: ['latin'], variable: '--font-mono' })

export const metadata = {
  metadataBase: new URL(process.env.NEXTAUTH_URL || 'http://localhost:3000'),
  title: 'DocFlows — Rodoeverton Transportes',
  description: 'Central de documentação corporativa da Rodoeverton: projetos, regras de negócio, automações, Power BI, infraestrutura, POPs e organograma.',
  icons: {
    icon: '/rodoeverton-icon.png',
    shortcut: '/rodoeverton-icon.png',
    apple: '/rodoeverton-icon.png',
  },
  openGraph: {
    title: 'DocFlows — Rodoeverton Transportes',
    description: 'Documentação técnica e operacional centralizada.',
    images: [{ url: '/og-image.png', width: 1200, height: 630 }],
  },
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head>
        <template dangerouslySetInnerHTML={{ __html: '<script src="https://apps.abacus.ai/chatllm/appllm-lib.js"></script>' }} />
      </head>
      <body className={`${dmSans.variable} ${jakartaSans.variable} ${jetbrainsMono.variable} font-sans`}>
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
          {children}
          <Toaster />
          <ChunkLoadErrorHandler />
        </ThemeProvider>
      </body>
    </html>
  )
}
