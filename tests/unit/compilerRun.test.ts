import { describe, expect, it } from 'vitest';
import { CompilerRun } from '../../src/compiler/CompilerRun';
import { Encounter } from '../../src/compiler/Encounter';
import { validateLevel } from '../../src/utils/validateLevel';

describe('compiler level data and retry', () => {
  it('banks only checkpoint pickups and restores the entry on manual restart', () => {
    const entry = { coins: 2, levelCoins: 0, score: 20 };
    const run = new CompilerRun(entry);
    run.collect(3);
    const checkpoint = { coins: 3, levelCoins: 1, score: 30 };
    expect(run.reachCheckpoint(48, 80, checkpoint)).toBe(true);
    run.collect(4);
    expect(run.reachCheckpoint(48, 80, { coins: 4, levelCoins: 2, score: 40 })).toBe(false);
    expect(run.respawn()).toEqual(checkpoint);
    expect(run.hasCollected(3)).toBe(true);
    expect(run.hasCollected(4)).toBe(false);
    run.restart();
    expect(run.spawn).toBeUndefined();
    expect(run.respawn()).toEqual(entry);
    expect(run.hasCollected(3)).toBe(false);
  });

  it('rejects duplicate patch IDs, invalid archetypes and tile extents', () => {
    const result = validateLevel({
      id: 'test',
      name: 'Test',
      world: 1,
      map: ['.....', '#####'],
      legend: { '#': 'solid' },
      playerStart: { x: 0, y: 0 },
      objects: [
        { type: 'goal', x: 4, y: 0 },
        { type: 'patch.block', id: 'x', base: 'floor', x: 2, y: 0, w: 3, h: 1 },
        { type: 'patch.block', id: 'x', base: 'bad', x: 4, y: 0, w: 2, h: 1 },
      ],
    });
    expect(result.errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('unique id'),
        expect.stringContaining('invalid base'),
        expect.stringContaining('outside tile bounds'),
      ]),
    );
  });
});

describe('Firewall encounter', () => {
  it('advances one node at a time and resolves the exit exactly once', () => {
    const encounter = new Encounter(3);
    expect(encounter.touch(2)).toBe(false);
    expect(encounter.touch(1)).toBe(true);
    expect(encounter.touch(1)).toBe(false);
    expect(encounter.touch(2)).toBe(true);
    expect(encounter.complete).toBe(false);
    expect(encounter.touch(3)).toBe(true);
    expect(encounter.complete).toBe(true);
    expect(encounter.touch(3)).toBe(false);
  });
});
