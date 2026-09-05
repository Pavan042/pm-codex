'use client';

/**
 * The lesson shelf and its filters.
 *
 * The only interactive part of the homepage, so it is the only part that ships
 * JavaScript. Filtering is client-side over an array the server already sent —
 * 27 cards is far below the point where anything cleverer than `filter` earns
 * its complexity, and doing it on the client keeps the shelf instant.
 *
 * TWO CONFIGURATIONS, ONE COMPONENT. The homepage shows shape alone and leaves
 * the URL untouched; the catalogue adds a volume row and mirrors both filters
 * into the query string. That second behaviour is not new — the catalogue this
 * shelf replaced filtered on `?volume=` and `?arc=` as plain links, so a
 * filtered view could be linked to and bookmarked. Those exact parameter names
 * are kept, so links made against the old catalogue still resolve. Holding the filters in
 * component state alone silently dropped that, along with volume itself.
 *
 * The URL is WRITTEN here but not READ: the page reads `searchParams` on the
 * server and hands the result down as `initial*`. Reading it in the client would
 * mean `useSearchParams`, which drags a Suspense boundary in with it for a value
 * the server already had.
 */
import { useCallback, useMemo, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ShelfLesson } from '@/lib/codex/library';
import type { Shape } from '@/lib/codex/types';
import { arcFromShape, roman, topicSlug } from '@/lib/codex/taxonomy';
import { lessonPath } from '@/lib/seo';
import { sceneFallback } from '@/lib/codex/scene-fallbacks';
import { record } from '@/lib/analytics';

export type ShelfVolume = { number: number; title: string; published: number };

export function Shelf({
  lessons,
  shapes,
  volumes,
  surface = 'home',
  syncUrl = false,
  pageSize,
  initialShape = null,
  initialVolume = null,
}: {
  lessons: ShelfLesson[];
  shapes: { name: Shape; count: number }[];
  /**
   * Volumes to offer, or omitted for a shape-only shelf.
   *
   * The caller passes only volumes that actually have published lessons. That
   * is the rule the old catalogue wrote down and this keeps: a rail offering
   * eight filters which all return "nothing here" describes the seed data
   * rather than the curriculum a reader can read.
   */
  volumes?: ShelfVolume[];
  /** Which page this shelf is on. Reported, and nothing else. */
  surface?: 'home' | 'catalogue';
  /** Mirror the filters into `?volume=` and `?arc=`. */
  syncUrl?: boolean;
  /**
   * Show this many cards at a time, revealing another batch on request.
   *
   * For the homepage, where the shelf is one section of a long page and 26
   * cards buried the four sections under it. Omitted on the catalogue, whose
   * whole job is to show everything at once.
   */
  pageSize?: number;
  initialShape?: Shape | null;
  initialVolume?: number | null;
}) {
  const router = useRouter();
  const [shape, setShape] = useState<Shape | null>(initialShape);
  const [volume, setVolume] = useState<number | null>(initialVolume);
  const [count, setCount] = useState(pageSize ?? Infinity);

  const shown = useMemo(
    () =>
      lessons.filter(
        (l) =>
          (shape == null || l.shape === shape) &&
          (volume == null || l.volumeNumber === volume),
      ),
    [lessons, shape, volume],
  );

  const apply = useCallback(
    (next: { shape?: Shape | null; volume?: number | null }) => {
      const s = next.shape === undefined ? shape : next.shape;
      const v = next.volume === undefined ? volume : next.volume;
      setShape(s);
      setVolume(v);
      // Back to the first batch. Keeping the old count would mean pressing a
      // filter that matches nine lessons and being shown twelve of them.
      setCount(pageSize ?? Infinity);

      // Reported with the count it produced, so "which filters find nothing"
      // is answerable without joining anything together afterwards.
      const changed = next.shape !== undefined ? 'shape' : 'volume';
      record({
        name: 'filter_apply',
        filter_type: changed,
        filter_value: String((changed === 'shape' ? s : v) ?? 'all'),
        result_count: lessons.filter(
          (l) => (s == null || l.shape === s) && (v == null || l.volumeNumber === v),
        ).length,
        surface,
      });
      if (!syncUrl) return;

      const q = new URLSearchParams();
      if (v != null) q.set('volume', String(v));
      // The arc key, not the display name — see arcFromShape.
      const arc = arcFromShape(s);
      if (arc) q.set('arc', arc);
      const qs = q.toString();
      // `replace`, not `push`: flipping through six filters should not bury the
      // page the reader arrived from under six history entries. `scroll: false`
      // keeps the shelf where it is instead of jumping to the top of the page.
      router.replace(qs ? `/lessons?${qs}` : '/lessons', { scroll: false });
    },
    [router, shape, volume, syncUrl, pageSize, lessons, surface],
  );

  /**
   * Counts on the pills answer "how many would I get if I pressed this", so
   * each one counts against every filter EXCEPT itself. A count that ignored
   * the other row would promise eleven lessons and deliver two.
   */
  const shapeCount = (name: Shape) =>
    lessons.filter(
      (l) => l.shape === name && (volume == null || l.volumeNumber === volume),
    ).length;
  const volumeCount = (n: number) =>
    lessons.filter(
      (l) => l.volumeNumber === n && (shape == null || l.shape === shape),
    ).length;

  /** The catalogue, filtered the same way this shelf currently is. */
  const allQuery = new URLSearchParams();
  if (volume != null) allQuery.set('volume', String(volume));
  const allArc = arcFromShape(shape);
  if (allArc) allQuery.set('arc', allArc);
  const allHref = allQuery.toString() ? `/lessons?${allQuery}` : '/lessons';

  const allShapesCount =
    volume == null ? lessons.length : lessons.filter((l) => l.volumeNumber === volume).length;
  const allVolumesCount =
    shape == null ? lessons.length : lessons.filter((l) => l.shape === shape).length;

  return (
    <>
      <div className="hm-filter hm-pad" id="lessons">
        <span className="hm-filter-label">Browse by shape</span>
        <button
          type="button"
          className="hm-pill"
          data-active={shape === null ? 'true' : undefined}
          onClick={() => apply({ shape: null })}
        >
          All <em>{allShapesCount}</em>
        </button>
        {shapes.map((s) => (
          <button
            key={s.name}
            type="button"
            className="hm-pill"
            data-active={shape === s.name ? 'true' : undefined}
            onClick={() => apply({ shape: shape === s.name ? null : s.name })}
          >
            {s.name} <em>{shapeCount(s.name)}</em>
          </button>
        ))}
      </div>

      {volumes && volumes.length > 0 && (
        <div className="hm-filter hm-filter--sub hm-pad">
          <span className="hm-filter-label">Volume</span>
          <button
            type="button"
            className="hm-pill"
            data-active={volume === null ? 'true' : undefined}
            onClick={() => apply({ volume: null })}
          >
            All <em>{allVolumesCount}</em>
          </button>
          {volumes.map((v) => (
            <button
              key={v.number}
              type="button"
              className="hm-pill"
              data-active={volume === v.number ? 'true' : undefined}
              onClick={() => apply({ volume: volume === v.number ? null : v.number })}
            >
              {roman(v.number)} · {v.title} <em>{volumeCount(v.number)}</em>
            </button>
          ))}
        </div>
      )}

      <div className="hm-shelf hm-pad">
        {shown.slice(0, count).map((l, n) => (
          <LessonCard key={l.id} lesson={l} position={n + 1} surface={surface} />
        ))}
        {shown.length === 0 && (
          <p className="hm-empty">Nothing is published under that combination yet.</p>
        )}
      </div>

      {/* Only when something is actually hidden. A "view more" that reveals
          nothing, or a "view all" beside a shelf already showing all of them,
          is a control that lies about what pressing it does. */}
      {shown.length > count && (
        <div className="hm-more hm-pad">
          <button
            type="button"
            className="hm-more-btn"
            onClick={() => {
              const step = pageSize ?? 4;
              const to = count + step;
              setCount(to);
              // `press_number` distinguishes one curious press from a reader
              // working steadily down the shelf.
              record({
                name: 'shelf_reveal',
                surface,
                revealed_to: Math.min(to, shown.length),
                press_number: Math.round(count / step),
              });
            }}
          >
            View {Math.min(pageSize ?? 4, shown.length - count)} more
          </button>
          {/* Carries the filter across, so "view all" widens the LIST without
              silently undoing the choice the reader just made. */}
          <Link
            className="hm-more-all"
            href={allHref}
            onClick={() => record({
              name: 'shelf_view_all',
              filter_active: shape != null || volume != null,
            })}
          >
            View all {shown.length} →
          </Link>
        </div>
      )}
    </>
  );
}

