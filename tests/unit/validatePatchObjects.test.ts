import { describe, expect, it } from 'vitest';
import { validatePatchObjects } from '../../src/compiler/validatePatchObjects';
import type { SpawnSpec } from '../../src/types';

function run(objects: SpawnSpec[], w = 20, h = 10): string[] {
  const errors: string[] = [];
  validatePatchObjects(objects, w, h, (msg) => errors.push(msg));
  return errors;
}

describe('validatePatchObjects', () => {
  it('accepts valid patch blocks, checkpoints, and contiguous core nodes', () => {
    const errors = run([
      { type: 'patch.block', id: 'b1', base: 'hazard', x: 2, y: 5, w: 4, h: 1, round: 1, travel: 2 },
      { type: 'patch.block', id: 'b2', base: 'wall', x: 10, y: 2, w: 1, h: 4, round: 2 },
      { type: 'core.node', x: 8, y: 4, round: 1 },
      { type: 'core.node', x: 14, y: 4, round: 2 },
      { type: 'checkpoint', x: 1, y: 5 },
    ]);
    expect(errors).toEqual([]);
  });

  it('rejects missing or duplicate patch block ids', () => {
    const errors = run([
      { type: 'patch.block', id: '', base: 'floor', x: 1, y: 1, w: 2, h: 1 },
      { type: 'patch.block', id: 'dup', base: 'floor', x: 4, y: 1, w: 2, h: 1 },
      { type: 'patch.block', id: 'dup', base: 'wall', x: 8, y: 1, w: 1, h: 2 },
    ]);
    expect(errors.length).toBeGreaterThanOrEqual(2);
  });

  it('rejects non-integer dimensions, out-of-bounds blocks, and invalid travel', () => {
    const errors = run([
      { type: 'patch.block', id: 'frac', base: 'floor', x: 1, y: 1, w: 1.5, h: 1 },
      { type: 'patch.block', id: 'oob', base: 'floor', x: 18, y: 1, w: 4, h: 1 },
      { type: 'patch.block', id: 'trav', base: 'hazard', x: 16, y: 5, w: 3, h: 1, travel: 3 },
    ]);
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('positive integer'),
        expect.stringContaining('outside tile bounds'),
        expect.stringContaining('invalid travel'),
      ]),
    );
  });

  it('rejects non-contiguous core rounds and orphan patch block rounds', () => {
    const errors = run([
      { type: 'core.node', x: 5, y: 4, round: 1 },
      { type: 'core.node', x: 9, y: 4, round: 3 },
      { type: 'patch.block', id: 'orphan', base: 'floor', x: 2, y: 5, w: 2, h: 1, round: 2 },
    ]);
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('contiguous'),
        expect.stringContaining('no core.node'),
      ]),
    );
  });

  it('rejects out-of-bounds checkpoints', () => {
    const errors = run([{ type: 'checkpoint', x: 25, y: 4 }]);
    expect(errors).toEqual([expect.stringContaining('in-bounds')]);
  });
});
