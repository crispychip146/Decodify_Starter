import { describe, expect, it, vi } from 'vitest';
import { chooseHint } from '../../src/compiler/hints';
import { computeRank, firewallTaunt, formatRunTime } from '../../src/compiler/ranking';
import { DEBUGGER_TIMEOUT_MS, requestDebuggerLines } from '../../src/ai/debugger';

describe('hints, ranking, and Firewall taunts', () => {
  it('prioritizes blocked-patch guidance over label-specific hints', () => {
    expect(chooseHint('1-3', 'Encrypted Gate', { verdict: 'blocked' })).toContain('Step out');
  });

  it('gives tailored guidance for gates, plates, clouds, and stages', () => {
    expect(chooseHint('1-3', 'Encrypted Gate', { verdict: 'ok', next: 'phase' })).toContain('PHASE');
    expect(chooseHint('1-3', 'Launch Plate', { verdict: 'ok', next: 'bounce' })).toContain('BOUNCE');
    expect(chooseHint('1-3', 'Glitch Cloud', { verdict: 'ok', next: 'solid' })).toContain('SOLID');
    expect(chooseHint('1-4', undefined, { verdict: 'none' })).toContain('cyan');
    expect(chooseHint('1-5', undefined, { verdict: 'none' })).toContain('core nodes');
  });

  it('computes GOLD, SILVER, and BRONZE ranks and formats run times cleanly', () => {
    expect(computeRank(28_400, 0, 8)).toBe('GOLD');
    expect(computeRank(52_000, 1, 12)).toBe('SILVER');
    expect(computeRank(120_000, 4, 25)).toBe('BRONZE');
    expect(formatRunTime(0)).toBe('00:00.0');
    expect(formatRunTime(65_430)).toBe('01:05.4');
    expect(formatRunTime(-100)).toBe('00:00.0');
  });

  it('produces deterministic Firewall taunts for each round and completion', () => {
    expect(firewallTaunt(1, 3, false)).toContain('CORE 1/3');
    expect(firewallTaunt(2, 3, false)).toContain('CORE 2/3');
    expect(firewallTaunt(3, 3, true)).toContain('EXIT PORTAL UNLOCKED');
  });
});

describe('AI Debugger offline safety', () => {
  const sampleRun = { patches: 5, deaths: 1, blockedPatches: 1 };

  it('cleans quotes, bullets, and long lines and caps output to 2 lines', async () => {
    const abort = new AbortController();
    const lines = await requestDebuggerLines('Syntax Error', sampleRun, abort.signal, async () => [
      '- "Nice SOLID bridge!"',
      '2. Keep rolling through the firewall.',
      'x'.repeat(95),
      'Third line should be capped out.',
    ]);
    expect(lines).toEqual(['Nice SOLID bridge!', 'Keep rolling through the firewall.']);
  });

  it('returns null cleanly when the AI client returns null or throws', async () => {
    const abort = new AbortController();
    expect(
      await requestDebuggerLines('Syntax Error', sampleRun, abort.signal, async () => null),
    ).toBeNull();
    expect(
      await requestDebuggerLines('Syntax Error', sampleRun, abort.signal, async () => {
        throw new Error('offline');
      }),
    ).toBeNull();
  });

  it('falls back to null when a slow model exceeds the 4s timeout', async () => {
    vi.useFakeTimers();
    try {
      const abort = new AbortController();
      const promise = requestDebuggerLines(
        'Syntax Error',
        sampleRun,
        abort.signal,
        () => new Promise(() => undefined),
      );
      await vi.advanceTimersByTimeAsync(DEBUGGER_TIMEOUT_MS + 50);
      expect(await promise).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });
});