function LessonCard({
  lesson: l, position, surface,
}: {
  lesson: ShelfLesson;
  /** Where it sits in the CURRENT filtered order, 1-based — not its library
      number. Which slot gets clicked is the question worth asking. */
  position: number;
  surface: 'home' | 'catalogue';
}) {
  const slug = topicSlug(l.topic);

  return (
    <Link
      // `lessonPath`, not `/lessons/${l.id}`. The numeric form still resolves,
      // but it answers 308 and sends the reader through a redirect on the way to
      // every lesson — a wasted round trip for a person, and a diluted internal
      // link for a crawler. One helper builds this, the canonical tag and the
      // sitemap entry, so the three cannot disagree.
      href={lessonPath(l)}
      className="hm-card"
      onClick={() => record({
        name: 'lesson_card_click', lesson_id: l.id, position, surface,
      })}
    >
      <div
        className="hm-card-art"
        style={
          !l.coverUrl && l.coverSceneKey
            ? { background: sceneFallback(l.coverSceneKey) }
            : undefined
        }
      >
        {l.coverUrl && (
          /*
           * Cover art is 768x432 in the bucket and never wider than ~380 CSS px
           * here, so `sizes` is what stops a phone downloading a desktop image.
           * The three widths mirror the three shelf layouts in home.css.
           *
           * The first row is what a visitor sees before scrolling; those load
           * eagerly and at high priority. Everything after them waits until it
           * is nearly in view, which is the default and is why `loading` is not
           * set below — 27 cards is 27 requests the old markup fired at once.
           */
          <Image
            src={l.coverUrl}
            alt=""
            fill
            sizes="(max-width: 767px) 100vw, (max-width: 1239px) 47vw, 380px"
            quality={75}
            {...(position <= 3
              ? { loading: 'eager' as const, fetchPriority: 'high' as const }
              : {})}
          />
        )}
        <span className="hm-badge hm-badge--num">
          {String(l.displayNumber).padStart(2, '0')}
        </span>
        {l.depth && <span className="hm-badge hm-badge--depth">{l.depth}</span>}
      </div>

      <div className="hm-card-body">
        <span
          className="hm-topic"
          style={{
            // The tint pair is a token; only which pair is chosen is dynamic.
            '--topic-bg': `var(--topic-${slug}-bg)`,
            '--topic-ink': `var(--topic-${slug}-ink)`,
          } as React.CSSProperties}
        >
          {l.topic}
        </span>

        <h3 className="hm-card-title">{l.title}</h3>
        {l.question && <p className="hm-card-q">{l.question}</p>}

        <div className="hm-card-foot">
          <span>{l.minutes} min · {l.frameCount} frames</span>
          <b>{l.swing} pt swing</b>
        </div>
      </div>
    </Link>
  );
}
