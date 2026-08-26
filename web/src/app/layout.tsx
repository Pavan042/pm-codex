import type { Metadata, Viewport } from 'next';
import { Fraunces, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

// M5 R1.3 asks for three families and no more: a display serif carrying the
// product's voice, a UI sans for everything interactive, and a mono whose job
// is to look like apparatus.
const display = Fraunces({ variable: '--font-display-stack', subsets: ['latin'], display: 'swap' });
const sans = Inter({ variable: '--font-sans-stack', subsets: ['latin'], display: 'swap' });
const mono = JetBrains_Mono({ variable: '--font-mono-stack', subsets: ['latin'], display: 'swap' });

/**
 * Zoom stays available, explicitly.
 *
 * Next's default already permits it, but the reader is a fixed-aspect stage on a
 * phone: at 375px wide the 16:9 box is about 190px tall, and pinching to read a
 * framework card is a reasonable thing to want. Stating it here means nobody
 * later adds `maximum-scale=1` for a keyboard-jump fix and silently takes that
 * away — which is the usual way this accessibility regression arrives.
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
};

export const metadata: Metadata = {
  title: "The Product Manager's Codex",
  description: 'Product judgment, one short illustrated story at a time.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${sans.variable} ${mono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-stage text-ink">{children}</body>
    </html>
  );
}
