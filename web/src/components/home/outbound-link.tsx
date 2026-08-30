'use client';

/**
 * A link off the site that says so on the way out.
 *
 * The footers are server components, and an onClick cannot live in one — so
 * this is the smallest possible client island rather than a reason to make a
 * whole page interactive.
 *
 * `noopener` because the new tab would otherwise hold a handle on this window
 * through `window.opener`; `noreferrer` keeps the reader's path off the
 * outbound request. Both are the defaults this codebase should keep even when
 * the destination is the author's own profile.
 */
import { record } from '@/lib/analytics';

export function OutboundLink({
  href, location, className, children,
}: {
  href: string;
  /** Where on the page it was — the property that makes the event readable. */
  location: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <a
      className={className}
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      onClick={() => record({ name: 'outbound_click', link_url: href, location })}
    >
      {children}
    </a>
  );
}
