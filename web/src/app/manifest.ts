import type { MetadataRoute } from 'next';
import { SITE_NAME, SITE_TAGLINE } from '@/lib/seo';

/**
 * The web app manifest.
 *
 * Modest but not cosmetic. Two things read it: a phone browser, which uses it
 * for the name and colours when a reader adds the site to a home screen, and
 * Lighthouse, whose "installable" and best-practice checks are part of what a
 * technical SEO audit reports on. Without one, a saved lesson lands on the home
 * screen labelled with whatever the browser scraped from the title tag.
 *
 * `display: browser` rather than `standalone`, deliberately. A standalone
 * window takes away the address bar and the share button, and this is a site
 * whose whole distribution is people sending each other links to lessons.
 * Pretending to be an app would remove the one control that matters.
 *
 * The icons are the generated ones — `icon.tsx` and `apple-icon.tsx` draw the
 * same mark the nav wears, so there is no PNG in `public/` to keep in step.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: SITE_NAME,
    short_name: 'PM Codex',
    description: SITE_TAGLINE,
    start_url: '/',
    display: 'browser',
    // The tokens' values, as everywhere an ImageResponse or a manifest has to
    // state a colour it cannot read from tokens.css.
    background_color: '#fbf7f0', // --paper
    theme_color: '#fbf7f0',
    lang: 'en',
    categories: ['education', 'business', 'productivity'],
    // `src`, not `url` — a manifest icon follows the W3C manifest spec, which
    // is a different shape from the `icons` field in Next's Metadata object.
    icons: [
      { src: '/icon', sizes: '32x32', type: 'image/png' },
      { src: '/apple-icon', sizes: '180x180', type: 'image/png' },
    ],
  };
}
