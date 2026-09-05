import Link from 'next/link';
import '@/components/player/player.css';

/**
 * A lesson that is not there — with a 404 attached.
 *
 * THE WORDS ARE THE OLD ONES; ONLY THE STATUS CODE CHANGED. `page.tsx` used to
 * render this copy inline and answer HTTP 200, which is a soft 404: a crawler
 * that asks for a lesson id nobody published receives a page that claims to be
 * a page, and indexes it. With `notFound()` raising it instead, the same
 * explanation arrives with the 404 that makes it true.
 *
 * The explanation still matters and is still accurate. Until sign-in lands
 * (M3), every base policy is `to authenticated`, so an anonymous session
 * correctly reads zero rows — and "unpublished" and "does not exist" are
 * deliberately indistinguishable from the outside, because a draft that can be
 * detected is a draft that has leaked.
 *
 * `robots: noindex` is set by `generateMetadata` in `page.tsx` for this case.
 * A 404 is already excluded from an index; the header is belt and braces for
 * the crawlers that cache a URL they once fetched successfully.
 */
export default function LessonNotFound() {
  return (
    <main className="cx-player">
      <div className="cx-shell" style={{ maxWidth: 640, paddingTop: 96 }}>
        <h1 className="cx-complete-title">Not available</h1>
        <p className="cx-closing">
          This lesson is either unpublished or not visible to you. Row Level Security makes
          those two cases identical on purpose — a draft must not be distinguishable from a
          lesson that does not exist.
        </p>
        <p className="cx-closing">
          {/*
            The id is gone from this sentence and that is a consequence of the
            fix, not an oversight: a `not-found` boundary renders without the
            route's params, because it is reached by a thrown signal rather than
            by a match. Naming the CMS path generically loses nothing — anyone
            who can use the CMS can navigate it from its own index.
          */}
          If you are authoring it, open it in the CMS at <code>/cms</code>.
        </p>
        <p style={{ marginTop: 24 }}>
          <Link className="cx-outline" href="/lessons">
            ← All lessons
          </Link>
        </p>
      </div>
    </main>
  );
}
