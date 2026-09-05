'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { Suspense, useEffect } from 'react';
import { rememberListing } from '@/lib/return-to';

function Tracker() {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    rememberListing(pathname, search ? `?${search}` : '');
  }, [pathname, search]);

  return null;
}

/**
 * Remembers the listing page a reader is on, so a lesson opened from it knows
 * where "back" goes. See lib/return-to.ts for why this cannot live on the
 * lesson page.
 *
 * `useSearchParams` opts its subtree into client-side rendering, which is why
 * it sits behind its own Suspense boundary here: without it the whole app would
 * lose static rendering for the sake of a back label.
 */
export function ReturnTracker() {
  return (
    <Suspense fallback={null}>
      <Tracker />
    </Suspense>
  );
}
