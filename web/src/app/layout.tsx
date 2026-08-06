import type { Metadata } from 'next';
import { Fraunces, Inter, JetBrains_Mono } from 'next/font/google';
import './globals.css';

// M5 R1.3 asks for three families and no more: a display serif carrying the
// product's voice, a UI sans for everything interactive, and a mono whose job
// is to look like apparatus.
const display = Fraunces({ variable: '--font-display-stack', subsets: ['latin'], display: 'swap' });
const sans = Inter({ variable: '--font-sans-stack', subsets: ['latin'], display: 'swap' });
const mono = JetBrains_Mono({ variable: '--font-mono-stack', subsets: ['latin'], display: 'swap' });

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
