'use client';

/**
 * The lesson library: a filter rail and a grid of topic-coloured tiles.
 *
 * Replaces `shelf.tsx` and keeps every behaviour it had:
 *   - shape and (on the catalogue) volume filters, with counts that answer
 *     "how many would I get if I pressed this" (each counts against every
 *     filter except itself)
 *   - the catalogue mirrors filters into the URL with the SAME parameter names
 *     (`?arc=`, `?volume=`), so old shared links still resolve; `replace`, not
 *     `push`, and no scroll jump
 *   - the homepage shows a batch at a time, with "view all" carrying the
 *     current filters to the catalogue
 *   - the same analytics events, plus depth and search
 *
 * New: a search box (title, question, topic; terms in any order) and a depth
 * filter. Both are product asks with a learning reason: a reader who half
 * remembers "the survey one" should find it, and a newcomer should be able to
 * pick Foundations without guessing.
 *
 * Filtering is client-side over the array the server sent; 26 lessons is far
 * below the point where anything cleverer earns its keep.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import type { ShelfLesson } from '@/lib/codex/library';
import type { Depth, Shape } from '@/lib/codex/types';
import { DEPTHS } from '@/lib/codex/types';
import { arcFromShape, roman, topicSlug } from '@/lib/codex/taxonomy';
import { lessonPath } from '@/lib/seo';
import { record } from '@/lib/analytics';

export type LibraryVolume = { number: number; title: string; published: number };
type Surface = 'home' | 'catalogue';

export function Library({
  lessons, shapes, volumes, surface = 'home', syncUrl = false, pageSize, heading = 'Lessons',
  initialShape = null, initialVolume = null, initialDepth = null, initialQuery = '',
}: {
  lessons: ShelfLesson[];
  shapes: { name: Shape; count: number }[];
  volumes?: LibraryVolume[];
  surface?: Surface;
  syncUrl?: boolean;
  pageSize?: number;
  heading?: string;
  initialShape?: Shape | null;
  initialVolume?: number | null;
  initialDepth?: Depth | null;
  initialQuery?: string;
}) {
  const router = useRouter();
  const [shape, setShape] = useState<Shape | null>(initialShape);
  const [volume, setVolume] = useState<number | null>(initialVolume);
  const [depth, setDepth] = useState<Depth | null>(initialDepth);
  const [query, setQuery] = useState(initialQuery);
  const [count, setCount] = useState(pageSize ?? Infinity);

  const terms = useMemo(() => query.toLowerCase().split(/\s+/).filter(Boolean), [query]);
  const matches = (l: ShelfLesson, f: { shape?: boolean; volume?: boolean; depth?: boolean } = {}) =>
    (f.shape === false || shape == null || l.shape === shape) &&
    (f.volume === false || volume == null || l.volumeNumber === volume) &&
    (f.depth === false || depth == null || l.depth === depth) &&
    (terms.length === 0 ||
      terms.every((t) => `${l.title} ${l.question ?? ''} ${l.topic}`.toLowerCase().includes(t)));

  const shown = lessons.filter((l) => matches(l));

  /* the URL: same parameter names as the catalogue has always used */
  useEffect(() => {
    if (!syncUrl) return;
    const q = new URLSearchParams();
    if (volume != null) q.set('volume', String(volume));
    const arc = arcFromShape(shape);
    if (arc) q.set('arc', arc);
    if (depth) q.set('depth', depth.toLowerCase());
    if (query.trim()) q.set('q', query.trim());
    const qs = q.toString();
    router.replace(qs ? `/lessons?${qs}` : '/lessons', { scroll: false });
  }, [syncUrl, router, volume, shape, depth, query]);

  /* search analytics, after the reader pauses: length and result count only */
  const searchTimer = useRef<number | undefined>(undefined);
  useEffect(() => {
    if (!query.trim()) return;
    window.clearTimeout(searchTimer.current);
    searchTimer.current = window.setTimeout(() => {
      record({ name: 'library_search', query_length: query.trim().length, result_count: shown.length, surface });
    }, 900);
    return () => window.clearTimeout(searchTimer.current);
  }, [query, shown.length, surface]);

  const apply = (type: 'shape' | 'volume' | 'depth', value: string | number | null) => {
    const next = { shape, volume, depth, [type]: value } as { shape: Shape | null; volume: number | null; depth: Depth | null };
    setShape(next.shape); setVolume(next.volume); setDepth(next.depth);
    // Back to the first batch: keeping the old count would show twelve of nine.
    setCount(pageSize ?? Infinity);
    record({
      name: 'filter_apply', filter_type: type, filter_value: String(value ?? 'all'), surface,
      result_count: lessons.filter((l) =>
        (next.shape == null || l.shape === next.shape) &&
        (next.volume == null || l.volumeNumber === next.volume) &&
        (next.depth == null || l.depth === next.depth)).length,
    });
  };

  const allQuery = new URLSearchParams();
  if (volume != null) allQuery.set('volume', String(volume));
  const allArc = arcFromShape(shape);
  if (allArc) allQuery.set('arc', allArc);
  if (depth) allQuery.set('depth', depth.toLowerCase());
  if (query.trim()) allQuery.set('q', query.trim());
  const allHref = allQuery.toString() ? `/lessons?${allQuery}` : '/lessons';

  const depthsPresent = DEPTHS.filter((d) => lessons.some((l) => l.depth === d));
  const filtering = shape != null || volume != null || depth != null || terms.length > 0;

  return (
    <div className="s-lib">
      <aside className="s-side" aria-label="Filter lessons">
        <label className="s-search">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden>
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
          </svg>
          <span className="sr-only">Search lessons</span>
          <input type="search" placeholder="Search lessons" value={query} onChange={(e) => {
            setQuery(e.target.value); setCount(pageSize ?? Infinity);
          }} />
        </label>

        <div className="s-group s-group--scroll" role="group" aria-label="Story shape">
          <p className="s-label">Story shape</p>
          <button type="button" className="s-f" aria-pressed={shape === null} onClick={() => apply('shape', null)}>
            All <em>{lessons.filter((l) => matches(l, { shape: false })).length}</em>
          </button>
          {shapes.map((s) => (
            <button key={s.name} type="button" className="s-f" aria-pressed={shape === s.name}
              onClick={() => apply('shape', shape === s.name ? null : s.name)}>
              {s.name} <em>{lessons.filter((l) => l.shape === s.name && matches(l, { shape: false })).length}</em>
            </button>
          ))}
        </div>

        {depthsPresent.length > 1 && (
          <div className="s-group s-group--scroll" role="group" aria-label="Depth">
            <p className="s-label">Depth</p>
            {depthsPresent.map((d) => (
              <button key={d} type="button" className="s-f" aria-pressed={depth === d}
                onClick={() => apply('depth', depth === d ? null : d)}>
                {d} <em>{lessons.filter((l) => l.depth === d && matches(l, { depth: false })).length}</em>
              </button>
            ))}
          </div>
        )}

        {volumes && volumes.length > 0 && (
          <div className="s-group s-group--scroll" role="group" aria-label="Volume">
            <p className="s-label">Volume</p>
            <button type="button" className="s-f" aria-pressed={volume === null} onClick={() => apply('volume', null)}>
              All volumes <em>{lessons.filter((l) => matches(l, { volume: false })).length}</em>
            </button>
            {volumes.map((v) => (
              <button key={v.number} type="button" className="s-f" aria-pressed={volume === v.number}
                onClick={() => apply('volume', volume === v.number ? null : v.number)}>
                {roman(v.number)} · {v.title} <em>{lessons.filter((l) => l.volumeNumber === v.number && matches(l, { volume: false })).length}</em>
              </button>
            ))}
          </div>
        )}
      </aside>

      <div>
        <div className="s-lib-head">
          <h2>{heading}</h2>
          <span className="s-label" aria-live="polite">
            {filtering ? `${shown.length} matching` : `${lessons.length} published`}
          </span>
        </div>
        <div className="s-tiles">
          {shown.slice(0, count).map((l, n) => (
            <Tile key={l.id} lesson={l} position={n + 1} surface={surface} />
          ))}
          {shown.length === 0 && (
            <div className="s-empty">
              <b>No lessons match that.</b>
              <p>Try a shorter word, or clear the filters.</p>
              <p style={{ marginTop: 18 }}>
                <button type="button" className="s-btn s-btn--ghost s-btn--sm" onClick={() => {
                  setShape(null); setVolume(null); setDepth(null); setQuery(''); setCount(pageSize ?? Infinity);
                }}>Clear filters</button>
              </p>
            </div>
          )}
        </div>

        {shown.length > count && (
          <div className="s-more">
            <button type="button" className="s-btn s-btn--ghost" onClick={() => {
              const step = pageSize ?? 6;
              const to = count + step;
              setCount(to);
              record({ name: 'shelf_reveal', surface, revealed_to: Math.min(to, shown.length), press_number: Math.round(count / step) });
            }}>
              Show {Math.min(pageSize ?? 6, shown.length - count)} more
            </button>
            <Link className="s-btn s-btn--ghost" href={allHref}
              onClick={() => record({ name: 'shelf_view_all', filter_active: filtering })}>
              View all {shown.length} →
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}

function Tile({ lesson: l, position, surface }: { lesson: ShelfLesson; position: number; surface: Surface }) {
  const ref = useRef<HTMLAnchorElement>(null);
  const tilt = (e: React.PointerEvent) => {
    const el = ref.current;
    if (!el || e.pointerType !== 'mouse') return;
    const r = el.getBoundingClientRect();
    el.style.setProperty('--ry', `${((e.clientX - r.left) / r.width - 0.5) * 12}deg`);
    el.style.setProperty('--rx', `${-((e.clientY - r.top) / r.height - 0.5) * 10}deg`);
  };
  const reset = () => { ref.current?.style.setProperty('--rx', '0deg'); ref.current?.style.setProperty('--ry', '0deg'); };

  return (
    <Link
      ref={ref}
      href={lessonPath(l)}
      className="s-tile"
      style={{ '--c': `var(--t-${topicSlug(l.topic)}, #2f5bd8)` } as React.CSSProperties}
      onPointerMove={tilt}
      onPointerLeave={reset}
      onClick={() => record({ name: 'lesson_card_click', lesson_id: l.id, position, surface })}
    >
      <div className="s-tile-face">
        {l.coverUrl && (
          <div className="s-tile-art">
            {/* First row loads eagerly; the rest wait until they are nearly in view. */}
            <Image src={l.coverUrl} alt="" fill sizes="(max-width: 560px) 92vw, (max-width: 1023px) 46vw, 330px"
              {...(position <= 3 ? { loading: 'eager' as const, fetchPriority: 'high' as const } : {})} />
          </div>
        )}
        <span className="s-tile-num">{String(l.displayNumber).padStart(2, '0')}</span>
        {l.depth && <span className="s-tile-depth">{l.depth}</span>}
        <h3 className="s-tile-title">{l.title}</h3>
        <div className="s-tile-more" aria-hidden>
          <span className="s-tag">{l.topic}</span>
          {l.question && <p>{l.question}</p>}
          <small>{l.minutes} min · {l.frameCount} frames</small>
        </div>
      </div>
    </Link>
  );
}
