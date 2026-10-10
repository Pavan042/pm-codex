'use client';

/**
 * "Same office. Same four people." Click a person to cycle their expressions.
 *
 * Relatedness, in the psychologist's sense: a reader who knows the room and the
 * people in it spends their attention on the decision, not on working out who
 * is talking. The cards also show each person's signature reactions, which the
 * lessons use as shorthand (Sam's pitch, Priya's unimpressed look).
 */
import { useState } from 'react';
import { ART_CAST } from '@/lib/art-manifest';

const PEOPLE = [
  { key: 'maya', name: 'Maya', line: 'Product manager. Earnest, curious, makes the call.', start: 'eureka', glow: 'rgba(239,107,77,.35)' },
  { key: 'priya', name: 'Priya', line: 'Design lead. Composed. Asks why before what.', start: 'unimpressed', glow: 'rgba(120,86,190,.45)' },
  { key: 'sam', name: 'Sam', line: 'Commercial lead. Always sure. Sometimes right.', start: 'pitch', glow: 'rgba(143,186,242,.35)' },
  { key: 'dev', name: 'Dev', line: 'Engineer. Dry. Asks the awkward question.', start: 'deadpan', glow: 'rgba(63,144,112,.45)' },
];

export function CastGallery() {
  const [mood, setMood] = useState<Record<string, string>>(
    Object.fromEntries(PEOPLE.map((p) => [p.key, p.start])),
  );
  return (
    <div className="s-castgrid">
      {PEOPLE.map((p) => {
        const moods = ART_CAST[p.key] ?? [p.start];
        const current = mood[p.key];
        return (
          <button
            key={p.key}
            type="button"
            className="s-castcard"
            style={{ '--glow': p.glow } as React.CSSProperties}
            aria-label={`${p.name}: ${current}. Show another expression`}
            onClick={() => setMood((m) => ({ ...m, [p.key]: moods[(moods.indexOf(current) + 1) % moods.length] }))}
          >
            <div className="s-castfig">
              {/* eslint-disable-next-line @next/next/no-img-element -- pre-encoded WebP */}
              <img src={`/art/cast/${p.key}/${current}.webp`} alt="" draggable={false} />
            </div>
            <div className="s-castmeta"><b>{p.name}</b><span>{p.line}</span></div>
            <span className="s-castmood">{current}</span>
          </button>
        );
      })}
    </div>
  );
}
