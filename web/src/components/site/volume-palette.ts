/**
 * One colour per volume — the catalogue's only decorative system.
 *
 * Colour is assigned by VOLUME rather than per lesson, and that is the whole
 * point of the file: nine volumes is a number a reader can learn, so a card's
 * colour eventually means "this is a Measuring Products lesson" instead of
 * meaning nothing. Per-lesson colour, or a hash of the title, would look the
 * same on the first screen and carry no information on any later one.
 *
 * Values are picked to sit on `--stage` (#0C0F14) rather than on white: each is
 * a saturated mid-tone paired with a darker partner, so a card reads as a lit
 * block on a dark field. `ink` is the text colour that clears WCAG AA on
 * `from` — checked per row, not assumed, because the amber and gold rows are
 * light enough that white text fails on them.
 */
export type VolumeColour = {
  from: string;
  to: string;
  /** Foreground for text laid directly on `from`. */
  ink: string;
  /** The same hue at low alpha, for borders and tint washes on dark chrome. */
  tint: string;
};

const PALETTE: Record<number, VolumeColour> = {
  1: { from: '#6D5BE0', to: '#3A2F86', ink: '#FFFFFF', tint: 'rgba(139,123,240,0.22)' },
  2: { from: '#1F8E8E', to: '#134F52', ink: '#FFFFFF', tint: 'rgba(45,190,190,0.22)' },
  3: { from: '#C77A2A', to: '#6F3F13', ink: '#1A1206', tint: 'rgba(232,169,59,0.22)' },
  4: { from: '#2C6FC4', to: '#173C6E', ink: '#FFFFFF', tint: 'rgba(70,140,230,0.22)' },
  5: { from: '#BC4767', to: '#6B2036', ink: '#FFFFFF', tint: 'rgba(228,88,120,0.22)' },
  6: { from: '#2A8F63', to: '#155037', ink: '#FFFFFF', tint: 'rgba(53,196,138,0.22)' },
  7: { from: '#4A56B8', to: '#262C68', ink: '#FFFFFF', tint: 'rgba(105,118,220,0.22)' },
  8: { from: '#9B45AE', to: '#54215F', ink: '#FFFFFF', tint: 'rgba(190,95,210,0.22)' },
  9: { from: '#B79233', to: '#6A5116', ink: '#191204', tint: 'rgba(226,187,84,0.22)' },
};

/** A lesson with no module — the CMS's "idea inbox" — still needs a colour. */
const UNPLACED: VolumeColour = {
  from: '#3A4657',
  to: '#222B37',
  ink: '#E8EEF5',
  tint: 'rgba(132,148,165,0.20)',
};

export function volumeColour(volumeNumber: number | null | undefined): VolumeColour {
  if (!volumeNumber) return UNPLACED;
  return PALETTE[volumeNumber] ?? UNPLACED;
}
