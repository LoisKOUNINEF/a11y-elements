# a11y-elements

Framework-agnostic accessibility Custom Elements (Web Components). A behavior layer, not a themed UI kit. 

- See a [demo of the components](https://nutin.dev/a11y-elements/demo/components)
- See a [demo of the overlays](https://nutin.dev/a11y-elements/demo/overlays)

## Elements

### Accessibility components

- [`<a11y-anchor>`](#a11y-anchor)
- [`<a11y-avatar>`](#a11y-avatar)
- [`<a11y-button>`](#a11y-button)
- [`<a11y-card-link>`](#a11y-card-link)
- [`<a11y-checkbox>`](#a11y-checkbox)
- [`<a11y-checkbox-group>`](#a11y-checkbox-group)
- [`<a11y-file-input>`](#a11y-file-input)
- [`<a11y-focusable>`](#a11y-focusable)
- [`<a11y-input>`](#a11y-input)
- [`<a11y-label>`](#a11y-label)
- [`<a11y-live-region>`](#a11y-live-region)
- [`<a11y-picture>`](#a11y-picture)
- [`<a11y-progress>`](#a11y-progress)
- [`<a11y-radio-group>`](#a11y-radio-group)
- [`<a11y-reorder>`](#a11y-reorder)
- [`<a11y-select>`](#a11y-select)
- [`<a11y-skeleton>`](#a11y-skeleton)
- [`<a11y-spinner>`](#a11y-spinner)
- [`<a11y-switch>`](#a11y-switch)
- [`<a11y-tabs>`](#a11y-tabs)
- [`<a11y-toolbar>`](#a11y-toolbar)
- [`<a11y-tree>`](#a11y-tree)
- [`<a11y-textarea>`](#a11y-textarea)
- [`<a11y-visually-hidden>`](#a11y-visually-hidden)

### Overlays

Behavior shared by overlays is described once, in [Common to all overlays](#common-to-all-overlays).

- [`<a11y-blocking-loader>`](#a11y-blocking-loader)
- [`<a11y-context-menu>`](#a11y-context-menu)
- [`<a11y-drawer>`](#a11y-drawer)
- [`<a11y-dropdown>`](#a11y-dropdown)
- [`<a11y-emergency-dialog>`](#a11y-emergency-dialog)
- [`<a11y-floating>`](#a11y-floating)
- [`<a11y-modal>`](#a11y-modal)
- [`<a11y-notification-banner>`](#a11y-notification-banner)
- [`<a11y-popover>`](#a11y-popover)
- [`<a11y-snackbar>`](#a11y-snackbar)
- [`<a11y-tooltip>`](#a11y-tooltip)

### Import paths

Import paths follow the folder names: `a11y-elements/components/<name>` or `a11y-elements/overlays/<name>` (add `/element` for the class), and `dist/browser/<group>/<name>/define.js` for zero-build.

### Values

Elements that hold a value (checkbox, switch, select, radio-group, checkbox-group, input, textarea, file-input) share one contract, typed as `ValueElement<V>` in `a11y-elements/core`: `getValue()` reads it, `setValue(value)` writes it silently (no events, no `onChange`), and `onChange(value)` is called when the user changes it. The native controls inside stay the source of truth and the ones that submit.

### CSS attributes

Attributes that set a CSS variable (spinner `size`/`color`/…, avatar `size`, skeleton `width`/`height`) win over your own inline value for that variable only while they're set. See [Scope to one instance](#scope-to-one-instance).

## Usage

### Zero-build 

Load a component's browser bundle directly, no bundler required:

```html
<link rel="stylesheet" href="node_modules/a11y-elements/dist/a11y.css" />
<script type="module" src="node_modules/a11y-elements/dist/browser/components/spinner/define.js"></script>

<a11y-spinner></a11y-spinner>
```

* Each component has its own `define.js` under `dist/browser/**`. Load only the ones you use.
* They share their common code through `chunk-*.js` files in `dist/browser/`, so the browser fetches it once however many you load. Serve them from the package's `dist/browser/` folder as is: a `define.js` copied on its own won't load.
* `dist/browser/all.js` registers every element at once and exports everything the individual bundles do.
* Page-wide state is shared between bundles, so mixing several on one page is safe. 
* Overlay bundles also export `dismissAllOverlays()`:

```html
<script type="module">
  import { dismissAllOverlays } from './node_modules/a11y-elements/dist/browser/overlays/modal/define.js';
  window.addEventListener('popstate', dismissAllOverlays); // e.g. close every open overlay on navigation
</script>
```

### Bundler / ESM

Import via the package's `exports` map, which exposes real per-component ESM output and `.d.ts` types:

```js
import 'a11y-elements/a11y.css';
import 'a11y-elements/components/checkbox';
import 'a11y-elements/overlays/modal';
import { A11yElement } from 'a11y-elements/core';
```

* There's no default export: `import 'a11y-elements'` alone will fail. 
* Import the component you want: `/element` gets you the class itself when you need it
* `import 'a11y-elements/all'` registers every element at once, and exports every element class plus `setStrings()`, `dismissAllOverlays()`, `notify()` and the other helpers the individual entries export.
* See [Elements](#elements) for every component.

Importing a component's subpath also adds its tag to TypeScript's `HTMLElementTagNameMap`, so exact-tag lookups such as `document.createElement('a11y-checkbox')` or `document.querySelector('a11y-checkbox')` come back typed as `CheckboxElement` without a cast.

### Per-element stylesheets

`a11y.css` holds every element. To load only what you use, each element also has its own stylesheet, `a11y-elements/css/<name>.css` (`dist/css/<name>.css`):

```html
<link rel="stylesheet" href="node_modules/a11y-elements/dist/css/tabs.css" />
<link rel="stylesheet" href="node_modules/a11y-elements/dist/css/textarea.css" />
```

```js
import 'a11y-elements/css/tabs.css';
```

```scss
@use 'pkg:a11y-elements/css/tabs.css'; // Sass, with its NodePackageImporter
```

* Each file has everything its element needs. `textarea.css` includes the field parts (`<a11y-label>`, `<a11y-hint>`, `<a11y-error>`, `<a11y-counter>`), `checkbox-group.css` includes the checkbox, and each overlay includes its runtime styles. Loading several files repeats what they share. That's harmless, and costs little once compressed.
* Styles come out the same as with `a11y.css`.
* The shared `:root` tokens (status colors, z-index scale, see [Shared tokens](#shared-tokens)) are in `css/tokens.css`. It's optional: every element reads them with a fallback. Load it before your own overrides of those tokens. Element files never include it, so a file loaded later can't reset your values.
* `a11y-dark.css` works with these files too.
* `<a11y-focusable>` has no stylesheet.

#### Scoped hosts (widgets, shadow roots)

A stylesheet compiled under a widget's own tags (light DOM) can't declare global `@keyframes` names, and `:root`/`html`/`body` rules never match there.

* The non-overlay files have no `:root`, `html` or `body` rules.
* The animated elements also come in a `.no-keyframes` variant: `spinner`, `skeleton`, `progress`, `blocking-loader`, `modal`, `drawer`, `emergency-dialog`, `snackbar` and `notification-banner`. Each animation reads its name from a variable, so you can declare your own keyframes and point the variable at them:

```scss
@use 'pkg:a11y-elements/css/spinner.no-keyframes.css';

@keyframes my-widget-spin { to { transform: rotate(360deg); } }
my-widget { --a11y-spinner-animation-name: my-widget-spin; }
```

* Instead of `tokens.css` or `a11y-dark.css`, set the `--a11y-color-*` semantic variables on your own element. Custom properties inherit into every element inside it.
* In a shadow root, adopt the file as is (`adoptedStyleSheets`, or a `<link>` inside the root). Keyframes declared in a shadow root apply there, so the complete files work.
* Overlays move to `document.body`, out of a widget's element and out of any shadow root, so they aren't styled there. The exception is `<a11y-tooltip portal="none">`, which stays where it's written (see [`a11y-tooltip`](#a11y-tooltip)). `tooltip.css` has no `:root`, `html` or `body` rule, so it compiles under a widget's tags as is.
* `<a11y-anchor>`'s new-tab suffix, the only node it adds, goes at the end of the link's shadow root, or of `<body>` for a light-DOM widget: never inside your widget's markup. It is never displayed, so it needs no styles.
* Inside a shadow root, two behaviors look ids up in the document, so they find nothing: `<a11y-tabs>`'s handling of same-page links and hashes, and `<a11y-anchor>`'s `aria-labelledby` text.

### Trusted Types (CSP)

On a page whose Content Security Policy has `require-trusted-types-for 'script'`, list `a11y-elements` in `trusted-types`:

```
Content-Security-Policy: require-trusted-types-for 'script'; trusted-types a11y-elements <your own policies>
```

Without Trusted Types nothing changes. With them:

* **The `a11y-elements` policy only covers `raw()`.** It is created the first time `raw()` markup is parsed. It passes that markup through unchanged: the markup is parsed into the inert document behind a `<template>` (nothing loads or runs there), then sanitized as nodes before anything reaches the page. The policy is private to the library, so no other script can use it. The library never creates a `default` policy.
* **`trustedRaw()` needs a `TrustedHTML`.** Its markup is inserted unsanitized, so it doesn't go through the library's policy: pass it a value made by your own policy, e.g. `trustedRaw(myPolicy.createHTML(markup))`. A plain string is rejected by the browser when the content is inserted.
* **`String(raw(…))` and `.__html` are strings.** If you assign them to `innerHTML` yourself, that's your own sink, and it needs your own policy.
* **Under a framework that [replaces the library's sanitizer](#host-integration-a-frameworks-own-sanitizer)** (Nutin), the framework's policy is used instead, and `a11y-elements` needn't be listed.
* **Loading two copies of the library** (two versions, or `dist/core` alongside `dist/browser`) makes two policies with the same name. The second copy to render logs a warning and its content is rejected, unless the CSP allows duplicates: `trusted-types a11y-elements 'allow-duplicates'`. One `dist/browser` load is a single copy: its elements share one chunk.
* `h()` sets attributes with `setAttribute()`, so `h('script', { src })` is a Trusted Types sink of yours, and the browser rejects it without a `TrustedScriptURL`.

### Announcements

`announce()` has screen readers read a message that has no place on screen: "Copied", "3 results", "Saved".

```js
import { announce } from 'a11y-elements/core'; // every element entry and all.js export it too

announce('Copied to the clipboard');
announce('Connection lost', { politeness: 'assertive' });
```

* It writes to a visually hidden live region at the end of `<body>`: `role="status"` for polite messages (the default), `role="alert"` for assertive ones. Keep assertive for urgent messages: it interrupts the user. Every bundle on the page shares the same region.
* The same message twice is read twice: the region is emptied first, and a repeat gets an invisible trailing non-breaking space added or removed, since VoiceOver skips a text identical to the one it just read.
* Messages sent within 100 ms of each other are read together ("3 files added. 1 file rejected."), so none is lost.
* The text is removed 5 seconds later, so nobody finds it later while browsing the page.
* It works while a modal, drawer or the blocking loader is open: those make the rest of the page `inert`, but never this region.
* It needs no stylesheet: the region is hidden through inline styles set from script, which a strict `style-src` CSP allows.
* It works for content in shadow roots and widgets too, since the region is in the page.

For status text that stays on screen, use [`<a11y-live-region>`](#a11y-live-region).

#### Reliability

Screen readers differ in how they handle live regions. The library does what it can, and the rest is up to how you use announcements:

* **Modal dialogs own the regions while open.** An open modal, drawer or emergency dialog points its `aria-owns` at `announce()`'s regions and at the toast and banner regions. VoiceOver ignores everything outside an `aria-modal` dialog, live regions included (checked by hand: without `aria-owns`, an announcement made while a modal is open isn't read); owned, the regions count as inside it. Only the accessibility tree changes: the Tab order stays the same. Ids you put in the dialog's `aria-owns` yourself are kept.
* **Never make an announcement the only way information reaches the user.** Keep errors visible next to their field (the field elements do this) and outcomes visible on the page. A missed announcement should cost the user little.
* **Inside a dialog, put an `<a11y-live-region>` in the dialog's own content.** It's inside the modal, so every screen reader reads it. This is the most reliable option.
* **Avoid critical toasts while a modal is open.** Show the message inside the dialog, or after it closes.
* **Check it yourself:** `e2e/screen-readers.html` in the repository lists each scenario with what you should hear, for VoiceOver, NVDA, JAWS and TalkBack.

### Translating built-in strings

A few English strings end up in accessible names and announcements. Replace them page-wide with `setStrings()`, exported from `a11y-elements/core` and from every zero-build `define.js`:

```js
import { setStrings } from 'a11y-elements/core';

setStrings({
  closeDialog: 'Fermer la boîte de dialogue',
  opensInNewTab: '(nouvel onglet)',
  navigatedTo: 'Aller à {name}',
});
```

| Key | Default | Used by | Per-instance override |
| --- | --- | --- | --- |
| `opensInNewTab` | `(opens in new tab)` | `<a11y-anchor>` new-tab links | `new-tab-label` |
| `navigatedTo` | `Navigated to {name}` | `<a11y-anchor>` jump announcement (`{name}` is the target's name) | `navigated-label` |
| `closeDialog` | `Close dialog` | the × button of `<a11y-modal>`, `<a11y-drawer>`, `<a11y-emergency-dialog>`, an expandable `<a11y-floating>`'s panel | `close-label` |
| `confirm` / `cancel` | `OK` / `Cancel` | the buttons of `confirmDialog()` | `confirmLabel` / `cancelLabel` |
| `dismiss` | `Dismiss` | the × button of each `<a11y-notification-banner>` item, of each `<a11y-snackbar>` toast, and of a `dismissible` `<a11y-floating>` | `dismiss-label` |
| `loading` | `Loading` | `<a11y-spinner>`, `<a11y-blocking-loader>` | `label` / `message` |
| `progress` | `Progress` | `<a11y-progress>` without a label | `label` / `aria-label` |
| `avatar` | `Avatar` | `<a11y-avatar>` with no `alt` or `initials` | `alt` / `initials` |
| `characterCount` | `{count} / {max}` | the visible text of an `<a11y-counter>` | — |
| `charactersRemaining` | `{count} characters remaining` | what an `<a11y-counter>` announces near the limit | — |
| `characterRemaining` | `{count} character remaining` | the same, with one character left | — |
| `selectAll` | `Select all` | the generated checkbox of `<a11y-checkbox-group select-all>` | `select-all-label` |
| `browseFiles` | `Browse files` | the browse button of `<a11y-file-input>` | `browse-label` |
| `dropFiles` | `or drop files here` | the drag & drop prompt of `<a11y-file-input>` | `drop-label` |
| `selectedFiles` | `Selected files` | the name of `<a11y-file-input>`'s file list | — |
| `remove` / `removeFile` | `Remove` / `Remove {name}` | the visible text / accessible name of each remove button of `<a11y-file-input>` | — |
| `fileAdded` / `filesAdded` | `{name} added` / `{count} files added` | what `<a11y-file-input>` announces after a pick or a drop | — |
| `fileAlreadyAdded` | `{name} is already in the list` | what `<a11y-file-input>` announces for a picked or dropped file it already lists (same name, size, type and date) | — |
| `fileRemoved` | `{name} removed` | what `<a11y-file-input>` announces after a removal | — |
| `fileTypeRejected` | `{name} wasn’t added: this type of file isn’t allowed` | a file `accept` rules out | `type-rejected-message` |
| `fileSizeRejected` | `{name} wasn’t added: it’s larger than {maxSize}` | a file over `max-size` | `size-rejected-message` |
| `fileCountRejected` | `{name} wasn’t added: too many files (maximum {max})` | a file past `max-files` | `count-rejected-message` |
| `reorderItem` | `Reorder {name}` | the name of each `<a11y-reorder>` handle | your own `aria-label` |
| `reorderInstructions` | `Press Space to pick up. Use the arrow keys to move, Space to drop, Escape to cancel.` | the handles' description | — |
| `reorderMoveUp` / `reorderMoveDown` | `Move {name} up` / `Move {name} down` | `<a11y-reorder>` move buttons | your own `aria-label` |
| `reorderMoveFirst` / `reorderMoveLast` | `Move {name} to the top` / `Move {name} to the bottom` | the same | your own `aria-label` |
| `reorderPickedUp` | `{name} picked up. Position {position} of {count}.` | what `<a11y-reorder>` announces on a pick-up | — |
| `reorderMovedTo` | `Moved to position {position} of {count}.` | each keyboard step | — |
| `reorderDropped` | `{name} dropped at position {position} of {count}.` | a drop | — |
| `reorderCancelled` | `Reorder cancelled. {name} back at position {position} of {count}.` | Escape | — |
| `reorderMoved` | `{name} moved to position {position} of {count}.` | a move button, or a drag | — |
| `treeSelectedCount` | `{count} selected` | a range or select all in `<a11y-tree selection="multiple">` | — |
| `treeItemSelected` / `treeItemDeselected` | `{name} selected` / `{name} deselected` | a toggle in `<a11y-tree selection="multiple">` | — |
| `buttonBusy` | `Working…` | what `<a11y-button>` announces when it becomes `busy` | `busy-label` |

* An instance attribute wins over `setStrings()`, which wins over the default. Keys you leave out keep their current value.
* Elements already on the page update right away, so calling it again on a language switch is enough.
* `resetStrings()` restores the English defaults.


### Host integration (a framework's own sanitizer)

A framework that has its own sanitizer, Trusted Types policy and markup type (Nutin's `html```/`raw()`) can have this library use them instead of its own: content given to `h()`, `notify()`, `showNotificationBanner()`, `confirmDialog()`… then goes through the framework's rules, and the library's sanitizer and `a11y-elements` policy aren't bundled.

Everything that turns markup into nodes goes through one module, `a11y-elements/core/host` (`dist/core/host.js`). A host replaces it at build time with a module that has the same exports, for example with a bundler alias. Inside the package it's imported as `./host.js` / `../../core/host.js`, so the alias must match the resolved file, not only the `a11y-elements/core/host` specifier. Its path and its exports change only in a major version.

| Export | What a replacement must do |
| --- | --- |
| `raw(markup)` | Return markup that `isRaw()` recognizes and `rawNodes()` sanitizes. |
| `trustedRaw(markup)` | Return markup that `isRaw()` recognizes. The default inserts it as is. A host may still sanitize it (Nutin does), as long as it keeps the `id`/`name` values `raw()` drops. |
| `isRaw(value)` | `true` for its own markup type, for `raw()`/`trustedRaw()` values, and for those of other copies of this library (the brand below). `false` for anything else, plain `{ __html }` objects included. |
| `rawNodes(value, parent)` | The value's nodes, parsed with an element like `parent` as context (`<tr>` under a `<tbody>`, SVG under an `<svg>`), detached, `parent` untouched. `raw()` content is sanitized: no `<script>`, `<style>`, `<link>`, `<base>`, `<meta>`, `<noscript>`, event handlers, `srcdoc`, `javascript:` URLs, `data:` frame sources, SVG animations of URL attributes, or `id`/`name` values that shadow a `document` or `<form>` built-in. |

Values made by `raw()`/`trustedRaw()` carry a brand shared by every copy of the library, so markup made by one copy (a `dist/browser` bundle, a widget) is recognized by another: `Symbol.for('a11y-elements/raw')` is `true`, `Symbol.for('a11y-elements/raw-source')` holds the markup as given, `Symbol.for('a11y-elements/raw-trusted')` is `true` for `trustedRaw()`, and `Symbol.for('a11y-elements/raw-trusted-html')` holds the `TrustedHTML` given to `trustedRaw()`, if any. These names change only in a major version.

**Types.** The content parameters take `Markup`: `raw()`'s `Raw`, plus every type a host adds to the `HostMarkup` interface by declaration merging. A host's adapter declares its markup type there, so the host's markup typechecks as content:

```ts
declare module 'a11y-elements/core/host' {
  interface HostMarkup { nutin: SafeHtml } // the property name doesn't matter
}
```

`raw()` and `trustedRaw()` are typed as returning `Markup` too: `Raw` alone without a host, and `Raw` or the host's type with one, which is what they return there. So under a host, read their string form with `String()`, not `.__html`, or use the host's own `raw()`.

The alias swaps code only: types still come from this package. Check the adapter against the contract's types (`satisfies typeof import('a11y-elements/core/host')`, with `import type` so the alias can't point it at itself).

**Contract tests.** `a11y-elements/core/host-contract` checks a replacement against everything above. It takes your test runner's globals, imports nothing itself (it loads in plain Node), and uses only `toBe`, `toEqual`, `toContain`, `toBeTruthy`, `toBeFalsy` and `.not`. It needs a DOM (jsdom, happy-dom…) when the tests run:

```js
import { runHostContract } from 'a11y-elements/core/host-contract';
import * as host from './a11y-host.js';

runHostContract(host, { describe, it, expect }, { trustedRawSanitized: true }); // the option: a host that sanitizes trustedRaw()
```

## Accessibility components

### `a11y-anchor`

Enhances a real `<a href>`:

* **Same-page links** (`href="#id"`) smooth-scroll to the target (instantly under `prefers-reduced-motion: reduce`), move focus to it, and announce the navigation to screen readers by the target's `aria-label`, `aria-labelledby` or heading, falling back to its `id`. The target is made focusable with `tabindex="-1"` while focused; a `tabindex` it already had is restored on blur. The fragment is still added to the URL and history (with `history.pushState()`, so no `hashchange` event and no `:target` update). A link whose target doesn't exist, or whose fragment is malformed, is left to the browser. As on any link, Enter follows it and Space scrolls the page.
* **New-tab links** (`target="_blank"` or a named target) get `rel="noopener noreferrer"` and "(opens in new tab)" appended to their accessible name. The link names itself plus the suffix: `aria-labelledby="<its id> <suffix id>"`. Its own name stays whatever it is, and stays current: its text (also when your framework edits it), an `<img alt>`, or its `aria-label`, which is never rewritten. A link with its own `aria-labelledby` keeps it, with the suffix id added at the end. A link without an `id` gets a generated one. Nothing is inserted inside the link or the element: the suffix is a `hidden` element in a container at the end of `<body>`, or at the end of the link's shadow root, shared by every link and every copy of the library. Modals never make that container `inert`.

Both strings can be [translated](#translating-built-in-strings).

```html
<a11y-anchor><a href="#section-2">Jump to section 2</a></a11y-anchor>
<a11y-anchor><a href="https://example.com" target="_blank">External site</a></a11y-anchor>
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `new-tab-label` | attribute | `(opens in new tab)` | Suffix added to new-tab links' accessible name. |
| `navigated-label` | attribute | `Navigated to {name}` | Jump announcement; `{name}` is replaced by the target's name. |

No CSS variables of its own: style the `<a>` directly.

### `a11y-avatar`

An avatar image with an initials fallback. When the image is missing or fails to load, the initials show instead and the element gets `role="img"` with an `aria-label`.

```html
<a11y-avatar alt="Jane Doe" src="jane.jpg" initials="JD" size="3rem"></a11y-avatar>
<a11y-avatar alt="John Roe" initials="JR" shape="square"></a11y-avatar>
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `src` | attribute | — | Image URL. |
| `alt` | attribute / property | `''` | Image alt text; also the accessible name of the initials fallback (then `initials`, then `Avatar`). |
| `initials` | attribute | — | Text shown when there's no image, or it fails to load. |
| `size` | attribute | — | Sets `--a11y-avatar-size`. |
| `shape` | attribute / property | `circle` | `circle` or `square`. |

The initials are set in Arial rather than the page font, so they fit the circle the same way everywhere. Set `--a11y-avatar-font-family` to use your own font.

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-avatar-border-radius-circle` | `9999px` |
| `--a11y-avatar-border-radius-square` | `4px` |
| `--a11y-avatar-color-surface` | `#f3f4f6` |
| `--a11y-avatar-color-text-muted` | `#6b7280` |
| `--a11y-avatar-font-family` | `Arial, sans-serif` |
| `--a11y-avatar-font-size-ratio` | `0.38` |
| `--a11y-avatar-font-weight` | `600` |
| `--a11y-avatar-initials-letter-spacing` | `0.05em` |
| `--a11y-avatar-size` | `2.5rem` |

</details>

### `a11y-button`

Enhances one real `<button>`, its direct child, with two states a native button can't express accessibly. The button stays the button: its look, content, `type` and listeners are yours.

* **Unavailable, with a reason** (`disabled-reason`). `disabled` takes a button out of the tab order, so keyboard and screen-reader users never find it or learn why it can't be used. This keeps it focusable instead, with `aria-disabled="true"` and the reason as its description (a visually hidden sibling linked through `aria-describedby`, after any ids you set). A click does nothing, and neither do Enter, Space or a form's implicit submission (Enter in a field), which all go through `click`: it's stopped in the capture phase on `<a11y-button>`, before your listeners, and its default is prevented.
* **Busy** (`busy`). Unavailable the same way, so there's no double submit (`aria-disabled="true"`), with a spinner drawn after the button's content (a CSS `::after`, so nothing is added to its name), and one polite announcement each time it starts.

Without either attribute, the button is left as you wrote it. An `aria-disabled` you set yourself is kept, and styled as unavailable. For a toggle, put `aria-pressed` on the button and flip it in your click handler: no wrapper needed.

```html
<a11y-button disabled-reason="Type or paste JSON first.">
    <button type="button">Copy</button>
</a11y-button>

<a11y-button busy busy-label="Redirecting to checkout…">
    <button type="submit">Pay</button>
</a11y-button>
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `disabled-reason` | attribute / property (`disabledReason`) | — | Makes the button unavailable and describes why. Empty or absent: available. |
| `busy` | attribute / property | absent | Makes the button unavailable and shows the spinner. |
| `busy-label` | attribute | `Working…` | What's announced when `busy` starts. |
| `unavailable` | property (read-only) | — | Whether clicks are blocked (`busy` or a reason). |

A `<button>` with no accessible name (no text, `aria-label`, `aria-labelledby` or `title`), such as an icon button, logs a console warning.

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-button-busy-cursor` | `progress` |
| `--a11y-button-color-disabled-bg` | `#e5e7eb` (`--a11y-color-surface-disabled`) |
| `--a11y-button-color-disabled-border` | `#d1d5db` (`--a11y-color-border`) |
| `--a11y-button-color-disabled-text` | `#6b7280` (`--a11y-color-text-disabled`) |
| `--a11y-button-disabled-cursor` | `not-allowed` |
| `--a11y-button-spinner-animation-name` | `a11y-spinner-spin` |
| `--a11y-button-spinner-color` | `currentColor` |
| `--a11y-button-spinner-duration` | `0.8s` (4× under `prefers-reduced-motion`) |
| `--a11y-button-spinner-gap` | `0.5em` |
| `--a11y-button-spinner-size` | `1em` |
| `--a11y-button-spinner-thickness` | `2px` |

</details>

### `a11y-card-link`

Makes a whole card go to one page through a real `<a href>` inside it (usually around the title). The link stays the card's only tab stop and its accessible name, so screen readers announce a link named by the title, Enter follows it, Space scrolls the page, and middle-click, "Open in new tab" and "Copy link address" work on it.

A click anywhere else on the card is forwarded to the link with a real `click()`, so your own click handlers on the link (an SPA router's) run for it too. Clicks aren't forwarded when they land on another control in the card (a button, a second link, an input…), when the user was selecting text, or when something already called `preventDefault()`. Cmd/Ctrl/Shift-click and middle-click on the card open the link in a new tab.

The card gets no `role` or `tabindex`. Use it for cards that navigate; for cards that perform an action, use a `<button>` or [`<a11y-focusable>`](#a11y-focusable).

```html
<a11y-card-link describe>
  <div class="card">
    <svg aria-hidden="true">…</svg>
    <h3><a href="/articles/why-nutin">Why Nutin?</a></h3>
    <p data-card-description>The idea behind the framework…</p>
  </div>
</a11y-card-link>
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `describe` | attribute (boolean) | — | Adds the `data-card-description` element to the link's `aria-describedby` (giving it an id if it has none), so it's read after the title. |
| `data-card-link` | attribute, on an `<a href>` inside | — | The link to use when the card has several. Otherwise the first `<a href>` is used. Without one, a console warning is logged. |
| `data-card-description` | attribute, on an element inside | — | The description `describe` points to. |
| `link` | property (read-only) | — | The link the card navigates through. |

The whole card is outlined while its link has keyboard focus (`:has(:focus-visible)`). In browsers without `:has()`, the link keeps its own focus ring.

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-card-link-focus-outline-color` | `#2563eb` |
| `--a11y-card-link-focus-outline-offset` | `2px` |
| `--a11y-card-link-focus-outline-width` | `2px` |

</details>

### `a11y-checkbox`

Wraps a real `<input type="checkbox">` in a `<label>` with a visible label text. The input stays yours: `name`, `checked`, `disabled`, `required` are plain HTML attributes on it.

```html
<a11y-checkbox id="terms" label="Accept terms">
    <input type="checkbox" name="terms" required>
</a11y-checkbox>
```

For a label with links or other markup, wrap the input in your own `<label>` inside the element, with the text in `<span class="a11y-checkbox__label">`. The element uses your label instead of adding its own, and styles it the same way:

```html
<a11y-checkbox>
    <label>
        <input type="checkbox" name="terms" required>
        <span class="a11y-checkbox__label">I accept the <a href="/terms">terms</a></span>
    </label>
</a11y-checkbox>
```

```ts
import 'a11y-elements/components/checkbox';
import type { CheckboxElement } from 'a11y-elements/components/checkbox/element';

const checkbox = document.getElementById('terms') as CheckboxElement;
checkbox.onChange = (checked) => console.log('accepted:', checked);
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `label` | attribute | — | Visible label text. |
| `indeterminate` | attribute | absent | Sets the input's `indeterminate` state (it has no HTML attribute of its own). |
| `onChange` | callback | — | `(checked: boolean) => void`, called on every `change`. |
| `getValue()` / `setValue(checked)` | method | — | Reads / sets `checked`. |

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-checkbox-border-radius` | `2px` |
| `--a11y-checkbox-checkmark-background-size` | `75%` |
| `--a11y-checkbox-color-background` | `#ffffff` |
| `--a11y-checkbox-color-border` | `#d1d5db` |
| `--a11y-checkbox-color-border-strong` | `#9ca3af` |
| `--a11y-checkbox-color-disabled-bg` | `#e5e7eb` |
| `--a11y-checkbox-color-primary` | `#2563eb` |
| `--a11y-checkbox-color-text` | `#111827` |
| `--a11y-checkbox-disabled-opacity` | `0.6` |
| `--a11y-checkbox-focus-outline-offset` | `2px` |
| `--a11y-checkbox-focus-outline-width` | `2px` |
| `--a11y-checkbox-gap` | `0.5rem` |
| `--a11y-checkbox-input-border-width` | `2px` |
| `--a11y-checkbox-input-size` | `1.125rem` |
| `--a11y-checkbox-label-font-size` | `1rem` |
| `--a11y-checkbox-label-line-height` | `1.4` |
| `--a11y-checkbox-transition-duration` | `0.2s` |

</details>

### `a11y-checkbox-group`

Wraps your checkboxes in a `<fieldset>` with a `<legend>`, styled like `<a11y-checkbox>`. Add `select-all` for a "Select all" checkbox: it's checked when every option is, partly checked when some are, and checks or unchecks them all. It has no `name`, so it's never submitted, and disabled options keep their own state.

```html
<a11y-checkbox-group id="toppings" legend="Toppings" select-all>
    <label><input type="checkbox" name="toppings" value="cheese"> Cheese</label>
    <label><input type="checkbox" name="toppings" value="ham"> Ham</label>
</a11y-checkbox-group>
```

```ts
import 'a11y-elements/components/checkbox-group';
import type { CheckboxGroupElement } from 'a11y-elements/components/checkbox-group/element';

const group = document.getElementById('toppings') as CheckboxGroupElement;
group.onChange = (values) => console.log('toppings:', values);
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `legend` | attribute | — | Visible group label. |
| `aria-label` | attribute | — | Group name when there's no `legend`. Moved onto the `<fieldset>`: the host has no role, so it may not carry a name. Set it again to change it, or to `""` to remove it. |
| `disabled` | attribute | absent | Disables every option (through the fieldset). |
| `select-all` | attribute | absent | Adds the "Select all" checkbox after the legend. |
| `select-all-label` | attribute | `Select all` | Its text; also `setStrings({ selectAll })`. |
| `onChange` | callback | — | `(values: string[]) => void`, called once per user action, a "Select all" click included. |
| `getValue()` / `setValue(values)` | method | — | Reads the checked values / checks exactly those values. |
| `selectAll()` / `unselectAll()` | method | — | Checks / unchecks every enabled option. Like `setValue()`, fires no events. |

A "Select all" click fires `input` and `change` on every option it changes.

Options use the `--a11y-checkbox-*` variables above.

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-checkbox-group-color-text-muted` | `#6b7280` |
| `--a11y-checkbox-group-disabled-opacity` | `0.6` |
| `--a11y-checkbox-group-legend-font-size` | `0.875rem` |
| `--a11y-checkbox-group-legend-margin-bottom` | `0.5rem` |
| `--a11y-checkbox-group-options-gap` | `0.5rem` |
| `--a11y-checkbox-group-select-all-border` | `1px solid #d1d5db` (`--a11y-color-border`) |
| `--a11y-checkbox-group-select-all-padding-bottom` | `0.5rem` |

</details>

### `a11y-file-input`

A file picker built from a real `<input type="file">`, with the same parts as [`a11y-input`](#a11y-input). Files can be browsed for or dropped onto the element. It only picks files: the input keeps its `name` and submits them with the form, or you read `getValue()` and upload them yourself.

```html
<a11y-file-input max-size="5MB" max-files="3" previews value-missing-message="Add at least one file">
  <a11y-label>Attachments</a11y-label>
  <input type="file" name="attachments" multiple accept=".pdf,image/*" required>
  <a11y-hint>PDF or images, up to 5 MB each.</a11y-hint>
  <a11y-error></a11y-error>
</a11y-file-input>
```

It adds, after the input, a drop zone with a "Browse files" button, then (after your parts) the list of selected files, the list of files that weren't added, and a status region for announcements.

**Accessibility.**

* The native input is visually hidden, not removed. It's still the control that gets focus, is announced as a file button, carries `required`, and gets the field's `aria-describedby` and `aria-invalid`. The focus ring shows on "Browse files".
* "Browse files" is a real `<label>` for the input, so it opens the picker without script, and its text is part of the input's accessible name (voice control users can say "click Browse files").
* Dragging is a shortcut, never the only way: everything works from the keyboard. The drop prompt is hidden from assistive tech.
* Each file has a "Remove" button named "Remove report.pdf". After a removal, focus moves to the next file's button, else the previous one, else the input.
* What was added, removed or not added is announced politely. Files that weren't added are also listed on screen with the reason, until the next change.
* Errors show with the same timing as `<a11y-input>`, plus right after a drop or a removal: removing the last file of a `required` field shows the error at once. With `show-errors-on="submit"`, neither does: only a submit attempt shows it. `resetValidation()` works as on `<a11y-input>`.

**Rules.** `accept` (checked on drop too, which the browser doesn't do), `max-size` and `max-files` are checked as files come in. A file that fails one is not added, so these rules never make the field invalid. `required` and `validators` still do: validators get the input as their second argument, so they can read `control.files`.

With `multiple`, browsing or dropping again adds to the selection (duplicates are skipped) instead of replacing it. Without it, the new file replaces the current one, unless it's rejected.

Style the drag-over state with `a11y-file-input:state(dragover)` or `.a11y-file-input__dropzone[data-dragover]`. The `:state(touched)`, `:state(dirty)` and `:state(user-invalid)` states work as on `<a11y-input>`.

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `max-size` | attribute | — | Largest file accepted: `500KB`, `5MB`, `1GB` or bytes (1 KB = 1024 bytes). |
| `max-files` | attribute | — | Most files the selection can hold, with `multiple`. |
| `previews` | attribute | `false` | Shows a thumbnail next to image files. |
| `browse-label` / `drop-label` | attribute | see [strings](#translating-built-in-strings) | Text of the browse button / of the drop prompt. |
| `type-rejected-message` / `size-rejected-message` / `count-rejected-message` | attribute | see [strings](#translating-built-in-strings) | Why a file wasn't added. `{name}`, `{maxSize}` and `{max}` are filled in. |
| `value-missing-message`, … | attribute | browser's | As on [`a11y-input`](#a11y-input). |
| `show-errors-on` | attribute | — | As on `a11y-input`. `submit` also stops a drop or a removal from showing the error. |
| `validators` | property | `[]` | As on `a11y-input`; the second argument is the input. |
| `onChange` / `onInput` | callback | — | `(files: File[]) => void`, called once per pick, drop or removal. |
| `getValue()` | method | — | The selected files. |
| `setValue(files)` | method | — | Replaces the selection, silently: no events, no announcement. The rules still apply. |
| `addFiles(files)` | method | — | Adds files as a drop would: checked, announced, then `input` and `change` fire. Handy for a paste handler. |
| `removeFile(fileOrIndex)` / `clear()` | method | — | Removes one file / all of them, silently. |
| `checkValidity()` / `reportValidity()` / `resetValidation()` | method | — | As on `a11y-input`. |

Sizes are formatted with `Intl` in the language of the closest `lang` attribute (`1.5 MB`, `1,5 Mo`, …).

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-file-input-button-border-radius` | `4px` |
| `--a11y-file-input-button-font-weight` | `600` |
| `--a11y-file-input-button-padding-x` | `1rem` |
| `--a11y-file-input-button-padding-y` | `0.5rem` |
| `--a11y-file-input-color-background` | `#ffffff` |
| `--a11y-file-input-color-border` | `#d1d5db` |
| `--a11y-file-input-color-disabled-bg` | `#e5e7eb` |
| `--a11y-file-input-color-disabled-text` | `#9ca3af` |
| `--a11y-file-input-color-dragover-bg` | `#eff6ff` |
| `--a11y-file-input-color-error` | `#b91c1c` |
| `--a11y-file-input-color-primary` | `#2563eb` |
| `--a11y-file-input-color-text` | `#111827` |
| `--a11y-file-input-color-text-muted` | `#6b7280` |
| `--a11y-file-input-dropzone-border-radius` | `8px` |
| `--a11y-file-input-dropzone-border-width` | `2px` |
| `--a11y-file-input-dropzone-gap` | `0.5rem` |
| `--a11y-file-input-dropzone-padding` | `1.5rem 1rem` |
| `--a11y-file-input-focus-outline-offset` | `2px` |
| `--a11y-file-input-focus-outline-width` | `2px` |
| `--a11y-file-input-gap` | `0.25rem` |
| `--a11y-file-input-item-border-radius` | `4px` |
| `--a11y-file-input-item-gap` | `0.75rem` |
| `--a11y-file-input-item-padding` | `0.5rem 0.75rem` |
| `--a11y-file-input-list-gap` | `0.5rem` |
| `--a11y-file-input-list-margin-top` | `0.25rem` |
| `--a11y-file-input-preview-border-radius` | `4px` |
| `--a11y-file-input-preview-size` | `2.5rem` |
| `--a11y-file-input-transition-duration` | `0.2s` |

The hint and error use the [shared field variables](#a11y-input).

</details>

### `a11y-focusable`

Makes a non-button element behave like a button: `role="button"`, `tabindex="0"` (unless you set your own), and Enter/Space on the element itself fire a real `click`, so one `click` listener covers mouse and keyboard. Keys pressed in a control nested inside are left to that control, and nothing fires while `aria-disabled="true"`: no `click` from the keyboard or the pointer. Prefer a real `<button>` whenever you can.

It's for **actions**. Cards that go to another page should use [`<a11y-card-link>`](#a11y-card-link) or a plain `<a href>`: a button role, Space activation and no `href` mislead screen-reader users and break "Open in new tab".

```html
<a11y-focusable aria-label="Expand menu">
    <svg aria-hidden="true">…</svg> Menu
</a11y-focusable>
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `aria-label` | attribute | — | Accessible name. Without it, `aria-labelledby`, `title` or visible text, a console warning is logged. |

No CSS variables.

### `a11y-input`

A text field built from a real `<input>` and optional parts, wired together for you:

* `<a11y-label>`: the visible label, linked with `for`. See [`a11y-label`](#a11y-label).
* `<a11y-hint>`: help text, any number of them, added to the input's `aria-describedby`.
* `<a11y-error>`: where the validation message is shown. It's hidden, and left out of `aria-describedby`, until there's an error to show.
* `<a11y-counter>`: a length counter, see [`a11y-textarea`](#a11y-textarea).

```html
<form>
  <a11y-input type-mismatch-message="Enter an email like name@example.com">
    <a11y-label>Email</a11y-label>
    <input type="email" name="email" required>
    <a11y-hint>We never share it.</a11y-hint>
    <a11y-error></a11y-error>
  </a11y-input>
</form>
```

The input stays yours and is never regenerated. 

It keeps its `name` and submits its own value, so the form works before the script loads, and native constraints (`required`, `type`, `pattern`, `minlength`, `min`, …) do the validating. 

Ids you set are kept; missing ones are generated.

- **When errors show.** 

Like `:user-invalid`, a field isn't flagged while it's first being filled in. 

Its error shows when it's left after an edit, or when a submit attempt finds it invalid. 

From then on it updates as the user types, and a form reset hides it again. 

For a field that's often left empty on purpose, such as a composer for a new note that stays open, add `show-errors-on="submit"`. Leaving the field then never flags it, even after typing and deleting. Only a submit attempt (or `reportValidity()`) shows the error, which then updates live as above. Validity is the same either way: an empty `required` field still blocks the submit. Changing the attribute doesn't hide an error that's already shown.

```html
<a11y-textarea show-errors-on="submit" value-missing-message="Write something first">
  <a11y-label>New note</a11y-label>
  <textarea required></textarea>
  <a11y-error></a11y-error>
</a11y-textarea>
```

If your code empties the field after a successful submit, without a form reset, call `resetValidation()` next. It returns the field to pristine (not touched, not edited, error hidden) and keeps the value. Clear the value first, then reset: setting `control.value` fires no event, so a reset made before the clear would leave the host's validity out of date.

```js
composer.setValue('');
composer.resetValidation();
```

While shown, the input has `aria-invalid="true"` and the message is in its `aria-describedby`.

- **Submitting.** 

With an `<a11y-error>`, the message is shown there instead of in the browser's bubble, and the form's first invalid field is focused. Without one, the browser's bubble is left alone.

- **Why the submit button stays enabled.** 

Nothing here disables your submit button while fields are invalid, and doing it yourself is best avoided. 

A disabled button doesn't say what's wrong, leaves the Tab order (screen reader and keyboard users may not find it at all), is often too faint to read, and makes a form look invalid before anything has been typed. 

Instead, let the submit happen: it's blocked, each error shows next to its field, and focus moves to the first invalid one. 

Disabling the button *while a submission is in flight*, to prevent double submits, is a different matter and is fine as long as the busy state is announced.

**Empty fields.** Validation follows the browser's rules, which have two consequences:

* Every constraint except `required` skips an empty value. `minlength`, `pattern`, `type="email"`, `min`, … all pass on `""`, so a field without `required` is valid when empty: the form submits and no error shows. Add `required` (and `value-missing-message`) when the field must be filled.
* `minlength` / `maxlength` only flag a value the user typed. A value set from code (`control.value`, `setValue()`) passes them until it's edited.

`validators` do run on an empty value. To keep an optional field optional, return `null` for `""`.

**Custom rules.** `validators` run in order once the native constraints pass; the first message returned is the error. It goes through `setCustomValidity()`, so it blocks submission like a native one. Set `validators` instead of calling `setCustomValidity()` yourself, which the next validation would clear.

```ts
import 'a11y-elements/components/input';
import type { InputElement } from 'a11y-elements/components/input/element';

const username = document.getElementById('username') as InputElement;
username.validators = [(value) => (takenNames.has(value) ? 'That name is taken' : null)];
```

**The host is form-associated.** It mirrors the input through `ElementInternals`: its validity follows the input's (anchored to it), and it exposes custom states for styling:

```css
a11y-input:state(user-invalid) { background: #fef2f2; } /* the error is shown */
a11y-input:state(touched) { … }                        /* left at least once */
a11y-input:state(dirty) { … }                          /* edited at least once */
```

Where `:state()` isn't supported, style `input[aria-invalid="true"]` instead.

**Disabled fields.** Inside a `<fieldset disabled>`, the host matches `:disabled` too, natively, so the label and hints can follow the input:

```css
a11y-input:disabled > a11y-label,
a11y-input:disabled > a11y-hint { opacity: 0.6; }
```

A disabled field counts as valid: its error hides while the fieldset is disabled and comes back once it's enabled. This works the same on `<a11y-textarea>` and `<a11y-file-input>`.

Checkbox, radio, range, color, file, hidden and button inputs are left alone: use `<a11y-checkbox>`, `<a11y-checkbox-group>`, `<a11y-radio-group>`, … for those.

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `value-missing-message` | attribute | browser's | Message when `required` isn't met. |
| `type-mismatch-message` | attribute | browser's | Message when the value doesn't match `type` (`email`, `url`). |
| `pattern-mismatch-message` | attribute | browser's | Message when the value doesn't match `pattern`. |
| `too-short-message` / `too-long-message` | attribute | browser's | Messages for `minlength` / `maxlength`. |
| `range-underflow-message` / `range-overflow-message` | attribute | browser's | Messages for `min` / `max`. |
| `step-mismatch-message` / `bad-input-message` | attribute | browser's | Messages for `step`, and for input the browser can't parse (e.g. text in a number field). |
| `show-errors-on` | attribute | — | `submit`: errors show only on a submit attempt or `reportValidity()`, never when the field is left. Any other value, or none: they also show when the field is left after an edit. |
| `validators` | property | `[]` | `((value, control) => string \| null)[]`, run after the native constraints. |
| `onInput` / `onChange` | callback | — | `(value: string) => void`, called on every `input` / `change`. |
| `getValue()` / `setValue(value)` | method | — | Reads / sets the value. `setValue` re-validates without marking the field as edited. |
| `checkValidity()` | method | — | Returns whether the field is valid, without showing anything. |
| `reportValidity()` | method | — | Shows the error and focuses the input when it's invalid. |
| `resetValidation()` | method | — | Back to pristine (not touched, not edited, error hidden), keeping the value. Clear the value before calling it. |
| `validity` / `validationMessage` / `willValidate` / `form` | property | — | Same as on the input; `validationMessage` includes your overrides. |

Message attributes can use `{min}`, `{max}`, `{minlength}` and `{maxlength}`, filled from the input's attributes: `too-short-message="At least {minlength} characters"`.

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-input-color-background` | `#ffffff` |
| `--a11y-input-color-border` | `#d1d5db` |
| `--a11y-input-color-border-strong` | `#9ca3af` |
| `--a11y-input-color-disabled-bg` | `#e5e7eb` |
| `--a11y-input-color-disabled-text` | `#9ca3af` |
| `--a11y-input-color-error` | `#b91c1c` |
| `--a11y-input-color-primary` | `#2563eb` |
| `--a11y-input-color-text` | `#111827` |
| `--a11y-input-control-border-radius` | `4px` |
| `--a11y-input-control-border-width` | `1px` |
| `--a11y-input-control-font-family` | `inherit` |
| `--a11y-input-control-font-size` | `1rem` |
| `--a11y-input-control-line-height` | `1.4` |
| `--a11y-input-control-padding-x` | `0.75rem` |
| `--a11y-input-control-padding-y` | `0.5rem` |
| `--a11y-input-focus-outline-offset` | `2px` |
| `--a11y-input-focus-outline-width` | `2px` |
| `--a11y-input-gap` | `0.25rem` |
| `--a11y-input-transition-duration` | `0.2s` |

Shared by the parts of every field:

| Variable | Default |
| --- | --- |
| `--a11y-field-color-error` | `#b91c1c` |
| `--a11y-field-color-text-muted` | `#6b7280` |
| `--a11y-field-error-font-weight` | `600` |
| `--a11y-field-part-font-size` | `0.875rem` |
| `--a11y-field-part-line-height` | `1.4` |

</details>

#### Building your own field: `bindField()`

The same wiring, without the custom elements: `bindField()` takes the control and its parts as any elements you like, for example from a framework component. It's exported from `a11y-elements/core`, and from the input and textarea `define.js` bundles.

```ts
import { bindField } from 'a11y-elements/core';

const field = bindField(
  { control: input, label: labelEl, hints: [hintEl], error: errorEl, counter: counterEl },
  {
    validators: [(value) => (value.includes(' ') ? 'No spaces' : null)],
    messages: { valueMissing: 'Required', tooShort: 'At least {minlength} characters' },
    showOn: 'blur', // or 'submit': only a submit attempt (or show()) shows errors, never leaving the field
    onStateChange: ({ valid, message, touched, dirty, showError }) => { /* mirror it in your state */ },
  },
);

field.sync({ control: input, label: labelEl, hints: [], error: errorEl }); // after parts change
field.show();    // show the error now, as a submit attempt would
field.reset();   // back to pristine, value kept (also happens on its own on form reset)
field.setOptions({ showOn: 'submit' }); // change any option later
field.destroy(); // on unmount: removes its listeners and the ARIA it added
```

A real `<label>` is linked with `for`; any other element with `aria-labelledby`. Tokens you put in `aria-describedby` / `aria-labelledby` yourself are kept.

### `a11y-label`

Renders a real `<label class="a11y-label">` around its content. A custom element can't itself be a `<label>`, and only a real one gives click-to-focus and native naming. Inside `<a11y-input>` / `<a11y-textarea>` it's linked automatically; on its own, `for` is forwarded:

```html
<a11y-label for="search">Search</a11y-label>
<input id="search" type="search">
```

A `*` marks a required field. It's CSS only and hidden from screen readers, which already announce the control's `required`.

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `for` | attribute | — | Id of the control to label, when used outside a field. |
| `required` | attribute | absent | Shows the required marker outside a field (inside one, it follows the control's `required`). |
| `label` | property | — | The rendered `<label>` element. Reading it renders it first if it isn't yet. |

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-label-color-required` | `#b91c1c` |
| `--a11y-label-color-text` | `#111827` |
| `--a11y-label-font-size` | `0.875rem` |
| `--a11y-label-font-weight` | `600` |
| `--a11y-label-line-height` | `1.4` |
| `--a11y-label-required-gap` | `0.25em` |
| `--a11y-label-required-marker` | `"*"` |

</details>

### `a11y-live-region`

A live region you place yourself, for status text that stays on screen ("4 matches", "All changes saved").

```html
<p>Search: <a11y-live-region></a11y-live-region></p>
```

```js
document.querySelector('a11y-live-region').announce('4 matches');
```

* It gets `role="status"`, `aria-live="polite"` and `aria-atomic="true"`. With `politeness="assertive"`, it gets `role="alert"` and `aria-live="assertive"` instead.
* Put it in the page **empty, before its first message**: a region added together with its text isn't read.
* `announce(text)` shows `text` a moment later, without emptying it first (no flicker). When it's the same as the text shown, an invisible trailing non-breaking space is added or removed, so it's read again. The text then stays. Text you put in it yourself is read too, except an exact repeat.
* `visually-hidden` keeps it off screen while screen readers still read it.

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `politeness` | attribute / property | `polite` | `polite` (a status) or `assertive` (an alert, which interrupts the user). |
| `visually-hidden` | attribute | — | Hides the region visually. |
| `announce(text)` | method | — | Shows `text` and has it read, even when unchanged. `''` empties it silently. |

No CSS variables.

### `a11y-picture`

Wraps a `<picture>`/`<img>` and optional `<figcaption>`, yours or generated from attributes, as `role="figure"`. An image with `alt=""` and no caption is treated as decorative and hidden from assistive tech (`aria-hidden="true"`).

```html
<a11y-picture>
    <picture>
        <source srcset="hero.webp" type="image/webp">
        <img src="hero.jpg" alt="Sunset over the Rockies" loading="lazy" decoding="async">
    </picture>
    <figcaption>Sunset over the Rockies</figcaption>
</a11y-picture>
```

**Several formats.** Instead of writing the markup, give the element a `src` (the fallback image) and it builds the `<picture>` itself: one `<source>` per format, then the `<img>`, plus a `<figcaption>` for `caption`. The browser uses the first source whose `type` it supports, else the fallback, so list the most efficient format first. A source without a `type` is always used, so give each one its type.

```html
<a11y-picture
    src="s.jpg"
    alt="S illustration"
    sources="s.avif image/avif, s.webp image/webp"
    caption="An illustration of S">
</a11y-picture>
```

The same from JavaScript, in one object:

```js
const base = './assets/images/s';
document.querySelector('a11y-picture').image = {
  sources: [
    { src: `${base}.avif`, type: 'image/avif' },
    { src: `${base}.webp`, type: 'image/webp' },
  ],
  fallback: `${base}.jpg`,
  alt: 'S illustration',
};
```

* The `sources` attribute takes `url type` pairs. For srcset descriptors (`s.avif 1x, s@2x.avif 2x`), `media` or `sizes`, set the `sources` property in JavaScript.
* Use one way or the other: with a `src`, children you wrote are ignored.
* The same accessibility rule applies: with `alt=""` and no caption, the figure is hidden. Without any `alt`, the image is treated as decorative and a console warning asks for one.

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `src` | attribute / property | — | The fallback image. Setting it switches to a generated picture. |
| `alt` | attribute / property | — | The image's text alternative; `""` for a decorative image. |
| `sources` | attribute | — | `url type` pairs, comma-separated: `"s.avif image/avif, s.webp image/webp"`. |
| `sources` | property | — | `{ src, type?, media?, sizes? }[]`; `src` can be a full srcset. Wins over the attribute until the attribute changes. |
| `caption` | attribute / property | — | Text of a generated `<figcaption>`. |
| `width` / `height` | attribute / property | — | The image's intrinsic size, to avoid layout shift. |
| `loading` | attribute / property | `lazy` | `lazy` or `eager`. The image is always `decoding="async"`. |
| `sizes` | attribute | — | `sizes` of the `<img>`. |
| `image` | property | — | Sets it all at once: `{ sources?, fallback, alt, caption?, width?, height?, loading? }`. |

The `PictureSource` and `PictureImage` types are exported with the element.

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-picture-caption-font-size` | `0.875rem` |
| `--a11y-picture-caption-line-height` | `1.4` |
| `--a11y-picture-caption-margin-top` | `0.25rem` |
| `--a11y-picture-color-text-muted` | `#6b7280` |

</details>

### `a11y-progress`

A labelled progress bar around a native `<progress>`. Without `value`, it shows an indeterminate animation.

```html
<a11y-progress value="50" max="100" label="Uploading…"></a11y-progress>
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `value` | attribute / property | — | Current value; absent, empty or not a number means indeterminate. |
| `max` | attribute / property | `100` | Maximum value; `100` unless it's a positive number. |
| `label` | attribute | — | Visible label, used as the accessible name. |
| `aria-label` | attribute | `Progress` | Accessible name when there's no visible `label`. Moved onto the `<progress>`: the host has no role, so it may not carry a name. Set it again to change it, or to `""` to remove it. The default can be [translated](#translating-built-in-strings). |

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-progress-animation-name` | `a11y-progress-indeterminate` |
| `--a11y-progress-bar-border-radius` | `9999px` |
| `--a11y-progress-bar-height` | `0.5rem` |
| `--a11y-progress-bar-transition-duration` | `0.3s` |
| `--a11y-progress-color-primary` | `#2563eb` |
| `--a11y-progress-color-surface` | `#f3f4f6` |
| `--a11y-progress-color-text-muted` | `#6b7280` |
| `--a11y-progress-gap` | `0.25rem` |
| `--a11y-progress-indeterminate-duration` | `1.5s` (4× under `prefers-reduced-motion`) |
| `--a11y-progress-label-font-size` | `0.875rem` |
| `--a11y-progress-label-font-weight` | `500` |

</details>

### `a11y-radio-group`

Wraps your radios in a `<fieldset>` with a `<legend>`. Give every radio the same `name`; that's what makes them one native group.

```html
<a11y-radio-group legend="Choose a plan">
    <label><input type="radio" name="plan" value="basic"> Basic</label>
    <label><input type="radio" name="plan" value="pro"> Pro</label>
</a11y-radio-group>
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `legend` | attribute | — | Visible group label. |
| `aria-label` | attribute | — | Group name when there's no `legend`. Moved onto the `<fieldset>`: the host has no role, so it may not carry a name. Set it again to change it, or to `""` to remove it. |
| `disabled` | attribute | absent | Disables every option (through the fieldset). |
| `onChange` | callback | — | `(value: string) => void`, called when an option is checked. |
| `getValue()` / `setValue(value)` | method | — | Reads the checked value / checks the option with that value. A value no option has (`''`) clears the selection. |

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-radio-group-checked-inner-ring` | `0.2rem` |
| `--a11y-radio-group-checked-outer-ring` | `0.5rem` |
| `--a11y-radio-group-color-background` | `#ffffff` |
| `--a11y-radio-group-color-border` | `#d1d5db` |
| `--a11y-radio-group-color-border-strong` | `#9ca3af` |
| `--a11y-radio-group-color-disabled-bg` | `#e5e7eb` |
| `--a11y-radio-group-color-primary` | `#2563eb` |
| `--a11y-radio-group-color-text` | `#111827` |
| `--a11y-radio-group-color-text-muted` | `#6b7280` |
| `--a11y-radio-group-direction` | `column` (`row` lays the options side by side; the legend stays above) |
| `--a11y-radio-group-disabled-opacity` | `0.6` |
| `--a11y-radio-group-focus-outline-offset` | `2px` |
| `--a11y-radio-group-focus-outline-width` | `2px` |
| `--a11y-radio-group-input-border-width` | `2px` |
| `--a11y-radio-group-input-size` | `1.125rem` |
| `--a11y-radio-group-input-transition-duration` | `0.2s` |
| `--a11y-radio-group-label-font-size` | `1rem` |
| `--a11y-radio-group-label-line-height` | `1.4` |
| `--a11y-radio-group-legend-font-size` | `0.875rem` |
| `--a11y-radio-group-legend-margin-bottom` | `0.5rem` |
| `--a11y-radio-group-option-gap` | `0.5rem` |
| `--a11y-radio-group-options-gap` | `0.5rem` |
| `--a11y-radio-group-wrap` | `nowrap` (`wrap` lets a row break onto more lines) |

</details>

### `a11y-reorder`

Makes your own list reorderable by keyboard, by single clicks (move buttons) and by dragging, announcing every step. It never changes the DOM order itself: it fires events with the new order, and your code renders it. That keeps it safe for lists a framework renders.

```html
<a11y-reorder label="Shopping list">
  <ul>
    <li data-reorder-item="milk">
      <button data-reorder-handle>⋮⋮</button>
      <span data-reorder-label>Milk</span>
      <button data-reorder-move="up">↑</button>
      <button data-reorder-move="down">↓</button>
    </li>
    <li data-reorder-item="eggs">…</li>
  </ul>
</a11y-reorder>
```

* **Items** are the `[data-reorder-item="key"]` elements, in document order. Each is named by its `[data-reorder-label]`, else its whole text. Items of a nested `<a11y-reorder>` belong to that one.
* **The handle** (`[data-reorder-handle]`) is a toggle button: named "Reorder Milk", `aria-pressed` while picked up, and described by visually hidden instructions. A non-`<button>` handle gets `role="button"` and `tabindex="0"`.
  * A click, Space or Enter picks the item up. A click is also what VoiceOver on iOS and NVDA in browse mode send, so they can pick it up too.
  * Then ↑/↓/Home/End move it, Space, Enter or a click drop it, and Escape cancels. Leaving the handle (Tab, a click elsewhere) drops it where it is.
* **Move buttons** (`[data-reorder-move="up|down|first|last"]`, optional) move an item in one click. They're the way to reorder without dragging that WCAG 2.5.7 asks for, and they work with every pointer, switch and screen reader. They're named "Move Milk up", "Move Milk to the top" and so on, and get `aria-disabled="true"` at the ends (not `disabled`, which would drop focus). After a move, focus stays on the same button of the moved item, or the opposite one once it reaches an end.
* **Dragging** the handle with a mouse, pen or finger slides the other items aside. It starts after 4 px of movement, so a click still picks up. Escape cancels a drag. Lists don't scroll by themselves while dragging, so in a long list use the keyboard or the move buttons.
* **Focus survives your re-renders.** Focus and the picked-up state follow each item's key, whether your code replaces the nodes or moves them.
* **Names and labels you set yourself** (`aria-label`, `aria-labelledby`, `aria-describedby` ids) are kept. A list that isn't a `<ul>` or `<ol>` gets `role="list"`, and its items `role="listitem"`.
* **Announcements** go through [`announce()`](#announcements): "Milk picked up. Position 1 of 3.", "Moved to position 2 of 3.", "Milk dropped at position 2 of 3.", and so on. These strings and the labels can be [translated](#translating-built-in-strings).

Render the new order on `a11y-reorder-move`, `a11y-reorder-cancel` and `a11y-reorder-change`. Without a framework, moving the nodes is enough:

```js
const list = document.querySelector('a11y-reorder');
const render = (e) => {
  const ul = list.querySelector('ul');
  for (const key of e.detail.order) ul.append(ul.querySelector(`[data-reorder-item="${key}"]`));
};
for (const type of ['move', 'cancel', 'change']) list.addEventListener(`a11y-reorder-${type}`, render);
list.addEventListener('a11y-reorder-change', (e) => save(e.detail.order)); // the order to keep
```

| Name | Kind | Description |
| --- | --- | --- |
| `label` | attribute | The list's accessible name (`aria-label`), unless it has `aria-labelledby` or its own `aria-label`. |
| `order` | property (read-only) | Every item's key, in DOM order. |
| `a11y-reorder-start` | event | A pick-up or a drag begins. Hold your own updates until `a11y-reorder-end`, if you like. |
| `a11y-reorder-move` | event | Each keyboard step while picked up: render `detail.order`. The item stays picked up. |
| `a11y-reorder-cancel` | event | Escape, or a cancelled drag: render `detail.order`, the original order. |
| `a11y-reorder-change` | event | The order to keep: a drop, a move button or a drag release. Not fired when nothing moved. |
| `a11y-reorder-end` | event | A gesture that fired `a11y-reorder-start` is over: dropped (in place too, or by leaving the handle), released, cancelled, or its item removed. Fired after its `change` or `cancel`, if any. `detail.changed` says whether the order changed (type `ReorderEndDetail`). Not fired for move buttons, nor when the element is removed. |

Every event's `detail` is `{ item, key, from, to, order }`: the item element, its key, its index before the gesture and after this step, and every key in the new order.

<details>
<summary>CSS variables</summary>

Classes: `.a11y-reorder__list`, `.a11y-reorder__item`, `.a11y-reorder__handle`, `.a11y-reorder__move`, `.a11y-reorder-grabbed` (picked up) and `.a11y-reorder-dragging`. Your handles and buttons keep their own look.

| Variable | Default |
| --- | --- |
| `--a11y-reorder-transition-duration` | `0.15s` (none under `prefers-reduced-motion`) |
| `--a11y-reorder-handle-background-pressed` | `var(--a11y-color-primary, #2563eb)` |
| `--a11y-reorder-handle-color-pressed` | `var(--a11y-color-surface, #ffffff)` |
| `--a11y-reorder-color-grabbed` | `var(--a11y-color-primary, #2563eb)` |
| `--a11y-reorder-grabbed-outline-width` | `2px` |
| `--a11y-reorder-grabbed-outline-offset` | `2px` |
| `--a11y-reorder-dragging-background` | `var(--a11y-color-surface, #ffffff)` |
| `--a11y-reorder-dragging-shadow` | `0 4px 12px rgb(0 0 0 / 0.25)` |
| `--a11y-reorder-move-opacity-disabled` | `0.4` |

</details>

### `a11y-select`

Wraps a real `<select>` in a `<label>` with a visible label text. Options and keyboard handling stay native.

```html
<a11y-select label="Country">
    <select name="country">
        <option value="us">United States</option>
        <option value="ca">Canada</option>
    </select>
</a11y-select>
```

For a rich label, wrap the `<select>` in your own `<label>` as with `<a11y-checkbox>`, the text in `<span class="a11y-select__label">` before it.

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `label` | attribute | — | Visible label text. |
| `onChange` | callback | — | `(value: string) => void`, called on every `change`. |
| `getValue()` / `setValue(value)` | method | — | Reads / sets the selected value. |

The native `<select>` inside stays the source of truth: its `change` events and `.value` work as usual. A framework that binds events on the native element can use those and skip `onChange` / `getValue()`.

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-select-color-border` | `#d1d5db` |
| `--a11y-select-color-border-strong` | `#9ca3af` |
| `--a11y-select-color-disabled-bg` | `#e5e7eb` |
| `--a11y-select-color-disabled-text` | `#9ca3af` |
| `--a11y-select-color-primary` | `#2563eb` |
| `--a11y-select-color-surface` | `#f3f4f6` |
| `--a11y-select-color-text` | `#111827` |
| `--a11y-select-color-text-muted` | `#6b7280` |
| `--a11y-select-control-border-radius` | `4px` |
| `--a11y-select-control-border-width` | `1px` |
| `--a11y-select-control-font-family` | `inherit` |
| `--a11y-select-control-font-size` | `1rem` |
| `--a11y-select-control-line-height` | `1.4` |
| `--a11y-select-control-padding-x` | `1rem` |
| `--a11y-select-control-padding-y` | `0.5rem` |
| `--a11y-select-control-transition-duration` | `0.2s` |
| `--a11y-select-focus-outline-offset` | `2px` |
| `--a11y-select-focus-outline-width` | `2px` |
| `--a11y-select-gap` | `0.25rem` |
| `--a11y-select-label-font-size` | `0.875rem` |
| `--a11y-select-label-font-weight` | `600` |

</details>

### `a11y-skeleton`

A loading placeholder, hidden from assistive tech.

```html
<a11y-skeleton variant="text" lines="3"></a11y-skeleton>
<a11y-skeleton variant="circle" width="3rem"></a11y-skeleton>
<a11y-skeleton width="100%" height="10rem"></a11y-skeleton>
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `variant` | attribute / property | `rect` | `rect`, `circle` or `text`. |
| `lines` | attribute / property | `1` | Number of lines, for `variant="text"`: a whole number up to 50. |
| `width` | attribute | — | Sets `--a11y-skeleton-width`. |
| `height` | attribute | — | Sets `--a11y-skeleton-height`. |

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-skeleton-animation-name` | `a11y-skeleton-pulse` |
| `--a11y-skeleton-border-radius` | `4px` |
| `--a11y-skeleton-circle-default-size` | `2.5rem` |
| `--a11y-skeleton-color-surface` | `#f3f4f6` |
| `--a11y-skeleton-default-height` | `1em` |
| `--a11y-skeleton-height` | `1em` (`--a11y-skeleton-default-height`); circle: same as width |
| `--a11y-skeleton-last-line-width` | `70%` |
| `--a11y-skeleton-line-border-radius` | `2px` |
| `--a11y-skeleton-multiline-gap` | `0.5rem` |
| `--a11y-skeleton-pulse-duration` | `1.5s` |
| `--a11y-skeleton-pulse-min-opacity` | `0.45` |
| `--a11y-skeleton-stagger-delay` | `0.1s` |
| `--a11y-skeleton-text-border-radius` | `2px` |
| `--a11y-skeleton-width` | `100%`; circle: `2.5rem` (`--a11y-skeleton-circle-default-size`) |

</details>

### `a11y-spinner`

A loading spinner with `role="status"`. No JS needed beyond the define.

```html
<a11y-spinner label="Saving…" size="3rem" color="#16a34a"></a11y-spinner>
<a11y-spinner class="a11y-spinner--lg"></a11y-spinner>
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `label` | attribute / property | `Loading` | Accessible name. The default can be [translated](#translating-built-in-strings). |
| `size` | attribute / property | — | Sets `--a11y-spinner-size`. |
| `color` | attribute / property | — | Sets `--a11y-spinner-color`. |
| `duration` | attribute / property | — | Sets `--a11y-spinner-duration`. |
| `thickness` | attribute / property | — | Sets `--a11y-spinner-thickness`. |

Size presets: add `a11y-spinner--sm`, `a11y-spinner--lg` or `a11y-spinner--xl` to `class`.

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-spinner-animation-name` | `a11y-spinner-spin` |
| `--a11y-spinner-border-radius` | `50%` |
| `--a11y-spinner-color` | `#2563eb` |
| `--a11y-spinner-duration` | `1s` (4× under `prefers-reduced-motion`) |
| `--a11y-spinner-size` | `2rem` |
| `--a11y-spinner-size-lg` | `3rem` |
| `--a11y-spinner-size-sm` | `1rem` |
| `--a11y-spinner-size-xl` | `4rem` |
| `--a11y-spinner-thickness` | `3px` |
| `--a11y-spinner-thickness-lg` | `4px` |
| `--a11y-spinner-thickness-sm` | `2px` |
| `--a11y-spinner-thickness-xl` | `5px` |

</details>

### `a11y-switch`

Like `<a11y-checkbox>`, but the input gets `role="switch"`.

```html
<a11y-switch label="Enable notifications">
    <input type="checkbox" name="notifications">
</a11y-switch>
```

For a rich label, wrap the input in your own `<label>` as with `<a11y-checkbox>`, the text in `<span class="a11y-switch__label">`.

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `label` | attribute | — | Visible label text. |
| `onChange` | callback | — | `(checked: boolean) => void`, called on every `change`. |
| `getValue()` / `setValue(checked)` | method | — | Reads / sets `checked`. |

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-switch-border-radius` | `9999px` |
| `--a11y-switch-color-background` | `#ffffff` |
| `--a11y-switch-color-border-strong` | `#9ca3af` |
| `--a11y-switch-color-disabled-bg` | `#e5e7eb` |
| `--a11y-switch-color-disabled-text` | `#9ca3af` |
| `--a11y-switch-color-primary` | `#2563eb` |
| `--a11y-switch-color-text` | `#111827` |
| `--a11y-switch-disabled-opacity` | `0.6` |
| `--a11y-switch-focus-outline-offset` | `2px` |
| `--a11y-switch-focus-outline-width` | `2px` |
| `--a11y-switch-gap` | `0.5rem` |
| `--a11y-switch-label-font-size` | `1rem` |
| `--a11y-switch-label-line-height` | `1.4` |
| `--a11y-switch-thumb-offset` | `calc((var(--a11y-switch-track-height, 1.5rem) - var(--a11y-switch-thumb-size, 1.125rem)) / 2)` |
| `--a11y-switch-thumb-shadow-blur` | `3px` |
| `--a11y-switch-thumb-shadow-color` | `rgba(0 0 0 / 25%)` |
| `--a11y-switch-thumb-shadow-offset-y` | `1px` |
| `--a11y-switch-thumb-size` | `1.125rem` |
| `--a11y-switch-track-height` | `1.5rem` |
| `--a11y-switch-track-width` | `2.75rem` |
| `--a11y-switch-transition-duration` | `0.2s` |

</details>

### `a11y-tabs`

Turns your own tab buttons and panels into the WAI-ARIA Tabs pattern (automatic activation). Tabs are the `[data-tab]` elements inside the `[data-tablist]` child, each one showing the `[data-panel]` with the same name.

```html
<a11y-tabs label="Projects" selected="apps">
    <div data-tablist>
        <button data-tab="tools">Tools</button>
        <button data-tab="apps">Apps</button>
    </div>
    <section data-panel="tools">…</section>
    <section data-panel="apps">…</section>
</a11y-tabs>
```

* Sets the roles, `aria-selected`, `aria-controls`/`aria-labelledby` (ids generated when missing) and a roving `tabindex`. Hidden panels get `hidden`. A panel gets `tabindex="0"` unless it already has a `tabindex`.
* Arrow keys move the selection and focus (Left/Right, or Up/Down with `orientation="vertical"`, mirrored in right-to-left text). Home/End go to the first/last tab. As the APG recommends, a tab with `aria-disabled="true"` still gets focus, so keyboard and screen-reader users can find it, but it's never selected (by keys, a click or `selected`). A natively disabled one (`<button disabled>`) can't take focus, so it's skipped.
* A same-page link (`<a href="#id">`, or this page's own URL with `#id`; in the page or in a shadow root; with or without `<a11y-anchor>`) whose target is in a hidden panel selects that panel first. So do `hashchange` and the page's initial hash, even when its target is added after the element connects (it's then scrolled into view).
* Tabs and panels inside a nested `<a11y-tabs>` belong to it.

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `label` | attribute | — | The tablist's accessible name (`aria-label`), unless the tablist has `aria-labelledby`. |
| `selected` | attribute / property | first enabled tab | The selected tab's `data-tab`. Unknown or disabled names fall back to the first enabled tab. |
| `orientation` | attribute | `horizontal` | `vertical` stacks the tabs and uses Up/Down. |
| `onChange` | callback | — | `(name: string) => void`, called when the user changes the tab (click, keyboard, link or hash). Not called by `select()` or `selected`. |
| `select(name)` | method | — | Selects a tab. |
| `reveal(element)` | method | — | Selects the panel containing `element`. Returns `false` if it isn't in one of this element's panels. |

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-tabs-border-width` | `1px` |
| `--a11y-tabs-color-border` | `#d1d5db` |
| `--a11y-tabs-color-disabled` | `#9ca3af` |
| `--a11y-tabs-color-focus` | `#2563eb` |
| `--a11y-tabs-color-selected` | `#2563eb` |
| `--a11y-tabs-color-text` | `#4b5563` |
| `--a11y-tabs-color-text-hover` | `#111827` |
| `--a11y-tabs-focus-outline-offset` | `2px` |
| `--a11y-tabs-focus-outline-width` | `2px` |
| `--a11y-tabs-gap` | `0.25rem` |
| `--a11y-tabs-indicator-width` | `2px` |
| `--a11y-tabs-tab-background` | `transparent` |
| `--a11y-tabs-tab-border-radius` | `0` |
| `--a11y-tabs-tab-font-size` | `1rem` |
| `--a11y-tabs-tab-font-weight` | `500` |
| `--a11y-tabs-tab-line-height` | `1.4` |
| `--a11y-tabs-tab-padding` | `0.5rem 1rem` |
| `--a11y-tabs-transition-duration` | `0.2s` |

</details>

### `a11y-toolbar`

Turns a row of your own controls into the WAI-ARIA Toolbar pattern: one Tab stop for the whole group, arrow keys between its items. `import 'a11y-elements/components/toolbar'` (zero-build: `dist/browser/components/toolbar/define.js`).

```html
<a11y-toolbar aria-label="Formatting" aria-controls="note-body">
    <button type="button" aria-pressed="false">Bold</button>
    <button type="button" aria-pressed="false">Italic</button>
    <button type="button" id="size-btn">Size</button>
    <a11y-dropdown anchor="size-btn" placement="bottom-start">
        <div role="menuitemradio" aria-checked="true">Normal</div>
        <div role="menuitemradio" aria-checked="false">Large</div>
    </a11y-dropdown>
</a11y-toolbar>
<textarea id="note-body"></textarea>
```

* Sets `role="toolbar"` on itself unless it already has a role, and `aria-orientation`. The accessible name (`aria-label` or `aria-labelledby`) and `aria-controls` are yours to set.
* Items are its `button`, `[role="button"]` and `[tabindex]` descendants, except those inside a nested toolbar or menu (`role="toolbar"`, `role="menu"`, `role="menubar"`, `<a11y-toolbar>`, `<a11y-dropdown>`, `<a11y-context-menu>`) or a `hidden` element. Added and removed items, and `disabled`/`hidden` changes, are followed.
* Roving `tabindex`: one item has `tabindex="0"`, the others `-1`. That's the last item focused or clicked, else the first enabled one. When it's removed or disabled, the next enabled item takes over.
* Natively disabled items (`disabled`, or inside a disabled `<fieldset>`) are skipped. `aria-disabled="true"` items stay focusable, as the APG recommends, so users can find them. When every item is disabled (a disabled `<fieldset>` around the toolbar), none can be reached with Tab, and the tab stop comes back when the fieldset is enabled again.
* The element doesn't handle Enter, Space, keys with Ctrl/Meta/Alt, the other axis's arrows (Up/Down in a horizontal toolbar), or keys a control already handled (`preventDefault()`). That way a menu button inside, like the anchor of an `<a11y-dropdown>`, still opens its menu with ↓ / ↑.

| Key | Horizontal | Vertical |
| --- | --- | --- |
| → / ← | Next / previous item (mirrored in right-to-left text), wrapping | — |
| ↓ / ↑ | — | Next / previous item, wrapping |
| Home / End | First / last item | First / last item |

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `orientation` | attribute / property | `horizontal` | `vertical` stacks the items and uses ↓ / ↑. Sets `aria-orientation`. |
| `items` | property (read-only) | — | The toolbar's items, in document order. |

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-toolbar-gap` | `0.25rem` |

</details>

### `a11y-tree`

Turns your own nested lists into the WAI-ARIA Tree View pattern. Items are the `[data-tree-item]` elements: each holds a `[data-tree-label]` row, an optional `[data-tree-toggle]` chevron, and its children in a `[data-tree-group]` list. Put items directly in the root list or in a group.

```html
<a11y-tree label="JSON">
  <ul>
    <li data-tree-item="$.user" data-tree-expanded>
      <span data-tree-label><span data-tree-toggle></span>user {2 keys}</span>
      <ul data-tree-group>
        <li data-tree-item="$.user.name"><span data-tree-label>name: "Ada"</span></li>
        <li data-tree-item="$.user.tags" data-tree-parent>
          <span data-tree-label><span data-tree-toggle></span>tags [5 items]</span>
        </li>
      </ul>
    </li>
  </ul>
</a11y-tree>
```

* Sets `role="tree"` on the list holding the first-level items, `role="treeitem"` on items and `role="group"` on groups.
* Computes `aria-level`, `aria-setsize` and `aria-posinset` from the nesting.
* Names each item by its label (`aria-labelledby`, id generated when missing), not by the text of its whole subtree.
* A label can hold several inline elements (`<span>key</span>: <span>value</span>`): the stylesheet keeps the row a block, so the name reads like the visible text. Keep the label's children inline: a flex, grid or block child gets a space around it in the accessible name ("key : value").
* A parent is an item with children, or one marked `data-tree-parent` whose children aren't rendered yet. Only parents get `aria-expanded`, and a closed parent's group is `hidden`. `data-tree-expanded` makes an item start open.
* The toggle gets `aria-hidden="true"`, plus `tabindex="-1"` when it's focusable, so it's neither announced nor a Tab stop. Clicking it opens or closes the item.
* There's one Tab stop (roving `tabindex`):
  * Up/Down move over the visible items, and Home/End go to the first/last.
  * Right opens a parent, or goes to its first child when it's open. Left closes it, or goes to its parent. Both are swapped in right-to-left text.
  * `*` opens every sibling of the focused item.
  * Typing the start of a label moves to the next match; typing the same letter again cycles through its matches.
  * Enter, or a click on the label, activates the item.
* With `selection="single"`, Enter, Space and clicks also select. Only items with a key can be selected.
* With `selection="multiple"`, the tree gets `aria-multiselectable="true"`, and each item is selected on its own (a parent's selection says nothing about its children). Moving focus never changes the selection:
  * Space, a click or a Ctrl/Cmd+click on the label adds or removes the item, like a checkbox. So touch and screen reader users, who have no modifier keys, can select several items too. A click also activates the item, as in the other modes.
  * Shift+Space or a Shift+click adds every visible item from the last one toggled to this one. A Shift+click doesn't activate.
  * Shift+Up/Down move focus and select both the item left and the one reached.
  * Ctrl+Shift+Home/End select from the focused item to the first/last visible item, and move focus there.
  * Ctrl/Cmd+A selects every visible item, instead of the page's text. When they're all selected already, it unselects everything, items in closed groups too, and "0 selected" is announced.
  * Enter activates without changing the selection.
  * Each toggle is announced ("Apple selected", "Apple deselected"), because VoiceOver doesn't read a focused item's changed `aria-selected`. After a range or select all, the new count is announced ("4 selected").
  * The selection is kept by key, so items stay selected through re-renders, in closed groups, and when a lazy tree removes and later re-renders them. `data-tree-selected` on an item selects it initially (read once per key, like `data-tree-expanded`).
* Focus and open state follow each item's key (`data-tree-item="key"`), so they survive re-rendering items with the same keys. When the focused item disappears, or ends up in a closed group, focus goes to its nearest visible ancestor.
* A long label wraps under its toggle.
* Works inside an open shadow root. Items inside a nested `<a11y-tree>` belong to it.
* No interactive content inside items: keys pressed there are left to it, but the tree's keyboard model doesn't reach it.
* When users often clear large selections, put a "Clear selection" button outside the tree (items can't hold one): set `tree.selectedKeys = []` and `announce()` the result, since setting it fires no event.

**Testing with axe.** axe reports `label-content-name-mismatch` (WCAG 2.5.3, "Text inside the element is not included in the accessible name") on every open parent. It's a false positive for this pattern: an open item's subtree includes its children's labels, while its name is its own label only, as the Tree View pattern requires. axe checks the rule only on items with `aria-labelledby` or `aria-label`, so no markup avoids it except naming each parent by its whole subtree, which is the bug the label prevents. Leaves and closed parents pass.

Don't turn the rule off: filter out just these reports, open tree items named by their own label, so it still catches real mismatches elsewhere. With `@axe-core/playwright`:

```js
const { violations } = await new AxeBuilder({ page }).analyze();
const isOpenTreeItemNamedByLabel = (target) =>
  page.evaluate((path) => {
    let root = document, el = null;
    for (const selector of path) { el = root?.querySelector(selector); root = el?.shadowRoot; } // axe's path crosses shadow roots
    const label = el?.querySelector(':scope > [data-tree-label]');
    return !!el?.matches('[role="treeitem"][aria-expanded="true"]') && !!label?.textContent.trim() && el.getAttribute('aria-labelledby') === label.id;
  }, target);

const real = [];
for (const v of violations) {
  const nodes = [];
  for (const n of v.nodes) if (v.id !== 'label-content-name-mismatch' || !(await isOpenTreeItemNamedByLabel(n.target))) nodes.push(n);
  if (nodes.length) real.push({ ...v, nodes });
}
expect(real).toEqual([]);
```

**Lazy children.** Render a parent's children when it opens. `onToggle` and `a11y-tree-toggle` fire on every open/close, whether from the user or the API:

```js
tree.onToggle = (item, expanded) => {
  if (expanded && !item.querySelector('[data-tree-group]')) item.append(renderChildren(item.dataset.treeItem));
};
```

Children you add later start closed unless they carry `data-tree-expanded`, so `expandAll()` opens only what's rendered. For "show more" in long lists, add one more item ("Show 100 more") and render the next items from its `onActivate`. Don't use a `<button>` in the group: only treeitems belong there.

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `label` | attribute | — | The tree's accessible name (`aria-label` on the root list), unless that list has `aria-labelledby`. |
| `selection` | attribute / property | `none` | `none` (focus and activate only), `single` or `multiple`. |
| `selected` | attribute / property | — | The selected item's key (`selection="single"`). Switching to `multiple` keeps it selected. |
| `selectedKeys` | property | `[]` | The selected keys, in tree order (rendered items first, then selected keys not rendered now). Setting it replaces the selection, without an event. With `single`, it's `[selected]` or `[]`. |
| `data-tree-selected` | item attribute | — | Selects the item initially, with `selection="multiple"`. Read once per key. |
| `onToggle` | callback | — | `(item: HTMLElement, expanded: boolean) => void`, called after a parent opens or closes, from the user or the API. |
| `onActivate` | callback | — | `(item: HTMLElement) => void`, called on Enter or a click on the item's label. |
| `onChange` | callback | — | `(key: string, selected: string[]) => void`, called when the user changes the selection: the item acted on (for a range, the one that ends it), and every selected key. Not called by `selected` or `selectedKeys`. |
| `a11y-tree-toggle` | event | — | Bubbles, `detail: { item, key, expanded }`. Fires with `onToggle`. |
| `a11y-tree-activate` | event | — | Bubbles, `detail: { item, key }`. Fires with `onActivate`. |
| `a11y-tree-change` | event | — | Bubbles, `detail: { item, key, selected }`. Fires with `onChange`. |
| `expand(item)` / `collapse(item)` | method | — | Opens or closes a parent, given the element or its key. Closing moves focus inside it to it. |
| `expandAll()` / `collapseAll()` | method | — | Opens or closes every rendered parent. |
| `reveal(item)` | method | — | Opens the item's ancestors and scrolls it into view. Returns `false` if it isn't in this tree. |
| `focusItem(item)` | method | — | Reveals the item and moves focus to it. |

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-tree-chevron-size` | `0.4rem` |
| `--a11y-tree-chevron-thickness` | `2px` |
| `--a11y-tree-color-focus` | `#2563eb` |
| `--a11y-tree-color-selected` | `#2563eb` |
| `--a11y-tree-color-text` | `#111827` |
| `--a11y-tree-color-text-selected` | `#111827` |
| `--a11y-tree-color-toggle` | `#4b5563` |
| `--a11y-tree-focus-outline-offset` | `-2px` |
| `--a11y-tree-focus-outline-width` | `2px` |
| `--a11y-tree-font-size` | `1rem` |
| `--a11y-tree-gap` | `0.25rem` |
| `--a11y-tree-indent` | `1.25rem` |
| `--a11y-tree-line-height` | `1.5` |
| `--a11y-tree-row-background` | `transparent` |
| `--a11y-tree-row-background-hover` | `#f3f4f6` |
| `--a11y-tree-row-background-selected` | `#f3f4f6` |
| `--a11y-tree-row-border-radius` | `4px` |
| `--a11y-tree-row-min-height` | `1.75rem` |
| `--a11y-tree-row-padding` | `0.125rem 0.5rem` |
| `--a11y-tree-selected-indicator-width` | `3px` |
| `--a11y-tree-toggle-size` | `1.25rem` |
| `--a11y-tree-transition-duration` | `0.15s` |

</details>

### `a11y-textarea`

`<a11y-input>` for a real `<textarea>`: same parts, attributes, properties, validation and states.

An `<a11y-counter>` shows the length against `maxlength` (`12 / 200`; hidden without `maxlength`). Screen readers don't hear it on every keystroke: once 20 characters or fewer are left, "5 characters remaining" is announced when typing pauses, and read with the field's description.

```html
<a11y-textarea value-missing-message="Tell us a bit more">
  <a11y-label>Bio</a11y-label>
  <textarea name="bio" required maxlength="200"></textarea>
  <a11y-counter></a11y-counter>
  <a11y-error></a11y-error>
</a11y-textarea>
```

The counter's strings can be [translated](#translating-built-in-strings).

<details>
<summary>CSS variables</summary>

The same as [`a11y-input`](#a11y-input), prefixed `--a11y-textarea-` instead of `--a11y-input-`, plus:

| Variable | Default |
| --- | --- |
| `--a11y-textarea-min-height` | `6rem` |
| `--a11y-textarea-resize` | `vertical` |

</details>

### `a11y-visually-hidden`

Content for screen readers only, hidden visually.

```html
<button>
    <svg aria-hidden="true">…</svg>
    <a11y-visually-hidden>Delete item</a11y-visually-hidden>
</button>
```

No attributes or CSS variables. The class `a11y-visually-hidden` is also usable on its own.

## Overlays

### Common to all overlays

* **Open/close** with the `open` attribute or property, or `show()` / `close()`.
* **Before the element is defined** (lazy-loaded bundles), setting `.open = true`, `onClose` or any other property works: it's applied once the element upgrades. `setAttribute('open', '')` works too.
* **Events:** `a11y-overlay-open` and `a11y-overlay-close` fire on the overlay element and bubble to `document`, so you can listen on either. `event.detail` has `name` (the tag name) and `element` (the overlay). On `a11y-overlay-close`, `detail.reason` says why it closed:

  | `reason` | Closed by |
  | --- | --- |
  | `escape` | the Escape key |
  | `backdrop` | a click on a dialog's backdrop |
  | `close-button` | a dialog's × button |
  | `outside-click` | a click outside an anchored overlay |
  | `focus-out` | focus leaving a menu |
  | `item` | activating a menu item |
  | `dismiss-all` | `dismissAllOverlays()` |
  | `removed` | removing the element while open (the event then fires on `document`) |
  | `api` | `close()`, `open = false` or removing `open` |

  `close(reason)` also takes a reason, for your own close buttons. `<a11y-floating>` passes `element` but no `reason`.
* **`onClose`:** a callback, called with the same `reason` right after `a11y-overlay-close`, once the close transition has finished (`<a11y-floating>` has its own, see there).
* **`dismissAllOverlays()`** closes every open overlay (e.g. on navigation). It's exported from `a11y-elements/core` and from every overlay's `define.js`.
* **Except `<a11y-floating>`**, which is visible by default and has no `open`: `dismissAllOverlays()` only collapses its expanded panel. See [`a11y-floating`](#a11y-floating).
* **Live regions under a modal:** while a modal, drawer or emergency dialog is open, its dialog owns (`aria-owns`) the toast, banner and `announce()` regions, so screen readers that ignore what's outside an `aria-modal` dialog still read them. See [Reliability](#reliability).
* **Body mounting:** every overlay (including the snackbar and notification-banner regions) moves itself to `<body>` when connected, so a `position: fixed` layer isn't clipped by an ancestor. See [Overlays in a framework](#overlays-in-a-framework) below.

#### Overlays in a framework

##### Removing them is up to you.

An overlay authored inside a component isn't inside that component's DOM any more, so when your framework removes the component's subtree (an unmount, a SPA navigation), the overlay stays in `<body>`, and the next render adds a second copy with the same `id`. Call `removeOverlaysWithin(host)` on unmount. It removes every overlay authored inside `host`, and any overlay authored inside one of those (a tooltip in a modal), even after `host` has left the document, and returns how many it removed. It's exported from `a11y-elements/core` and from every overlay's `define.js`.

```js
import { removeOverlaysWithin } from 'a11y-elements/core';
// or: import { removeOverlaysWithin } from './node_modules/a11y-elements/dist/browser/overlays/modal/define.js';

onUnmount(() => removeOverlaysWithin(hostElement)); // your framework's unmount hook
```

Nothing is removed automatically, so subtrees your framework detaches and reattaches later (keep-alive caches, keyed moves) keep their overlays.

#### Don't reach overlay content through the host.

If the overlay's bundle is already loaded, `host.innerHTML = '…<a11y-modal>…'` upgrades the overlay and moves it to `<body>` during that same assignment, so a later `host.querySelectorAll(...)` finds nothing inside it. 

If the bundle loads after rendering, the same query does find it, so the result depends on load order. 

**Instead:**

* get the overlay by `id` (`document.getElementById`) and query inside it;
* bind events on the overlay element itself, or delegate from it;
* put final text into the markup before injecting it, rather than in a pass after rendering.

#### Bind overlay events yourself.

Framework template bindings (event directives, declarative listeners) usually run over the component's subtree after it's inserted. By then the overlay has already moved to `<body>`, so its bindings never attach. Get the overlay with `getElementById`, call `addEventListener` on it (or delegate from it) after each render, and remove the listener on unmount.

<a id="dialogs"></a>

#### Dialogs (`<a11y-modal>`, `<a11y-drawer>`, `<a11y-emergency-dialog>`)

They also share:

* A focus trap (Tab stays inside, focus returns to the trigger on close) and a page scroll lock (`html.a11y-no-scroll`, `overflow: hidden`). If the page had a classic scrollbar, the lock also adds `html.a11y-no-scroll--gutter` (`scrollbar-gutter: stable`), so the page keeps its width while the scrollbar is gone.
* While open, the rest of `<body>` is made `inert`, so keyboard and screen reader users can't reach the page behind it. Toast and banner regions (`<a11y-snackbar>`, `<a11y-notification-banner>`) are left out, so their buttons stay usable, and so is `announce()`'s region, which reads their messages. Elements that were already `inert` stay that way.
* Tab also reaches controls inside other web components' open shadow roots. Closed shadow roots can't be seen into.
* Escape, a click on the backdrop, or the × close button close it, unless it's `non-dismissible`. An Escape that something inside already handled (`preventDefault()`, e.g. a combobox closing its list, or a tooltip) doesn't close it.
* `non-dismissible`, `dialog-label`, `dialog-description` (and `alert` / `fullscreen` / `edge`) also apply when changed while it's open.
* On open, focus moves to `initial-focus` if set, else to a descendant with `autofocus`, else to the first focusable element. That's the × close button when it's dismissible.
* That focus is given once the dialog is shown, after its open transition. Until then focus is on the dialog itself: VoiceOver misses a focus given while the dialog is just inserted, and then reads nothing in it. If the user moves focus meanwhile, it's left there.
* On close, focus goes back to the element that had it before opening. If that element left the page meanwhile (say the dialog deleted the list item whose button opened it), focus goes to `fallback-focus` instead, else it's lost to `<body>`.
* The dialog is named after its first heading (`aria-labelledby`), or `dialog-label`. `dialog-description` points at its message (`aria-describedby`), which screen readers then read as it opens.
* It is a `dialog`. `<a11y-emergency-dialog>`, `<a11y-modal alert>` and `confirmDialog()` are `alertdialog`s instead: an urgent dialog that needs an answer, which screen readers announce as an alert. Give one a `dialog-description`, so its message is read too.

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `non-dismissible` | attribute | absent | No close button, no Escape, no backdrop click: close it from code. |
| `dialog-label` | attribute | — | Accessible name (`aria-label`) when there's no heading. |
| `dialog-description` | attribute | — | The dialog's message, read as it opens (`aria-describedby`): an `id`, else a selector, looked up inside the dialog. |
| `close-label` | attribute | `Close dialog` | Accessible name of the × close button. See [Translating built-in strings](#translating-built-in-strings). |
| `initial-focus` | attribute | — | The element to focus on open: an `id`, else a selector, looked up inside the dialog. Ignored if it's missing or can't take focus. |
| `fallback-focus` | attribute | — | The element to focus on close when the one that opened the dialog is gone: an `id`, else a selector, looked up in the document. Give it `tabindex="-1"` if it isn't focusable (a heading, say). |
| `dismissible` | property (read-only) | `true` | Inverse of `non-dismissible`. |
| `onClose` | callback | — | Called once the close transition has finished, with the close [`reason`](#common-to-all-overlays). |

<a id="anchored-overlays"></a>

#### Anchored overlays (`<a11y-popover>`, `<a11y-tooltip>`, `<a11y-dropdown>`, `<a11y-context-menu>`)

They are positioned next to an anchor. They flip to the opposite side when there isn't room, and close on a click outside or Escape.

The anchor is looked up by `id` in the document (in its own shadow root for an in-place `<a11y-tooltip portal="none">`), again whenever it changes: when your framework re-renders it as a new element with the same `id`, when it's added after the overlay, or when an element gets that `id` later, listeners and ARIA (`aria-describedby`, `aria-expanded`…) move to the new one.

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `anchor` | attribute | — | `id` of the anchor element. |
| `anchorElement` | property | — | The anchor element itself (takes precedence over `anchor`). |
| `placement` | attribute | `bottom` | `top`, `bottom`, `left` or `right`, optionally with `-start` / `-end` (e.g. `bottom-start`). On the top and bottom sides, start and end follow the anchor's text direction: `-start` lines up the left edges, or the right edges in right-to-left text. An unknown side falls back to `bottom`, an unknown alignment is ignored. |
| `offset` | attribute | `8` | Gap to the anchor, in px. |
| `updatePosition()` | method | — | Recomputes the position (it already follows scroll, resize and size changes). |

Your own subclass of `A11yAnchoredOverlayElement` (`a11y-elements/overlays/core/a11y-anchored-overlay-element`) doesn't trap focus. To trap it while the element has `trap-focus`, extend `withAnchoredFocusTrap(A11yAnchoredOverlayElement)` from `a11y-elements/overlays/core/anchored-focus-trap`, as `<a11y-popover>` does. The trap is kept out of the base class so the tooltip and the menus don't bundle it.

<a id="menus"></a>

#### Menus (`<a11y-dropdown>`, `<a11y-context-menu>`)

Items are your own children with `role="menuitem"`, `"menuitemcheckbox"` or `"menuitemradio"`. Arrow keys, Home and End move between them, typing a letter moves to the next item whose name starts with it (repeat it to cycle, or type a few letters quickly), and Enter/Space fire a real `click`. The menu closes after an item is clicked or when focus leaves it. Mark an item `aria-disabled="true"` to make it unavailable: as the APG recommends, it still gets focus from the arrows, Home/End and typeahead, so users can find it, but Enter, Space and a click on it reach none of its listeners and keep the menu open. The menu opens on the first available item (the last with ↑ on a dropdown's trigger), past any `aria-disabled` ones; on the first item if every item is `aria-disabled`. A natively disabled `<button disabled>` item can't take focus, so the keyboard skips it.

Checkbox and radio items keep their own `aria-checked`, and show a ✓ or ● when checked. A click or Enter toggles a checkbox item, or checks a radio item and unchecks the other radio items of its `role="group"` (or of the menu, outside a group), then closes the menu. Space does the same but keeps the menu open, to set several in a row. Your click listener already sees the new `aria-checked`, and `preventDefault()` in it undoes the change.

```html
<a11y-dropdown anchor="view-btn">
    <div role="menuitemcheckbox" aria-checked="true">Word wrap</div>
    <div role="group" aria-label="Text size">
        <div role="menuitemradio" aria-checked="true">Small</div>
        <div role="menuitemradio">Large</div>
    </div>
</a11y-dropdown>
```

<details>
<summary>CSS variables shared by anchored overlays and menus</summary>

| Variable | Default |
| --- | --- |
| `--a11y-anchored-overlay-initial-scale` | `0.97` |
| `--a11y-anchored-overlay-transition-duration` | `0.15s` |
| `--a11y-menu-item-check-width` | `1.5em` |
| `--a11y-menu-item-color-background` | `#ffffff` |
| `--a11y-menu-item-color-secondary-hover` | `#4b5563` |
| `--a11y-menu-item-color-text` | `#111827` |
| `--a11y-menu-item-disabled-opacity` | `0.5` |
| `--a11y-menu-item-padding` | `0.5rem 1rem` |

</details>

### `a11y-blocking-loader`

A full-screen loading overlay that can't be dismissed. While open, the rest of the page is `inert` and focus moves onto the loader; both are restored on close. Contains an `<a11y-spinner>` (registered automatically).

How it's read: the loader isn't a live region, and its spinner and text are hidden from screen readers. Its message is announced assertively through [`announce()`](#announcements) when it opens, and again each time `message` changes while it's open, so every step of a multi-step message is read once. **In your tests**, find it by its tag or its `.a11y-blocking-loader-overlay` class, not by the `alert` role.

```html
<a11y-blocking-loader id="saving" message="Saving your changes…"></a11y-blocking-loader>
```

```js
const loader = document.getElementById('saving');
loader.show();
await save();
loader.close();
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `message` | attribute | — | Visible message, also the spinner's label (`Loading` without it, [translatable](#translating-built-in-strings)). |

See [Common to all overlays](#common-to-all-overlays) for `open`, `show()` / `close()`, the open/close events and `dismissAllOverlays()`.

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-blocking-loader-color-overlay` | `rgba(0, 0, 0, 0.5)` |
| `--a11y-blocking-loader-color-text` | `#111827` |
| `--a11y-blocking-loader-gap` | `1rem` |
| `--a11y-blocking-loader-message-font-size` | `1rem` |
| `--a11y-blocking-loader-message-font-weight` | `600` |

</details>

### `a11y-context-menu`

A menu that opens at the pointer on right-click of a trigger element, replacing the browser's own menu there. See [Menus](#menus) and [Anchored overlays](#anchored-overlays).

```html
<div id="canvas">Right-click me</div>
<a11y-context-menu trigger="canvas">
    <div role="menuitem">Copy</div>
    <div role="menuitem">Paste</div>
</a11y-context-menu>
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `trigger` | attribute | — | `id` of the element to right-click. |
| `triggerElement` | property | — | The trigger element itself (takes precedence over `trigger`). |
| `dispose()` | method | — | Detaches from the trigger for good (`close()` only hides the current menu). |

Also takes the shared [anchored-overlay](#anchored-overlays) options `placement` and `offset`, measured from the pointer, and `updatePosition()`; not `anchor` / `anchorElement`, since it opens where the `trigger` is right-clicked. Items follow the [menu](#menus) keyboard behavior. See [Common to all overlays](#common-to-all-overlays) for `open`, `show()` / `close()`, the open/close events and `dismissAllOverlays()`.

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-context-menu-border-radius` | `0.5rem` |
| `--a11y-context-menu-color-background` | `#ffffff` |
| `--a11y-context-menu-color-text` | `#111827` |
| `--a11y-context-menu-content-padding` | `0.25rem 0` |
| `--a11y-context-menu-min-width` | `160px` |
| `--a11y-context-menu-shadow-blur` | `10px` |
| `--a11y-context-menu-shadow-fade` | `85%` |
| `--a11y-context-menu-shadow-offset-y` | `2px` |

</details>

### `a11y-drawer`

A panel that slides in from a screen edge. Behaves like `<a11y-modal>` (see [Dialogs](#dialogs)).

```html
<a11y-drawer id="filters" edge="left">
    <h2>Filters</h2>
    …
</a11y-drawer>
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `edge` | attribute / property (read-only) | `right` | `left`, `right`, `top` or `bottom`. Read when the drawer opens. |

Also takes the shared [dialog](#dialogs) options: `non-dismissible`, `dialog-label`, `dialog-description`, `close-label`, `initial-focus`, `fallback-focus`, `dismissible` and `onClose`. See [Common to all overlays](#common-to-all-overlays) for `open`, `show()` / `close()`, the open/close events and `dismissAllOverlays()`.

<details>
<summary>CSS variables</summary>

The close button uses the modal's `--a11y-modal-close-button-size` and `--a11y-modal-color-secondary(-hover)`.

| Variable | Default |
| --- | --- |
| `--a11y-drawer-animation-name` | `a11y-modal-show` |
| `--a11y-drawer-color-background` | `#ffffff` |
| `--a11y-drawer-color-overlay` | `rgba(0, 0, 0, 0.5)` |
| `--a11y-drawer-color-text` | `#111827` |
| `--a11y-drawer-content-padding` | `1.5rem` |
| `--a11y-drawer-height` | `min(480px, 90vh)` |
| `--a11y-drawer-shadow-blur` | `10px` |
| `--a11y-drawer-shadow-fade` | `80%` |
| `--a11y-drawer-shadow-offset-y` | `2px` |
| `--a11y-drawer-transition-duration` | `0.3s` |
| `--a11y-drawer-width` | `min(400px, 90vw)` |

</details>

### `a11y-dropdown`

A menu attached to a trigger button. The anchor is the trigger: clicking it toggles the menu, ↓ / ↑ open it on its first / last item, and it gets `aria-haspopup`, `aria-controls` and `aria-expanded`. See [Anchored overlays](#anchored-overlays) and [Menus](#menus).

```html
<button id="actions-btn">Actions</button>
<a11y-dropdown anchor="actions-btn" placement="bottom-start">
    <div role="menuitem">Edit</div>
    <div role="menuitem" aria-disabled="true">Share</div>
    <div role="menuitem">Delete</div>
</a11y-dropdown>
```

No attributes of its own. It takes the shared [anchored-overlay](#anchored-overlays) options: `anchor` / `anchorElement`, `placement`, `offset` and `updatePosition()`, so e.g. `placement="top-end" offset="4"` opens it above the trigger, aligned to its end (its right edge in left-to-right text), 4px away. Items follow the [menu](#menus) keyboard behavior. See [Common to all overlays](#common-to-all-overlays) for `open`, `show()` / `close()`, the open/close events and `dismissAllOverlays()`.

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-dropdown-border-radius` | `0.5rem` |
| `--a11y-dropdown-color-background` | `#ffffff` |
| `--a11y-dropdown-color-text` | `#111827` |
| `--a11y-dropdown-content-padding` | `0.25rem 0` |
| `--a11y-dropdown-min-width` | `160px` |
| `--a11y-dropdown-shadow-blur` | `10px` |
| `--a11y-dropdown-shadow-fade` | `85%` |
| `--a11y-dropdown-shadow-offset-y` | `2px` |

</details>

### `a11y-emergency-dialog`

A modal the user can't dismiss: no close button, no Escape, no backdrop click, whatever its attributes say. For things that must be resolved on purpose, e.g. "your session is about to expire". Close it from code. It's an `alertdialog`, so screen readers announce it as an alert; point `dialog-description` at its message so that's read too.

```html
<a11y-emergency-dialog id="session" dialog-description="session-message">
    <h2>Session expiring</h2>
    <p id="session-message">You'll be signed out in 2 minutes.</p>
    <div class="a11y-modal-buttons">
        <button id="stay">Stay signed in</button>
    </div>
</a11y-emergency-dialog>
```

```js
document.getElementById('stay').addEventListener('click', () => {
    document.getElementById('session').close();
});
```

From the shared [dialog](#dialogs) options, only `dialog-label`, `dialog-description` and `onClose` apply. See [Common to all overlays](#common-to-all-overlays) for `open`, `show()` / `close()`, the open/close events and `dismissAllOverlays()`. It uses the modal's CSS variables, plus:

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-emergency-dialog-accent-width` | `4px` |

</details>

### `a11y-floating`

Content pinned to a corner or edge of the viewport: a floating button that opens a drawer, an info bubble, a help launcher. It's visible by default: there's no `open` attribute. Hide it with `hidden` or `dismiss()`. Several in the same position stack instead of overlapping.

It works in one of two modes:

* **Controls mode:** with `controls="<id>"`, its trigger opens and closes that overlay. The trigger is a `[data-floating-trigger]` child, else the first button. It gets `aria-controls`, an `aria-expanded` kept in sync with the overlay however it closes, and `aria-haspopup` from the overlay's `popupRole`: `dialog` for a modal, drawer, emergency dialog, `interactive` popover or your own subclass of `A11yModalOverlayElement`; `menu` for a dropdown or context menu (override the `popupRole` getter in your own overlay to change it; read only attributes there, since it's also read before the element is upgraded). An overlay whose tag is defined later, from a lazily loaded bundle, gets its value once it's defined. A popover or dropdown with no anchor is anchored to the trigger. The overlay and the trigger are followed: an overlay rendered after the element, or replaced by a new element with the same `id`, and a trigger your framework re-renders, are wired as they appear.
* **Expandable mode:** with `expandable`, its content goes into a panel (`role="dialog"`, not modal) that a launcher button expands. The launcher is a `[data-floating-trigger]` child, else a generated button showing `label`. Expanding moves focus to the panel's first control. Escape, a click outside, the panel's × or the launcher collapse it, and focus returns to the launcher. The panel is named by `panel-label`, else its first heading, else `label`.

```html
<!-- Opens a drawer -->
<a11y-floating controls="nav-drawer"><button>Menu</button></a11y-floating>
<a11y-drawer id="nav-drawer"><h2>Navigation</h2>…</a11y-drawer>

<!-- Info bubble -->
<a11y-floating position="bottom-left" label="What's new" dismissible hide-on-scroll>
    <p>Dark mode is here.</p>
</a11y-floating>

<!-- Help panel -->
<a11y-floating expandable label="Help">
    <h2>Need help?</h2>
    <a href="/faq">Read the FAQ</a>
</a11y-floating>
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `position` | attribute / property | `bottom-right` | `top`, `bottom`, `top-left`, `top-right`, `bottom-left` or `bottom-right`. |
| `controls` | attribute | — | Id of the overlay its trigger toggles. |
| `controlsElement` | property | — | The same, as an element. |
| `expandable` | attribute | absent | Expandable mode. Ignored with `controls`. |
| `expanded` | attribute / property | absent | Whether the panel is expanded. `expand()`, `collapse()` and `toggle()` set it. |
| `label` | attribute | — | Text of the generated launcher. Outside expandable mode, makes the element a `role="region"` landmark with this name. |
| `panel-label` | attribute | first heading | Accessible name of the panel. |
| `close-label` | attribute | `Close dialog` | Accessible name of the panel's × button. See [Translating built-in strings](#translating-built-in-strings). |
| `trap-focus` | attribute | absent | Traps focus in the expanded panel. |
| `dismissible` | attribute | absent | Adds a × button that calls `dismiss()`. |
| `dismiss-label` | attribute | `Dismiss` | Accessible name of that button. See [Translating built-in strings](#translating-built-in-strings). |
| `announce` | attribute | absent | Makes the element a polite `role="status"` live region, so content shown with `show()` is announced. |
| `hide-on-scroll` | attribute | absent | Slides it out of view while the page scrolls down and back on scroll up. It stays in the Tab order and comes back when focused. |
| `scroll-threshold` | attribute | `16` | Pixels of scrolling before `hide-on-scroll` reacts. |
| `dismiss()` | method | — | Fires a cancelable `a11y-floating-dismiss` event, then animates out and sets `hidden`. Focus goes back to where it was before it entered. |
| `show()` | method | — | Shows it again (`hidden = false`). |
| `onClose` | callback | — | Called with `'collapse'` when the panel collapses, and `'dismiss'` when the element is dismissed (both, in that order, when it's dismissed while expanded). |

Events on the element: `a11y-floating-expand`, `a11y-floating-collapse`, `a11y-floating-dismiss` (cancelable). The panel also fires `a11y-overlay-open` / `a11y-overlay-close` on `document`, and `dismissAllOverlays()` collapses it but leaves the element showing. Like every overlay it moves itself out of where it was authored (into `.a11y-floating-stack[data-position]` on `<body>`); see [Overlays in a framework](#overlays-in-a-framework) for `removeOverlaysWithin()`. Being last in `<body>`, it comes last in the Tab order.

Classes: `.a11y-floating-launcher`, `.a11y-floating-panel`, `.a11y-floating-panel-close`, `.a11y-floating-dismiss`. The element itself has no background, so style your bubble's content directly.

<details>
<summary>CSS variables</summary>

Offsets add the device's safe-area inset (`env(safe-area-inset-*)`). The stacking order comes from `--a11y-z-floating-button` (see [Shared tokens](#shared-tokens)).

| Variable | Default |
| --- | --- |
| `--a11y-floating-close-font-size` | `1.25rem` |
| `--a11y-floating-content-gap` | `0.5rem` |
| `--a11y-floating-gap` | `0.75rem` |
| `--a11y-floating-launcher-border-radius` | `999px` |
| `--a11y-floating-launcher-color-background` | `#111827` |
| `--a11y-floating-launcher-color-text` | `#ffffff` |
| `--a11y-floating-launcher-padding` | `0 1rem` |
| `--a11y-floating-launcher-shadow-blur` | `10px` |
| `--a11y-floating-launcher-shadow-fade` | `80%` |
| `--a11y-floating-launcher-shadow-offset-y` | `2px` |
| `--a11y-floating-launcher-size` | `3rem` |
| `--a11y-floating-max-width` | `calc(100vw - 2rem)` |
| `--a11y-floating-offset` | `1rem` |
| `--a11y-floating-offset-x` / `--a11y-floating-offset-y` | `--a11y-floating-offset` |
| `--a11y-floating-panel-border-radius` | `0.5rem` |
| `--a11y-floating-panel-color-background` | `#ffffff` |
| `--a11y-floating-panel-color-text` | `#111827` |
| `--a11y-floating-panel-initial-scale` | `0.97` |
| `--a11y-floating-panel-max-height` | `min(480px, 70vh)` |
| `--a11y-floating-panel-offset` | `0.5rem` |
| `--a11y-floating-panel-padding` | `1rem` |
| `--a11y-floating-panel-shadow-blur` | `10px` |
| `--a11y-floating-panel-shadow-fade` | `80%` |
| `--a11y-floating-panel-shadow-offset-y` | `2px` |
| `--a11y-floating-panel-width` | `min(320px, calc(100vw - 2rem))` |
| `--a11y-floating-transition-duration` | `0.2s` |

</details>

### `a11y-modal`

A centered dialog. Your content is its children. See [Dialogs](#dialogs).

```html
<button id="open-settings">Open settings</button>
<a11y-modal id="settings">
    <h2>Settings</h2>
    <p>Press Escape, click the backdrop, or the close button to dismiss.</p>
    <div class="a11y-modal-buttons">
        <button type="button">Save</button>
    </div>
</a11y-modal>
```

```js
import 'a11y-elements/overlays/modal';

document.getElementById('open-settings').addEventListener('click', () => {
    document.getElementById('settings').open = true;
});
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `fullscreen` | attribute | absent | Fills the viewport, without the backdrop gutter. Read when the modal opens. |
| `alert` | attribute / property | absent | An urgent dialog that needs an answer: `role="alertdialog"`, announced as an alert. Pair it with `dialog-description`. |

**Size:** the dialog is as tall as its content and up to `32rem` wide, inside the backdrop's padding (`--a11y-modal-overlay-padding`). Longer content scrolls inside it. Change the size with `--a11y-modal-width`, `--a11y-modal-height`, `--a11y-modal-max-width` and `--a11y-modal-max-height`. Set `--a11y-modal-width` and `--a11y-modal-height` to `100%` to fill the padded area, as before 0.5.0. `<a11y-emergency-dialog>` is sized the same way.

Also takes the shared [dialog](#dialogs) options: `non-dismissible`, `dialog-label`, `dialog-description`, `close-label`, `initial-focus`, `fallback-focus`, `dismissible` and `onClose`. See [Common to all overlays](#common-to-all-overlays) for `open`, `show()` / `close()`, the open/close events and `dismissAllOverlays()`.

`.a11y-modal-buttons` is an optional footer-row class for your own buttons. It lays them out in a row, and gives plain `<button>`s a default look (padding, font size, hover colors). Those styles have zero specificity (`:where()`), so any class on your buttons overrides them. They also sit in the `a11y-elements` cascade layer, so any CSS of yours that isn't in a layer wins. If your own styles are layered (Tailwind's `@layer utilities`, for example), declare the order first so yours win: `@layer a11y-elements, base, components, utilities;`. With `danger: true`, `confirmDialog()`'s confirm button uses `--a11y-color-danger` for its text and hover background.

#### Confirmation dialogs: `confirmDialog()`

`confirmDialog()` asks a yes/no question in a temporary modal, and resolves `true` only when the confirm button is pressed. Every other close (Cancel, Escape, the backdrop, ×, `dismissAllOverlays()`) resolves `false`. Focus starts on Cancel, so a stray Enter doesn't confirm. It's an `alertdialog` described by its `message`, so screen readers announce it as an alert and read the message. The modal is removed once closed. It isn't authored inside any component, so `removeOverlaysWithin()` doesn't see it: on a SPA navigation, close it with `dismissAllOverlays()` (which resolves it `false`), or remove `a11y-modal.a11y-confirm` yourself.

```js
import { confirmDialog } from 'a11y-elements/overlays/modal';

if (await confirmDialog({ title: 'Delete all notes?', message: 'This can’t be undone.', confirmLabel: 'Delete', danger: true })) {
    deleteAll();
}
```

| Option | Default | Description |
| --- | --- | --- |
| `title` | — | The heading, which also names the dialog. |
| `message` | — | Text under the heading. A string is text; pass a node, or `raw()` for markup. |
| `confirmLabel` | `OK` | Confirm button text, else `setStrings({ confirm })`. |
| `cancelLabel` | `Cancel` | Cancel button text, else `setStrings({ cancel })`. |
| `danger` | `false` | Adds `a11y-confirm__confirm--danger` to the confirm button. |

The promise resolves once the dialog has closed and focus has gone back to where it was. If you then remove the element that has focus (the deleted item's button, in the example's case), move focus yourself, to a sensible place such as the next item or the list's heading. Otherwise keyboard and screen reader users are left on `<body>`.

The modal has the class `a11y-confirm`. Its parts are `.a11y-confirm__title`, `.a11y-confirm__message`, and `.a11y-confirm__cancel` and `.a11y-confirm__confirm` in a `.a11y-modal-buttons` footer. Style them with your own CSS.

To build your own instead, set `initial-focus` on Cancel, let your buttons record the answer before calling `modal.close()`, and treat every other close as Cancel:

```js
let answer = false;
confirmButton.addEventListener('click', () => { answer = true; modal.close(); });
cancelButton.addEventListener('click', () => modal.close());
modal.onClose = () => resolve(answer); // Escape, backdrop, × … leave it false
modal.open = true;
```

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-modal-animation-name` | `a11y-modal-show` |
| `--a11y-modal-border-radius` | `1rem` |
| `--a11y-modal-close-button-size` | `1.5rem` |
| `--a11y-modal-color-background` | `#ffffff` |
| `--a11y-modal-color-overlay` | `rgba(0, 0, 0, 0.5)` |
| `--a11y-modal-color-secondary` | `#6b7280` |
| `--a11y-modal-color-secondary-hover` | `#4b5563` |
| `--a11y-modal-color-text` | `#111827` |
| `--a11y-modal-content-padding` | `1.5rem` |
| `--a11y-modal-footer-button-padding` | `0.5rem 1rem` |
| `--a11y-modal-footer-gap` | `1rem` |
| `--a11y-modal-footer-margin-top` | `1.5rem` |
| `--a11y-modal-height` | `auto` |
| `--a11y-modal-initial-scale` | `0.95` |
| `--a11y-modal-max-height` | `100%` |
| `--a11y-modal-max-width` | `100%` |
| `--a11y-modal-overlay-padding` | `clamp(1rem, 10vmin, 6rem)` |
| `--a11y-modal-shadow-blur` | `2px` |
| `--a11y-modal-shadow-fade` | `80%` |
| `--a11y-modal-shadow-offset-y` | `2px` |
| `--a11y-modal-transition-duration` | `0.3s` |
| `--a11y-modal-width` | `min(32rem, 100%)` |

</details>

### `a11y-notification-banner`

Full-width banners that stay until the user dismisses them (or you call `dismissAll()`). Dismissing the banner that has focus moves focus to the next banner's × button, else back to where it was before. Place one region in the page, or skip it and use `showNotificationBanner()`, which finds or creates one.

```html
<a11y-notification-banner id="banners" max-stack="2"></a11y-notification-banner>
```

```js
import { showNotificationBanner } from 'a11y-elements/overlays/notification-banner';

showNotificationBanner('Your trial ends in 3 days.', {
    type: 'info',
    actionText: 'Upgrade',
    onAction: () => location.assign('/billing'),
});

// e.g. clear them on navigation
window.addEventListener('popstate', () => document.getElementById('banners').dismissAll());
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `max-stack` | attribute | `3` | How many banners show at once; the rest wait in a queue and show as earlier ones are dismissed. |
| `dismiss-label` | attribute | `Dismiss` | Accessible name of each banner's × button. See [Translating built-in strings](#translating-built-in-strings). |
| `maxStack` | property | `3` | Same as `max-stack`. `setMaxStack(n)` is an alias. |
| `notify(message, options)` | method | — | Shows a banner (or queues it). `show(message, options)` still works but is deprecated. |
| `dismissAll()` | method | — | Closes every banner (calling their `onClose`) and drops the queued ones silently. |

How it's read: as for toasts, a banner isn't a live region. Its message is announced once through [`announce()`](#announcements), assertively for `error`, politely otherwise, without its buttons.

**In your tests**, find a banner by its class or its text (`.a11y-notification-banner`, `.a11y-notification-banner--error`, `.a11y-notification-banner__message`, or `getByText(…)`), not by role: it has no `alert` or `status` role.

It's a page region, not an open/close overlay: it fires no open/close events and `dismissAllOverlays()` leaves it alone. Like every overlay it moves itself to `<body>`; see [Overlays in a framework](#overlays-in-a-framework) for `removeOverlaysWithin()`.

`show()` / `showNotificationBanner()` options:

| Option | Default | Description |
| --- | --- | --- |
| `type` | `info` | `info`, `success`, `warning` or `error` (`error` is announced assertively). |
| `position` | `--a11y-notification-banner-position`, else `top` | `top` or `bottom`. |
| `actionText` / `onAction` | — | Adds an action button; clicking it dismisses the banner, then runs `onAction` (if any). |
| `onClose` | — | Called once the banner is gone: × button, action button (after `onAction`), `dismissAll()`, or the region removed from the page. Not called for a queued banner that never showed. |
| `maxStack` | — | Sets `max-stack` on the region (sticky for later banners). |

To set the default position for every banner, use CSS, like any other style property:

```css
:root {
    --a11y-notification-banner-position: bottom;
}
```

It's read each time a banner is shown, so a change applies to the next banners, not to those already on screen. A `position` passed to `show()` wins. Other values, corners included, are ignored.

Classes: `.a11y-notification-banner--info` / `--success` / `--warning` / `--error`, `__message`, `__action`, `__close`.

<details>
<summary>CSS variables</summary>

Colors come from the shared `--a11y-color-*` tokens (see [Shared tokens](#shared-tokens)).

| Variable | Default |
| --- | --- |
| `--a11y-notification-banner-animation-name` | `a11y-notification-banner-fade-in` |
| `--a11y-notification-banner-animation-name-up` | `a11y-notification-banner-fade-in-up` |
| `--a11y-notification-banner-actions-gap` | `0.75rem` |
| `--a11y-notification-banner-animation-duration` | `0.3s` |
| `--a11y-notification-banner-close-font-size` | `1.25rem` |
| `--a11y-notification-banner-gap` | `1rem` |
| `--a11y-notification-banner-padding` | `0.75rem 1.5rem` |
| `--a11y-notification-banner-position` | `top` |

</details>

### `a11y-popover`

Content attached to an anchor, opened from code. With `interactive` it's a `role="dialog"` that traps focus; without it, a `role="region"`. See [Anchored overlays](#anchored-overlays).

```html
<button id="info-btn">Info</button>
<a11y-popover id="info" anchor="info-btn" placement="right" interactive>
    <p>More details, with a <a href="/help">link</a>.</p>
</a11y-popover>
```

```js
document.getElementById('info-btn').addEventListener('click', () => {
    document.getElementById('info').toggleAttribute('open');
});
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `interactive` | attribute | absent | `role="dialog"` and a focus trap. |
| `label` | attribute | — | Accessible name (`aria-label`). Without it, it's named by its first heading, else by its anchor (`aria-labelledby`). |
| `trap-focus` | attribute | follows `interactive` | Force the focus trap on (`trap-focus`) or off (`trap-focus="false"`). |
| `onClose` | callback | — | Called once it has closed. |

Also takes the shared [anchored-overlay](#anchored-overlays) options: `anchor` / `anchorElement`, `placement`, `offset` and `updatePosition()`. See [Common to all overlays](#common-to-all-overlays) for `open`, `show()` / `close()`, the open/close events and `dismissAllOverlays()`.

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-popover-border-radius` | `0.5rem` |
| `--a11y-popover-color-background` | `#ffffff` |
| `--a11y-popover-color-text` | `#111827` |
| `--a11y-popover-content-padding` | `1rem` |
| `--a11y-popover-max-width` | `320px` |
| `--a11y-popover-shadow-blur` | `10px` |
| `--a11y-popover-shadow-fade` | `85%` |
| `--a11y-popover-shadow-offset-y` | `2px` |

</details>

### `a11y-snackbar`

Toast notifications that dismiss themselves: after 3 s by default, or 10 s when the toast has an action button. The countdown pauses while the toast is hovered or focused. Dismissing the toast that has focus moves focus to the next toast's × button, else back to where it was before. A round × button in each toast's top-right corner dismisses it early (without running `onAction`). Place one region in the page, or skip it and use `notify()`, which finds or creates one.

```html
<a11y-snackbar max-stack="5"></a11y-snackbar>
```

```js
import { notify } from 'a11y-elements/overlays/snackbar';
import { h, raw } from 'a11y-elements/core';

notify('Saved');
notify('Upload failed', { type: 'error', actionText: 'Retry', onAction: retryUpload });
notify('Copied to clipboard', { position: 'top-right', duration: 1500 });
notify('Draft deleted', { actionText: 'Undo', onAction: restoreDraft, onClose: () => console.log('toast gone') });
notify(raw('Saved. <a href="/files">View files</a>')); // markup: sanitized, see below
notify(h('span', null, 'Saved. ', h('a', { href: '/files' }, 'View files'))); // nodes, no parsing at all
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `dismiss-label` | attribute | `Dismiss` | Accessible name of each toast's × button. See [Translating built-in strings](#translating-built-in-strings). |
| `max-stack` | attribute | `3` | How many toasts show at once; the rest wait in a queue and show as earlier ones are dismissed. |
| `maxStack` | property | `3` | Same as `max-stack`. `setMaxStack(n)` is an alias. |
| `notify(message, options)` | method | — | Shows a toast (or queues it). |
| `dismissAll()` | method | — | Removes every showing toast (calling its `onClose`) and drops queued ones silently, without running `onAction`. |

How it's read: a toast isn't a live region itself. Its message, as text, is announced once through [`announce()`](#announcements): assertively for `error` (it interrupts), politely for the other types (it waits its turn). The × and action buttons aren't read with it; they stay reachable with Tab. (A live toast inside a live region was read twice by VoiceOver, with "Dismiss" each time.)

**In your tests**, find a toast by its class or its text (`.a11y-snackbar`, `.a11y-snackbar--error`, `.a11y-snackbar__message`, or `getByText('Saved')`), not by role: it has no `alert` or `status` role. What it announces is in `announce()`'s regions (`.a11y-live-announcer`).

It's a page region, not an open/close overlay: it fires no open/close events and `dismissAllOverlays()` leaves it alone, so toasts outlive a SPA navigation while the region stays in the page. Call `dismissAll()` to clear them. Removing the region from the document (e.g. with `removeOverlaysWithin()`) drops its toasts, queued ones included, and cancels their timers; re-adding it starts empty. A toast enqueued while the region is detached waits until it's back in the page. Like every overlay it moves itself to `<body>`; see [Overlays in a framework](#overlays-in-a-framework) for `removeOverlaysWithin()`.

A `message` is text: a string is inserted as text, never parsed. A DOM node (e.g. built with `h()` from `a11y-elements/core`) is inserted as is. For markup, pass `raw(markup)` from `a11y-elements/core`. It's sanitized against script injection (no scripts, `<style>`, event handlers or `javascript:` URLs). It also drops an `id` or `name` that would shadow a built-in of `document` or of a `<form>` (DOM clobbering: `name="createElement"`, `name="action"`, `id="body"`, …), or a name a form or image on the page already has. That's a basic XSS filter, not a full sanitizer like DOMPurify: forms, links, images and `style` attributes still pass, so untrusted markup can still look like your UI (phishing), or cover the page (`style="position:fixed;inset:0"`) and take its clicks. Pass user data as text, or run it through DOMPurify first. `trustedRaw(markup)` skips that, for markup you wrote yourself. A framework that [replaces the library's sanitizer](#host-integration-a-frameworks-own-sanitizer) may still sanitize it (Nutin does, keeping its `id`/`name` values). The same goes for `<a11y-notification-banner>`.

`notify()` options (method and convenience export):

| Option | Default | Description |
| --- | --- | --- |
| `type` | `info` | `info`, `success`, `warning` or `error` (`error` is announced assertively). |
| `position` | `--a11y-snackbar-position`, else `bottom` | `top`, `bottom`, `top-left`, `top-right`, `bottom-left` or `bottom-right`. |
| `duration` | `3000` (`10000` with an action) | Time on screen, in ms, not counting hover/focus. `Infinity` keeps the toast until it's dismissed. |
| `actionText` / `onAction` | — | Adds an action button; clicking it dismisses the toast and runs `onAction`. |
| `onClose` | — | Called once the toast is gone: × button, action button (after `onAction`), timeout, or `dismissAll()`. Not called for a queued toast that never showed. |
| `maxStack` | — | Sets `max-stack` on the region (sticky for later toasts). |

To set the default position for every toast, use CSS, like any other style property:

```css
:root {
    --a11y-snackbar-position: top-right;
}
```

It's read each time a toast is shown, so a change applies to the next toasts, not to those already on screen. A `position` passed to `notify()` wins. Toasts in the same position stack; each position has its own stack. Each stack is up to 90% of the viewport wide, so on a narrow screen toasts in different positions can overlap.

Classes: `.a11y-snackbar--info` / `--success` / `--warning` / `--error`.

<details>
<summary>CSS variables</summary>

Colors come from the shared `--a11y-color-*` tokens (see [Shared tokens](#shared-tokens)).

| Variable | Default |
| --- | --- |
| `--a11y-snackbar-animation-name` | `a11y-snackbar-fade-in` |
| `--a11y-snackbar-animation-name-down` | `a11y-snackbar-fade-in-down` |
| `--a11y-snackbar-animation-duration` | `0.3s` |
| `--a11y-snackbar-border-radius` | `0.5rem` |
| `--a11y-snackbar-close-border-width` | `2px` |
| `--a11y-snackbar-close-font-size` | `1rem` |
| `--a11y-snackbar-close-size` | `1.5rem` |
| `--a11y-snackbar-container-width` | `350px` |
| `--a11y-snackbar-gap` | `1rem` |
| `--a11y-snackbar-offset` | `1rem` |
| `--a11y-snackbar-padding` | `0.75rem 1.5rem` |
| `--a11y-snackbar-position` | `bottom` |
| `--a11y-snackbar-shadow-blur` | `6px` |
| `--a11y-snackbar-shadow-color` | `rgba(0, 0, 0, 0.3)` |
| `--a11y-snackbar-shadow-offset-y` | `2px` |
| `--a11y-snackbar-stack-gap` | `0.5rem` |

</details>

### `a11y-tooltip`

A short description shown on mouse hover or keyboard focus of its anchor, which gets `aria-describedby`. It stays open while the pointer is over it, and Escape hides it. Never traps focus. See [Anchored overlays](#anchored-overlays).

Pressing the anchor hides it, and hover doesn't bring it back until the pointer leaves and returns. On a touch screen a tap doesn't show it, since the tap is the action. Instead, a long press (500 ms) shows it, until the next tap elsewhere or on the anchor. Screen readers still announce the text through `aria-describedby`. Focus shows it only when the keyboard was used last (Tab, or Escape closing a modal that hands focus back), not after a click or tap. Before any input, it follows `:focus-visible`.

```html
<button id="save-btn">Save</button>
<a11y-tooltip anchor="save-btn" placement="top" show-delay="500">Saves your changes</a11y-tooltip>
```

An anchor with `aria-disabled="true"` stays focusable, so its tooltip opens on hover and keyboard focus too: use it to say why the action is unavailable and what to do. A `disabled` button can't be focused or hovered reliably, so it can't show a tooltip.

An empty tooltip (no text, or whitespace only) is off: it never opens and doesn't describe its anchor. Give it text and it does both; empty it and it closes. A widget can keep one tooltip per button and empty it once the button is usable.

**In place (`portal="none"`), for widgets and shadow roots.** By default the tooltip moves to `document.body`, out of a widget's tags and out of a shadow root. There, a widget's scoped CSS doesn't reach it, and `aria-describedby` can't point across the shadow boundary. With `portal="none"` it stays where it's written:

* It shows in the top layer with the Popover API (`popover="manual"`): not clipped by an `overflow` ancestor, above everything, without moving in the DOM. Where the Popover API is missing, it's `position: fixed` in place, which an ancestor with a `transform`, `filter` or `contain` would clip.
* `anchor` is looked up in the tooltip's own root (its shadow root, else the document), so the anchor and its `aria-describedby` are in the same tree. The anchor's other `aria-describedby` ids are kept.
* So a tooltip in a shadow root can only describe an anchor in that same shadow root. `aria-describedby` can't point across a shadow boundary: an anchor on the host page, or in an outer shadow root, isn't found by `anchor="id"`. Setting `anchorElement` to it positions the tooltip, but screen readers don't get the description. Put the tooltip next to its anchor, in the same root.
* It follows scrolling, including inside a shadow root's scroll containers, and resizing.
* Style it with `css/tooltip.css`, adopted in the shadow root or compiled under the widget's tag (see [Scoped hosts](#scoped-hosts-widgets-shadow-roots)).
* Set `portal` before the element is connected: it's read when it connects and when it opens.

```html
<button id="copy" aria-disabled="true" aria-describedby="selection">Copy value</button>
<a11y-tooltip anchor="copy" portal="none">Select an item first.</a11y-tooltip>
```

Custom elements are first-wins: if the page already defined `<a11y-tooltip>` from an older copy of the library (before 1.5), that copy ignores `portal="none"` and moves to `<body>`. Check before relying on it, and keep a hidden `aria-describedby` text otherwise:

```js
if (customElements.get('a11y-tooltip')?.supportsInPlace) { /* render the in-place tooltips */ }
```

| Name | Kind | Default | Description |
| --- | --- | --- | --- |
| `portal` | attribute | — | `none`: stays where it's written, shown in the top layer (see above). |
| `isEmpty` | property (read-only) | — | `true` when it has no text: it neither opens nor describes its anchor. |
| `TooltipElement.supportsInPlace` | static property | `true` | This copy handles `portal="none"`. |
| `show-delay` | attribute / property (read-only) | `300` | Delay before showing, in ms. |
| `hide-delay` | attribute / property (read-only) | `100` | Delay before hiding once pointer/focus leaves, in ms. |
| `dispose()` | method | — | Detaches from the anchor for good (`close()` only hides it). |

Also takes the shared [anchored-overlay](#anchored-overlays) options: `anchor` / `anchorElement`, `placement`, `offset` and `updatePosition()`. See [Common to all overlays](#common-to-all-overlays) for `open`, `show()` / `close()`, the open/close events and `dismissAllOverlays()`.

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-tooltip-border-radius` | `0.35rem` |
| `--a11y-tooltip-color-background` | `#111827` |
| `--a11y-tooltip-color-text` | `#ffffff` |
| `--a11y-tooltip-content-padding` | `0.35rem 0.6rem` |
| `--a11y-tooltip-font-size` | `0.85rem` |
| `--a11y-tooltip-max-width` | `240px` |

</details>

## Shared tokens

Status colors and the z-index scale, defined on `:root` (in `overlays/core/overlay-variables.css`). Override them globally, or override a component's own token instead.

Each status color has a text color drawn on it (`--a11y-color-text-on-<type>`). Every default pair passes WCAG AA (4.5:1): success 5.13:1, info 5.75:1, error 5.62:1, warning 9.00:1. Warning is amber with dark text, since white on it is only 1.97:1. If you change a status color, check its contrast with its text color.

Overlays move themselves to `<body>`, so a tooltip opened from inside a modal would render behind it at its own level (320 < 510). Instead, a dropdown, popover, tooltip or context menu opened from inside another overlay (a modal, drawer, emergency dialog, popover or toast region) stacks just above that overlay: its z-index is the parent's plus its `--a11y-z-nested-<name>` offset. That's 513 for a tooltip in a modal, 523 in a drawer and 613 in an emergency dialog, so it stays below a drawer or blocking loader opened on top. Snackbar and notification-banner stay usable while a modal, drawer or emergency dialog is open, so they're shown that many levels above the topmost one instead of behind its backdrop. Under a blocking loader they keep their usual level. Keep the offsets below 10, the gap between modal layers. The parent's z-index is set at runtime as `--a11y-z-parent` on the nested overlay's wrapper (`.a11y-is-nested`), and as `--a11y-z-modal-layer` on `<html>` (`.a11y-modal-layer-open`).

<details>
<summary>CSS variables</summary>

| Variable | Default |
| --- | --- |
| `--a11y-color-success` | `#2e7d32` |
| `--a11y-color-error` | `#c62828` |
| `--a11y-color-info` | `#1565c0` |
| `--a11y-color-warning` | `#f9a825` |
| `--a11y-color-text` | `white` |
| `--a11y-color-text-on-success` | `var(--a11y-color-text)` |
| `--a11y-color-text-on-error` | `var(--a11y-color-text)` |
| `--a11y-color-text-on-info` | `var(--a11y-color-text)` |
| `--a11y-color-text-on-warning` | `#111827` |
| `--a11y-z-base` | `0` |
| `--a11y-z-sticky-header` | `100` |
| `--a11y-z-sticky-footer` | `110` |
| `--a11y-z-floating-button` | `120` |
| `--a11y-z-sidebar` | `200` |
| `--a11y-z-mobile-nav` | `210` |
| `--a11y-z-dropdown` | `300` |
| `--a11y-z-popover` | `310` |
| `--a11y-z-tooltip` | `320` |
| `--a11y-z-context-menu` | `330` |
| `--a11y-z-snackbar` | `400` |
| `--a11y-z-toast` | `410` |
| `--a11y-z-notification-banner` | `420` |
| `--a11y-z-modal-backdrop` | `500` |
| `--a11y-z-modal` | `510` |
| `--a11y-z-drawer-backdrop` | `520` |
| `--a11y-z-drawer` | `530` |
| `--a11y-z-fullscreen-overlay` | `540` |
| `--a11y-z-blocking-loader` | `600` |
| `--a11y-z-emergency-dialog` | `610` |
| `--a11y-z-debug-panel` | `700` |
| `--a11y-z-inspector` | `710` |
| `--a11y-z-nested-dropdown` | `1` |
| `--a11y-z-nested-popover` | `2` |
| `--a11y-z-nested-tooltip` | `3` |
| `--a11y-z-nested-context-menu` | `4` |
| `--a11y-z-nested-snackbar` | `5` |
| `--a11y-z-nested-notification-banner` | `6` |

</details>

## Customizing styles

### Important: default styles are never auto-injected

The `<link>`/CSS-import lines above are a required, one-time step. If you skip it, elements will still have the proper `class` attribute, but no styles will be injected.

This is intentional, not an oversight: Light DOM means you're meant to style real markup with your own CSS, and auto-injecting a stylesheet would take away control over cascade order and whether the defaults load at all.

Every visual value — color, size, spacing, radius, timing — is a plain CSS custom property named `--a11y-<component>-<token>`, with the shipped look as its fallback:

```css
/* from checkbox.css */
.a11y-checkbox__input {
    border-radius: var(--a11y-checkbox-border-radius, 2px);
    background-color: var(--a11y-checkbox-color-primary, #2563eb);
}
```

That means customizing is just CSS — no Sass, no build step, no dependency on this package's own tooling.

Every class this library adds is prefixed `a11y-` (e.g. `.a11y-modal-wrapper`, `.a11y-checkbox__input`, `html.a11y-no-scroll`), so it won't collide with your own class names. The shipped styles respect `prefers-reduced-motion`: slides and decorative motion stop (the drawer fades instead), and loading indicators (spinners, the busy button, an indeterminate progress bar) keep moving, 4× slower, so they still show that something is happening.

### Retheme globally

Override at `:root` (or `body`) and every instance of that component on the page picks it up:

```css
:root {
    --a11y-checkbox-color-primary: #16a34a;
}
```

### Theme with semantic variables

Every component color, and the form controls' radius and font, falls back to a global semantic variable before its shipped default:

```css
/* from input.css */
color: var(--a11y-input-color-text, var(--a11y-color-text-default, #111827));
```

So a dozen variables theme every element, and the per-component ones still win where you set them:

| Variable | Default | Used for |
| --- | --- | --- |
| `--a11y-color-surface` | `#ffffff` | control and overlay backgrounds, text on primary or inverted surfaces |
| `--a11y-color-surface-muted` | `#f3f4f6` | tracks, skeletons, avatar and select fills, the drop zone highlight |
| `--a11y-color-surface-disabled` | `#e5e7eb` | disabled control backgrounds |
| `--a11y-color-text-default` | `#111827` | text, the tooltip and floating launcher backgrounds |
| `--a11y-color-text-muted` | `#6b7280` (`#4b5563` for hovers) | hints, secondary text, menu item and modal button hover backgrounds |
| `--a11y-color-text-disabled` | `#9ca3af` | disabled text |
| `--a11y-color-border` | `#d1d5db` | control borders |
| `--a11y-color-border-strong` | `#9ca3af` | hovered borders, unchecked checkboxes and radios |
| `--a11y-color-primary` | `#2563eb` | checked, active and focused states, links |
| `--a11y-color-focus` | `--a11y-color-primary` | focus outlines |
| `--a11y-color-danger` | `#b91c1c` | errors and required markers |
| `--a11y-radius` | `4px` | input, textarea, select and file-input button radius |
| `--a11y-font-family` | `inherit` | input, textarea and select text |

They aren't set anywhere by default. The defaults pass WCAG AA for text (4.5:1) in the pairs the elements use. If you change them, keep text on its surface at 4.5:1. Status colors are separate (see [Shared tokens](#shared-tokens)).

### Dark mode

Load the opt-in dark theme after `a11y.css`:

```html
<link rel="stylesheet" href="node_modules/a11y-elements/dist/a11y.css" />
<link rel="stylesheet" href="node_modules/a11y-elements/dist/a11y-dark.css" />
```

```js
import 'a11y-elements/a11y.css';
import 'a11y-elements/a11y-dark.css';
```

It redefines only the semantic variables above and sets `color-scheme: dark`, so native parts (scrollbars, `<select>` popups) follow. It applies under `prefers-color-scheme: dark`. `data-theme="dark"` or `data-theme="light"` on `<html>` forces a theme. Status colors keep their values: they pass AA with their text in both themes.

To use your own palette instead, set the semantic variables yourself under your dark selector:

```css
@media (prefers-color-scheme: dark) {
    :root {
        --a11y-color-surface: var(--my-surface);
        --a11y-color-text-default: var(--my-text);
        /* … */
    }
}
```

Set them on `:root`, not on a dark-themed wrapper: overlays move to `<body>`, out of the wrapper (see below).

### Scope to one instance

The same custom properties follow ordinary CSS cascade/inheritance, so you can target just one element instead. Two equivalent ways to do it:

```html
<!-- (a) inline style directly on the element you want to change -->
<a11y-spinner style="--a11y-spinner-color: #2563eb; --a11y-spinner-border-radius: 0;"></a11y-spinner>

<!-- (b) a scoped class + an ordinary page-authored rule -->
<a11y-spinner class="theme-danger"></a11y-spinner>
<style>
    .theme-danger {
        --a11y-spinner-color: #dc2626;
        --a11y-spinner-border-radius: 50%;
    }
</style>
```

Either way, only that element changes — every other `<a11y-spinner>` on the page keeps its default (or globally-rethemed) look.

**Overlays are the exception for ancestors:** they move to `<body>` when connected, so variables set on a wrapper around one (`.dark-section { --a11y-modal-color-background: … }`) no longer reach it. Set overlay variables on `:root` / `body`, or on the overlay element itself (an inline style or a class on `<a11y-modal>`).

Attributes that map to a custom property (`<a11y-spinner color="…" size="…">`, `<a11y-avatar size="…">`, `<a11y-skeleton width="…" height="…">`) take precedence over your inline value only while they're set; removing the attribute brings your inline value back.

The full list of tokens, with their defaults, is in the shipped `dist/a11y.css` — search it for `--a11y-<component>-`.

## Testing

* **Elements exist only once their `define` entry is imported.** In a test that doesn't import it, an `<a11y-checkbox>` stays a plain unknown element. Read its attributes (`label`, …), and don't expect overlays to move to `<body>`, build their chrome or fire their events.
* **The elements run under jsdom** once defined. This library's own suite does, with a small polyfill for `ElementInternals` validity (`setValidity()`, `validity`), which jsdom lacks and the form fields use. Expect no layout: positioning and transitions resolve immediately.
* **Stub `notify()`** through your own wrapper (a service that calls it), and replace the wrapper in tests.
* **Simulate a user closing an overlay:** with the element defined, call `close('escape')` (or `'backdrop'`, …): it fires `a11y-overlay-close` and `onClose` with that reason. Without it, set `open = false` and dispatch the event yourself: `document.dispatchEvent(new CustomEvent('a11y-overlay-close', { detail: { name: 'a11y-modal', element: modal, reason: 'escape' } }))`.

## License

MIT — see [`LICENSE.txt`](./LICENSE.txt).

## Support

If you find a11y-elements useful, consider supporting its development on [Ko-fi](https://ko-fi.com/loiskouninef)
