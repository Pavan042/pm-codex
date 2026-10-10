/**
 * One place events are named, and one call site per event.
 *
 * ============================================================================
 * NOTHING PERSONAL GOES THROUGH HERE. Read before adding an event.
 * ============================================================================
 *
 * Every property below is a lesson identifier, a taxonomy label, a count or a
 * duration. No names, no email addresses, no free text a reader typed, nothing
 * that could identify one. That is a rule about this file, not a description of
 * what happens to be in it today: if an event needs a value you cannot show to
 * a stranger, it does not belong in analytics.
 *
 * TWO DESTINATIONS, DIFFERENT FAILURE MODES, WHICH IS THE POINT.
 *
 *   Vercel   cookieless — visitors are a hash of the request, discarded after
 *            24 hours, no IP retained. It needs no consent gate, so it keeps
 *            counting when a reader declines one. Page views and Web Vitals
 *            are automatic; `track()` is Pro-only and this project is on Hobby,
 *            so the adapter is written and switched OFF. See VERCEL_EVENTS.
 *
 *   GA4      sets cookies, so it is the layer that a consent decision governs.
 *            It carries the full schema.
 *
 * Fanning out from one function is what stops the two drifting: an event is
 * defined once, and neither destination can end up with a name or a property
 * the other does not have.
 */
import { track as vercelTrack } from '@vercel/analytics';

/**
 * Whether to send custom events to Vercel.
 *
 * `track()` requires the Pro plan — on Hobby the calls are accepted by the
 * client and dropped, and Hobby's 50k/month allowance is page views alone. The
 * adapter stays here rather than being deleted so that upgrading is this one
 * constant rather than re-instrumenting every call site.
 *
 * Pro also caps custom events at TWO properties (eight with the Web Analytics
 * Plus add-on), so `vercelProps` below deliberately sends a subset. GA4 gets
 * everything.
 */
const VERCEL_EVENTS = false;

/** What a property may be. Vercel rejects nested objects; so do we, for both. */
type Value = string | number | boolean | null;
type Props = Record<string, Value | undefined>;

declare global {
  interface Window {
    gtag?: (command: string, ...args: unknown[]) => void;
  }
}

/**
 * The events this product records, and the shape of each.
 *
 * Named as a union rather than a loose string so a typo is a build error and
 * `lesson_complete` cannot quietly become `lessonComplete` in one file.
 */
export type CodexEvent =
  // ---- reading ----
  | { name: 'lesson_open'; lesson_id: number; lesson_title: string; volume: number | null;
      shape: string | null; depth: string | null; frame_count: number; resumed: boolean }
  | { name: 'lesson_progress'; lesson_id: number; percent: 25 | 50 | 75; frame_ordinal: number }
  | { name: 'lesson_complete'; lesson_id: number; final_score: number; swing: number;
      decision_correct: boolean | null; frames_read: number }
  | { name: 'lesson_abandon'; lesson_id: number; last_frame: number; percent: number }
  // ---- the decision ----
  | { name: 'decision_view'; lesson_id: number; option_count: number; time_to_reach_ms: number }
  | { name: 'decision_commit'; lesson_id: number; option_id: string; correct: boolean;
      deliberation_ms: number; changed_mind: boolean }
  // ---- browsing ----
  | { name: 'filter_apply'; filter_type: 'shape' | 'volume' | 'depth'; filter_value: string;
      result_count: number; surface: 'home' | 'catalogue' }
  // The words typed are NOT sent: only how long the query was and what it found,
  // which is enough to see whether searching works and when it finds nothing.
  | { name: 'library_search'; query_length: number; result_count: number; surface: 'home' | 'catalogue' }
  | { name: 'shelf_reveal'; surface: 'home' | 'catalogue'; revealed_to: number; press_number: number }
  | { name: 'shelf_view_all'; filter_active: boolean }
  | { name: 'lesson_card_click'; lesson_id: number; position: number; surface: 'home' | 'catalogue' }
  | { name: 'outbound_click'; link_url: string; location: string };

/**
 * The at-most-two properties each event sends to Vercel, when enabled.
 *
 * Chosen rather than truncated: two arbitrary fields off the front of an object
 * would be whatever the property order happened to be. An event missing from
 * this map is GA4-only by decision.
 */
const vercelProps: Partial<Record<CodexEvent['name'], readonly string[]>> = {
  lesson_open: ['lesson_id', 'shape'],
  lesson_complete: ['lesson_id', 'final_score'],
  decision_commit: ['lesson_id', 'correct'],
  shelf_reveal: ['surface', 'revealed_to'],
  outbound_click: ['link_url', 'location'],
};

/**
 * Record an event.
 *
 * Never throws and never awaits. An analytics failure — a blocker, an offline
 * reader, a script that did not load — must not take a lesson down with it, so
 * every destination is wrapped and a missing `gtag` is an ordinary state rather
 * than an error. This is the same rule the lesson page follows about art: the
 * reading always survives the infrastructure.
 */
export function record(event: CodexEvent): void {
  if (typeof window === 'undefined') return;

  const { name, ...rest } = event;
  const props = rest as Props;

  try {
    window.gtag?.('event', name, props);
  } catch {
    // A blocked or absent gtag is normal, not exceptional.
  }

  if (!VERCEL_EVENTS) return;
  try {
    const keys = vercelProps[name];
    if (!keys) return;
    const slim: Record<string, Value> = {};
    for (const k of keys) {
      const v = props[k];
      if (v !== undefined) slim[k] = v;
    }
    vercelTrack(name, slim);
  } catch {
    // See above.
  }
}
