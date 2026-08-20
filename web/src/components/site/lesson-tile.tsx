import Link from 'next/link';
import type { PublicLesson } from '@/lib/lessons';
import { sceneFallback } from '@/components/reader/scene-fallbacks';
import { volumeColour } from './volume-palette';
import { arcLabel } from './lesson-card';

/**
 * Depth, in words.
 *
 * `lessons.difficulty` is `L100`..`L700` — the schema's own vocabulary and what
 * the volume ranges are written in. The codes are precise and mean nothing to a
 * reader on their first visit, so each gets one word. THESE WORDS ARE AN
 * EDITORIAL CHOICE, not something the schema dictates: change them here and the
 * whole site follows, because nothing else names a level.
 */
export const DEPTH_LABEL: Record<string, string> = {
  L100: 'Foundations',
  L200: 'Core',
  L300: 'Practitioner',
  L400: 'Advanced',
  L500: 'Strategic',
  L600: 'Leadership',
  L700: 'Executive',
};

/** A range like `L300-L500` is filtered by where it STARTS. */
export function depthKey(difficulty: string | null | undefined): string | null {
  if (!difficulty) return null;
  return difficulty.split('-')[0];
}

export function depthLabel(difficulty: string | null | undefined): string | null {
  const k = depthKey(difficulty);
  if (!k) return null;
  return DEPTH_LABEL[k] ?? k;
}

/**
 * The dense grid tile — the homepage's main unit.
 *
 * Deliberately smaller and quieter than `LessonCard`: at four columns the
 * premise does not fit and would be clipped mid-sentence anyway, so the tile
 * carries only what distinguishes one lesson from another at a glance — the
 * volume colour, the title, and the depth. Browsing is the job here; the card
 * is for when there is room to persuade.
 */
export function LessonTile({ lesson }: { lesson: PublicLesson }) {
  const c = volumeColour(lesson.volumeNumber);
  const depth = depthLabel(lesson.difficulty);
  const arc = arcLabel(lesson.arcType);

  return (
    <Link
      href={`/lessons/${lesson.id}`}
      // NO `title` attribute. It was set to the premise, to give the terse tile
      // a hover tooltip — and a title overrides the link's accessible NAME, so
      // every tile announced itself to a screen reader as a full sentence of
      // premise instead of the lesson's title. A tooltip is invisible to
      // keyboard and touch anyway, so it was costing the name and buying almost
      // nothing. The premise is on the card and the hero; the tile is for
      // scanning.
      // min-h is not belt-and-braces: at two columns on a 375px screen the
      // 16:9 box is 87px tall and the badge row, a two-line title and the
      // module line need ~130. The tile is overflow-hidden, so the excess was
      // being cut off with scrollHeight still reporting no overflow — invisible
      // to every check except measuring the children.
      className="group relative flex aspect-[16/9] min-h-[136px] flex-col justify-end overflow-hidden rounded-xl border border-white/5 transition-all hover:-translate-y-0.5 hover:border-white/20 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      style={{ backgroundColor: c.to }}
    >
      {/* Artwork, if the opening scene has been drawn; that scene's reader
          gradient if it has not. Either way the volume wash goes over the top,
          so an undrawn lesson is a duller tile rather than a hole in the grid. */}
      {lesson.coverUrl ? (
        <div
          aria-hidden
          className="absolute inset-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-105"
          style={{
            backgroundImage: `url("${lesson.coverUrl}")`,
            filter: 'saturate(45%) brightness(70%) contrast(92%)',
          }}
        />
      ) : (
        <div
          aria-hidden
          className="absolute inset-0"
          style={{ backgroundImage: sceneFallback(lesson.coverSceneKey ?? '') }}
        />
      )}
      <div
        aria-hidden
        className="absolute inset-0"
        style={{ background: `linear-gradient(165deg, ${c.from}59 0%, ${c.to}F2 78%)` }}
      />

      <div className="relative flex items-start justify-between gap-2 px-3 pt-3">
        {lesson.number != null && (
          <span className="rounded bg-black/25 px-1.5 py-0.5 font-mono text-[10px] tabular-nums text-white/70">
            {String(lesson.number).padStart(2, '0')}
          </span>
        )}
        {depth && (
          <span
            className="rounded px-1.5 py-0.5 text-[10px] font-medium"
            style={{ background: 'rgba(0,0,0,0.25)', color: 'rgba(255,255,255,0.75)' }}
          >
            {depth}
          </span>
        )}
      </div>

      <div className="relative mt-auto px-3 pb-3 pt-4">
        <h3 className="display text-[15px] leading-tight text-white drop-shadow-sm">
          {lesson.title}
        </h3>
        <p className="mt-1 truncate text-[11px] text-white/55">
          {lesson.moduleTitle ?? 'Unplaced'}
          {arc ? ` · ${arc}` : ''}
        </p>
      </div>
    </Link>
  );
}
