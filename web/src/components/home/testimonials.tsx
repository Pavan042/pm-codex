/**
 * What readers say: the two sections the `testimonials` table feeds.
 *
 * FeaturedVoices  a few people, set large, high on the page.
 * TestimonialWall every published quote, praise and criticism together.
 *
 * Both render NOTHING without rows: a testimonials section with no testimonials
 * is worse than no section. Criticism is marked, never hidden or shrunk: a page
 * that prints a fair objection next to the praise is the one a sceptical reader
 * believes. Every name links to its author, which is what makes a quote
 * checkable. Photos are plain lazy <img> with fixed dimensions (see avatarSrc).
 */
import { avatarSrc, initials, shortDate, type Testimonial } from '@/lib/testimonials';

function Face({ t, size }: { t: Testimonial; size: number }) {
  if (t.avatarPath) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- see avatarSrc()
      <img className="tm-face" src={avatarSrc(t.avatarPath)} alt={t.name} width={size} height={size}
           loading="lazy" decoding="async" style={{ width: size, height: size }} />
    );
  }
  return (
    <span className="tm-face tm-face--initials" aria-hidden
          style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}>
      {initials(t.name)}
    </span>
  );
}

/** `nofollow` as well as the usual pair: third-party profiles we do not vouch for. */
function Attribution({ t }: { t: Testimonial }) {
  const meta = [t.headline, shortDate(t.postedAt)].filter(Boolean).join(' · ');
  return (
    <div className="tm-who">
      <span className="tm-name">
        {t.linkedinUrl ? (
          <a href={t.linkedinUrl} target="_blank" rel="noopener noreferrer nofollow">
            {t.name}
            <svg className="tm-in" viewBox="0 0 24 24" aria-hidden focusable="false">
              <path d="M4.98 3.5A2.5 2.5 0 1 0 5 8.5a2.5 2.5 0 0 0-.02-5zM3 9h4v12H3zM9 9h3.8v1.7h.05c.53-1 1.83-2.05 3.76-2.05 4.02 0 4.76 2.6 4.76 5.98V21h-4v-5.3c0-1.27-.02-2.9-1.8-2.9-1.8 0-2.07 1.38-2.07 2.8V21H9z" />
            </svg>
            <span className="sr-only"> on LinkedIn</span>
          </a>
        ) : t.name}
      </span>
      {meta && <span className="tm-meta">{meta}</span>}
    </div>
  );
}

/**
 * Exported so the CMS can say the same number. At six the row wraps and a
 * wrapped hero is just a grid again; the wall still carries everyone.
 */
export const HERO_LIMIT = 5;

export function FeaturedVoices({ testimonials }: { testimonials: Testimonial[] }) {
  const shown = testimonials.slice(0, HERO_LIMIT);
  if (shown.length === 0) return null;
  return (
    <section className="s-wrap s-sec" id="readers">
      <h2 className="s-h2">{shown.length === 1 ? 'Somebody read one and said this.' : 'People read one, then said this.'}</h2>
      <p className="s-p">Unprompted, on LinkedIn. Every name links to the person who wrote it.</p>
      <div className="tm-hero">
        {shown.map((t) => (
          <figure className="tm-hero-card" key={t.id} data-sentiment={t.sentiment}>
            {t.sentiment === 'critique' && <span className="tm-hero-flag">Fair criticism</span>}
            <blockquote className="tm-hero-quote">{t.quote}</blockquote>
            <figcaption className="tm-hero-foot"><Face t={t} size={44} /><Attribution t={t} /></figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}

export function TestimonialWall({ testimonials }: { testimonials: Testimonial[] }) {
  if (testimonials.length === 0) return null;
  const critiques = testimonials.filter((t) => t.sentiment === 'critique').length;
  return (
    <section className="s-wrap s-sec" id="feedback">
      <h2 className="s-h2">What people say</h2>
      <p className="s-p">
        {critiques > 0
          ? 'Unedited, and not only the flattering ones. Criticism is marked and left in.'
          : 'Their words, unedited, with a link to the person who wrote them.'}
      </p>
      <div className="tm-wrap">
        {testimonials.map((t) => (
          <figure className="tm-card" key={t.id} data-sentiment={t.sentiment}>
            {t.sentiment === 'critique' && <span className="tm-flag">Fair criticism</span>}
            <blockquote className="tm-card-quote">{t.quote}</blockquote>
            <figcaption className="tm-card-foot"><Face t={t} size={40} /><Attribution t={t} /></figcaption>
          </figure>
        ))}
      </div>
    </section>
  );
}
