import type { Metadata } from 'next';
import { NotFoundPanel } from '@/components/site/not-found-panel';

/**
 * The site-wide 404. Before v5 there was none, so an unknown URL got Next's
 * bare default page with none of the site around it and no way back in.
 */
export const metadata: Metadata = {
  title: 'Page not found',
  robots: { index: false, follow: true },
};

export default function NotFound() {
  return (
    <NotFoundPanel title="This page isn't here.">
      <p>
        The link may be old, or mistyped. Every lesson is still a click away, and each one
        takes about eight minutes.
      </p>
    </NotFoundPanel>
  );
}
