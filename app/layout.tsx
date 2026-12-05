import type { Metadata, Viewport } from 'next';
import { Bebas_Neue, Figtree } from 'next/font/google';
import './globals.css';

const display = Bebas_Neue({ weight: '400', subsets: ['latin'], variable: '--font-display' });
const body = Figtree({ subsets: ['latin'], variable: '--font-body' });

export const metadata: Metadata = {
  title: 'C127 Hub',
  description: 'One place for Commission 127 families, churches, coaches and follow-up. Demo with sample data.',
  robots: { index: false, follow: false },
  // On a phone's home screen the hub opens full screen under this name.
  appleWebApp: { capable: true, title: 'C127 Hub', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
  other: { 'apple-mobile-web-app-capable': 'yes' },
};

// viewportFit lets the dark top bar run up behind the notch; the bars add their own safe-area padding.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#262626',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${display.variable} ${body.variable}`}>
      <body className="font-sans">{children}</body>
    </html>
  );
}
