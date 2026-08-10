import Link from 'next/link';
import type { PublicLesson } from '@/lib/lessons';
import { sceneFallback } from '@/components/reader/scene-fallbacks';
import { volumeColour } from './volume-palette';

/** Arc types are stored as snake_case identifiers; readers get words. */
export const ARC_LABEL: Record<string, string> = {
  failure_recovery: 'Failure & recovery',
  investigation: 'Investigation',
  two_paths: 'Two paths',
  historical: 'Historical',
  teardown: 'Teardown',
  dilemma: 'Dilemma',
};

export function arcLabel(arc: string | null | undefined): string | null {
  if (!arc) return null;
  return ARC_LABEL[arc] ?? arc.replace(/_/g, ' ');
}

/** "8 minutes" from a frame count. See the note in `minutes` below. */
function minutes(frames: number): string {
  // Half a minute a frame, floored at two. Measured against lesson 1 read at a
  // normal pace, not derived from a word count — most frames are a single
  // bubble, so words-per-minute badly underestimates a comic.
  return `${Math.max(2, Math.round(frames * 0.5))} min`;
}

/**
 * The card art.
 *
 * An approved scene image if the opening frame has one, the same per-key
 * gradient the reader falls back to if it does not, and the volume colour
 * washed over either — so a lesson with no artwork yet is a duller card rather
 * than an empty one. The scene gets the reader's own desaturation treatment,
 * because a full-saturation photographic room next to flat UI reads as two
 * different media stuck together.
 */
function CardArt({ lesson, tall }: { lesson: PublicLesson; tall?: boolean }) {
  const c = volumeColour(lesson.volumeNumber);
  const gradient = sceneFallback(lesson.coverSceneKey ?? '');

  return (
    <div
      className={`relative overflow-hidden ${tall ? 'h-full min-h-56' : 'aspect-[16/10]'}`}
      style={{ backgroundColor: c.to }}
      aria-hidden
    >
      {lesson.coverUrl ? (
        <div
          className="absolute inset-0 bg-cover bg-center"
          style={{
            backgroundImage: `url("${lesson.coverUrl}")`,
            filter: 'saturate(55%) brightness(78%) contrast(92%)',
          }}
        />
      ) : (
        <div className="absolute inset-0" style={{ backgroundImage: gradient }} />
      )}
      {/* The volume wash. Multiply-free on purpose: a plain alpha overlay keeps
          the scene's floor band readable, which is what makes it look like a room. */}
      <div
        className="absolute inset-0"
        style={{
          background: `linear-gradient(150deg, ${c.from}66 0%, ${c.to}D9 100%)`,
        }}
      />
    </div>
  );
}

function Meta({ lesson }: { lesson: PublicLesson }) {
  const arc = arcLabel(lesson.arcType);
  return (
    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-dim">
      <span className="tabular-nums">{minutes(lesson.frameCount)}</span>
      <span aria-hidden className="opacity-40">·</span>
      <span className="tabular-nums">{lesson.frameCount} frames</span>
      {arc && (
        <>
          <span aria-hidden className="opacity-40">·</span>
          <span>{arc}</span>
        </>
      )}
    </div>
  );
}

/** One lesson in the grid. */
export function LessonCard({ lesson }: { lesson: PublicLesson }) {
  const c = volumeColour(lesson.volumeNumber);
  return (
    <Link
      href={`/lessons/${lesson.id}`}
      className="group flex flex-col overflow-hidden rounded-2xl border border-edge bg-chrome/40 transition-all hover:-translate-y-0.5 hover:border-dim/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <CardArt lesson={lesson} />
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="eyebrow" style={{ color: c.from }}>
          {lesson.volumeNumber ? `Vol ${lesson.volumeNumber}` : 'Unplaced'}
          {lesson.moduleTitle ? ` · ${lesson.moduleTitle}` : ''}
        </div>
        <h3 className="display text-[17px] leading-snug text-ink transition-colors group-hover:text-accent">
          {lesson.number != null && (
            // The trailing space is load-bearing. Without it the heading's
            // accessible name is "01The Users Who Aren't There" — the visual gap
            // is a margin, and a margin is not a word boundary.
            <span className="mr-1.5 font-mono text-[13px] tabular-nums text-dim">
              {String(lesson.number).padStart(2, '0')}{' '}
            </span>
          )}
          {lesson.title}
        </h3>
        {lesson.premise && (
          <p className="line-clamp-2 text-[13px] leading-relaxed text-dim">{lesson.premise}</p>
        )}
        <div className="mt-auto pt-1">
          <Meta lesson={lesson} />
        </div>
      </div>
    </Link>
  );
}

/**
 * The featured lesson, at the top of the homepage.
 *
 * Same data as a card, twice the width, and the premise unclamped — a hero whose
 * only difference is scale is just a big card, and the premise is the sentence
 * that actually decides whether someone starts reading.
 */
export function LessonHero({ lesson }: { lesson: PublicLesson }) {
  const c = volumeColour(lesson.volumeNumber);
  return (
    <Link
      href={`/lessons/${lesson.id}`}
      className="group grid overflow-hidden rounded-3xl border border-edge bg-chrome/40 transition-all hover:border-dim/50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent md:grid-cols-[1.1fr_1fr]"
    >
      <CardArt lesson={lesson} tall />
      <div className="flex flex-col gap-4 p-6 md:p-8">
        <div className="flex items-center gap-3">
          <span
            className="rounded-full px-2.5 py-1 text-[11px] font-medium"
            style={{ background: c.tint, color: c.from }}
          >
            Start here
          </span>
          <span className="eyebrow">
            {lesson.volumeNumber ? `Vol ${lesson.volumeNumber} · ${lesson.volumeTitle ?? ''}` : 'Unplaced'}
          </span>
        </div>
        <h2 className="display text-2xl leading-tight text-ink md:text-[28px]">
          {lesson.title}
        </h2>
        {lesson.premise && (
          <p className="text-sm leading-relaxed text-dim md:text-[15px]">{lesson.premise}</p>
        )}
        <div className="mt-auto flex items-center justify-between gap-4 pt-2">
          <Meta lesson={lesson} />
          <span className="text-sm font-medium text-accent transition-transform group-hover:translate-x-0.5">
            Read →
          </span>
        </div>
      </div>
    </Link>
  );
}
