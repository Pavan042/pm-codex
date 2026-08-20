'use client';

import { useMemo, useState } from 'react';
import type { PublicLesson } from '@/lib/lessons';
import { LessonTile, depthKey, depthLabel } from './lesson-tile';
import { volumeColour } from './volume-palette';
import { arcLabel } from './lesson-card';

/**
 * The browse surface: search, a filter rail, and the whole grid.
 *
 * A CLIENT component, and that is a deliberate reversal of how the rest of this
 * site filters. The catalogue's rail is server-rendered links because they are
 * few and they deep-link; search is neither. A recurring reader typing into a
 * box expects the grid to narrow as they type, and a round trip per keystroke
 * is both slower and a request per keystroke against Supabase.
 *
 * The cost is that filtering needs JavaScript. That is affordable because the
 * whole curriculum arrives with the page — every lesson is already in the DOM,
 * so the server has nothing left to tell us — and because the grid renders in
 * full before any of this runs. With JS off you get every lesson and no
 * filters, which is a degraded browse rather than a blank page.
 */

type FacetKind = 'topic' | 'depth';
type Facet = { kind: FacetKind; value: string; label: string; count: number; dot?: string };

const norm = (s: string) => s.toLowerCase().normalize('NFKD');

/** Everything about a lesson that a search should be able to reach. */
function haystack(l: PublicLesson): string {
  return norm(
    [
      l.title,
      l.premise ?? '',
      l.moduleTitle ?? '',
      l.volumeTitle ?? '',
      arcLabel(l.arcType) ?? '',
      depthLabel(l.difficulty) ?? '',
      l.difficulty ?? '',
      // Concept slugs are never displayed, but they are the most specific
      // handle a returning reader has — someone who half-remembers
      // "survivorship bias" is searching for a tag, not a title.
      ...l.concepts.map((c) => c.replace(/-/g, ' ')),
    ].join('  '),
  );
}

