'use client';

/**
 * The homepage hero's cast, acting out the opening of lesson 01.
 *
 * Why a conversation and not a still: the product IS people working through a
 * product decision. A visitor sees the format (characters, a real line of
 * dialogue, a turn) in the first five seconds, before reading any copy.
 *
 * Every line is from the published lesson, so the hero never promises a voice
 * the lessons do not have. Pauses on hover/focus so nobody has to race it, and
 * holds a single line for readers who ask for reduced motion.
 */
import { useEffect, useRef, useState } from 'react';

type Who = 'maya' | 'priya' | 'sam' | 'dev';
const LINES: [Who, string, string][] = [
  ['maya', 'determined', "I'll ask the users. A few hundred responses will tell us what's broken."],
  ['sam', 'pitch', 'Four point six! They love us. Build the bulk export.'],
  ['priya', 'unimpressed', 'Bulk export shipped six weeks ago. Churn is up another point.'],
  ['dev', 'actually', 'Quick question. The survey: where did it actually run?'],
  ['maya', 'shock', 'In the app. A banner after login…'],
  ['maya', 'eureka', 'So the people who left could never have answered it.'],
];
const REST: Record<Who, string> = { maya: 'think', priya: 'neutral', sam: 'happy', dev: 'think' };
const ORDER: Who[] = ['dev', 'maya', 'priya', 'sam'];

export function HeroCast() {
  const stage = useRef<HTMLDivElement>(null);
  const say = useRef<HTMLParagraphElement>(null);
  const [i, setI] = useState(0);
  const [hidden, setHidden] = useState(true);
  const paused = useRef(false);
  const [who, mood, text] = LINES[i % LINES.length];

  /* pick the next line whose speaker is actually on screen (phones hide two) */
  useEffect(() => {
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    // Reduced motion: hold the first line (the placement effect reveals it).
    if (reduce) return;
    const id = window.setInterval(() => {
      if (paused.current) return;
      setHidden(true);
      window.setTimeout(() => {
        setI((n) => {
          let next = n + 1;
          for (let k = 0; k < LINES.length; k++) {
            const el = stage.current?.querySelector<HTMLElement>(`[data-who="${LINES[next % LINES.length][0]}"]`);
            if (el && el.offsetWidth > 0) break;
            next++;
          }
          return next;
        });
      }, 260);
    }, 3600);
    return () => window.clearInterval(id);
  }, []);

  /* place the bubble above the speaker's head, or beside it when there is no room */
  useEffect(() => {
    const s = stage.current, b = say.current;
    const fig = s?.querySelector<HTMLElement>(`[data-who="${who}"]`);
    if (!s || !b || !fig) return;
    const sr = s.getBoundingClientRect(), fr = fig.getBoundingClientRect();
    const headTop = fr.top - sr.top + fr.height * 0.04;
    const left = Math.max(0, Math.min(sr.width - b.offsetWidth, fr.left - sr.left + fr.width * 0.5 - 40));
    b.style.left = `${left}px`;
    b.style.top = `${Math.max(0, headTop - b.offsetHeight - 10)}px`;
    setHidden(false);
  }, [who, i]);

  return (
    <div
      className="s-stage"
      ref={stage}
      aria-label="Maya, Priya, Sam and Dev, the cast of every lesson"
      onPointerEnter={() => { paused.current = true; }}
      onPointerLeave={() => { paused.current = false; }}
    >
      <div className="s-floor" />
      <div className="s-row">
      {ORDER.map((name, n) => (
        <div key={name} className={`s-fig s-fig--${name} s-up`} style={{ '--i': n } as React.CSSProperties}
             data-who={name} data-speaking={name === who && !hidden ? '' : undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element -- pre-encoded WebP, swapped per line */}
          <img src={`/art/cast/${name}/${name === who ? mood : REST[name]}.webp`} alt="" draggable={false} />
        </div>
      ))}
      </div>
      <p className="s-say" ref={say} data-hidden={hidden ? '' : undefined} aria-live="polite">{text}</p>
    </div>
  );
}
