import { ConvexAuthNextjsServerProvider } from '@convex-dev/auth/nextjs/server'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { type Metadata } from 'next'
import { Toaster } from 'sonner'

import { EdgeStoreProvider } from '@/lib/edgestore'

import ConvexProvider from '@/components/providers/convex-provider'
import ThemeProvider from '@/components/providers/theme-provider'

import './globals.css'
import '@/components/quire/quire.css'

export const metadata: Metadata = {
  title: {
    default: 'Quire — your second brain',
    template: `%s | Quire`,
  },
  metadataBase: new URL('https://notedwebapp.vercel.app'),
  description:
    'Quire is a calm, connected workspace for your notes, ideas, projects and reading — powered by Convex.',
  keywords: [
    'Note Making',
    'Project Management',
    'Task Management',
    'Team Collaboration',
    'Digital Workspace',
  ],
  authors: [
    {
      name: 'abdtriedcoding',
      url: 'https://abdullahsidd.vercel.app',
    },
  ],
  creator: 'abdtriedcoding',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://notedwebapp.vercel.app',
    title: 'Quire',
    description:
      'Quire is a calm, connected workspace for your notes, ideas, projects and reading — powered by Convex.',
    siteName: 'Quire',
    images: [
      {
        url: '/thumbnail.png',
        width: 1200,
        height: 630,
        alt: 'Quire',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Quire',
    description:
      'Quire is a calm, connected workspace for your notes, ideas, projects and reading — powered by Convex.',
    images: ['/thumbnail.png'],
    creator: '@abdtriedcoding',
  },
  icons: [
    {
      url: '/quire.svg',
      href: '/quire.svg',
    },
  ],
}

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <ConvexAuthNextjsServerProvider>
      <html lang="en" suppressHydrationWarning>
        <head>
          <link rel="preconnect" href="https://fonts.googleapis.com" />
          <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
          <link
            href="https://fonts.googleapis.com/css2?family=Fraunces:ital,opsz,wght@0,9..144,400;0,9..144,550;0,9..144,600;0,9..144,650;0,9..144,700;1,9..144,500&family=Inter:wght@400;500;600;700&family=JetBrains+Mono:wght@400;600&display=swap"
            rel="stylesheet"
          />
        </head>
        <body className="antialiased">
          <ConvexProvider>
            <EdgeStoreProvider>
              <ThemeProvider
                attribute="class"
                defaultTheme="system"
                enableSystem
                disableTransitionOnChange
                storageKey="noted-theme"
              >
                <Toaster richColors theme="system" position="bottom-center" />
                {children}
                <Analytics />
                <SpeedInsights />
              </ThemeProvider>
            </EdgeStoreProvider>
          </ConvexProvider>
        </body>
      </html>
    </ConvexAuthNextjsServerProvider>
  )
}
