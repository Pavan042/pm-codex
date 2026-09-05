import { roman } from '@/lib/codex/taxonomy';
import type { CodexFrame, CodexLesson } from '@/lib/codex/types';

/**
 * The lesson, as text.
 *
 * WHY THIS EXISTS, in one sentence: the player is a client component that shows
 * one frame at a time, so the server-rendered HTML of a lesson page contains
 * frame one and nothing else — about ninety words out of two thousand. Every
 * other frame's narration, dialogue, evidence, principle and framework lives in
 * React state that only exists after a reader clicks. A search engine reading
 * the page finds a title and an empty stage; twenty-six lessons of authored
 * writing are, to a crawler, not on the site at all.
 *
 * THIS IS A REAL SURFACE, NOT A CRAWLER TRICK, and that distinction is the
 * design constraint rather than a nicety. Text placed in the document for a
 * search engine but hidden from people is cloaking, and it is penalised. So
 * this is a `<details>` a reader can open, labelled honestly, and it earns its
 * place three times over:
 *
 *   for a reader     some people would rather read two thousand words than
 *                    click through sixteen frames, and now they can
 *   for a screen     the player announces one frame at a time; a linear
 *   reader           transcript is the accessible reading of the same lesson
 *   for a crawler    the words are in the HTML, which is the point
 *
 * `<details>` content is in the DOM whether or not it is open, so it is indexed
 * either way. Google has said for years that collapsed content is weighted the
 * same as visible content on mobile-first indexing, which this is.
 *
 * A SERVER COMPONENT, deliberately. It ships zero JavaScript — `<details>` is a
 * browser primitive — so the crawlable half of the page costs the reader
 * nothing beyond the markup, and none of the player's state is involved.
 */

/** One frame, flattened to the lines a reader would read aloud. */
function frameLines(frame: CodexFrame): { heading?: string; lines: string[] } {
  switch (frame.type) {
    case 'opening':
      return {
        heading: frame.title,
        lines: [frame.standfirst ?? ''].filter(Boolean),
      };

    case 'scene':
    case 'evidence': {
      const lines: string[] = [];
      // Narration first, then dialogue in spoken order. `says.order` is the
      // line's index across the WHOLE frame rather than within one speaker, so
      // sorting on it restores an exchange the way it was written — grouping by
      // character would interleave a conversation wrongly.
      for (const b of frame.bubbles) lines.push(b.text);
      const spoken = frame.cast
        .flatMap((c) => c.says.map((s) => ({ ...s, who: c.member })))
        .sort((a, b) => a.order - b.order);
      for (const s of spoken) {
        const who = s.who.charAt(0).toUpperCase() + s.who.slice(1);
        lines.push(s.kind === 'thought' ? `${who} thinks: ${s.text}` : `${who}: ${s.text}`);
      }
      if (frame.type === 'evidence') {
        const card = frame.dataCard;
        lines.push(
          `${card.title}${card.meta ? ` (${card.meta})` : ''} — ` +
            card.rows.map((r) => `${r.label}: ${r.value}`).join('; '),
        );
      }
      return { lines };
    }

    case 'decision':
      return {
        heading: frame.question,
        lines: [
          frame.hint,
          // The options are listed WITHOUT marking which one reads the
          // evidence. That is the same rule the player follows and the reason
          // `readsEvidence` is never rendered: the frames after the decision do
          // that work, and a transcript that gives the answer away here would
          // spoil the one mechanic the lesson has.
          ...frame.options.map((o, i) => `${'ABCD'[i] ?? i + 1}. ${o.text}`),
        ].filter(Boolean),
      };

    case 'principle':
      return {
        heading: frame.heading,
        lines: [...frame.body, frame.takeaway ?? ''].filter(Boolean),
      };

    case 'framework':
      return {
        heading: `${frame.name}${frame.version ? ` (${frame.version})` : ''}`,
        lines: frame.rungs.map((r) => `${r.label} — ${r.detail}`),
      };

    case 'complete':
      return { heading: frame.title, lines: [frame.closing ?? ''].filter(Boolean) };
  }
}

export function LessonTranscript({ lesson }: { lesson: CodexLesson }) {
  return (
    <section className="cx-transcript" aria-labelledby="transcript-heading">
      <div className="cx-shell">
        <details className="cx-transcript-box">
          <summary className="cx-transcript-summary">
            {/*
              A real h2 inside the summary, which the HTML spec allows and which
              matters here: the lesson title is the page's h1, so the transcript
              needs a second-level heading for the frame headings below it to be
              third-level. A styled span would leave the outline with an h1 and
              a crowd of orphan h3s.
            */}
            <h2 id="transcript-heading" className="cx-transcript-title">
              Read this lesson as text
            </h2>
            <span className="cx-transcript-note">
              The whole story in one page — {lesson.frames.length} frames, about{' '}
              {lesson.minutes} minutes.
            </span>
          </summary>

          <div className="cx-transcript-body">
            {/*
              The transcript opens by restating what the lesson is, because a
              search result can land someone directly on this text with none of
              the header above it in view. It is also the only place the volume,
              topic and shape appear as prose rather than as chrome.
            */}
            <p className="cx-transcript-standfirst">
              {/*
                Composed as one string rather than as sibling JSX expressions.
                JSX inserts a space between elements on separate lines, which
                put one before every comma and before the closing full stop —
                "Volume I , Seeing Reality ." Building the line in JavaScript is
                the only way to control that punctuation exactly.
              */}
              <b>{lesson.title}</b>
              {` — ${[
                `Volume ${roman(lesson.volume)}${
                  lesson.volumeTitle ? `, ${lesson.volumeTitle}` : ''
                }`,
                lesson.topic,
                lesson.shape,
                lesson.depth,
              ]
                .filter(Boolean)
                .join(' · ')}.${lesson.standfirst ? ` ${lesson.standfirst}` : ''}`}
            </p>

            <ol className="cx-transcript-frames">
              {lesson.frames.map((frame) => {
                const { heading, lines } = frameLines(frame);
                return (
                  <li key={frame.ordinal} className="cx-transcript-frame">
                    <p className="cx-transcript-act">
                      {String(frame.ordinal).padStart(2, '0')} · {frame.act}
                    </p>
                    {/*
                      h3, not h2. The lesson title is the page's h1 and the
                      transcript's own label is its h2, so a frame heading is a
                      third-level thing. Skipping a level is the commonest way a
                      document outline stops being useful to a screen reader.
                    */}
                    {heading && <h3 className="cx-transcript-heading">{heading}</h3>}
                    {lines.map((line, i) => (
                      <p key={i} className="cx-transcript-line">
                        {line}
                      </p>
                    ))}
                  </li>
                );
              })}
            </ol>
          </div>
        </details>
      </div>
    </section>
  );
}
