import type { ReactNode } from 'react';
import './globals.css';
import { site } from '@/site';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={site.settings.lang}>
      <body className="flex min-h-screen flex-col">{children}</body>
    </html>
  );
}
