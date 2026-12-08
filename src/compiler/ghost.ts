export type GhostFrame = [number, number, 0 | 1];

export interface GhostRecord {
  elapsedMs: number;
  intervalMs: number;
  frames: GhostFrame[];
}

export const GHOST_INTERVAL_MS = 50;
const MAX_GHOST_FRAMES = 3600;
const GHOST_PREFIX = 'decodify.ghost.v1.';

export function loadGhost(levelId: string): GhostRecord | null {
  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(GHOST_PREFIX + levelId);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<GhostRecord>;
    if (
      typeof parsed.elapsedMs !== 'number' ||
      typeof parsed.intervalMs !== 'number' ||
      !Array.isArray(parsed.frames) ||
      parsed.frames.length === 0
    ) {
      return null;
    }
    return parsed as GhostRecord;
  } catch {
    return null;
  }
}

export function saveGhostIfBest(
  levelId: string,
  elapsedMs: number,
  frames: readonly GhostFrame[],
): boolean {
  if (frames.length === 0 || !Number.isFinite(elapsedMs) || elapsedMs <= 0) return false;
  const existing = loadGhost(levelId);
  if (existing && existing.elapsedMs <= elapsedMs) return false;
  const record: GhostRecord = {
    elapsedMs: Math.round(elapsedMs),
    intervalMs: GHOST_INTERVAL_MS,
    frames: frames.slice(0, MAX_GHOST_FRAMES),
  };
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.setItem(GHOST_PREFIX + levelId, JSON.stringify(record));
    }
  } catch {
    return false;
  }
  return true;
}

export function sampleGhostAt(
  record: GhostRecord,
  elapsedMs: number,
): { x: number; y: number; flipX: boolean } | null {
  if (record.frames.length === 0) return null;
  const step = Math.max(1, record.intervalMs);
  const rawIndex = Math.max(0, elapsedMs) / step;
  const idx = Math.floor(rawIndex);
  if (idx >= record.frames.length - 1) {
    const last = record.frames[record.frames.length - 1]!;
    return { x: last[0], y: last[1], flipX: last[2] === 1 };
  }
  const a = record.frames[idx]!;
  const b = record.frames[idx + 1]!;
  const t = rawIndex - idx;
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    flipX: a[2] === 1,
  };
}
