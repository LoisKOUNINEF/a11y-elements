import { doc } from './safe-dom.js';
import { STRINGS_CHANGE_EVENT } from './strings-event.js';

/**
 * The library's built-in, user-facing strings — text that ends up in
 * accessible names and announcements — so a consumer can translate them.
 *
 * Precedence, per element: an instance attribute (e.g. `close-label`) wins,
 * then whatever `setStrings()` set, then these English defaults.
 */
export interface A11yStrings {
  /** Appended to a new-tab link's accessible name by `<a11y-anchor>`. */
  opensInNewTab: string;
  /** `<a11y-anchor>`'s same-page jump announcement; `{name}` is the target's name. */
  navigatedTo: string;
  /** The close button of `<a11y-modal>`, `<a11y-drawer>` and `<a11y-emergency-dialog>`. */
  closeDialog: string;
  /** Default confirm button of `confirmDialog()`. */
  confirm: string;
  /** Default cancel button of `confirmDialog()`. */
  cancel: string;
  /** The close button of each `<a11y-notification-banner>` item. */
  dismiss: string;
  /** Default label of `<a11y-spinner>` and `<a11y-blocking-loader>`. */
  loading: string;
  /** Default accessible name of `<a11y-progress>`. */
  progress: string;
  /** Last-resort accessible name of `<a11y-avatar>`. */
  avatar: string;
  /** Visible text of an `<a11y-counter>`; `{count}` is the current length, `{max}` the `maxlength`. */
  characterCount: string;
  /** What an `<a11y-counter>` announces near the limit; `{count}` is the number of characters left. */
  charactersRemaining: string;
  /** `charactersRemaining` when exactly one character is left. */
  characterRemaining: string;
  /** The generated "Select all" checkbox of `<a11y-checkbox-group select-all>`. */
  selectAll: string;
  /** The browse button of `<a11y-file-input>`. */
  browseFiles: string;
  /** The drag & drop prompt next to `<a11y-file-input>`'s browse button. */
  dropFiles: string;
  /** Accessible name of `<a11y-file-input>`'s list of selected files. */
  selectedFiles: string;
  /** Visible text of each remove button of `<a11y-file-input>`. */
  remove: string;
  /** Accessible name of each remove button of `<a11y-file-input>`; `{name}` is the file name. */
  removeFile: string;
  /** Announced when `<a11y-file-input>` adds one file; `{name}` is its name. */
  fileAdded: string;
  /** Announced when `<a11y-file-input>` adds several files; `{count}` is how many. */
  filesAdded: string;
  /** Announced when `<a11y-file-input>` skips a file it already lists; `{name}` is its name. */
  fileAlreadyAdded: string;
  /** Announced when `<a11y-file-input>` removes a file; `{name}` is its name. */
  fileRemoved: string;
  /** Shown and announced for a file `accept` rules out; `{name}` is its name. */
  fileTypeRejected: string;
  /** Shown and announced for a file over `max-size`; `{name}`, `{maxSize}`. */
  fileSizeRejected: string;
  /** Shown and announced for a file past `max-files`; `{name}`, `{max}`. */
  fileCountRejected: string;
  /** Accessible name of each `<a11y-reorder>` handle; `{name}` is the item's name. */
  reorderItem: string;
  /** How to use an `<a11y-reorder>` handle: its description (`aria-describedby`). */
  reorderInstructions: string;
  /** Accessible names of `<a11y-reorder>`'s move buttons (`data-reorder-move="up|down|first|last"`); `{name}` is the item's name. */
  reorderMoveUp: string;
  reorderMoveDown: string;
  reorderMoveFirst: string;
  reorderMoveLast: string;
  /** Announced when an `<a11y-reorder>` item is picked up; `{name}`, `{position}`, `{count}`. */
  reorderPickedUp: string;
  /** Announced at each keyboard step while an item is picked up; `{name}`, `{position}`, `{count}`. */
  reorderMovedTo: string;
  /** Announced when a picked-up item is dropped; `{name}`, `{position}`, `{count}`. */
  reorderDropped: string;
  /** Announced when picking up is cancelled (Escape); `{name}`, `{position}`, `{count}`. */
  reorderCancelled: string;
  /** Announced after a move button or a drag moved an item; `{name}`, `{position}`, `{count}`. */
  reorderMoved: string;
  /** `<a11y-tree selection="multiple">`: announced after a range or select all; `{count}`. */
  treeSelectedCount: string;
  /** `<a11y-tree selection="multiple">`: announced when Space or a click selects an item; `{name}`. */
  treeItemSelected: string;
  /** `<a11y-tree selection="multiple">`: announced when Space or a click deselects an item; `{name}`. */
  treeItemDeselected: string;
  /** Announced when an `<a11y-button>` becomes `busy`. */
  buttonBusy: string;
}

