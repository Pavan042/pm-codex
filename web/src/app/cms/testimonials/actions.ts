'use server';

/**
 * Testimonial write path.
 *
 * Every action calls `assertCmsOpen()` first, and that is not ceremony: a
 * Server Action is a public POST endpoint whether or not a button points at it,
 * these run under the secret key, and this particular set publishes words
 * attributed to a named real person. An unguarded one would be a way for a
 * stranger to put a quote on the homepage under someone else's face.
 */
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { assertCmsOpen } from '@/lib/cms';
import {
  clearAvatar,
  createTestimonial,
  deleteTestimonial,
  moveTestimonial,
  setTestimonialFeatured,
  setTestimonialStatus,
  storeAvatar,
  updateTestimonial,
  type TestimonialInput,
} from '@/lib/cms-testimonials';
import {
  downloadImage,
  fetchLinkedInPhoto,
  isLinkedInProfileUrl,
  sniffImageBytes,
} from '@/lib/linkedin-photo';
import {
  SENTIMENTS,
  TESTIMONIAL_STATUSES,
  type Sentiment,
  type TestimonialStatus,
} from '@/lib/testimonials';

export type TestimonialActionState = { ok: boolean; message: string; id?: string };

/**
 * Everything the homepage renders from this table, invalidated together.
 *
 * The homepage is prerendered with `revalidate = 300`, so without this a
 * published quote takes up to five minutes to appear and the editor reasonably
 * concludes the button did nothing.
 */
function revalidateEverywhere(id?: string) {
  revalidatePath('/');
  revalidatePath('/cms/testimonials');
  if (id) revalidatePath(`/cms/testimonials/${id}`);
}

// ------------------------------------------------------------------ parsing

const text = (form: FormData, key: string) => String(form.get(key) ?? '').trim();
const orNull = (v: string) => (v.length ? v : null);

/**
 * A URL, or nothing.
 *
 * Rejects anything that is not http(s) rather than storing it, because these
 * two fields are rendered as links on a public page and `javascript:` in an
 * href is the oldest stored-XSS there is. React would not execute it from a
 * plain string prop, but the row should not contain it in the first place.
 */
