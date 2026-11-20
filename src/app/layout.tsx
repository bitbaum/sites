import type { ReactNode } from 'react';
import './globals.css';
import { resolveRequest } from '@/lib/resolve';

export default async function RootLayout({ children }: { children: ReactNode }) {
  const r = await resolveRequest();
  const lang = r.kind === 'site' ? r.site.settings.lang : 'en';
  return (
    <html lang={lang}>
      <body className="flex min-h-screen flex-col">{children}</body>
    </html>
  );
}