export const DEFAULT_STRINGS: Readonly<A11yStrings> = Object.freeze({
  opensInNewTab: '(opens in new tab)',
  navigatedTo: 'Navigated to {name}',
  closeDialog: 'Close dialog',
  confirm: 'OK',
  cancel: 'Cancel',
  dismiss: 'Dismiss',
  loading: 'Loading',
  progress: 'Progress',
  avatar: 'Avatar',
  characterCount: '{count} / {max}',
  charactersRemaining: '{count} characters remaining',
  characterRemaining: '{count} character remaining',
  selectAll: 'Select all',
  browseFiles: 'Browse files',
  dropFiles: 'or drop files here',
  selectedFiles: 'Selected files',
  remove: 'Remove',
  removeFile: 'Remove {name}',
  fileAdded: '{name} added',
  filesAdded: '{count} files added',
  fileAlreadyAdded: '{name} is already in the list',
  fileRemoved: '{name} removed',
  fileTypeRejected: '{name} wasn’t added: this type of file isn’t allowed',
  fileSizeRejected: '{name} wasn’t added: it’s larger than {maxSize}',
  fileCountRejected: '{name} wasn’t added: too many files (maximum {max})',
  reorderItem: 'Reorder {name}',
  reorderInstructions: 'Press Space to pick up. Use the arrow keys to move, Space to drop, Escape to cancel.',
  reorderMoveUp: 'Move {name} up',
  reorderMoveDown: 'Move {name} down',
  reorderMoveFirst: 'Move {name} to the top',
  reorderMoveLast: 'Move {name} to the bottom',
  reorderPickedUp: '{name} picked up. Position {position} of {count}.',
  reorderMovedTo: 'Moved to position {position} of {count}.',
  reorderDropped: '{name} dropped at position {position} of {count}.',
  reorderCancelled: 'Reorder cancelled. {name} back at position {position} of {count}.',
  reorderMoved: '{name} moved to position {position} of {count}.',
  treeSelectedCount: '{count} selected',
  treeItemSelected: '{name} selected',
  treeItemDeselected: '{name} deselected',
  buttonBusy: 'Working…',
});

export { STRINGS_CHANGE_EVENT };

/**
 * Page-wide, on `globalThis` for the same reason as the overlay registry:
 * each standalone `dist/browser/**\/define.js` bundle inlines its own copy of
 * this module, and `setStrings()` called through one bundle must reach the
 * elements every other bundle defined.
 */
const STRINGS_KEY = Symbol.for('a11y-elements/strings');
const store = globalThis as unknown as Record<symbol, A11yStrings | undefined>;
const strings: A11yStrings = (store[STRINGS_KEY] ??= { ...DEFAULT_STRINGS });
// A store created by an older bundle on the same page predates newer keys.
for (const [key, value] of Object.entries(DEFAULT_STRINGS) as [keyof A11yStrings, string][]) strings[key] ??= value;

/** Tells mounted elements to relabel themselves; nothing to tell without a DOM (server-side configuration). */
function notifyChange(): void {
  if (typeof document !== 'undefined') doc.dispatchEvent(new Event(STRINGS_CHANGE_EVENT));
}

/** Overrides some or all built-in strings, page-wide. Elements already on the page update right away. */
export function setStrings(partial: Partial<A11yStrings>): void {
  for (const [key, value] of Object.entries(partial) as [keyof A11yStrings, string | undefined][]) {
    if (Object.hasOwn(DEFAULT_STRINGS, key) && typeof value === 'string') strings[key] = value;
  }
  notifyChange();
}

/** Restores every built-in string to its English default. */
export function resetStrings(): void {
  Object.assign(strings, DEFAULT_STRINGS);
  notifyChange();
}

export function getString(key: keyof A11yStrings): string {
  return strings[key];
}

/** Replaces each `{key}` placeholder with `values[key]`; placeholders without a value (own keys only, so `{constructor}` stays as is) are left as is. */
export function formatString(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) => (Object.hasOwn(values, key) ? values[key]! : match));
}
