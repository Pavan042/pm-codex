import { NotFoundPanel } from '@/components/site/not-found-panel';

/**
 * A lesson that is not there — with a 404 attached.
 *
 * v5 (October 2026) moved this into the shared illustrated 404 panel and
 * tightened the copy; the substance of the explanation is unchanged.
 *
 * THE STATUS CODE IS THE POINT. `page.tsx` used to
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
    <NotFoundPanel title="This story isn't here.">
      <p>
        It is either unpublished or not visible to you. Those two cases look the same on
        purpose, so a draft can never be spotted from outside.
      </p>
      <p>
        {/*
          No lesson id in this sentence, and that is a consequence of the fix,
          not an oversight: a `not-found` boundary renders without the route's
          params, because it is reached by a thrown signal rather than by a
          match. Anyone who can use the CMS can navigate it from its own index.
        */}
        Writing it? Open it in the CMS at <code>/cms</code>.
      </p>
    </NotFoundPanel>
  );
}
