import { describe, expect, it } from 'vitest';
import {
  getAssist,
  patchReachMultiplier,
  resetAssist,
  toggleExtendedReach,
  toggleReducedEffects,
} from '../../src/compiler/assist';
import { CompilerRun } from '../../src/compiler/CompilerRun';
import { buildCommitMessage } from '../../src/compiler/ranking';

describe('Tier 1 polish systems', () => {
  it('commits patch snapshots at checkpoints and tracks uncommitted rollback count', () => {
    const run = new CompilerRun({ coins: 0, levelCoins: 0, score: 0 });
    run.recordPatch();
    expect(
      run.reachCheckpoint(100, 200, { coins: 1, levelCoins: 1, score: 10 }, {
        'intro-cloud': 'solid',
      }),
    ).toBe(true);
    expect(run.committedPatches).toEqual({ 'intro-cloud': 'solid' });
    expect(run.consumeRollbackCount()).toBe(0);

    run.recordPatch();
    run.recordPatch();
    expect(run.consumeRollbackCount()).toBe(2);
    expect(run.consumeRollbackCount()).toBe(0);

    run.restart();
    expect(run.committedPatches).toEqual({});
    expect(run.patches).toBe(0);
    expect(run.elapsedMs).toBe(0);
  });

  it('generates clean git-style commit messages for zero-death and multi-death runs', () => {
    expect(buildCommitMessage('1-5', 'The Firewall', 20_300, 4, 0)).toBe(
      'feat(1-5): compiled The Firewall cleanly (00:20.3, 4 patches)',
    );
    expect(buildCommitMessage('1-4', 'Memory Corruption', 55_000, 1, 1)).toBe(
      'fix(1-4): survived Memory Corruption (1 warning, 1 patch)',
    );
  });

  it('toggles assist accessibility settings and reach multiplier safely', () => {
    resetAssist();
    expect(getAssist()).toMatchObject({ reducedEffects: false, extendedReach: false });
    expect(patchReachMultiplier()).toBe(1);

    expect(toggleReducedEffects()).toBe(true);
    expect(toggleExtendedReach()).toBe(true);
    expect(patchReachMultiplier()).toBe(1.5);

    resetAssist();
    expect(patchReachMultiplier()).toBe(1);
  });
});