function url(form: FormData, key: string): string | null {
  const raw = text(form, key);
  if (!raw) return null;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

function parse(form: FormData): TestimonialInput | { error: string } {
  const name = text(form, 'name');
  const quote = text(form, 'quote');

  if (name.length < 2) return { error: 'A name is needed — it is what the quote is attributed to.' };
  if (quote.length < 10) return { error: 'The quote is too short to be worth a card.' };
  if (quote.length > 1200) {
    return { error: `That quote is ${quote.length} characters. Trim it to 1,200 or fewer.` };
  }

  const sentimentRaw = text(form, 'sentiment');
  const statusRaw = text(form, 'status');
  const orderRaw = Number(form.get('sort_order'));

  // A date input gives `YYYY-MM-DD` or an empty string. Anything else is a
  // hand-crafted POST and is dropped rather than handed to Postgres.
  const posted = text(form, 'posted_at');
  const postedAt = /^\d{4}-\d{2}-\d{2}$/.test(posted) ? posted : null;

  return {
    name,
    headline: orNull(text(form, 'headline')),
    linkedinUrl: url(form, 'linkedin_url'),
    quote,
    sentiment: (SENTIMENTS as readonly string[]).includes(sentimentRaw)
      ? (sentimentRaw as Sentiment)
      : 'praise',
    postedAt,
    sourceUrl: url(form, 'source_url'),
    status: (TESTIMONIAL_STATUSES as readonly string[]).includes(statusRaw)
      ? (statusRaw as TestimonialStatus)
      : 'draft',
    featured: form.get('featured') === 'on' || form.get('featured') === 'true',
    sortOrder: Number.isFinite(orderRaw) ? Math.trunc(orderRaw) : 0,
  };
}

// -------------------------------------------------------------- add / edit

/**
 * Add one, and attach a photo in the same submission if one was given.
 *
 * The row is written FIRST and the photo second, because the photo's path
 * contains the slug and the slug is decided by the insert. A photo that fails
 * therefore leaves a saved quote with a monogram — the failure is reported, the
 * work is not lost, and the photo can be retried from the edit page.
 */
export async function addTestimonial(
  _prev: TestimonialActionState,
  form: FormData,
): Promise<TestimonialActionState> {
  assertCmsOpen();

  const parsed = parse(form);
  if ('error' in parsed) return { ok: false, message: parsed.error };

  try {
    const id = await createTestimonial(parsed);

    let photoNote = '';
    try {
      const attached = await attachPhotoFrom(form, id);
      if (attached) photoNote = ` Photo ${attached}.`;
    } catch (e) {
      photoNote = ` The quote is saved, but the photo did not attach: ${
        e instanceof Error ? e.message : 'unknown error'
      }`;
    }

    revalidateEverywhere(id);
    const where =
      parsed.status === 'published'
        ? parsed.featured
          ? 'live on the homepage, in the hero band'
          : 'live on the homepage'
        : 'saved as a draft — publish it when you are ready';
    return { ok: true, id, message: `${parsed.name} is ${where}.${photoNote}` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Could not save that.' };
  }
}

export async function editTestimonial(
  _prev: TestimonialActionState,
  form: FormData,
): Promise<TestimonialActionState> {
  assertCmsOpen();

  const id = text(form, 'id');
  if (!id) return { ok: false, message: 'No testimonial id was submitted.' };

  const parsed = parse(form);
  if ('error' in parsed) return { ok: false, message: parsed.error };

  try {
    await updateTestimonial(id, parsed);

    let photoNote = '';
    try {
      const attached = await attachPhotoFrom(form, id);
      if (attached) photoNote = ` Photo ${attached}.`;
    } catch (e) {
      photoNote = ` The text is saved, but the photo did not attach: ${
        e instanceof Error ? e.message : 'unknown error'
      }`;
    }

    revalidateEverywhere(id);
    return { ok: true, id, message: `Saved.${photoNote}` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Could not save that.' };
  }
}

// ----------------------------------------------------------------- photos

/**
 * The three photo paths, tried in the order they are likely to work.
 *
 * Returns a fragment for the caller's message, or `null` when no photo was
 * offered at all — which is a normal submission, not a failure.
 *
 * ORDER MATTERS. An uploaded file beats a pasted URL beats a scrape, because
 * that is descending reliability, and someone who did both meant the more
 * deliberate one. See lib/linkedin-photo.ts for why the last is best-effort.
 */
async function attachPhotoFrom(form: FormData, id: string): Promise<string | null> {
  const file = form.get('photo');
  if (file instanceof File && file.size > 0) {
    const bytes = Buffer.from(await file.arrayBuffer());
    const sniffed = sniffImageBytes(bytes);
    if (!sniffed) {
      throw new Error(
        `"${file.name}" is not a PNG, JPEG or WebP. (An SVG is refused on purpose — it is a ` +
          'document that can carry script, not just a picture.)',
      );
    }
    await storeAvatar(id, { bytes, ...sniffed, from: file.name });
    return `uploaded from ${file.name}`;
  }

  const pasted = text(form, 'photo_url');
  if (pasted) {
    const image = await downloadImage(pasted);
    await storeAvatar(id, image);
    return 'downloaded and stored in our own bucket';
  }

  if (form.get('fetch_from_linkedin') === 'on') {
    const profile = url(form, 'linkedin_url');
    if (!profile || !isLinkedInProfileUrl(profile)) {
      throw new Error('Tick that box with a LinkedIn profile URL in the field above it.');
    }
    const image = await fetchLinkedInPhoto(profile);
    await storeAvatar(id, image);
    return 'fetched from the profile page and stored in our own bucket';
  }

  return null;
}

/** The photo panel on the edit page, on its own so it can report properly. */
export async function attachPhoto(
  _prev: TestimonialActionState,
  form: FormData,
): Promise<TestimonialActionState> {
  assertCmsOpen();
  const id = text(form, 'id');
  if (!id) return { ok: false, message: 'No testimonial id was submitted.' };

  try {
    const attached = await attachPhotoFrom(form, id);
    if (!attached) {
      return { ok: false, message: 'Choose a file, paste an image URL, or tick the LinkedIn box.' };
    }
    revalidateEverywhere(id);
    return { ok: true, id, message: `Photo ${attached}.` };
  } catch (e) {
    return { ok: false, message: e instanceof Error ? e.message : 'Could not attach that photo.' };
  }
}

export async function removePhotoAction(form: FormData): Promise<void> {
  assertCmsOpen();
  const id = String(form.get('id') ?? '');
  await clearAvatar(id);
  revalidateEverywhere(id);
}

// ---------------------------------------------------------- row-level moves

/**
 * The list controls stay void-returning plain forms, as in `cms/actions.ts`:
 * they are instant, they work with no client JS, and they THROW on failure
 * rather than no-opping. A silent Publish button is the worst outcome here —
 * the editor believes a quote went live when it did not.
 */
export async function statusAction(form: FormData): Promise<void> {
  assertCmsOpen();
  const id = String(form.get('id') ?? '');
  const next = String(form.get('status') ?? '');
  if (!(TESTIMONIAL_STATUSES as readonly string[]).includes(next)) {
    throw new Error(`"${next}" is not a status a testimonial can be in.`);
  }
  await setTestimonialStatus(id, next as TestimonialStatus);
  revalidateEverywhere(id);
}

export async function featureAction(form: FormData): Promise<void> {
  assertCmsOpen();
  const id = String(form.get('id') ?? '');
  await setTestimonialFeatured(id, String(form.get('featured') ?? '') === 'true');
  revalidateEverywhere(id);
}

export async function moveAction(form: FormData): Promise<void> {
  assertCmsOpen();
  const id = String(form.get('id') ?? '');
  const dir = String(form.get('direction') ?? '');
  if (dir !== 'up' && dir !== 'down') throw new Error('A move is up or down.');
  await moveTestimonial(id, dir);
  revalidateEverywhere(id);
}

/**
 * Delete, with the confirmation in the markup rather than here.
 *
 * The button carries an `onSubmit` confirm in the client row component; this
 * end only refuses to run without an explicit `confirm=delete` field, so a
 * stray POST cannot remove somebody's testimonial by guessing an id.
 */
export async function deleteAction(form: FormData): Promise<void> {
  assertCmsOpen();
  const id = String(form.get('id') ?? '');
  if (String(form.get('confirm') ?? '') !== 'delete') {
    throw new Error('Deletion needs the confirmation field.');
  }
  await deleteTestimonial(id);
  revalidateEverywhere();
  redirect('/cms/testimonials');
}
