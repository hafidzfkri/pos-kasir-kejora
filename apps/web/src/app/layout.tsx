import type { Metadata } from 'next';
import { Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
});

const jetbrains = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  variable: '--font-mono',
});

export const metadata: Metadata = {
  title: 'Kasir Kejora — Modern Retail POS & Management',
  description: 'Sistem Point of Sale & Manajemen Ritel Terintegrasi untuk Minimarket Kejora',
  manifest: '/manifest.json',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning className={`${inter.variable} ${jetbrains.variable}`}>
      <body
        suppressHydrationWarning
        className="font-sans bg-background text-foreground antialiased selection:bg-[#E87532]/20 selection:text-[#C65B25]"
      >
        {children}
      </body>
    </html>
  );
}
