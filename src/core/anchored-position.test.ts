import { describe, expect, it } from 'vitest';
import { computePosition, scaleOf, type PositionInput } from './anchored-position.js';

// A 100×20 anchor at (400, 300) in an 1000×800 viewport; a 200×100 overlay, 8px away.
const anchor = { top: 300, bottom: 320, left: 400, right: 500 };
const input = (over: Partial<PositionInput> = {}): PositionInput => ({
  anchor,
  size: { width: 200, height: 100 },
  viewport: { width: 1000, height: 800 },
  placement: 'bottom',
  offset: 8,
  rtl: false,
  ...over,
});

describe('computePosition', () => {
  it.each([
    ['bottom', { top: 328, left: 350 }],
    ['top', { top: 192, left: 350 }],
    ['right', { top: 260, left: 508 }],
    ['left', { top: 260, left: 192 }],
    ['bottom-start', { top: 328, left: 400 }],
    ['bottom-end', { top: 328, left: 300 }],
    ['right-start', { top: 300, left: 508 }],
    ['right-end', { top: 220, left: 508 }],
  ] as const)('places %s', (placement, expected) => {
    expect(computePosition(input({ placement }))).toEqual({ placement, ...expected });
  });

  it('flips to the opposite side when only that one fits', () => {
    const low = { top: 750, bottom: 770, left: 400, right: 500 };
    expect(computePosition(input({ anchor: low, placement: 'bottom-start' }))).toMatchObject({ placement: 'top-start', top: 642 });
  });

  it('stays on its side when neither fits', () => {
    expect(computePosition(input({ size: { width: 200, height: 500 } }))).toMatchObject({ placement: 'bottom', top: 328 }); // 300 above, 480 below
  });

  it('clamps to the viewport, offset away from its edges', () => {
    const atLeft = { top: 300, bottom: 320, left: 0, right: 20 };
    expect(computePosition(input({ anchor: atLeft })).left).toBe(8);
    const atRight = { top: 300, bottom: 320, left: 980, right: 1000 };
    expect(computePosition(input({ anchor: atRight })).left).toBe(1000 - 200 - 8);
    expect(computePosition(input({ size: { width: 2000, height: 100 } })).left).toBe(8); // wider than the viewport
  });

  it('mirrors start/end of a top or bottom placement in right-to-left text, not of a side one', () => {
    expect(computePosition(input({ placement: 'bottom-start', rtl: true })).left).toBe(300);
    expect(computePosition(input({ placement: 'bottom-end', rtl: true })).left).toBe(400);
    expect(computePosition(input({ placement: 'bottom', rtl: true })).left).toBe(350);
    expect(computePosition(input({ placement: 'right-start', rtl: true })).top).toBe(300);
  });
});

describe('scaleOf', () => {
  it.each([
    ['none', [1, 1]],
    ['matrix(0.97, 0, 0, 0.97, 0, 0)', [0.97, 0.97]],
    ['matrix3d(2, 0, 0, 0, 0, 3, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)', [2, 3]],
    ['matrix(0, 0, 0, 0, 0, 0)', [1, 1]],
  ] as const)('%s → %j', (transform, expected) => {
    const [x, y] = scaleOf(transform);
    expect(x).toBeCloseTo(expected[0]);
    expect(y).toBeCloseTo(expected[1]);
  });
});
