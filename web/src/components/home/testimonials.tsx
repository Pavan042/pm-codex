/**
 * What readers say — the two sections the `testimonials` table feeds.
 *
 * FeaturedVoices  the hero band, high on the page under the stats: an ink
 *                 panel carrying four or five readers, set large. Its job is
 *                 "real people, recently, by name" in one glance.
 * TestimonialWall the full set, lower down, where a visitor who is nearly
 *                 convinced goes looking for evidence.
 *
 * Both are server components and both render NOTHING when they have no rows —
 * not an empty state, not a placeholder. A testimonials section with no
 * testimonials is worse than no section, and this is a site whose table is
 * empty until the day the first person agrees to be quoted.
 *
 * The photo is a plain `<img>` rather than `next/image`, deliberately — see
 * `avatarSrc` in lib/testimonials.ts. `loading="lazy"` and explicit dimensions
 * do the two things that actually matter here: keep the faces off the critical
 * path, and stop the row reflowing as they arrive.
 */
import {
  avatarSrc,
  initials,
  shortDate,
  type Testimonial,
} from '@/lib/testimonials';

/** The face, or their initials. Never a generic silhouette — that reads as a bot. */
function Face({ t, size }: { t: Testimonial; size: number }) {
  if (t.avatarPath) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- see avatarSrc()
      <img
        className="tm-face"
        src={avatarSrc(t.avatarPath)}
        alt={`${t.name}`}
        width={size}
        height={size}
        loading="lazy"
        decoding="async"
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span
      className="tm-face tm-face--initials"
      aria-hidden
      style={{ width: size, height: size, fontSize: Math.round(size * 0.36) }}
    >
      {initials(t.name)}
    </span>
  );
}

/**
 * Name, headline, and a link to the profile.
 *
 * The link is what makes the quote checkable, which is the whole difference
 * between a testimonial and a sentence somebody typed. `rel` carries `nofollow`
 * as well as the usual pair: these are outbound links to third-party profiles
 * that the site does not vouch for and does not want to pass ranking to.
 */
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
            <span className="sr-only"> — on LinkedIn</span>
          </a>
        ) : (
          t.name
        )}
      </span>
      {meta && <span className="tm-meta">{meta}</span>}
    </div>
  );
}

/**
 * The hero band — the featured readers.
 *
 * A HERO RATHER THAN A ROW OF CARDS, and the difference is the point. The
 * earlier version was three white cards on paper, sitting between the stats
 * rule and "How a lesson runs" — the same object as the shelf cards below it
 * and the act cards above, so it read as one more row of content rather than as
 * the moment the page stops speaking in the first person. On ink, full width,
 * with the quote set large, it is the second thing on the page that is not us
 * talking about ourselves (the first is the lesson frame at the top).
 *
 * It is built the way `.hm-volumes` is built — an ink panel inset in the paper
 * page — because that construction already exists in this design and a hero
 * invented from scratch would be a third visual language on one page.
 *
 * FOUR TO FIVE PEOPLE. `HERO_LIMIT` is a rendering decision, not an editorial one: at
 * six the row wraps and a wrapped hero is just a grid again, which is the thing
 * this replaced. The CMS can flag as many as it likes and the wall below still
 * carries every one of them — nothing is lost by not being in here, and the
 * strip's promise ("a few people, recently") only survives while it is a few.
 *
 * EVERYTHING THE OLD STRIP DID, IT STILL DOES: the profile link, the monogram
 * when there is no photo, the posted date, the empty-render, and the criticism
 * mark — which is carried across deliberately rather than dropped for looking
 * tidier on ink. A hero that can only hold praise would be the one place on the
 * page where the section quietly stops being evidence.
 */
/**
 * Exported, so the CMS can say the same number rather than repeat it in prose.
 * The list page marks anybody it pushes past this and explains that the wall
 * still carries them — a cap nobody is told about is a cap that looks like a
 * bug the first time someone features a sixth person.
 */
export const HERO_LIMIT = 5;

export function FeaturedVoices({ testimonials }: { testimonials: Testimonial[] }) {
  const shown = testimonials.slice(0, HERO_LIMIT);
  if (shown.length === 0) return null;

  return (
    <div className="hm-pad tm-hero-wrap" id="readers">
      <div className="tm-hero">
        <div className="tm-hero-head">
          <div>
            <span className="tm-hero-eyebrow">Readers, recently</span>
            <h2 className="tm-hero-h">
              {shown.length === 1
                ? 'Somebody read one and said this.'
                : 'People read one, then said this.'}
            </h2>
          </div>
          <p className="tm-hero-note">
            Unprompted, on LinkedIn. Every name links to the person who wrote it, so none of it
            has to be taken on trust.
          </p>
        </div>

        <div className="tm-hero-grid" data-count={shown.length}>
          {shown.map((t) => (
            <figure className="tm-hero-card" key={t.id} data-sentiment={t.sentiment}>
              {t.sentiment === 'critique' && <span className="tm-hero-flag">Fair criticism</span>}
              <blockquote className="tm-hero-quote">{t.quote}</blockquote>
              <figcaption className="tm-hero-foot">
                <Face t={t} size={44} />
                <Attribution t={t} />
              </figcaption>
            </figure>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * The wall.
 *
 * Every published quote, praise and criticism together, newest first. A
 * criticism card is marked rather than hidden: a page that can only say nice
 * things reads as advertising, and one that prints a fair objection next to the
 * praise is the only version a sceptical reader believes. The mark is a label
 * and an edge colour, not a smaller card — quietly shrinking the dissent would
 * be the same dishonesty with extra steps.
 */
export function TestimonialWall({ testimonials }: { testimonials: Testimonial[] }) {
  if (testimonials.length === 0) return null;

  const critiques = testimonials.filter((t) => t.sentiment === 'critique').length;

  return (
    <div className="hm-pad tm-wall-wrap" id="feedback">
      <div className="hm-section-head">
        <h2>What people say</h2>
        <span className="hm-section-note">
          {critiques > 0
            ? 'Unedited, and not only the flattering ones — the criticism is marked and left in.'
            : 'Their words, unedited, with a link to the person who wrote them.'}
        </span>
      </div>
      <div className="tm-wall">
        {testimonials.map((t) => (
          <figure className="tm-card" key={t.id} data-sentiment={t.sentiment}>
            {t.sentiment === 'critique' && <span className="tm-flag">Fair criticism</span>}
            <blockquote className="tm-card-quote">{t.quote}</blockquote>
            <figcaption className="tm-card-foot">
              <Face t={t} size={40} />
              <Attribution t={t} />
            </figcaption>
          </figure>
        ))}
      </div>
    </div>
  );
}
