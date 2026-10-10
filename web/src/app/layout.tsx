import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Geist, Geist_Mono, IBM_Plex_Mono, Newsreader } from 'next/font/google';
import { GoogleAnalytics } from '@next/third-parties/google';
import { Analytics } from '@vercel/analytics/next';
import { SpeedInsights } from '@vercel/speed-insights/next';
import { ReturnTracker } from '@/components/return-tracker';
import { SITE_URL } from '@/lib/site';
import { AUTHOR, SITE_NAME, SITE_TAGLINE } from '@/lib/seo';
import './globals.css';
import './site.css';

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
 * The public site's two families, from the October 2026 redesign (v5).
 *
 *   Geist       display and UI, headings at 700, body at 400.
 *   Geist Mono  figures and meta: lesson numbers, minutes, the meter.
 *
 * The three above stay because the CMS is still set in them. The public pages
 * and the player read these through `--site-sans` / `--site-mono` (site.css),
 * so the CMS does not change face.
 */
const siteSans = Geist({
  variable: '--font-site-sans',
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  display: 'swap',
});

const siteMono = Geist_Mono({
  variable: '--font-site-mono',
  subsets: ['latin'],
  weight: ['400', '500'],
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
  /**
   * `metadataBase` is what makes every other absolute URL on the site correct.
   * Without it Next resolves Open Graph and canonical URLs against localhost
   * and warns at build; with it, one env var moves the whole site to a real
   * domain. See lib/site.ts.
   */
  metadataBase: new URL(SITE_URL),
  title: {
    default: SITE_NAME,
    // Pages set their own title; this frames it without each one repeating the
    // site name and drifting in how it does so.
    template: `%s — ${SITE_NAME}`,
  },
  /*
   * The fallback description, for any page that does not write its own.
   *
   * Every page that matters now does — the homepage, the catalogue and each
   * lesson — so this is genuinely a fallback rather than the site's pitch. It
   * says what the site is rather than repeating the tagline verbatim, because a
   * description identical to the title tells a search result nothing it does not
   * already have.
   */
  description:
    'A product management curriculum where every lesson is a short illustrated ' +
    'story: one real product decision, told in frames, with the call left to you.',
  applicationName: SITE_NAME,
  authors: [{ name: AUTHOR.name, url: AUTHOR.url }],
  creator: AUTHOR.name,
  publisher: AUTHOR.name,
  /**
   * What a crawler is allowed to show, said out loud.
   *
   * The defaults are already index/follow, so the first two lines change
   * nothing — they are here because the three `googleBot` values below do, and
   * an object that sets only the unusual half reads as if the ordinary half
   * were in doubt.
   *
   *   max-image-preview: 'large'   without it Google shows a thumbnail at most,
   *                                and for a site whose every page is
   *                                illustrated, the large preview IS the pitch.
   *   max-snippet: -1              no cap on the description length in a result
   *   max-video-preview: -1        stated for completeness; nothing here is video
   */
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1,
    },
  },
  /**
   * The RSS feed, discoverable rather than merely present.
   *
   * This is the `<link rel="alternate">` a reader's browser extension and every
   * feed-reader "find the feed" button look for. A feed nothing announces is a
   * feed only someone who guesses the path can subscribe to.
   */
  alternates: {
    types: {
      'application/rss+xml': [{ url: '/feed.xml', title: `${SITE_NAME} — new lessons` }],
    },
  },
  openGraph: {
    type: 'website',
    siteName: SITE_NAME,
    title: SITE_NAME,
    description: SITE_TAGLINE,
    url: SITE_URL,
    // Stated because Open Graph has no default and some scrapers assume none
    // rather than assuming English.
    locale: 'en_US',
  },
  twitter: {
    card: 'summary_large_image',
    title: SITE_NAME,
    description: SITE_TAGLINE,
  },
  category: 'education',
};

/**
 * Analytics, on every page including the player.
 *
 * TWO DESTINATIONS BECAUSE THEY FAIL DIFFERENTLY, not for two dashboards.
 * Vercel is cookieless — a hash of the request, discarded after 24 hours, no IP
 * kept — so it keeps counting a reader who declines a consent banner. GA4 sets
 * cookies and is the layer a consent decision governs. What each one records is
 * defined in one place, `lib/analytics.ts`.
 *
 * `<GoogleAnalytics>` rather than the raw gtag snippet: same tag, but it loads
 * with Next's Script strategy so it cannot block first paint, and it survives
 * client-side navigation, which a hand-placed <script> in a layout does not.
 *
 * The ID comes from the environment, so a local `next dev` sends nothing to
 * production analytics unless someone deliberately sets it. `<SpeedInsights>`
 * reports Core Web Vitals from real readers rather than from a lab.
 */
const GA_ID = process.env.NEXT_PUBLIC_GA_ID;

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      className={`${display.variable} ${mono.variable} ${editorial.variable} ${siteSans.variable} ${siteMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        {/* The first focusable thing on every page. Pages whose `main` carries
            id="main" get a working jump past the navigation. */}
        <a className="skip-link" href="#main">Skip to content</a>
        {children}
        <ReturnTracker />
        <Analytics />
        <SpeedInsights />
      </body>
      {GA_ID && <GoogleAnalytics gaId={GA_ID} />}
    </html>
  );
}
