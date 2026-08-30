import { ImageResponse } from 'next/og';

/**
 * The home-screen icon, for a lesson saved to a phone.
 *
 * 180×180 is the size iOS asks for. It is the same mark as `icon.tsx`, scaled —
 * but NOT edge-to-edge rounded: iOS applies its own mask, so a shape already
 * rounded to its own corners gets rounded twice and reads as a shrunken sticker.
 * The square is inset instead, which is what the platform expects.
 */
export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: '#14110f', // --ink
          color: '#f0b429', //      --amber
          fontSize: 82,
          fontWeight: 800,
          letterSpacing: '-0.04em',
        }}
      >
        PC
      </div>
    ),
    size,
  );
}
