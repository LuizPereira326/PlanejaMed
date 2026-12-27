import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import CloudAccount from '@/components/cloud-account'
import './globals.css'
import './planejamed-shell.css'

export const metadata: Metadata = {
  title: 'PlanejaMed 2026 — ENEM Medicina',
  description: 'Organize seu cronograma de estudos para o ENEM 2026 e conte com um mentor de estudos com inteligência artificial.',
  generator: 'v0.app',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export const viewport: Viewport = {
  colorScheme: 'light dark',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: 'white' },
    { media: '(prefers-color-scheme: dark)', color: 'black' },
  ],
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="pt-BR" className="bg-background">
      <body className="antialiased">
        <CloudAccount>{children}</CloudAccount>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
