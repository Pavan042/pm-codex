import Link from 'next/link';
import { Shelf } from '@/components/home/shelf';
import { OutboundLink } from '@/components/home/outbound-link';
import { FrameBody } from '@/components/player/frames';
import { adaptLesson } from '@/lib/codex/adapt';
import { getLibraryIndex } from '@/lib/codex/library';
import { DECISION_BONUS } from '@/lib/codex/judgment';
import { FALLBACK_ARC, MeterArc } from '@/components/home/meter-arc';
import { getLesson, getLessonAssets } from '@/lib/lessons';
import { roman } from '@/lib/codex/taxonomy';
import type { CodexFrame } from '@/lib/codex/types';
import '@/components/home/home.css';
import '@/components/player/player.css';

/**
 * The homepage — design handoff section C, direction 3a.
 *
 * "Player first, words second." A real frame from a real lesson runs full width
 * above the pitch, so the first thing a visitor sees is the thing the product
 * actually is. It is a still, not a running player: the mechanic is legible
 * from one frame, and shipping the whole state machine here would cost every
 * visitor the player's JavaScript to look at a picture.
 *
 * Everything on this route is a server component except the shelf, which owns
 * the shape filter.
 */
export const revalidate = 300;

/**
 * The "how a lesson runs" row.
 *
 * Describes the meter as it actually behaves: it follows the story frame by
 * frame from the lesson's own authored values, and the reader's call bends it
 * for the rest of the lesson. Only the two numbers are live, pulled from
 * DECISION_BONUS so the page cannot advertise a figure the player disagrees
 * with — an earlier hand-written version had already drifted.
 */
const ACTS = [
  {
    id: 'setup',
    name: 'The setup',
    delta: 'climbing',
    tone: 'gain',
    reason: 'the read looks good, and the meter says so',
  },
  {
    id: 'turn',
    name: 'The evidence',
    delta: 'falling',
    sign: 'loss',
    tone: 'loss',
    reason: 'the numbers disagree, and it drops below the line',
  },
  {
    id: 'call',
    name: 'You make the call',
    delta: `+${DECISION_BONUS.correct} / ${DECISION_BONUS.incorrect}`,
    decision: true,
    tone: 'call',
    reason: 'the one move on the meter that is yours',
  },
  {
    id: 'after',
    name: 'What happened',
    delta: 'recovering',
    tone: 'gain',
    reason: 'and your call rides along with it to the end',
  },
] as const;