export function LessonBrowser({
  lessons,
  initialTopic = null,
  initialDepth = null,
  heading,
}: {
  lessons: PublicLesson[];
  initialTopic?: string | null;
  initialDepth?: string | null;
  heading?: string;
}) {
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState<string | null>(initialTopic);
  const [depth, setDepth] = useState<string | null>(initialDepth);

  const indexed = useMemo(
    () => lessons.map((l) => ({ lesson: l, text: haystack(l) })),
    [lessons],
  );

  // Every term must match somewhere, in any order — "maya churn" and
  // "churn maya" find the same lesson. Substring rather than word-prefix,
  // because "survivor" should reach "survivorship-bias".
  const terms = useMemo(
    () => norm(query).split(/\s+/).filter(Boolean),
    [query],
  );

  const searched = useMemo(
    () => indexed.filter(({ text }) => terms.every((t) => text.includes(t))).map((x) => x.lesson),
    [indexed, terms],
  );

  /**
   * Facet counts are computed against the SEARCH result but ignore the other
   * facet selections, so a count tells you what that filter would give you
   * rather than what it gives you alongside whatever else is on. A rail whose
   * numbers all collapse to 0 the moment you pick something is a rail nobody
   * trusts.
   */
  const { topics, depths } = useMemo(() => {
    const t = new Map<string, Facet>();
    const d = new Map<string, Facet>();
    for (const l of searched) {
      if (l.moduleTitle) {
        const e = t.get(l.moduleTitle) ?? {
          kind: 'topic' as const,
          value: l.moduleTitle,
          label: l.moduleTitle,
          count: 0,
          dot: volumeColour(l.volumeNumber).from,
        };
        e.count += 1;
        t.set(l.moduleTitle, e);
      }
      const k = depthKey(l.difficulty);
      if (k) {
        const e = d.get(k) ?? {
          kind: 'depth' as const,
          value: k,
          label: depthLabel(l.difficulty) ?? k,
          count: 0,
        };
        e.count += 1;
        d.set(k, e);
      }
    }
    return {
      topics: [...t.values()].sort((a, b) => b.count - a.count || a.label.localeCompare(b.label)),
      depths: [...d.values()].sort((a, b) => a.value.localeCompare(b.value)),
    };
  }, [searched]);

  const visible = useMemo(
    () =>
      searched.filter(
        (l) =>
          (topic == null || l.moduleTitle === topic) &&
          (depth == null || depthKey(l.difficulty) === depth),
      ),
    [searched, topic, depth],
  );

  const filtering = query.length > 0 || topic != null || depth != null;
  const clear = () => {
    setQuery('');
    setTopic(null);
    setDepth(null);
  };

  return (
    <div className="grid gap-8 lg:grid-cols-[212px_1fr]">
      <aside className="lg:sticky lg:top-24 lg:self-start">
        <label className="relative block">
          <span className="sr-only">Search lessons</span>
          <svg
            aria-hidden
            viewBox="0 0 24 24"
            className="pointer-events-none absolute left-3 top-1/2 size-3.5 -translate-y-1/2 text-dim"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" strokeLinecap="round" />
          </svg>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search…"
            className="w-full rounded-lg border border-edge bg-chrome/50 py-2 pl-9 pr-3 text-sm text-ink placeholder:text-dim focus:border-accent/60 focus:outline-none"
          />
        </label>

        <nav className="mt-4 space-y-5">
          <div className="space-y-0.5">
            <Pill
              label="All lessons"
              count={searched.length}
              active={topic == null && depth == null}
              onClick={() => {
                setTopic(null);
                setDepth(null);
              }}
            />
          </div>

          {/* A group with one entry is hidden, not shown with a count of 1.
              With a single lesson published the rail otherwise read "All
              lessons 1 · Seeing Reality 1 · Foundations 1" — three controls
              that all return the same lesson, which describes the library's
              size rather than offering a way through it. The groups reappear on
              their own as lessons spread across topics and depths. */}
          {(topics.length > 1 || topic != null) && (
            <FacetGroup title="Topic">
              {topics.map((f) => (
                <Pill
                  key={f.value}
                  label={f.label}
                  count={f.count}
                  dot={f.dot}
                  active={topic === f.value}
                  onClick={() => setTopic(topic === f.value ? null : f.value)}
                />
              ))}
            </FacetGroup>
          )}

          {/* `|| x != null` so an ACTIVE filter never loses its own control: a
              search that narrows to one topic would otherwise hide the group
              while the filter stays applied, leaving no way to unset it. */}
          {(depths.length > 1 || depth != null) && (
            <FacetGroup title="Depth">
              {depths.map((f) => (
                <Pill
                  key={f.value}
                  label={f.label}
                  count={f.count}
                  active={depth === f.value}
                  onClick={() => setDepth(depth === f.value ? null : f.value)}
                />
              ))}
            </FacetGroup>
          )}

          {filtering && (
            <button
              type="button"
              onClick={clear}
              className="px-3 text-xs text-dim underline-offset-2 transition-colors hover:text-ink hover:underline"
            >
              Clear everything
            </button>
          )}
        </nav>
      </aside>

      <div>
        {heading && (
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <h2 className="display text-xl">{heading}</h2>
            <span className="font-mono text-[11px] tabular-nums text-dim">
              {visible.length}
              {visible.length !== lessons.length ? ` of ${lessons.length}` : ''}
            </span>
          </div>
        )}

        {visible.length === 0 ? (
          <div className="rounded-2xl border border-edge bg-chrome/30 px-6 py-14 text-center">
            <p className="display text-lg">Nothing matches</p>
            <p className="mx-auto mt-2 max-w-sm text-sm text-dim">
              {lessons.length === 0
                ? 'No lesson is published and public yet.'
                : 'Try a broader term, or clear the filters.'}
            </p>
            {filtering && (
              <button
                type="button"
                onClick={clear}
                className="mt-4 text-sm text-accent hover:underline"
              >
                Clear everything
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
            {visible.map((l) => (
              <LessonTile key={l.id} lesson={l} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

function FacetGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div>
      <p className="eyebrow mb-1.5 px-3">{title}</p>
      <div className="space-y-0.5">{children}</div>
    </div>
  );
}

function Pill({
  label, count, active, onClick, dot,
}: {
  label: string; count: number; active: boolean; onClick: () => void; dot?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex w-full items-center gap-2 rounded-lg px-3 py-1.5 text-left text-sm transition-colors ${
        active ? 'bg-white/[0.08] text-ink' : 'text-dim hover:bg-white/[0.04] hover:text-ink'
      }`}
    >
      {dot && <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: dot }} />}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      <span className="font-mono text-[11px] tabular-nums text-dim">{count}</span>
    </button>
  );
}
