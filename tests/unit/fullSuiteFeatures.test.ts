import { describe, expect, it } from 'vitest';
import { OFFLINE_CHAMBERS, generateBugChamber } from '../../src/ai/bugChamber';
import { requestAdaptiveHint } from '../../src/ai/debugger';
import {
  getAssist,
  resetAssist,
  toggleCrtScanlines,
  toggleGhostEnabled,
  toggleHighContrast,
} from '../../src/compiler/assist';
import { sampleGhostAt, type GhostRecord } from '../../src/compiler/ghost';
import { defaultMode, modeToToken, previewPatch } from '../../src/compiler/patchRules';
import level16 from '../../src/levels/world1/1-6.json';
import { validateLevel } from '../../src/utils/validateLevel';
import type { LevelDef } from '../../src/types';

describe('Patchable Bug enemy & Copy/Paste helpers', () => {
  it('supports SOLID, BOUNCE, and PHASE on bug base and blocks SOLID when overlapping', () => {
    expect(defaultMode('bug')).toBe('hazard');
    expect(previewPatch('bug', 'hazard', 'SOLID', false)).toEqual({ verdict: 'ok', next: 'solid' });
    expect(previewPatch('bug', 'hazard', 'BOUNCE', false)).toEqual({
      verdict: 'ok',
      next: 'bounce',
    });
    expect(previewPatch('bug', 'hazard', 'PHASE', false)).toEqual({ verdict: 'ok', next: 'phase' });
    expect(previewPatch('bug', 'hazard', 'SOLID', true)).toEqual({ verdict: 'blocked' });
    expect(previewPatch('bug', 'hazard', 'PHASE', true)).toEqual({ verdict: 'ok', next: 'phase' });
  });

  it('maps modes to tokens for Copy/Paste and rejects raw hazard', () => {
    expect(modeToToken('solid')).toBe('SOLID');
    expect(modeToToken('bounce')).toBe('BOUNCE');
    expect(modeToToken('phase')).toBe('PHASE');
    expect(modeToToken('hazard')).toBeUndefined();
  });
});

describe('Personal-Best Ghost Run interpolation', () => {
  it('interpolates positions smoothly between recorded frames and clamps at ends', () => {
    const record: GhostRecord = {
      elapsedMs: 100,
      intervalMs: 50,
      frames: [
        [100, 200, 0],
        [200, 220, 1],
        [300, 240, 1],
      ],
    };
    expect(sampleGhostAt(record, 0)).toEqual({ x: 100, y: 200, flipX: false });
    expect(sampleGhostAt(record, 25)).toEqual({ x: 150, y: 210, flipX: false });
    expect(sampleGhostAt(record, 75)).toEqual({ x: 250, y: 230, flipX: true });
    expect(sampleGhostAt(record, 500)).toEqual({ x: 300, y: 240, flipX: true });
  });
});

describe('AI Bug Report Chambers & Level 1-6 Refactor', () => {
  it('passes full level validation on Level 1-6 and all 3 offline Bug Report chambers', () => {
    expect(validateLevel(level16 as unknown as LevelDef).errors).toEqual([]);
    for (const chamber of OFFLINE_CHAMBERS) {
      expect(validateLevel(chamber).errors).toEqual([]);
    }
  });

  it('builds a validated AI Bug Report chamber when live JSON succeeds and falls back when offline', async () => {
    const live = await generateBugChamber(
      async () => ({
        name: 'Null Pointer Pit',
        hint: 'Freeze the bug, then bridge.',
        bridgeWidth: 6,
        bugTravel: 3,
        gateHeight: 4,
      }),
      true,
    );
    expect(live.source).toBe('ai');
    expect(live.level.name).toBe('Null Pointer Pit');
    expect(validateLevel(live.level).errors).toEqual([]);

    const offline = await generateBugChamber(async () => null, true);
    expect(offline.source).toBe('offline');
    expect(validateLevel(offline.level).errors).toEqual([]);
  });

  it('cleans AI adaptive hints and returns null safely on error', async () => {
    const abort = new AbortController();
    const run = { patches: 3, deaths: 2, blockedPatches: 1 };
    const hint = await requestAdaptiveHint(
      'Refactor',
      'Runtime Bug',
      'SOLID',
      'blocked',
      run,
      abort.signal,
      async () => ['- "Step back two pixels before patching SOLID."'],
    );
    expect(hint).toBe('Step back two pixels before patching SOLID.');

    const failed = await requestAdaptiveHint(
      'Refactor',
      'Runtime Bug',
      'SOLID',
      'blocked',
      run,
      abort.signal,
      async () => {
        throw new Error('offline');
      },
    );
    expect(failed).toBeNull();
  });
});

describe('Extended Assist toggles', () => {
  it('toggles CRT scanlines, high contrast, and ghost visibility cleanly', () => {
    resetAssist();
    expect(toggleCrtScanlines()).toBe(true);
    expect(toggleHighContrast()).toBe(true);
    expect(toggleGhostEnabled()).toBe(false);
    expect(getAssist()).toMatchObject({
      crtScanlines: true,
      highContrast: true,
      ghostEnabled: false,
    });
    resetAssist();
  });
});
