import { describe, expect, it } from 'vitest';
import {
  PATCH_BASES,
  PATCH_TOKENS,
  defaultMode,
  previewPatch,
  type PatchMode,
} from '../../src/compiler/patchRules';

describe('patchRules exhaustive matrix', () => {
  it('assigns expected default modes for every base', () => {
    expect(defaultMode('hazard')).toBe('hazard');
    expect(defaultMode('wall')).toBe('solid');
    expect(defaultMode('floor')).toBe('solid');
  });

  it('allows restoring wall, floor, and bounce hazards back to solid', () => {
    expect(previewPatch('wall', 'phase', 'SOLID', false)).toEqual({ verdict: 'ok', next: 'solid' });
    expect(previewPatch('floor', 'phase', 'SOLID', false)).toEqual({
      verdict: 'ok',
      next: 'solid',
    });
    expect(previewPatch('floor', 'bounce', 'SOLID', false)).toEqual({
      verdict: 'ok',
      next: 'solid',
    });
    expect(previewPatch('hazard', 'bounce', 'SOLID', false)).toEqual({
      verdict: 'ok',
      next: 'solid',
    });
  });

  it('never turns any block back into a hazard', () => {
    const modes: PatchMode[] = ['hazard', 'solid', 'bounce', 'phase'];
    for (const base of PATCH_BASES) {
      for (const mode of modes) {
        for (const token of PATCH_TOKENS) {
          const result = previewPatch(base, mode, token, false);
          if (result.verdict === 'ok') {
            expect(result.next).not.toBe('hazard');
          }
        }
      }
    }
  });

  it('prioritizes invalid and same ahead of blocked when player overlaps', () => {
    expect(previewPatch('hazard', 'hazard', 'PHASE', true)).toEqual({ verdict: 'invalid' });
    expect(previewPatch('wall', 'solid', 'BOUNCE', true)).toEqual({ verdict: 'invalid' });
    expect(previewPatch('floor', 'solid', 'SOLID', true)).toEqual({ verdict: 'same' });
    expect(previewPatch('hazard', 'hazard', 'SOLID', true)).toEqual({ verdict: 'blocked' });
    expect(previewPatch('floor', 'phase', 'SOLID', true)).toEqual({ verdict: 'blocked' });
    expect(previewPatch('floor', 'bounce', 'SOLID', true)).toEqual({ verdict: 'blocked' });
  });

  it('never blocks BOUNCE or PHASE when player overlaps', () => {
    expect(previewPatch('floor', 'solid', 'BOUNCE', true)).toEqual({
      verdict: 'ok',
      next: 'bounce',
    });
    expect(previewPatch('floor', 'solid', 'PHASE', true)).toEqual({
      verdict: 'ok',
      next: 'phase',
    });
    expect(previewPatch('wall', 'solid', 'PHASE', true)).toEqual({ verdict: 'ok', next: 'phase' });
  });
});
