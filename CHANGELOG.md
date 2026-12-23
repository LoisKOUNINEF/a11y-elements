# Changelog

## 1.7.0

### Features

- New `<a11y-button>`, an enhancer for one native `<button>`, like `<a11y-anchor>` for links. `disabled-reason="…"` makes the button unavailable but keeps it focusable: it gets `aria-disabled="true"` and the reason as its description, and clicks, Enter, Space and a form's implicit submission do nothing. `busy` does the same with a CSS spinner and one polite announcement, of `busy-label` or the new `buttonBusy` string. The look of both states comes from `--a11y-button-*` variables, which fall back to the shared `--a11y-color-surface-disabled` and `--a11y-color-text-disabled`.

- `<a11y-radio-group>`: two new CSS variables, `--a11y-radio-group-direction` (default `column`) and `--a11y-radio-group-wrap` (default `nowrap`). Set the first to `row` to put a short group on one line. The legend stays above the options, and the arrow keys work as before.

- `<a11y-floating>`: the launcher's shadow, the one colour the theme couldn't reach, comes from three new variables, `--a11y-floating-launcher-shadow-offset-y`, `-blur` and `-fade`, and is tinted with the launcher's background, like the panel's shadow with its text colour. It looks the same in the light theme.

### Changes

- Toasts, banners and the blocking loader are read once, through `announce()`, instead of being live regions themselves. VoiceOver used to read a toast twice, with "Dismiss" each time, and the blocking loader only read its first message. Now a toast or banner's message is announced once as text; the loader announces its message on open and on every change. Visible behaviour is unchanged.

- `<a11y-anchor>`: Space no longer follows a same-page link. As on any link (and on `<a11y-card-link>`), Enter follows it and Space scrolls the page.

- `<a11y-emergency-dialog>` and `confirmDialog()` are now `role="alertdialog"`, so screen readers announce them as alerts, and `confirmDialog()` is described by its message, which is read as it opens. New for every dialog: `dialog-description="…"` (an id or a selector inside it) points at its message (`aria-describedby`). New on `<a11y-modal>`: the `alert` attribute and property make it an `alertdialog`. For custom subclasses of `A11yModalOverlayElement`: a protected `dialogRole()` hook, and `syncDialogRole()` to apply it while open.

