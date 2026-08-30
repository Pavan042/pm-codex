'use client';

/**
 * The lesson shelf and its shape filter.
 *
 * The only interactive part of the homepage, so it is the only part that ships
 * JavaScript. Filtering is client-side over an array the server already sent —
 * 27 cards is far below the point where anything cleverer than `filter` earns
 * its complexity, and doing it on the client keeps the shelf instant and the
 * page cacheable.
 */
import { useMemo, useState } from 'react';
import Link from 'next/link';
import type { ShelfLesson } from '@/lib/codex/library';
import type { Shape } from '@/lib/codex/types';
import { topicSlug } from '@/lib/codex/taxonomy';
import { sceneFallback } from '@/components/reader/scene-fallbacks';

export function Shelf({
  lessons, shapes,
}: {
  lessons: ShelfLesson[];
  shapes: { name: Shape; count: number }[];
}) {
  const [active, setActive] = useState<Shape | null>(null);

  const shown = useMemo(
    () => (active ? lessons.filter((l) => l.shape === active) : lessons),
    [lessons, active],
  );

  return (
    <>
      <div className="hm-filter hm-pad" id="lessons">
        <span className="hm-filter-label">Browse by shape</span>
        <button
          type="button"
          className="hm-pill"
          data-active={active === null ? 'true' : undefined}
          onClick={() => setActive(null)}
        >
          All <em>{lessons.length}</em>
        </button>
        {shapes.map((s) => (
          <button
            key={s.name}
            type="button"
            className="hm-pill"
            data-active={active === s.name ? 'true' : undefined}
            onClick={() => setActive(active === s.name ? null : s.name)}
          >
            {s.name} <em>{s.count}</em>
          </button>
        ))}
      </div>

      <div className="hm-shelf hm-pad">
        {shown.map((l) => (
          <LessonCard key={l.id} lesson={l} />
        ))}
        {shown.length === 0 && (
          <p className="hm-empty">No lessons of that shape are published yet.</p>
        )}
      </div>
    </>
  );
}

function LessonCard({ lesson: l }: { lesson: ShelfLesson }) {
  const slug = topicSlug(l.topic);

  return (
    <Link href={`/lessons/${l.id}`} className="hm-card">
      <div
        className="hm-card-art"
        style={
          !l.coverUrl && l.coverSceneKey
            ? { background: sceneFallback(l.coverSceneKey) }
            : undefined
        }
      >
        {l.coverUrl && (
          /* eslint-disable-next-line @next/next/no-img-element -- signed URLs
             expire hourly; the image optimiser would outlive the URL. */
          <img src={l.coverUrl} alt="" />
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
          <b>+{l.stake} judgment</b>
        </div>
      </div>
    </Link>
  );
}
