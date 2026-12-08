import { describe, expect, it } from 'vitest';
import { previewPatch } from '../../src/compiler/patchRules';
import { overlaps, patchRect, pickTarget } from '../../src/compiler/targeting';

describe('compiler rules', () => {
  it('keeps hazard, wall, and floor transitions distinct', () => {
    expect(previewPatch('hazard', 'hazard', 'SOLID', false)).toEqual({
      verdict: 'ok',
      next: 'solid',
    });
    expect(previewPatch('hazard', 'solid', 'BOUNCE', false)).toEqual({
      verdict: 'ok',
      next: 'bounce',
    });
    expect(previewPatch('hazard', 'bounce', 'PHASE', false)).toEqual({ verdict: 'invalid' });
    expect(previewPatch('wall', 'solid', 'PHASE', false)).toEqual({ verdict: 'ok', next: 'phase' });
    expect(previewPatch('wall', 'phase', 'BOUNCE', false)).toEqual({ verdict: 'invalid' });
    expect(previewPatch('floor', 'solid', 'BOUNCE', false)).toEqual({
      verdict: 'ok',
      next: 'bounce',
    });
    expect(previewPatch('floor', 'bounce', 'PHASE', false)).toEqual({
      verdict: 'ok',
      next: 'phase',
    });
  });

  it('blocks materialization inside the player and permits retries after stepping out', () => {
    expect(previewPatch('wall', 'phase', 'SOLID', true)).toEqual({ verdict: 'blocked' });
    expect(previewPatch('wall', 'phase', 'SOLID', false)).toEqual({ verdict: 'ok', next: 'solid' });
    expect(previewPatch('wall', 'solid', 'SOLID', true)).toEqual({ verdict: 'same' });
  });

  it('aligns both a 4×1 bridge and a 1×4 gate to authored tile edges', () => {
    expect(patchRect(16, 16, 32, 4, 1)).toEqual({ x: 64, y: 16, width: 128, height: 32 });
    expect(patchRect(48, 80, 32, 1, 4)).toEqual({ x: 48, y: 128, width: 32, height: 128 });
    expect(
      overlaps(
        { left: 0, top: 0, right: 10, bottom: 10 },
        { left: 10, top: 0, right: 14, bottom: 10 },
      ),
    ).toBe(false);
  });

  it('targets the nearest visible-direction edge deterministically and drops an out-of-range target', () => {
    const target = { id: 'bridge', left: 10, right: 200, top: 0, bottom: 32 };
    const tied = { ...target, id: 'z' };
    expect(pickTarget({ x: 0, y: 16, facing: 1 }, [tied, target])).toEqual(target);
    expect(pickTarget({ x: 0, y: 16, facing: -1 }, [{ ...target, left: 30 }])).toBeUndefined();
    expect(pickTarget({ x: -151, y: 16, facing: 1 }, [target])).toBeUndefined();
  });
});
