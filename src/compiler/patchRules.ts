export const PATCH_TOKENS = ['SOLID', 'BOUNCE', 'PHASE'] as const;
export type PatchToken = (typeof PATCH_TOKENS)[number];
export const PATCH_BASES = ['hazard', 'wall', 'floor', 'bug'] as const;
export type PatchBase = (typeof PATCH_BASES)[number];
export type PatchMode = 'hazard' | 'solid' | 'bounce' | 'phase';

const transitions: Record<PatchBase, Partial<Record<PatchToken, PatchMode>>> = {
  hazard: { SOLID: 'solid', BOUNCE: 'bounce' },
  wall: { SOLID: 'solid', PHASE: 'phase' },
  floor: { SOLID: 'solid', BOUNCE: 'bounce', PHASE: 'phase' },
  bug: { SOLID: 'solid', BOUNCE: 'bounce', PHASE: 'phase' },
};

export type PatchVerdict =
  | { verdict: 'ok'; next: PatchMode }
  | { verdict: 'none' | 'invalid' | 'same' | 'blocked' };

export function defaultMode(base: PatchBase): PatchMode {
  return base === 'hazard' || base === 'bug' ? 'hazard' : 'solid';
}

export function modeToToken(mode: PatchMode): PatchToken | undefined {
  if (mode === 'solid') return 'SOLID';
  if (mode === 'bounce') return 'BOUNCE';
  if (mode === 'phase') return 'PHASE';
  return undefined;
}

export function previewPatch(
  base: PatchBase,
  mode: PatchMode,
  token: PatchToken,
  playerOverlaps: boolean,
): PatchVerdict {
  const next = transitions[base][token];
  if (!next) return { verdict: 'invalid' };
  if (next === mode) return { verdict: 'same' };
  if (next === 'solid' && playerOverlaps) return { verdict: 'blocked' };
  return { verdict: 'ok', next };
}
