'use client';

/**
 * Delete, behind a confirm.
 *
 * The smallest possible client island — everything else on these pages is a
 * plain form that works with no JavaScript. This one needs an `onSubmit`, and
 * it is worth it: a testimonial is somebody else's words, typed in by hand, with
 * a photo attached, and there is no undo. The action refuses to run without the
 * hidden `confirm` field as well, so a stray POST cannot delete a row by
 * guessing an id.
 *
 * If JavaScript is off, the dialog does not appear and the delete goes through.
 * That is the correct failure direction for a control the user deliberately
 * pressed, and the alternative — a button that silently does nothing — is worse.
 */
import { deleteAction } from './actions';

export function DeleteButton({ id, name, label = 'Delete' }: { id: string; name: string; label?: string }) {
  return (
    <form
      action={deleteAction}
      onSubmit={(e) => {
        if (
          !window.confirm(
            `Delete the testimonial from ${name}? The quote and their photo both go, and there ` +
              'is no undo. To take it off the site without losing it, archive it instead.',
          )
        ) {
          e.preventDefault();
        }
      }}
    >
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="confirm" value="delete" />
      <button
        type="submit"
        className="rounded-md border border-edge px-2 py-1 text-[11px] text-dim transition-colors hover:border-error/40 hover:text-error"
      >
        {label}
      </button>
    </form>
  );
}
