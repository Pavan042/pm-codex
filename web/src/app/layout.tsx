import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, IBM_Plex_Mono, Newsreader } from 'next/font/google';
import './globals.css';

/**
 * Three families, each with a job — the design handoff's type section.
 *
 *   Bricolage Grotesque  display and UI. Headings at 800, controls at 600–700.
 *   IBM Plex Mono        meta and data. Apparatus, never content.
 *   Newsreader           narration, questions, editorial asides. Italic narrates.
 *
 * Self-hosted by next/font rather than loaded from fonts.googleapis.com, which
 * is what the handoff asks for in production: no third-party connection on
 * first paint, no layout shift, and no request to Google from the reader's
 * browser. The weights listed are exactly the ones tokens.json uses; adding a
 * weight to the design means adding it here too.
 */
const display = Bricolage_Grotesque({
  variable: '--font-display-stack',
  subsets: ['latin'],
  weight: ['400', '600', '700', '800'],
  display: 'swap',
});

const mono = IBM_Plex_Mono({
  variable: '--font-mono-stack',
  subsets: ['latin'],
  weight: ['400', '500', '600'],
  display: 'swap',
});

const editorial = Newsreader({
  variable: '--font-editorial-stack',
  subsets: ['latin'],
  weight: ['400', '600'],
  style: ['normal', 'italic'],
  display: 'swap',
});

/**
 * Zoom stays available, explicitly.
 *
 * Next's default already permits it, but the player is a fixed-aspect stage on a
 * phone: at 375px wide the 16:9 box is about 190px tall, and pinching to read a
 * data card is a reasonable thing to want. Stating it here means nobody later
 * adds `maximum-scale=1` for a keyboard-jump fix and silently takes that away —
 * which is the usual way this accessibility regression arrives.
 */
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  maximumScale: 5,
  userScalable: true,
  themeColor: '#fbf7f0',
};

export const metadata: Metadata = {
  title: "The Product Manager's Codex",
  description: 'Product judgment, one short illustrated story at a time.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${mono.variable} ${editorial.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
