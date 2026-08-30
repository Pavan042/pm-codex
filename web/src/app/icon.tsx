import { ImageResponse } from 'next/og';

/**
 * The tab icon, drawn rather than shipped.
 *
 * It is the same mark the nav wears — amber PC on ink, in the same rounded
 * square — and generating it means the two cannot drift: there is no PNG
 * sitting in `public/` that someone has to remember to re-export when the mark
 * changes. `apple-icon.tsx` beside this one draws the same thing larger.
 *
 * No custom font is loaded. A webfont would have to be fetched and embedded on
 * every generation for two letters at 16px, where the system sans is
 * indistinguishable; the wordmark next to it in the page is the real typeface.
 */
export const size = { width: 32, height: 32 };
export const contentType = 'image/png';

export default function Icon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          // The literals are the tokens' values. tokens.css is not reachable
          // from an ImageResponse, which runs in the edge runtime with no
          // stylesheet — so these two are the one honest exception to the
          // no-raw-hex rule, and they are named here rather than left bare.
          background: '#14110f', // --ink
          color: '#f0b429', //      --amber
          fontSize: 15,
          fontWeight: 800,
          letterSpacing: '-0.04em',
          borderRadius: 7,
        }}
      >
        PC
      </div>
    ),
    size,
  );
}
