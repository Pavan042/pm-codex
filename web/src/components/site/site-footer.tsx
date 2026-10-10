import Link from 'next/link';
import { OutboundLink } from '@/components/home/outbound-link';

/**
 * The public site's footer. The links and their `rel`s are unchanged from the
 * copies the homepage and catalogue used to carry.
 */
export function SiteFooter() {
  return (
    <footer className="s-foot">
      <div className="s-wrap s-foot-in">
        <p>
          The PM Codex · Written and built by{' '}
          <OutboundLink
            className="s-by"
            href="https://www.linkedin.com/in/pavan-chaudhari-441498185/"
            location="footer-byline"
          >
            Pavan Chaudhari
          </OutboundLink>
        </p>
        <nav aria-label="Footer">
          <Link href="/lessons">All lessons</Link>
          {/* `rel="alternate"` with the RSS type is what feed readers look for. */}
          <a href="/feed.xml" type="application/rss+xml" rel="alternate">RSS</a>
          {/* `nofollow`: the diagnostic is noindex, so crawling it is wasted budget. */}
          <Link href="/setup" rel="nofollow">Setup check</Link>
        </nav>
      </div>
    </footer>
  );
}