export default async function HomePage() {
  const index = await getLibraryIndex();
  const first = index.lessons[0] ?? null;

  // The demo still: the first scene frame of the first published lesson, which
  // is the frame type that shows the mechanic best — art with narration over it.
  let demo: { frame: CodexFrame; title: string; topic: string; volume: number } | null = null;
  /** The demo lesson's per-frame meter, for the "how a lesson runs" cards. */
  let arc: number[] = FALLBACK_ARC;
  let decisionAt = -1;
  if (first) {
    const lesson = await getLesson(first.id);
    if (lesson) {
      const assets = await getLessonAssets(lesson);
      const codex = adaptLesson({
        lesson,
        scenes: assets.scenes,
        cast: assets.cast,
        topic: lesson.topic ?? null,
        volumeNumber: lesson.volumeNumber ?? null,
        volumeTitle: lesson.volumeTitle ?? null,
        difficulty: lesson.difficulty ?? null,
        minutes: null,
      });
      const frame =
        codex.frames.find((f) => f.type === 'scene' && f.bubbles.length > 0) ??
        codex.frames[1] ??
        codex.frames[0];
      if (frame) {
        demo = { frame, title: codex.title, topic: String(codex.topic), volume: codex.volume };
      }
      arc = codex.frames.map((f) => f.storyMeter);
      decisionAt = codex.frames.findIndex((f) => f.type === 'decision');
    }
  }

  /*
   * Which stretch of the curve belongs to each act.
   *
   * Read off the SHAPE of the real curve rather than fixed frame numbers, so
   * each highlight matches the word on its card. An earlier version ran "the
   * evidence" from the first evidence frame all the way to the decision, which
   * covered the collapse AND the recovery — a segment labelled "falling" that
   * ended higher than it started.
   *
   *   the setup      up to the last high point before the collapse
   *   the evidence   that high point down to the lowest point   (falling)
   *   the call       the decision frame, a single point
   *   what happened  the lowest point to the end                (recovering)
   */
  const end = arc.length - 1;
  const low = arc.indexOf(Math.min(...arc));
  const peak = arc.slice(0, Math.max(1, low)).reduce(
    (best, v, i, a) => (v >= a[best] ? i : best), 0,
  );
  const call = decisionAt >= 0 ? decisionAt : Math.round(end * 0.7);

  const SEGMENTS: Record<string, { from: number; to: number }> = {
    setup: { from: 0, to: Math.max(1, peak) },
    turn: { from: Math.max(0, peak), to: Math.max(peak + 1, low) },
    call: { from: call, to: call },
    after: { from: Math.min(low, end), to: end },
  };

  const published = index.totalLessons;
  const medianFrames =
    index.lessons.length > 0
      ? [...index.lessons.map((l) => l.frameCount)].sort((a, b) => a - b)[
          Math.floor(index.lessons.length / 2)
        ]
      : 13;

  return (
    <main className="hm">
      <div className="hm-shell">
        {/* ------------------------------------------------------------ nav */}
        <nav className="hm-nav hm-pad">
          <div className="hm-brand">
            <span className="hm-mark" aria-hidden>PC</span>
            <Link href="/" className="hm-wordmark">The PM Codex</Link>
          </div>
          <div className="hm-navlinks">
            {/* In the order the page actually runs. These read
                lessons/volumes/how while the page runs how/lessons/volumes, so
                the third link jumped backwards past the first two. The label
                matches the heading it lands on now, too — it called itself "How
                scoring works" and arrived at "How a lesson runs". */}
            <a href="#how">How a lesson runs</a>
            <a href="#lessons">Lessons</a>
            <a href="#volumes">Volumes</a>
            {first && (
              <Link href={`/lessons/${first.id}`} className="hm-cta-coral">Read free →</Link>
            )}
          </div>
        </nav>

        {/* --------------------------------------------------------- player */}
        {demo && first && (
          <div className="hm-player-wrap hm-pad">
            <div className="hm-player">
              <div className="hm-player-bar">
                <span>← All lessons</span>
                <b>
                  Volume {roman(demo.volume)} · {demo.topic} · {demo.title}
                </b>
              </div>
              <div className="hm-player-progress"><i style={{ width: '22%' }} /></div>
              <div className="hm-player-stage">
                <FrameBody frame={demo.frame} aspect="16:9" />
                <span className="cx-frame-counter">
                  {String(demo.frame.ordinal).padStart(2, '0')} /{' '}
                  {String(first.frameCount).padStart(2, '0')}
                </span>
              </div>
              <div className="hm-player-foot">
                <span className="hm-pbtn">← Back</span>
                <Link href={`/lessons/${first.id}`} className="hm-pbtn hm-pbtn--primary">
                  Advance →
                </Link>
              </div>
            </div>
          </div>
        )}

        {/* ------------------------------------------------------- headline */}
        <div className="hm-head hm-pad">
          <div>
            <span className="hm-chip">Free to read · no account needed</span>
            <h1 className="hm-h1">Product judgment, one illustrated story at a time.</h1>
          </div>
          <div>
            <p className="hm-standfirst">
              Thirteen frames, seven minutes, one real product decision. Somewhere in the
              middle you make the call — then the story tells you what actually happened.
            </p>
            <div className="hm-head-ctas">
              {first && (
                <Link href={`/lessons/${first.id}`} className="hm-cta-ink">
                  Read lesson {String(first.displayNumber).padStart(2, '0')}
                </Link>
              )}
              <a href="#lessons" className="hm-cta-outline">Browse all {published}</a>
            </div>
          </div>
        </div>

        {/* ---------------------------------------------------- stats rule */}
        <div className="hm-stats">
          <div className="hm-stat"><b>7 min</b><span>per lesson</span></div>
          <div className="hm-stat"><b>{medianFrames}</b><span>frames</span></div>
          <div className="hm-stat"><b>1</b><span>real decision</span></div>
          <div className="hm-stat"><b>{published}</b><span>published</span></div>
        </div>

        {/* -------------------------------------------------- how it runs */}
        <div className="hm-pad" id="how">
          <div className="hm-section-head">
            <h2>How a lesson runs</h2>
            <span className="hm-section-note">
              The meter follows the story, frame by frame. Your call is the one
              move on it that is yours.
            </span>
          </div>
          <div className="hm-acts">
            {ACTS.map((a) => (
              <div
                className="hm-act"
                key={a.id}
                data-decision={'decision' in a && a.decision ? 'true' : undefined}
              >
                <div className="hm-act-art">
                  <MeterArc
                    values={arc}
                    segment={SEGMENTS[a.id]}
                    tone={a.tone as 'gain' | 'loss' | 'call'}
                  />
                </div>
                <div className="hm-act-body">
                  <div className="hm-act-name">
                    {a.name}{' '}
                    <span
                      className="hm-act-delta"
                      data-sign={'sign' in a ? a.sign : undefined}
                    >
                      {a.delta}
                    </span>
                  </div>
                  <div className="hm-act-reason">{a.reason}</div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* ------------------------------------------------ filter + shelf */}
        {/* Four at a time. The shelf is one section of a long page, and all 26
            cards buried the volumes map and everything under it. */}
        <Shelf lessons={index.lessons} shapes={index.shapes} pageSize={4} />

        {/* -------------------------------------------------------- volumes */}
        <div className="hm-volumes-wrap hm-pad" id="volumes">
          <div className="hm-volumes">
            <div className="hm-volumes-head">
              <h2>The nine volumes</h2>
              <span>Humans → products → metrics → strategy</span>
            </div>
            <div className="hm-volume-grid">
              {index.volumes.map((v) => (
                <div
                  className="hm-volume"
                  key={v.number}
                  data-published={v.published > 0 ? 'true' : undefined}
                >
                  <span className="hm-volume-n">{String(v.number).padStart(2, '0')}</span>
                  <span className="hm-volume-name">{v.title}</span>
                  <span className="hm-volume-count">
                    {v.published > 0 ? v.published : '—'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* --------------------------------------------------------- footer */}
        <footer className="hm-footer hm-pad">
          <div>
            <p>The PM Codex — product judgment, one illustrated story at a time.</p>
            <p className="hm-byline">
              Written and built by{' '}
              <OutboundLink
                className="hm-byline-link"
                href="https://www.linkedin.com/in/pavan-chaudhari-441498185/"
                location="footer-byline"
              >
                Pavan Chaudhari
              </OutboundLink>
              .
            </p>
          </div>
          <Link href="/setup">Setup check</Link>
        </footer>
      </div>
    </main>
  );
}