- Under `prefers-reduced-motion: reduce`, `<a11y-spinner>`, the indeterminate `<a11y-progress>` bar (and so `<a11y-blocking-loader>`'s spinner) now run 4× slower instead of at full speed. They keep moving so they still show that something is happening. A duration you set through `--a11y-spinner-duration`, `--a11y-progress-indeterminate-duration` or `--a11y-button-spinner-duration` is slowed the same way.

- The expandable `<a11y-floating>` panel now collapses on a click outside it even when the page stops that click's propagation, as the tooltips, popovers and menus already did, and as the browser's own light dismiss (`popover="auto"`) does. A click in a dropdown or popover opened from the panel still doesn't count as outside.

- Disabled items in `<a11y-tabs>`, `<a11y-dropdown>` and `<a11y-context-menu>` follow the APG's rule, as `<a11y-toolbar>` already did. One with `aria-disabled="true"` now gets focus from the arrow keys, Home/End and (in menus) typeahead, so keyboard and screen-reader users can find it, but it's still never selected or activated. A menu still opens on its first available item, past `aria-disabled` ones. A natively disabled item is still skipped, since it can't take focus.

### Deprecated

These keep working in 1.x and are removed in 2.0:

- `<a11y-notification-banner>`'s `show(message, options)`: use `notify(message, options)`, the name `<a11y-snackbar>` already uses. `showNotificationBanner()` is unchanged.
- The `IFocusTrapOptions` and `IFocusTrapHelperParams` types: renamed `FocusTrapOptions` and `FocusTrapHelperParams`.
- The focus trap's `inertTarget` option: use `inertOutside()`, which the library's dialogs use and which knows about stacked layers.
- `keyOf`, `moveKey` and `targetIndex` from `a11y-elements/components/reorder/element`: renamed `reorderKeyOf`, `moveReorderKey` and `reorderTargetIndex`.
- Anything `a11y-elements/core` exports that the README doesn't document, such as the overlay registry, inert layers and scroll-lock helpers. 2.0 keeps only the documented functions.

### Fixes

- `<a11y-notification-banner>` is as wide as the window, not 3rem wider: its × button was off-screen, reachable only from the keyboard.

- A checkbox or radio group nested inside another group of the same kind keeps its own legend. The outer group used to remove the inner group's legend when it had none of its own, or to adopt the inner group's fieldset when the inner group was set up first.

- An element removed before the page finished loading no longer runs its deferred setup once it has loaded.

- `<a11y-modal>`, `<a11y-drawer>`, `<a11y-emergency-dialog>`, `<a11y-popover>` and the expandable `<a11y-floating>` panel no longer trap keyboard users on a disabled control that has a `tabindex`, such as `<button disabled tabindex="0">` or a `tabindex` control inside `<fieldset disabled>`. Tab used to stay on the control before it, so every control after it was out of reach. Their focus trap now skips disabled controls.

- `<a11y-anchor>`: a new-tab link keeps its own accessible name, with "(opens in new tab)" after it. An image link used to be named by its URL, a link named with `aria-labelledby` never got the suffix, and a link whose text a framework changed in place kept its old name. The element no longer writes `aria-label`. It names the link with `aria-labelledby="<the link's id> <suffix id>"` (a link without an `id` gets one), or adds the suffix id to the link's own `aria-labelledby`. The suffix lives in a hidden container at the end of `<body>`, or of the link's shadow root, never inside the link.

- `<a11y-input>`, `<a11y-textarea>`, `<a11y-file-input>` and `bindField()` work in a form that has a field named `elements`. That field hides the form's own `elements` list, so a submit attempt threw an error and the first invalid field didn't get focus.

- `<a11y-floating controls>` wires an overlay rendered after it (a lazy route, a framework mounting it later) or replaced by a new element with the same `id`, and a trigger button re-rendered inside it. They used to be wired only when the element connected or `controls` changed: the button then had no `aria-controls` or `aria-expanded`, and a click did nothing.

- The expandable `<a11y-floating>` panel no longer opens with focus on a control the keyboard can't use: one inside a `hidden` or `inert` element, a disabled one, or one with a negative `tabindex` other than `-1`. It now picks its first control the way the focus trap does, including inside open shadow roots.

- `<a11y-floating controls>` gives its trigger `aria-haspopup="dialog"` for your subclasses of `A11yModalOverlayElement` too, not only for the library's dialogs. Each overlay now says what kind of popup it is through a read-only `popupRole` getter (`dialog`, `menu` or `null`), which a subclass can override. A trigger linked to an overlay whose tag is defined later (a lazily loaded bundle) gets its `aria-haspopup` once it's defined.

- `<a11y-focusable>` no longer warns that it has no accessible name when an image inside names it: an `<img alt>`, or an `<svg role="img">` with `aria-label` or `aria-labelledby`. `<a11y-button>` checks its button the same way.

- `<a11y-snackbar>` and `<a11y-notification-banner>` move themselves to `<body>` the same way the other overlays do, so their setup runs once.

### Internal

- ESLint (`npm run lint`: typescript-eslint's recommended rules plus a blank-line rule) runs in CI and before a release.

- The release workflow now runs the bundle-size check and the Playwright suite in Chromium, Firefox and WebKit before publishing.

## 1.6.0

### Features

- `show-errors-on="submit"` on `<a11y-input>`, `<a11y-textarea>` and `<a11y-file-input>`, for a field that's often left empty on purpose, such as a composer for a new note. Leaving the field after an edit no longer shows its error, and on `<a11y-file-input>` neither does a drop or a removal. Only a submit attempt or `reportValidity()` does. Validity doesn't change: an empty `required` field still blocks the submit. Without the attribute, nothing changes. `bindField()` takes the same as the `showOn: 'submit'` option, and exports a new type, `FieldShowOn`.

- `resetValidation()` on the same three elements returns the field to pristine (not touched, not edited, error hidden) and keeps its value. Use it when your code empties a field after a successful submit, without a form reset. Clear the value first, then call it.

### Changes

- `<a11y-tooltip>`: its color variables now paint what they name. `--a11y-tooltip-color-background` is the box (default `#111827`), and `--a11y-tooltip-color-text` is its text (default `#ffffff`). The look doesn't change. A page that set them by their effect, with the background variable holding the text color, swaps its two values.

- `A11yAnchoredOverlayElement` no longer traps focus by itself, and its default `wantsFocusTrap()` no longer reads `trap-focus`. A custom subclass that trapped focus with `trap-focus` now extends `withAnchoredFocusTrap(A11yAnchoredOverlayElement)`, from the new `a11y-elements/overlays/core/anchored-focus-trap`. New protected hook: `createFocusTrap(wrapper)`. `<a11y-popover>` behaves as before.

### Performance

Sizes for `import 'a11y-elements/<entry>'` (esbuild, minified; brotli in parentheses):

- The tooltip, dropdown and context menu no longer bundle the focus trap, which only the popover uses. `<a11y-dropdown>`: 31.0 KB (8.6 KB) → 24.3 KB (6.9 KB).
- Elements that show no built-in string no longer bundle the strings table, about 1.7 KB each. That covers the tooltip, popover, dropdown, context menu, toolbar, visually-hidden, checkbox, switch, tabs, select, label, focusable, card-link, picture, radio-group, live-region and skeleton.
- Spinner, avatar, skeleton, progress and blocking-loader no longer bundle the sanitizer, about 3.3 KB each, because they never insert markup. `<a11y-tooltip>`: 28.2 KB (8.1 KB) → 20.4 KB (6.0 KB); `<a11y-spinner>`: 10.7 KB (3.4 KB) → 7.3 KB (2.2 KB).

### Internal

- CI checks each entry's size against `size-budgets.json` (`npm run size`, after `npm run build`), and checks that the modules above stay out of the entries that don't use them.

## 1.5.0

### Features

- `<a11y-tooltip portal="none">`: the tooltip stays where it's written instead of moving to `<body>`, for widgets and shadow roots. It shows in the top layer with the Popover API (not clipped by `overflow`, no z-index), or `position: fixed` in place without it. Inside a shadow root, its `anchor` id is looked up in that shadow root, and anchors replaced or added there later are followed, so `aria-describedby` works there. An anchor outside its shadow root can't be described. It follows scrolling inside shadow roots too. Overlays that move to `<body>` (every other one, and the tooltip by default) still look their anchor up in the document. Check `customElements.get('a11y-tooltip')?.supportsInPlace` before relying on it, since a page may have defined an older copy. An empty `<a11y-tooltip>` (no text) never opens and doesn't describe its anchor. Giving it text turns it on, emptying it closes it. New read-only `isEmpty`.

- Host integration *(this was built with [Nutin](https://nutin.dev) in mind)*: a framework with its own sanitizer can have the library use it. Everything that turns markup into nodes now goes through one module, `a11y-elements/core/host` (`raw`, `trustedRaw`, `isRaw`, `rawNodes`), which the framework aliases to its own implementation at build time. `a11y-elements/core/host-contract` exports `runHostContract()`, a test suite for a replacement. Nothing changes without an alias. New types: `Markup` (what content parameters accept: `Raw`, plus a host's own types) and `HostMarkup`, an interface a host extends by declaration merging so its markup type (Nutin's `SafeHtml`) typechecks as content in `h()`, `notify()`, `showNotificationBanner()`, `confirmDialog()`…. `raw()` and `trustedRaw()` return `Markup`, which is `Raw` as before unless a host extends `HostMarkup`.

### Changes

- `<a11y-tree>`: the label row is a block instead of a flex row. A label made of several elements (`<span>key</span>: <span>value</span>`) is named like its visible text ("key: value"). Browsers used to put a space between flex items ("key : value"). Single-line rows look the same. A long label now wraps under its toggle instead of beside it.

- `css/tooltip.css` no longer includes the scroll-lock and toast-region rules, which the tooltip doesn't use. It has no `html`, `body` or `:root` rule.

### Fixes

- Anchored overlays: a click inside a shadow root, on the overlay or on its anchor, is no longer taken for an outside click. It reached the document as a click on the shadow host.

### Docs

- `<a11y-tree>`: why axe reports `label-content-name-mismatch` on open parents (a false positive for this pattern) and how to filter just those reports.

## 1.4.0

### Features

- New `<a11y-toolbar>` (`a11y-elements/components/toolbar`): the WAI-ARIA Toolbar pattern around your own buttons. One Tab stop for the group (roving `tabindex`, which remembers the last item focused or clicked). ← / → (↑ / ↓ with `orientation="vertical"`, mirrored in right-to-left text) move between items, wrapping at the ends; Home / End go to the first and last. Disabled items are skipped, `aria-disabled` ones stay focusable. Enter, Space, modified keys and the other axis's arrows are left to the item, so an `<a11y-dropdown>` trigger inside still opens its menu with ↓. New variable: `--a11y-toolbar-gap`.

## 1.3.0

### Features

- New `fallback-focus` attribute on `<a11y-modal>`, `<a11y-drawer>` and `<a11y-emergency-dialog>`: an id or selector of the element to focus on close when the one that had focus before opening is gone. Focus used to be lost to `<body>`.

- `onClose` on every overlay, with the same `reason` as the `a11y-overlay-close` event.

- `<a11y-dropdown>` and `<a11y-context-menu>` take `role="menuitemcheckbox"` and `role="menuitemradio"` items, with the arrow keys of plain items. The menu keeps their `aria-checked`. Space toggles one without closing the menu; a click or Enter toggles it and closes. Radio items are grouped by their `role="group"`. New variable: `--a11y-menu-item-check-width`.

- Typeahead in menus: a letter moves focus to the next item whose name starts with it. Repeating it cycles, and letters typed quickly match a longer start.

- ↓ / ↑ on an `<a11y-dropdown>`'s trigger opens the menu with focus on its first / last item.

### Changes

- Anchored overlays (`<a11y-popover>`, `<a11y-tooltip>`, `<a11y-dropdown>`, `<a11y-context-menu>`): `-start` and `-end` in `placement` follow the text direction on the top and bottom sides. In right-to-left text, `bottom-start` now lines up the right edges, as `start` means in CSS. It was always the left edge.

- `<a11y-notification-banner>`'s action button dismisses the banner before running `onAction`, as the snackbar's does: the banner is gone when `onAction` runs.

- `A11yElement`: a listener added with `listen()` during a render is removed at the next render, as before. One added outside a render (in `connectedCallback`, a setter…) now lasts until disconnect. The next render used to remove it.

- `afterParse()` runs its callback at once when the page has already been parsed. It used to never run it.

### Fixes

- `<a11y-tooltip>`, `<a11y-dropdown>` and `<a11y-context-menu>` follow their anchor or trigger when it's replaced by a new element with the same `id` (a framework re-render), added after them, or given the `id` later. They used to stay wired to the old element, or to none: the tooltip never showed and the dropdown never opened.

- Dismissing the focused toast or banner (× or action button) moves focus to the next one's × button, else back to where it was before. It used to drop to `<body>`.

- `<a11y-notification-banner>`: an action button without `onAction` dismisses the banner. It did nothing. Removing the region calls `onClose` for its banners, as the snackbar region does.

- A click on an `aria-disabled="true"` menu item reaches none of its listeners, and a link item doesn't navigate. The keyboard already skipped it, but a mouse click ran it.

- An unknown `placement` (`"bottm"`) falls back to `bottom`. It acted like `right`.

- `bindField()`'s `destroy()`, which also runs when an input is moved out of its field element, clears the custom error its `validators` set and empties the error part. The input used to keep the last message, and block its form, even after edits.

- Focus returns to a clicked trigger the browser didn't focus (Safari) only right after the click. A dialog opened later, by a timer or a slow request, used to send focus back to a button clicked long before when it closed, scrolling the page back to it. The click is forgotten once focus moves elsewhere, or after 5 seconds.

- Overlays wait for their whole closing or opening transition when it lists fewer durations or delays than properties (CSS repeats them). The fallback timer could end the wait early.

- The focus trap's `inertTarget` option leaves the target `inert` on deactivation when it already was before activation.

- A click on the backdrop of a dialog that stays open (`<a11y-emergency-dialog>`, `<a11y-modal>` / `<a11y-drawer>` with `non-dismissible`) focuses the dialog, as a native modal `<dialog>` does. Focus used to fall to `<body>`, where screen readers could lose their place in the dialog.

- Popover, dropdown, tooltip and context menu sit exactly `offset` away from their anchor and from the viewport edge. Their size was measured during the opening animation, at 97% scale, so they ended up a few pixels off. The position now uses the untransformed size.

- `removeOverlaysWithin(host)` also removes overlays authored inside a shadow root under `host`. They were left behind.

- `setStrings()` and `resetStrings()` work without a DOM. They used to throw.

- `raw()` drops `<noscript>`, and any attribute whose value closes a raw-text element (`</style>`, `</noscript>`, `</textarea>`…). Both are mutation-XSS vectors for `raw()`'s string form (`String(raw(x))`, `__html`) when it's assigned to `innerHTML` in browsers from before 2025 change (escapes `<` and `>` in serialized attributes). Inserting `raw()` content as nodes, as a11y-elements does, was not affected.

- `<a11y-input>`, `<a11y-textarea>` and `<a11y-file-input>`: removing the input no longer blocks the form for good. The host used to keep the input's last validity and stayed `:invalid`.

- `<a11y-checkbox>`, `<a11y-switch>` and `<a11y-select>` use your own `<label>` around the control, for a label with links or markup. They used to nest a second `<label>` inside it (invalid HTML) that styled only the box, not the text. The `label` attribute's text no longer replaces or removes your own `__label` span.

- `<a11y-radio-group>`, `<a11y-checkbox-group>` and `<a11y-progress>` move the host's `aria-label` onto the element it names (`<fieldset>`, `<progress>`) instead of copying it. Left on the role-less host it was prohibited ARIA, flagged by checkers and possibly read twice.

- `<a11y-tree>`: `selection="multiple"`: Ctrl/Cmd+A, when every visible item is already selected, unselects every key (items in closed groups too), fires `a11y-tree-change` and announces "0 selected". It used to do nothing.

- `<a11y-input>`, `<a11y-textarea>` and `<a11y-file-input>` follow a `<fieldset disabled>` ancestor being disabled or enabled again (`formDisabledCallback()`):
  - Their error hides while the field is disabled and comes back once it's enabled. An error shown before stayed on the disabled field.
  - Once enabled, an invalid field is invalid again: the host's `:invalid` and `validity` said valid until the next edit, blur or submit when the field was blurred while disabled (submitting was still blocked).
  - `<a11y-file-input>`'s Remove buttons work again once enabled. Re-synced while the fieldset was disabled, they could stay disabled.

- `<a11y-floating expandable>`: a click inside a dropdown or popover opened from the panel, such as on a menu item, no longer collapses the panel as an outside click.

- `<a11y-floating expandable>`: in WebKit on a touch screen (iOS Safari, Linux WebKit), a tap on empty page space now collapses the panel, as it does for the other overlays. While the panel is expanded, `<html>` has an empty click listener.

- `<a11y-focusable aria-disabled="true">` blocks pointer clicks too, as its docs say. Only Enter and Space were blocked: a mouse click still reached the page's `click` listeners. Its "no accessible name" warning also counts `aria-labelledby` and `title`, and waits for the page to finish parsing.

- `<a11y-tabs>` also selects the panel for a link written with this page's own path (`/page#id`) and for a link inside a shadow root. Only `href="#id"` links in the page did: the browser then jumped to a hidden target.

- `<a11y-radio-group>`'s `setValue()` with a value no option has, such as `''`, clears the selection. It left the old option checked.

- `<a11y-file-input>` announces a file it skips because it's already listed (new `fileAlreadyAdded` string). Picking it again seemed to do nothing.

- `<a11y-reorder>`: a scroll during a mouse drag (of the page, or of a scrolling container) keeps the item under the pointer and drops it where the pointer is. It used to drift by the scrolled distance and land at the wrong place.

- `<a11y-skeleton>`'s `lines` is a whole number up to 50. A huge value overflowed the call stack, and `Infinity` threw.

- `<a11y-picture>` reads an empty `width` or `height` as unset. It was `0`.

## 1.2.1

### Fixes

- `<a11y-reorder>` properly fires `a11y-reorder-end` once every gesture that fired `a11y-reorder-start` is over, after its `a11y-reorder-change` or `a11y-reorder-cancel`, if any. A keyboard pick-up dropped in place, or left with Tab, used to fire nothing at its end.

- `announce()` starts a new region, and a new message window, when its region is in another document.

## 1.2.0

### Features

- New `<a11y-tree>`: the WAI-ARIA Tree View pattern, over your own nested lists (`[data-tree-item]`, `[data-tree-label]`, `[data-tree-group]`, `[data-tree-toggle]`).
  - Computes roles, levels, set size and position; names each item by its label; uses a roving `tabindex`.
  - Keys: arrows, Home/End, `*`, typeahead and Enter.
  - Optional selection: `selection="single"`, or `selection="multiple"` (`aria-multiselectable`).
    - In multiple mode, Space and clicks toggle an item, so touch and screen reader users can select several too.
    - Shift+Space, Shift+click, Shift+arrows and Ctrl+Shift+Home/End select ranges, and Ctrl/Cmd+A selects all, announcing the new count. Each toggle is announced too.
    - `selectedKeys` reads or replaces the selection; `data-tree-selected` sets it initially.
    - The selection is kept by key through re-renders and closed groups.
    - `a11y-tree-change`'s detail and `onChange` also give every selected key.
  - Lazy children: `data-tree-parent`, with `onToggle`/`a11y-tree-toggle` firing on every open or close.
  - Focus and open state survive re-renders, by key.
  - Methods: `expand()`, `collapse()`, `expandAll()`, `collapseAll()`, `reveal()` and `focusItem()`.
  - Respects forced colors and `prefers-reduced-motion`. Has no keyframes.

- New `<a11y-reorder>`: makes your own list reorderable by keyboard, single clicks and dragging, announcing every step. See [`a11y-reorder`](README.md#a11y-reorder).
  - Each `[data-reorder-item="key"]` has a `[data-reorder-handle]` toggle button: a click, Space or Enter picks the item up, arrows/Home/End move it, Space/Enter/click drop it, Escape cancels. A click works with VoiceOver on iOS and NVDA's browse mode too.
  - Optional `[data-reorder-move="up|down|first|last"]` buttons move an item in one click: the way to reorder without dragging that WCAG 2.5.7 asks for.
  - Dragging the handle (mouse, pen, touch) slides the other items aside.
  - It never reorders the DOM: render `detail.order` on `a11y-reorder-move`, `a11y-reorder-cancel` and `a11y-reorder-change`. Focus and the picked-up state survive re-renders that replace or move nodes.
  - New strings to translate: `reorderItem`, `reorderInstructions`, `reorderMoveUp`, `reorderMoveDown`, `reorderMoveFirst`, `reorderMoveLast`, `reorderPickedUp`, `reorderMovedTo`, `reorderDropped`, `reorderCancelled`, `reorderMoved`.

- New `<a11y-live-region>`: a live region you place yourself, for status text that stays on screen.
  - `politeness="polite|assertive"` switches between `role="status"` and `role="alert"`, and `visually-hidden` hides it.

- New `announce(message, { politeness })` has screen readers read a message, through a visually hidden live region at the end of `<body>`. It's exported from `a11y-elements/core`, every element entry and `all.js`.
  - The region is emptied before each message, and a repeat gets an invisible trailing non-breaking space added or removed, so it's read again.
  - Messages within 100 ms are read together.
  - The text is removed after 5 s.
  - Every bundle on the page shares the region.
  - Modal layers never make it `inert`, so it works while a modal, drawer or the blocking loader is open.
  - It's hidden with inline styles, so it needs no stylesheet. See [Announcements](README.md#announcements).

### Changes

- Per-element stylesheets: `a11y-elements/css/<name>.css` (`dist/css/<name>.css`), one for each element with styles. The shared `:root` tokens are in `css/tokens.css`(optional, since every element reads them with a fallback). `a11y.css` keeps every element and its output is unchanged. See [Per-element stylesheets](README.md#per-element-stylesheets).

- Keyframes for hosts that can't declare global names. Each animation reads its name from a variable: `--a11y-spinner-animation-name`, `--a11y-skeleton-animation-name`, `--a11y-progress-animation-name`, `--a11y-modal-animation-name`, `--a11y-drawer-animation-name`, `--a11y-snackbar-animation-name(-down)` and `--a11y-notification-banner-animation-name(-up)`. Each one defaults to the current keyframes. The animated elements also come in a `css/<name>.no-keyframes.css` variant, so you can declare your own keyframes and point the variable at them. Overlay files have no `:root`, `html` or `body` rules, so they won't work in shadow roots.

### Fixes

- While a modal, drawer or emergency dialog is open, its dialog owns (`aria-owns`) the live regions at the end of `<body>`: `announce()`'s regions, and the toast and banner regions. Some screen readers (VoiceOver, reportedly) ignore everything outside an `aria-modal` dialog, live regions included.
  - Ownership moves to the top dialog when modals are nested, and is removed on close. Ids you set in `aria-owns` stay.
  - Only the accessibility tree changes, not the Tab order.
  - The README's new [Reliability](README.md#reliability) section adds guidance, and `e2e/screen-readers.html` in the repository is a page for checking with real screen readers.

- `<a11y-modal>`, `<a11y-drawer>` and `<a11y-emergency-dialog>` move focus to their first control (or `initial-focus`) once shown, after the open transition. Until then focus is on the dialog itself. A focus the user moves meanwhile is kept. `FocusTrapHelper` has a matching `deferInitialFocus` option and a `focusInitial()` method.

- `<a11y-blocking-loader>` announces its message through `announce()`.

- `<a11y-anchor>` announces same-page jumps through `announce()`.

- `<a11y-file-input>`'s status now reads a repeated message again. A form reset also drops a pending announcement.

## 1.1.0

### Changes

- Trusted Types support, opt-in. On a page whose CSP has `require-trusted-types-for 'script'`, every render of `raw()` markup used to throw: the library' sanitizer wrote strings to `innerHTML` and created no policy. Listing `a11y-elements` in the CSP's `trusted-types` now makes it work. The `a11y-elements` policy is created the first time `raw()` markup is parsed, and only where `trustedTypes` exists. It passes markup through as is, because that markup is parsed into an inert `<template>` document and sanitized before anything is attached. It's private to the library, and the library never creates a `default` policy. Without Trusted Types nothing changes. See [Trusted Types (CSP)](README.md#trusted-types-csp).

- `trustedRaw()` also accepts a `TrustedHTML`. Its markup is never sanitized, so it doesn't go through the library's policy: under a Trusted Types CSP, pass it a value made by your own policy (`trustedRaw(myPolicy.createHTML(markup))`). A plain string still works where Trusted Types aren't enforced.

- If the policy can't be created (`a11y-elements` isn't listed, or a second copy of the library renders without `'allow-duplicates'`), the library doesn't try again. When Trusted Types are enforced it also logs one warning naming the fix. A `trusted-types` list without `require-trusted-types-for` gets no warning, since plain strings still work there.

## 1.0.3

### Changes

- `<a11y-snackbar>` toasts can show in 6 positions: `top`, `bottom`, `top-left`, `top-right`, `bottom-left` and `bottom-right`. Pass `position` to `notify()`, or set the default in CSS with `--a11y-snackbar-position` (read when each toast is shown). Each position has its own container, `.a11y-snackbar-region__stack[data-position]`; the `top` and `bottom` ones keep their `.a11y-snackbar-region__top` / `__bottom` classes. Containers are now created on first use, not when the region connects. Toasts at the top slide in from above.

- `<a11y-notification-banner>` takes its default position from CSS too: `--a11y-notification-banner-position`, `top` or `bottom` (read when each banner is shown). A `position` passed to `show()` still wins. Banners at the bottom now slide in from below.

- New `onClose` option for `notify()`: called once the toast is gone, whether by its × button, its action button (after `onAction`), its timeout or `dismissAll()`. It isn't called for a queued toast that never showed. `dismissAll()`, and removing the region from the page, now call it for each toast on screen.

### Fixes

- On a touch screen, a `<a11y-tooltip>` showed after a tap on its anchor and stayed until the next tap elsewhere: the tap counts as a hover and focuses the button. Hover now only counts for a mouse, focus only when the keyboard was used last (so focus handed back by a modal closed with Escape still shows it, in every browser; before any input, `:focus-visible` decides), and pressing the anchor hides the tooltip (with a mouse, until the pointer leaves). A touch or pen long press (500 ms) shows it instead, until the next tap elsewhere or on the anchor.

- In WebKit on a touch screen (iOS Safari, Linux WebKit), a tap on empty page space didn't close an open tooltip, popover, dropdown or menu. WebKit fires no `click` for such a tap unless the element tapped or one of its parents has a click listener, and the outside-click listener is on `document`. While one is open, `<html>` now has an empty click listener.

## 1.0.2

### Fixes

- A tooltip, popover, dropdown or context menu opened from inside another overlay (a modal, drawer, emergency dialog, popover or snackbar) was rendered behind it, since its z-index is lower. It now stacks just above that overlay: the parent's z-index plus a new `--a11y-z-nested-<name>` offset (dropdown 1, popover 2, tooltip 3, context-menu 4). Outside other overlays nothing changes.

- Snackbar and notification-banner, which stay usable while a modal is open, were hidden behind its backdrop. While a modal, drawer or emergency dialog is open they now stack above the topmost one (`--a11y-z-nested-snackbar: 5`, `--a11y-z-nested-notification-banner: 6`). Under a blocking loader they stay below it.

## 1.0.1

### Fixes

- Importing `a11y-elements` threw (`Cannot read properties of undefined (reading 'get')`) in DOMs that don't place accessors where the spec does, such as linkedom for SSR prerendering. The `raw()` sanitizer now looks up every DOM accessor through the node's prototype chain when it runs, never at import, and needs no DOM to be imported.

- In those DOMs `raw()` content rendered as nothing (linkedom's `Node.prototype.childNodes` is an empty stub), and `String(raw(…))` kept the markup unsanitized (linkedom serializes a `<template>`'s own children, not its `content`). Both are sanitized now, nested templates included.

## 1.0.0

### Changes

- Every `<a11y-snackbar>` toast has a round × close button overhanging its top-right corner, to dismiss it before its timer ends. It doesn't run `onAction`. It's named by the region's `dismiss-label`, else `setStrings({ dismiss })`; sized and styled with `--a11y-snackbar-close-size`, `--a11y-snackbar-close-border-width` and `--a11y-snackbar-close-font-size`. The message and action button now carry `.a11y-snackbar__message` / `.a11y-snackbar__action` classes (the old `.a11y-snackbar button` rule is now `.a11y-snackbar__action`).

- Removing an `<a11y-snackbar>` from the document cancels its toasts' auto-dismiss timers and drops its toasts, queued ones included; they used to keep firing on the detached element. Re-adding it starts empty. Moving it (a disconnect and reconnect in the same task) keeps them.

- New `SnackbarElement.dismissAll()`: removes every showing toast and drops queued ones, without running `onAction`.

- `<a11y-snackbar>` and `<a11y-notification-banner>` only show items while they're in the document: one enqueued while detached waits until the region is added back. Calling `notify()`/`show()` before the region was first connected used to throw.

- The `confirmDialog()` docs now say how to clear it on a SPA navigation (`removeOverlaysWithin()` doesn't track it).

- `raw()` drops an `id` or `name` whose value would shadow a built-in of `document` or of a `<form>` (`name="createElement"`, `name="action"`, `name="submit"`, `id="body"`, …), or that a named form or image already on the page uses, as DOMPurify's `SANITIZE_DOM` does. `trustedRaw()` and your own markup keep their names.

- New `prop()`, `call()` and `doc` in `a11y-elements/core`: read a property or call a method without a named `<form>` control or page element shadowing it, for code of your own that runs over content like `raw()` markup.

### Fixes

- `raw()`'s sanitizer could be bypassed through DOM clobbering: a descendant named `children`, `attributes`, `localName`, … shadowed that property on a `<form>`, and the sanitizer skipped the subtree or the attributes behind it, so an `onerror`/`onclick` handler survived and ran once inserted. Every read now goes through the DOM prototypes.

- More DOM clobbering, outside the sanitizer: once inserted, `raw()` content such as `<img name="createElement">`, `<form name="body">` or `<img name="activeElement">` shadowed `document`'s built-ins, so every later render, `notify()` and id threw, overlays portaled into the wrong element and focus returned to the wrong place. Every `document` read now goes through its prototype. A click inside a `<form>` holding `<input name="parentNode">` while two overlays were open froze the tab in an endless loop. A focus trap over a `<form>` whose control was named `matches`, `closest`, `getAttribute`, … threw on open instead of trapping focus.

- Modal layers stack: a modal, dropdown, popover or loader already in the page when a modal opened was made `inert` with the rest of the page, and stayed unusable when opened from inside that modal. Closing a lower layer first (modal A while B, or a blocking loader, is open on top) no longer un-inerts the page or pulls focus out of the top one, and the top one later returns focus where the lower one would have. `inert` you set yourself is never removed.

- An empty or blank numeric attribute (`max-files=""`, `max-stack=""`, `offset=""`) reads as its default instead of `0`; `max-files` below 1 counts as 1.

- `<a11y-notification-banner>`: an `onAction` or `onClose` that calls `dismissAll()` no longer fires `onClose` twice or lets one banner too many show afterwards.

- `confirmDialog()` resolves `false` when Confirm is clicked during the close fade after Cancel/Escape.

- Popover / dropdown / context menu / tooltip: a click inside an overlay opened from one (a dropdown in a popover, a modal opened from it) no longer closes it as an outside click; Escape closes the most recently opened one first; an interactive popover closed by an outside click leaves focus where that click put it.

- Closing an overlay before its first animation frame no longer animates it back in before it disappears.

- A close transition waits for its longest property (`transitionend` of a shorter one used to end it early).

- Menus (dropdown, context menu) treat natively `disabled` items as disabled, start the Tab stop on the first enabled item, and arrow keys from a pointer-focused disabled item go to its neighbours.

- A modal opened from a menu item returns focus to the menu's trigger, not to the hidden item.

- `removeOverlaysWithin()` also removes overlays authored inside the overlays it removes (a tooltip inside a modal).

- `<a11y-dropdown>`: a press dragged off the trigger no longer swallows the next keyboard toggle.

- `<a11y-anchor>` keeps an `aria-label` you change after it connected (it used to put the original back).

- `<a11y-tabs>`: moving or re-inserting the element no longer re-applies the page's hash over the user's choice; a tab button reused for another tab selects its current `data-tab`.

- `<a11y-radio-group>` / `<a11y-checkbox-group>` take in options appended to the element after it connected. A disabled checkbox group's "Select all" still shows whether every option is checked.

- `<a11y-checkbox>`: an unrelated update no longer puts `indeterminate` back after a click cleared it, or clears one you set through the property.

- `<a11y-progress>`: a `value` that isn't a number means indeterminate (not 0); `max` that isn't positive means 100.

- `<a11y-picture>` drops `role`, its class and `aria-hidden` once its image is gone.

- `<a11y-focusable>`: Enter/Space in a nested control are left to it, nothing fires while `aria-disabled="true"`, and your own `tabindex` is kept.

- `<a11y-snackbar>`: `duration: Infinity` (or more than ~24.8 days) keeps the toast until dismissed; it used to vanish at once.

## 0.7.0

### Breaking changes

- `A11yFormElement` is removed from `a11y-elements/core`. No element extended it. Elements that hold a value now share the `ValueElement<V>` interface instead (see below).

- `<a11y-modal non-dismissible>` no longer closes on Escape: only the close button and the backdrop click were turned off.

- Escape that something already handled (`preventDefault()`) no longer closes a dialog, a `trap-focus` popover or an expanded `<a11y-floating>`. A widget inside one (e.g. a combobox closing its list) can now keep it open.

- While a modal, drawer or emergency dialog is open, the rest of `<body>` is `inert`, like behind `<a11y-blocking-loader>`. Toast and banner regions stay reachable. Content you add to `<body>` while it's open isn't made inert.

### Changes

- New `ValueElement<V>` type in `a11y-elements/core`: `getValue()`, `setValue(value)` (silent) and `onChange(value)`, implemented by checkbox, switch, select, radio-group, checkbox-group, input, textarea and file-input.

- `non-dismissible`, `dialog-label` and `fullscreen` take effect while a modal is open, and so does a drawer's `edge`. They used to wait for the next open.

- `<a11y-popover>` is named: by its new `label` attribute, else its first heading, else its anchor. Its `region`/`dialog` role used to have no name.

- `<a11y-floating>`'s `onClose` gets a reason: `'collapse'` or `'dismiss'`. New `FloatingCloseReason` type.

- `<a11y-anchor>` adds the fragment to the URL and history on a same-page jump. A link to a missing target is left to the browser, instead of announcing a jump that didn't happen.

- Focus traps reach controls inside open shadow roots: Tab no longer skips a third-party web component's inputs in a modal. `FocusTrapHelper`'s `escapeDeactivates` also takes a function, asked on each press.

- Generated ids (progress label, dialog title, tooltip, dropdown, floating panel) come from `nextId()`, so they're unique across bundles and never reuse an id already on the page.

### Fixes

- `<a11y-checkbox-group select-all>` froze the page once every option was disabled: writing the select-all's `disabled` retriggered its own MutationObserver forever.

- Escape on a tooltip's anchor inside a modal closed the modal too. It now closes only the tooltip (WCAG 1.4.13).

- Clicking an open `<a11y-dropdown>`'s trigger reopened it where pressing a button focuses it (Chrome, Firefox on Windows). It now closes it.

- `<a11y-anchor>` threw a `URIError` on a malformed fragment (`#%E0%A4%A`) and left the link dead.

## 0.6.0

### Breaking changes

- Elements render node by node (`createElement`, `setAttribute`, text nodes) instead of from HTML strings. `html`, `attr()`, `flag()`, `renderInto()` and `toFragment()` are removed from `a11y-elements/core`. Build nodes with the new `h(tag, attrs, ...children)` instead: `` html`<button class="x">${label}</button>` `` becomes `h('button', { class: 'x' }, label)`.

- `A11yElement.render()` returns `Node | Node[] | null` instead of a string or `html` result. Return the same nodes as on the last render and they stay in place: no removal, so focus and the screen reader's position survive. A string returned from plain JavaScript is now inserted as text, not parsed.

### Changes

- Snackbar, notification-banner and `confirmDialog()` messages also take a DOM node, inserted as is. Strings are still text, and `raw()`/`trustedRaw()` are still markup (sanitized/as is).

- `<a11y-progress>` keeps its `<progress>` and label across updates and patches their attributes, so a `value` change no longer replaces the bar under a screen reader. `<a11y-avatar>` keeps its `<img>` too: changing `alt` no longer reloads the image.

- Without `raw()`, nothing is parsed as HTML any more, so the elements run under a Trusted Types CSP (`require-trusted-types-for 'script'`). `raw()` and `trustedRaw()` still parse markup.

- New `h()`, `setAttrs()` and `appendContent()` in `a11y-elements/core`, and the `Content` type (`string | number | Node | Raw`).

- `.a11y-modal-buttons` default button styles are now in the `a11y-elements` cascade layer, so layered app styles (e.g. a Tailwind `hover:` utility) override their hover once the app declares `@layer a11y-elements` first. `confirmDialog({ danger: true })`'s confirm button now hovers in `--a11y-color-danger`, not gray.

- Scroll lock reserves the scrollbar gutter only when hiding overflow actually widens the page. It no longer adds an empty strip on pages with no scrollbar at fractional zoom or OS scaling, or when the app reserves its own gutter.

- Smaller bundles: about 1 KB less gzipped JavaScript for every entry (a page with only `<a11y-spinner>` loads 4.5 KB instead of 5.5 KB).

## 0.5.0

### Changes

- New `<a11y-tabs>` element (`a11y-elements/components/tabs`): your own `[data-tab]` buttons and `[data-panel]`s as WAI-ARIA tabs, with arrow-key/Home/End navigation, a `vertical` orientation, and same-page links or the URL hash selecting the panel their target is in. Styled by `tabs.css` (`--a11y-tabs-*` variables).

- The default status colors pass WCAG AA with their text: success `#2e7d32`, info `#1565c0`, error `#c62828`. Warning is now amber (`#f9a825`) instead of the error red. The old defaults (2.78:1 to 3.68:1 with white) failed it. Each type has its own text color, `--a11y-color-text-on-success|info|error|warning`. The first three default to `--a11y-color-text` (white); warning defaults to `#111827`, since white on amber is 1.97:1. Snackbar and notification-banner buttons now use the item's text color. A test checks every default pair.

- `<a11y-modal>` (and `<a11y-emergency-dialog>`) is sized to its content, up to `32rem` wide, instead of filling the backdrop's padded area. New variables `--a11y-modal-width` (`min(32rem, 100%)`), `--a11y-modal-height` (`auto`), `--a11y-modal-max-width` and `--a11y-modal-max-height` (`100%`) size it. Set the width and height to `100%` for the old look. `fullscreen` is unchanged.

- `.a11y-modal-buttons` styles only plain `<button>`s, at zero specificity (`:where()`). It used to override the padding, font size and hover colors of buttons with your own classes, e.g. turn a red "Delete" grey on hover.

- `<a11y-notification-banner>` takes `type: 'warning'` (`.a11y-notification-banner--warning`), like the snackbar: amber with dark text, announced politely (`role="status"`).

- `<a11y-select>` inherits the page font, like `<a11y-input>` and `<a11y-textarea>`, instead of defaulting to Arial (`--a11y-select-control-font-family`).

- `a11y-overlay-open` and `a11y-overlay-close` are dispatched on the overlay element and bubble to `document`. Listeners on `document` still get them, but `event.target` is now the overlay (`document` when it was removed while open). `detail` adds `element`.

- New close reasons. `a11y-overlay-close`'s `detail.reason` and the `onClose(reason)` argument of `<a11y-modal>`, `<a11y-drawer>`, `<a11y-emergency-dialog>` and `<a11y-popover>` say why it closed: `escape`, `backdrop`, `close-button`, `outside-click`, `focus-out`, `item`, `dismiss-all`, `removed` or `api`. `close(reason)` takes one too. Exported as the `OverlayCloseReason` type.

- New `initial-focus` attribute on `<a11y-modal>`, `<a11y-drawer>` and `<a11y-emergency-dialog>`: an id or selector of the element to focus on open. A descendant with `autofocus` is honoured too. The default is unchanged: the first focusable element, which is the × button when dismissible. `FocusTrapHelper` takes the matching `initialFocus` option.

- New `confirmDialog({ title, message, confirmLabel, cancelLabel, danger })`, exported by `a11y-elements/overlays/modal` and `all`. It resolves `true` for the confirm button and `false` for any other close, starts focus on Cancel, and removes its modal afterwards. New strings `confirm` (`OK`) and `cancel` (`Cancel`) for `setStrings()`.

- Global semantic variables: every component color, and the form controls' radius and font, falls back to one of `--a11y-color-surface`, `-surface-muted`, `-surface-disabled`, `-text-default`, `-text-muted`, `-text-disabled`, `-border`, `-border-strong`, `-primary`, `-focus`, `-danger`, `--a11y-radius` and `--a11y-font-family` before its shipped default. They aren't set by default, so nothing changes until you set them. About a dozen variables theme every element.

- New opt-in dark theme, `a11y-elements/a11y-dark.css` (`dist/a11y-dark.css`). It sets those semantic variables and `color-scheme: dark` under `prefers-color-scheme: dark`, or with `data-theme="dark"` on `<html>`. `data-theme="light"` opts out.

### Fixes

- Opening a dialog no longer narrows a page that had no scrollbar. The scroll lock reserved a scrollbar gutter (`scrollbar-gutter: stable`) on every page. It's now in a separate `html.a11y-no-scroll--gutter` class, added only when the page had a classic scrollbar.

- Focus traps (`<a11y-modal>`, `<a11y-drawer>`, `<a11y-emergency-dialog>`, a `trap-focus` `<a11y-floating>` panel) treat each radio group as a single Tab stop, like native Tab: the checked radio, or the first one when none is checked. Radios sharing a `name` in the same form are one group; unnamed radios stay separate stops. Tab used to stop on every radio of a group (e.g. every option of an `<a11y-radio-group>` in a drawer).

## 0.4.0

### Breaking changes

- The zero-build bundles in `dist/browser/` are no longer self-contained. Their common code (core) now lives in shared `chunk-*.js` files next to them, so a page loading several elements fetches it once (all browser JS drops from about 680 KB to about 180 KB). Each `define.js` keeps its URL and exports, but a `define.js` copied on its own no longer loads: serve the `dist/browser/` folder as is.

- `html` only trusts values made by `html`, `raw()`, `trustedRaw()`, `attr()` and `flag()`. A plain object with an `__html` key (e.g. parsed JSON passed as a snackbar or banner `message`) used to be inserted unescaped; it is now escaped like any other value. Wrap markup in `raw()` instead of a hand-made `{ __html }` object.

- `raw()` is sanitized. `<script>`, `<style>`, `<link>`, `<base>` and `<meta>`, event handler attributes (`onclick`, …), `srcdoc`, `javascript:` URLs (also written `java&#9;script:`), `data:` URLs in frames and SVG `<animate>`/`<set>` targeting a URL attribute are removed. Markup is parsed once and inserted as nodes, so the cleaned result is never parsed again (mutation XSS). Use the new `trustedRaw()` for the old, unsanitized behavior, and only for markup you wrote yourself.

- A value in tag position (`` html`<input ${x}>` ``) keeps only its safe attributes. Escaping left `onfocus=alert(1) autofocus` intact, so it added attributes. Use `attr()`/`flag()` there as before.

- `raw()` in an attribute value (`title="${raw(x)}"`) is escaped, so it can't close the quote.

### Changes

- New all-in-one entry: `import 'a11y-elements/all'`, or `dist/browser/all.js` without a build step, registers every element and re-exports every element class and helper.

- New `defineElement(tag, ctor)` in `a11y-elements/core`: registers a custom element unless the tag is already taken. Every built-in `define` entry uses it.

- The `<a11y-snackbar>` and `<a11y-notification-banner>` entries also export `dismissAllOverlays()`, like the other overlays.

- New `<a11y-floating>` overlay, pinned to a corner or edge of the viewport and visible by default. With `controls="<id>"` its button opens and closes another overlay (a drawer, modal, popover…) and keeps `aria-controls`, `aria-expanded` and `aria-haspopup` on the button. With `expandable` it's a launcher that expands its own non-modal panel. It also takes `dismissible`, `hide-on-scroll` (it stays focusable and comes back when focused) and `announce`. Several in one corner stack, offsets include the safe-area inset, and `dismissAllOverlays()` only collapses its panel.

- New `<a11y-card-link>` for cards that go to another page: one real `<a href>` inside stays the only tab stop and gives the card its name, and clicks on the rest of the card are forwarded to it. Cmd/Ctrl/Shift-click and middle-click open it in a new tab; clicks on other controls and text selection are left alone. Add `describe` to read a `data-card-description` element after the title. Use it instead of `<a11y-focusable>` for navigation cards, which announced them as buttons.

- `html` quotes unquoted attribute values: `` html`<div title=${x}>` `` renders `title="…"`, and inside a value already started (`class=a${x}`) whitespace, quotes and `=<>` are encoded, so a value can't add attributes.

- `<a11y-focusable>` and `<a11y-visually-hidden>` leave your content in place when they update, instead of setting it back through `innerHTML`. That second parse could turn sanitized markup live again (mutation XSS), and it dropped listeners and state on your children. `A11yElement.render()` can return `null` for the same behavior in subclasses.

- `A11yElement` and the snackbar, banner and blocking loader render through the new `renderInto(el, markup)` (`el.replaceChildren(toFragment(markup))`) instead of `innerHTML = String(markup)`. A `render()` returning a plain string still renders it as trusted markup. `String()`/`__html` of an `html` result still work, with `raw()` parts sanitized as strings; prefer `renderInto()`, which doesn't parse them twice.

- `notify()`, `showNotificationBanner()` and the elements' `notify()`/`show()` accept an `html`/`raw()` value as `message` in their types (they already rendered it).

- `html` caches where each `${}` lands per call site, and escapes in a single pass, so re-renders do less work.

- `formatString()` placeholders and `setStrings()` keys only match own keys: `{constructor}` stays as is, and `setStrings({ constructor: … })` is ignored.

## 0.3.0

### Changes

- New `<a11y-checkbox-group>`: a `<fieldset>` and `<legend>` around your checkboxes, the multi-select counterpart of `<a11y-radio-group>`.

Add `select-all` for a "Select all" checkbox that's checked, partly checked or unchecked to match the options, and checks or unchecks every enabled one. Its text can be translated with `select-all-label` or `setStrings({ selectAll })`.

- New `<a11y-file-input>`: a file picker around a real `<input type="file">`, with the same `<a11y-label>`, `<a11y-hint>` and `<a11y-error>` parts as `<a11y-input>`.

Files can be browsed for or dropped onto it, and are listed with a "Remove" button each. With `multiple`, picking again adds to the selection. `accept` (also on drop), `max-size` and `max-files` keep files out, and the ones left out are listed and announced. The selection is written back to the input, which submits it with the form. Optional image previews with `previews`.

Its strings can be translated with `setStrings()` (`browseFiles`, `dropFiles`, `remove`, `removeFile`, `fileAdded`, …).

- `<a11y-picture>` can build its `<picture>` for you: give it a `src` (the fallback) and `sources` (`"s.avif image/avif, s.webp image/webp"`) and the browser uses the first format it supports. `alt`, `caption`, `width`, `height`, `loading` and `sizes` are attributes too. From JavaScript, set `image = { sources, fallback, alt }` at once, or `sources` as `{ src, type, media, sizes }` objects for srcset descriptors and art direction. Pictures you write yourself work as before.

- `A11yFieldElement` takes a value type (`A11yFieldElement<V = string>`), with `readValue()` / `writeValue()` for subclasses whose value isn't the control's string.

## 0.2.0

### Breaking changes

- The `accessibility-components` folder is renamed to `components`. 

Update imports from `a11y-elements/accessibility-components/<name>` (and `/element`) to `a11y-elements/components/<name>`, and zero-build scripts from `dist/browser/accessibility-components/<name>/define.js` to `dist/browser/components/<name>/define.js`.

### Changes

- New `<a11y-input>`, `<a11y-textarea>` and `<a11y-label>`.

A field wraps a real `<input>` or `<textarea>` with optional `<a11y-label>`, `<a11y-hint>`, `<a11y-error>` and `<a11y-counter>` parts, and links them: the label with `for`, hints and the error with `aria-describedby`, and `aria-invalid` while an error is shown.

Errors show once a field is left after an edit, or when a submit attempt finds it invalid, then update as the user types. With an `<a11y-error>`, the message replaces the browser's bubble and the first invalid field is focused.

Native constraints do the validating. Custom `validators` and per-constraint messages (`value-missing-message`, `too-short-message`, …) come on top. The native control still submits the value; the host is form-associated and mirrors its validity, with `:state(user-invalid)`, `:state(touched)` and `:state(dirty)` for styling.

`<a11y-counter>` shows the length against `maxlength` and announces the characters left near the limit. Its strings can be translated with `setStrings()` (`characterCount`, `charactersRemaining`, `characterRemaining`).

- New `bindField()`, exported from `a11y-elements/core`: the same wiring and validation on your own markup, e.g. from a framework component.

- New `removeOverlaysWithin(host)`, exported from `a11y-elements/core` and from every overlay's `define.js`. 

Overlays move themselves to `<body>`, so they outlived the subtree they were authored in when a framework removed it. Call it on unmount to remove the overlays authored inside `host`.

- Built-in strings can now be translated: 

The new-tab suffix and jump announcement of `<a11y-anchor>`, the close button of dialogs, the dismiss button of `<a11y-notification-banner>`, and the `Loading` / `Progress` / `Avatar` fallback names. 

`setStrings()` (and `resetStrings()`), exported from `a11y-elements/core` and from every zero-build `define.js`, replaces them page-wide, and elements already on the page update right away. 

The new `new-tab-label` and `navigated-label` (`<a11y-anchor>`), `close-label` (`<a11y-modal>`, `<a11y-drawer>`, `<a11y-emergency-dialog>`) and `dismiss-label` (`<a11y-notification-banner>`) attributes override them for one element.

- `<a11y-snackbar>` and `<a11y-notification-banner>` now stack up to 3 items at once by default (was 1).

Further items are queued and shown as earlier ones are dismissed. 

The limit is set with the new `max-stack` attribute or `maxStack` property, or with the `maxStack` option, which snackbar's `notify()`  and banner's `show()` take. 

### Fixes

- Overlays opened by clicking their trigger now return focus to it when they close in Safari (and Firefox on macOS). 

Those browsers don't focus a clicked button, so focus used to fall back to `<body>`. 

This affects `<a11y-modal>`, `<a11y-drawer>`, `<a11y-emergency-dialog>`, `<a11y-popover>` when it traps focus, `<a11y-dropdown>`, `<a11y-context-menu>` and `<a11y-blocking-loader>`.

- Focus traps no longer stop on a button, link or other control with a negative `tabindex`, and now include `<summary>`, `contenteditable` elements, `iframe` and media elements with controls.

- Properties set on an element before its bundle defines it are no longer lost. `open` and other accessors used to be shadowed, and `onClose` / `onChange` callbacks were reset to `undefined` on upgrade.

- `<a11y-avatar>` no longer shows the initials next to the image when both `src` and `initials` are set. The image renders alone, and the initials appear only if it fails to load.

- `<a11y-anchor>` now announces a same-page jump by the target's name (its `aria-label`, `aria-labelledby`, its own or first heading's text, then its `id`) instead of reading out the target's entire content.

- `<a11y-anchor>` no longer removes a `tabindex` the target already had. The temporary `tabindex="-1"` is replaced by the original value on blur.

- `<a11y-anchor>` scrolls instantly instead of smoothly when the user prefers reduced motion.

- Inline CSS custom properties set on an element (e.g. `<a11y-spinner style="--a11y-spinner-color: …">`) are no longer removed when the matching attribute is absent.

An attribute such as `color`/`size` now overrides the inline value only while it is set, and removing it restores the inline value. 

This affects `<a11y-spinner>` (`size`, `color`, `duration`, `thickness`), `<a11y-avatar>` (`size`) and `<a11y-skeleton>` (`width`, `height`).

- Focus-trapped overlays (`<a11y-modal>`, `<a11y-drawer>`, `<a11y-emergency-dialog>`) now close on Escape after a click on non-focusable content inside them. 

That click moved focus to `<body>`, out of reach of the trap's key handling, which also let Tab move focus out of the trap.
