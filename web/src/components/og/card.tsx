import type { ReactElement } from 'react';

/**
 * The one share card, filled in differently.
 *
 * Two routes draw it — the site's own card and a per-lesson card — and they
 * must be the same card: a link to the homepage and a link to a lesson landing
 * in the same LinkedIn feed should read as one publication. Two copies of this
 * layout would have diverged by the second change to either.
 *
 * SATORI, NOT A BROWSER. `ImageResponse` renders through Satori, which
 * implements a deliberate subset of CSS, and three of its rules shape
 * everything below:
 *
 *   every element that contains more than one child needs an explicit
 *   `display: flex` — there is no block layout to fall back on
 *   there is no cascade and no stylesheet, so every value is inline
 *   text does not shrink to fit, so sizes are chosen against real content
 *
 * The colours are the tokens' values written out. Same exception `icon.tsx`
 * documents and for the same reason: an ImageResponse cannot reach tokens.css,
 * so this is the one place raw hex is allowed — and it is named here rather
 * than left bare at each use.
 */

export const INK = '#14110f';
export const PAPER = '#fbf7f0';
export const AMBER = '#f0b429';
/** Paper at 62%, for the supporting lines. */
export const DIM = 'rgba(251, 247, 240, 0.62)';

/** 1200x630 — the size every platform crops from. */
export const OG_SIZE = { width: 1200, height: 630 };

export type OgCardProps = {
  /** Small amber line above the headline: volume, topic, depth. */
  eyebrow?: string | null;
  /** The headline. Sized against its own length — see below. */
  title: string;
  /** One supporting sentence under the headline. */
  body?: string | null;
  /** Top-right, uppercase: the fact worth stating before the title is read. */
  badge?: string | null;
  /** The line beside the amber rule at the foot. */
  strapline?: string;
  /** Set when a real typeface loaded; undefined falls back to Satori's own. */
  fontFamily?: string;
};

export function OgCard({
  eyebrow,
  title,
  body,
  badge,
  strapline = 'Product judgment, one illustrated story at a time',
  fontFamily,
}: OgCardProps): ReactElement {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: INK,
        color: PAPER,
        padding: '64px 72px',
        fontFamily,
        // Satori has no default `box-sizing: border-box` and no cascade, so
        // without this the padding is added to 1200x630 rather than taken from it.
        boxSizing: 'border-box',
      }}
    >
      {/* ------------------------------------------------------------ head */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
        <div
          style={{
            width: 52,
            height: 52,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            background: AMBER,
            color: INK,
            borderRadius: 12,
            fontSize: 25,
            fontWeight: 800,
            letterSpacing: '-0.04em',
          }}
        >
          PC
        </div>
        <div style={{ display: 'flex', fontSize: 25, fontWeight: 800, letterSpacing: '-0.02em' }}>
          The PM Codex
        </div>
        {badge && (
          <div
            style={{
              display: 'flex',
              marginLeft: 'auto',
              fontSize: 19,
              color: DIM,
              letterSpacing: '0.06em',
              textTransform: 'uppercase',
            }}
          >
            {badge}
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------ body */}
      <div style={{ display: 'flex', flexDirection: 'column' }}>
        {eyebrow && (
          <div
            style={{
              display: 'flex',
              fontSize: 21,
              color: AMBER,
              letterSpacing: '0.1em',
              textTransform: 'uppercase',
              marginBottom: 22,
            }}
          >
            {eyebrow}
          </div>
        )}
        <div
          style={{
            display: 'flex',
            /*
             * 68px, dropping to 52px once the headline runs long.
             *
             * Satori will not shrink text to fit — an over-long headline
             * overflows the card and is clipped, which is the failure mode this
             * one threshold exists to prevent. Lesson titles in this library
             * run from a single word to a dozen, and 42 characters is where the
             * larger size stops fitting on two lines.
             */
            fontSize: title.length > 42 ? 52 : 68,
            fontWeight: 800,
            lineHeight: 1.08,
            letterSpacing: '-0.03em',
            // An explicit cap is what makes Satori wrap rather than run off the
            // edge. 1000px leaves the right margin the head row establishes.
            maxWidth: 1000,
          }}
        >
          {title}
        </div>
        {body && (
          <div
            style={{
              display: 'flex',
              marginTop: 24,
              fontSize: 26,
              lineHeight: 1.42,
              color: DIM,
              maxWidth: 900,
            }}
          >
            {body}
          </div>
        )}
      </div>

      {/* ------------------------------------------------------------ foot */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 20 }}>
        {/* The amber rule the whole site is built on. */}
        <div style={{ display: 'flex', width: 88, height: 5, background: AMBER }} />
        <div style={{ display: 'flex', fontSize: 21, color: DIM }}>{strapline}</div>
      </div>
    </div>
  );
}
