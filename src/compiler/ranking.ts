export type RunRank = 'GOLD' | 'SILVER' | 'BRONZE';

/** Compute efficiency rank from clear time, deaths, and patch count. */
export function computeRank(elapsedMs: number, deaths: number, patches = 0): RunRank {
  const safeMs = Number.isFinite(elapsedMs) && elapsedMs >= 0 ? elapsedMs : Infinity;
  const safeDeaths = Number.isFinite(deaths) && deaths >= 0 ? deaths : Infinity;
  const safePatches = Number.isFinite(patches) && patches >= 0 ? patches : 0;
  if (safeDeaths === 0 && safeMs <= 45_000 && safePatches <= 20) return 'GOLD';
  if (safeDeaths <= 2 && safeMs <= 90_000) return 'SILVER';
  return 'BRONZE';
}

/** Format milliseconds as MM:SS.d for the live speedrun HUD and Result screen. */
export function formatRunTime(elapsedMs: number): string {
  const safe = Number.isFinite(elapsedMs) && elapsedMs > 0 ? elapsedMs : 0;
  const totalTenths = Math.floor(safe / 100);
  const tenths = totalTenths % 10;
  const totalSeconds = Math.floor(totalTenths / 10);
  const seconds = totalSeconds % 60;
  const minutes = Math.floor(totalSeconds / 60);
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}.${tenths}`;
}

/** Deterministic between-round Firewall boss taunts (zero network dependency). */
export function firewallTaunt(clearedRound: number, total: number, complete: boolean): string {
  if (complete) return 'FIREWALL TERMINATED. EXIT PORTAL UNLOCKED.';
  if (clearedRound === 1) return `FIREWALL: CORE 1/${total} BREACHED. RECOMPILING ROUTE 2...`;
  return `FIREWALL: CORE ${clearedRound}/${total} SHATTERED. FINAL SHIELD ENGAGED.`;
}

/** Deterministic git-style commit summary for the Result screen Build Report. */
export function buildCommitMessage(
  levelId: string,
  levelName: string,
  elapsedMs: number,
  patches: number,
  deaths: number,
): string {
  const time = formatRunTime(elapsedMs);
  const patchWord = patches === 1 ? 'patch' : 'patches';
  if (deaths === 0) {
    return `feat(${levelId}): compiled ${levelName} cleanly (${time}, ${patches} ${patchWord})`;
  }
  const warnWord = deaths === 1 ? 'warning' : 'warnings';
  return `fix(${levelId}): survived ${levelName} (${deaths} ${warnWord}, ${patches} ${patchWord})`;
}

export interface AchievementCheck {
  id: string;
  label: string;
  passed: boolean;
}

/** Unit-test style per-level achievements for the Result Build Report. */
export function evaluateAchievements(
  elapsedMs: number,
  deaths: number,
  patches: number,
): AchievementCheck[] {
  return [
    { id: 'no_deaths', label: 'no_deaths', passed: deaths === 0 },
    { id: 'under_par', label: 'under_par', passed: elapsedMs > 0 && elapsedMs <= 45_000 },
    { id: 'clean_diff', label: 'clean_diff', passed: patches <= 12 },
  ];
}

/** Format a stack-trace death message for the death overlay. */
export function formatDeathTrace(
  cause: string,
  levelId: string,
  x: number,
  y: number,
): string {
  const rx = Math.round(x);
  const ry = Math.round(y);
  return `Uncaught ${cause} at ${levelId} (x=${rx}, y=${ry})`;
}

/** Deterministic offline PR code review fallback for ResultScene. */
export function fallbackPrReview(
  levelName: string,
  elapsedMs: number,
  patches: number,
  deaths: number,
): string {
  const time = formatRunTime(elapsedMs);
  if (deaths === 0) {
    return `LGTM! Clean zero-warning compile of ${levelName} in ${time} (${patches} patches).`;
  }
  if (deaths <= 2) {
    return `Approved with ${deaths} minor warning${deaths === 1 ? '' : 's'} — ${patches} patches merged cleanly.`;
  }
  return `Tests finally green on ${levelName} after ${deaths} retries. Ship it!`;
}
