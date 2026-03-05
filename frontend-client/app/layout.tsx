import './globals.css'
import type { ReactNode } from 'react'

export const metadata = {
  title: 'Agentic RAG',
  description: 'Agentic RAG split frontend',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  )
}
