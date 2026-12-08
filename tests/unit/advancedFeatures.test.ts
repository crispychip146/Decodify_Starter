import { describe, expect, it } from 'vitest';
import { requestPrReview } from '../../src/ai/debugger';
import { BreakpointMeter } from '../../src/compiler/breakpoint';
import {
  evaluateAchievements,
  fallbackPrReview,
  formatDeathTrace,
} from '../../src/compiler/ranking';
import { validatePatchObjects } from '../../src/compiler/validatePatchObjects';
import level13 from '../../src/levels/world1/1-3.json';
import level14 from '../../src/levels/world1/1-4.json';
import level15 from '../../src/levels/world1/1-5.json';
import level16 from '../../src/levels/world1/1-6.json';
import level17 from '../../src/levels/world1/1-7.json';
import { OFFLINE_CHAMBERS } from '../../src/ai/bugChamber';
import { validateLevel } from '../../src/utils/validateLevel';
import type { LevelDef, SpawnSpec } from '../../src/types';

describe('BreakpointMeter', () => {
  it('drains while active, auto-releases at zero, and recharges when inactive', () => {
    const bp = new BreakpointMeter(1000, 0.5);
    expect(bp.ratio).toBe(1);
    expect(bp.toggle()).toBe(true);
    for (let i = 0; i < 10; i += 1) bp.update(100);
    expect(bp.remainingMs).toBe(0);
    expect(bp.active).toBe(false);
    expect(bp.toggle()).toBe(false); // below 250ms threshold

    for (let i = 0; i < 10; i += 1) bp.update(100);
    expect(bp.remainingMs).toBe(500);
    expect(bp.toggle()).toBe(true);
    bp.reset();
    expect(bp.active).toBe(false);
    expect(bp.remainingMs).toBe(1000);
  });
});

describe('Linked blocks, TTL validation, and Level 1-7 Merge Conflict', () => {
  it('passes full validation on Level 1-7 Merge Conflict', () => {
    expect(validateLevel(level17 as unknown as LevelDef).errors).toEqual([]);
  });

  it('rejects missing link targets, self-links, and sub-second ttlMs', () => {
    const errors: string[] = [];
    const objs: SpawnSpec[] = [
      { type: 'patch.block', id: 'a', base: 'hazard', x: 1, y: 5, w: 2, h: 1, link: 'missing' },
      { type: 'patch.block', id: 'b', base: 'wall', x: 5, y: 2, w: 1, h: 2, link: 'b', ttlMs: 500 },
    ];
    validatePatchObjects(objs, 20, 10, (m) => errors.push(m));
    expect(errors).toEqual(
      expect.arrayContaining([
        expect.stringContaining('missing target'),
        expect.stringContaining('link to itself'),
        expect.stringContaining('invalid ttlMs'),
      ]),
    );
  });
});

describe('Death stack trace, achievements, and PR code review', () => {
  it('formats stack-trace death messages and evaluates unit-test achievements', () => {
    expect(formatDeathTrace("HazardError: 'combo-cloud'", '1-3', 412.4, 480.2)).toBe(
      "Uncaught HazardError: 'combo-cloud' at 1-3 (x=412, y=480)",
    );
    const perfect = evaluateAchievements(20_000, 0, 6);
    expect(perfect.every((c) => c.passed)).toBe(true);

    const messy = evaluateAchievements(60_000, 3, 20);
    expect(messy.every((c) => !c.passed)).toBe(true);
  });

  it('produces offline PR review fallbacks and cleans live AI PR review lines', async () => {
    expect(fallbackPrReview('The Firewall', 20_300, 4, 0)).toContain('LGTM');
    expect(fallbackPrReview('Merge Conflict', 40_000, 8, 2)).toContain('2 minor warnings');

    const abort = new AbortController();
    const live = await requestPrReview(
      'Merge Conflict',
      22.5,
      6,
      0,
      abort.signal,
      async () => ['- "Clean merge! Zero conflicts."'],
    );
    expect(live).toBe('Clean merge! Zero conflicts.');

    const offline = await requestPrReview('Merge Conflict', 22.5, 6, 0, abort.signal, async () => {
      throw new Error('offline');
    });
    expect(offline).toBeNull();
  });
});

describe('Wall and floor patch.block tile clearance', () => {
  it('never overlaps solid map tiles under any wall or floor patch.block', () => {
    const levels = [
      level13 as unknown as LevelDef,
      level14 as unknown as LevelDef,
      level15 as unknown as LevelDef,
      level16 as unknown as LevelDef,
      level17 as unknown as LevelDef,
      ...OFFLINE_CHAMBERS,
    ];
    for (const lvl of levels) {
      for (const obj of lvl.objects ?? []) {
        if (obj.type !== 'patch.block') continue;
        if (obj.base !== 'wall' && obj.base !== 'floor') continue;
        const w = Number(obj.w);
        const h = Number(obj.h);
        for (let y = obj.y; y < obj.y + h; y += 1) {
          for (let x = obj.x; x < obj.x + w; x += 1) {
            expect(lvl.map[y]?.[x], `${lvl.id}:${String(obj.id)} at (${x},${y})`).toBe('.');
          }
        }
      }
    }
  });
});
