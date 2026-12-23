/**
 * Visually hidden but still read by screen readers, set through the CSSOM:
 * it needs no stylesheet, and a strict `style-src` CSP allows it.
 */
const VISUALLY_HIDDEN: Readonly<Record<string, string>> = {
  position: 'absolute',
  width: '1px',
  height: '1px',
  margin: '-1px',
  padding: '0',
  border: '0',
  overflow: 'hidden',
  'clip-path': 'inset(50%)',
  'white-space': 'nowrap',
};

/** Hides `el` visually, keeping it in the accessibility tree. */
export function hideVisually(el: HTMLElement): void {
  for (const [name, value] of Object.entries(VISUALLY_HIDDEN)) el.style.setProperty(name, value);
}
