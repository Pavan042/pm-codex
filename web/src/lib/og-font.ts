/**
 * Real typefaces for the generated share images.
 *
 * `ImageResponse` renders through Satori, which does not read the page's
 * stylesheet and does not know about `next/font`. Given no font, it falls back
 * to one regular-weight face — so `fontWeight: 800` on a 64px headline renders
 * at 400 and the card looks like an unstyled draft. For a tab icon that is
 * fine, and `icon.tsx` says so; for the image that represents every lesson on
 * LinkedIn, it is the whole impression.
 *
 * Satori also cannot read `woff2`, which is the only format `next/font` keeps
 * on disk, so the files it needs have to be fetched. Hence the User-Agent
 * below: Google Fonts serves `woff2` to anything modern and plain `truetype` to
 * an old browser, and truetype is what Satori parses.
 *
 * FAILING SOFT IS THE POINT. This runs at build time and touches the network,
 * and a share image is not worth failing a deploy over — an unreachable
 * fonts.googleapis.com returns null here, `ImageResponse` omits the `fonts`
 * option, and the card renders in the fallback face rather than not at all.
 */

type Face = { name: string; data: ArrayBuffer; weight: 400 | 600 | 800; style: 'normal' };

/**
 * The family name the cards ask for.
 *
 * Exported so a card cannot name a family this module did not load — a
 * `fontFamily` string that matches nothing makes Satori fall back silently,
 * which looks exactly like the fetch having failed and is much harder to spot.
 */
export const OG_FONT_FAMILY = 'Bricolage Grotesque';

/**
 * A UA old enough that Google Fonts stops being clever.
 *
 * The version numbers are the load-bearing part; the string only has to be one
 * Google's format sniffing classifies as pre-woff2.
 */
const ANCIENT_UA =
  'Mozilla/5.0 (Windows NT 10.0; rv:1.0) Gecko/20100101 Firefox/1.0';

async function loadFace(
  family: string,
  weight: 400 | 600 | 800,
): Promise<Face | null> {
  try {
    const spec = `${family.replace(/ /g, '+')}:wght@${weight}`;
    const css = await fetch(`https://fonts.googleapis.com/css2?family=${spec}`, {
      headers: { 'User-Agent': ANCIENT_UA },
      // Fetched once per build rather than once per image: twenty-six lesson
      // cards asking Google for the same two files would be twenty-six requests
      // for one answer.
      cache: 'force-cache',
    }).then((r) => (r.ok ? r.text() : ''));

    const url = /src:\s*url\(([^)]+)\)/.exec(css)?.[1];
    if (!url) return null;

    const res = await fetch(url, { cache: 'force-cache' });
    if (!res.ok) return null;

    return { name: family, data: await res.arrayBuffer(), weight, style: 'normal' };
  } catch {
    return null;
  }
}

/**
 * The two weights the cards use, or an empty list.
 *
 * All or nothing per face, but not per card: if the bold arrives and the
 * regular does not, Satori simply has no regular and synthesises from what it
 * has, which is better than dropping both.
 */
export async function ogFonts(): Promise<Face[]> {
  const faces = await Promise.all([
    loadFace(OG_FONT_FAMILY, 800),
    loadFace(OG_FONT_FAMILY, 400),
  ]);
  return faces.filter((f): f is Face => f !== null);
}
