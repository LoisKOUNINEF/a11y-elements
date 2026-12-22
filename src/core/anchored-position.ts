// Internal: not re-exported from `a11y-elements/core`.
/**
 * Where an anchored overlay goes: pure geometry, given the anchor's box, the
 * overlay's size and the viewport. The element reads those from the DOM.
 */

export type AnchoredSide = 'top' | 'bottom' | 'left' | 'right';
export type AnchoredAlign = 'start' | 'end';
export type AnchoredPlacement = AnchoredSide | `${AnchoredSide}-${AnchoredAlign}`;

interface Box {
  top: number;
  bottom: number;
  left: number;
  right: number;
}

export interface PositionInput {
  /** The anchor's box, in viewport coordinates. */
  anchor: Box;
  /** The overlay's size (see `untransformedSize()`). */
  size: { width: number; height: number };
  viewport: { width: number; height: number };
  placement: AnchoredPlacement;
  /** The gap to the anchor, and the minimum margin to the viewport's edges. */
  offset: number;
  /** Right-to-left text: `-start` is the right edge of a top or bottom placement. */
  rtl: boolean;
}

const OPPOSITE: Record<AnchoredSide, AnchoredSide> = { top: 'bottom', bottom: 'top', left: 'right', right: 'left' };

/**
 * The overlay's top-left corner and the placement it ends up with: on the
 * side asked for, or the opposite side when only that one fits; aligned on
 * the cross axis (centred, or to the anchor's start or end edge); then kept
 * inside the viewport, `offset` away from its edges.
 */
export function computePosition({ anchor, size, viewport, placement, offset, rtl }: PositionInput): { placement: AnchoredPlacement; top: number; left: number } {
  const [side, align] = placement.split('-') as [AnchoredSide, AnchoredAlign | undefined];
  const fits = (s: AnchoredSide): boolean => {
    switch (s) {
      case 'top':
        return anchor.top - offset - size.height >= 0;
      case 'bottom':
        return anchor.bottom + offset + size.height <= viewport.height;
      case 'left':
        return anchor.left - offset - size.width >= 0;
      case 'right':
        return anchor.right + offset + size.width <= viewport.width;
    }
  };
  const resolved = !fits(side) && fits(OPPOSITE[side]) ? OPPOSITE[side] : side;

  let top: number;
  let left: number;
  if (resolved === 'top' || resolved === 'bottom') {
    top = resolved === 'top' ? anchor.top - offset - size.height : anchor.bottom + offset;
    const physical = rtl && align ? (align === 'start' ? 'end' : 'start') : align;
    left = clamp(alignCrossAxis(physical, anchor.left, anchor.right, size.width), offset, viewport.width - size.width - offset);
  } else {
    left = resolved === 'left' ? anchor.left - offset - size.width : anchor.right + offset;
    top = clamp(alignCrossAxis(align, anchor.top, anchor.bottom, size.height), offset, viewport.height - size.height - offset);
  }
  return { placement: align ? `${resolved}-${align}` : resolved, top, left };
}

function alignCrossAxis(align: AnchoredAlign | undefined, start: number, end: number, size: number): number {
  if (align === 'start') return start;
  if (align === 'end') return end - size;
  return start + (end - start) / 2 - size / 2;
}

/** `value` within `[min, max]`; `min` when the range is empty (an overlay wider than the viewport). */
function clamp(value: number, min: number, max: number): number {
  if (max < min) return min;
  return Math.min(Math.max(value, min), max);
}

/**
 * The element's size without its CSS transform. The wrapper opens from
 * `scale(var(--a11y-anchored-overlay-initial-scale, 0.97))`, which shrinks
 * `getBoundingClientRect()` until the animation ends: positioning from that
 * left the overlay a few pixels off once fully shown.
 */
export function untransformedSize(el: Element): { width: number; height: number } {
  const rect = el.getBoundingClientRect();
  const [scaleX, scaleY] = scaleOf(getComputedStyle(el).transform);
  return { width: rect.width / scaleX, height: rect.height / scaleY };
}

/** The x and y scale of a computed `transform` (`none`, `matrix()` or `matrix3d()`); 1 for anything unreadable. */
export function scaleOf(transform: string | undefined): [number, number] {
  const match = /^matrix(3d)?\(([^)]*)\)$/.exec(transform ?? '');
  if (!match) return [1, 1];
  const m = match[2]!.split(',').map(Number);
  const [x, y] = match[1]
    ? [Math.hypot(m[0]!, m[1]!, m[2]!), Math.hypot(m[4]!, m[5]!, m[6]!)]
    : [Math.hypot(m[0]!, m[1]!), Math.hypot(m[2]!, m[3]!)];
  const usable = (n: number): number => (Number.isFinite(n) && n > 0 ? n : 1);
  return [usable(x), usable(y)];
}
