import { askJson, type AskOptions } from '@/ai/client';
import { debuggerEnabled } from '@/ai/debugger';
import { validateLevel } from '@/utils/validateLevel';
import type { LevelDef } from '@/types';

const LEGEND = { '#': 'solid', '=': 'oneway', '^': 'spike', S: 'spring' } as const;

export const OFFLINE_CHAMBERS: readonly LevelDef[] = [
  {
    id: 'bug-report',
    world: 1,
    name: 'Bug Report #404',
    theme: 'terminal',
    hint: 'Freeze the Patrol Bug or bridge the fault to reach the exit.',
    playerStart: { x: 2, y: 12 },
    legend: { ...LEGEND },
    map: [
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '..........................===========...',
      '..............................#.........',
      '..............................#.........',
      '..............................#.........',
      '..............................#.........',
      '##########......########...#############',
      '##########......########...#############',
      '##########......########...#############',
    ],
    objects: [
      { type: 'patch.block', id: 'br-gap', base: 'hazard', x: 10, y: 13, w: 6, h: 1, label: 'Fault Gap' },
      { type: 'patch.block', id: 'br-bug', base: 'bug', x: 19, y: 12, w: 1, h: 1, travel: 3, label: 'Patrol Bug' },
      { type: 'patch.block', id: 'br-lift', base: 'floor', x: 24, y: 13, w: 3, h: 1, label: 'Lift Plate' },
      { type: 'patch.block', id: 'br-gate', base: 'wall', x: 30, y: 4, w: 1, h: 4, label: 'Bug Gate' },
      { type: 'coin', x: 27, y: 7 },
      { type: 'coin', x: 33, y: 7 },
      { type: 'goal', x: 36, y: 7 },
    ],
  },
  {
    id: 'bug-report',
    world: 1,
    name: 'Bug Report #502',
    theme: 'terminal',
    hint: 'Bounce off the frozen Bug to scale the high stack.',
    playerStart: { x: 2, y: 12 },
    legend: { ...LEGEND },
    map: [
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '.......................=================',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '################......##################',
      '################......##################',
      '################......##################',
    ],
    objects: [
      { type: 'patch.block', id: 'br2-bug', base: 'bug', x: 10, y: 12, w: 1, h: 1, travel: 4, label: 'Stack Bug' },
      { type: 'patch.block', id: 'br2-cloud', base: 'hazard', x: 16, y: 13, w: 6, h: 1, label: 'Heap Leak' },
      { type: 'patch.block', id: 'br2-gate', base: 'wall', x: 29, y: 3, w: 1, h: 4, label: 'Stack Lock' },
      { type: 'coin', x: 25, y: 6 },
      { type: 'coin', x: 32, y: 6 },
      { type: 'goal', x: 36, y: 6 },
    ],
  },
  {
    id: 'bug-report',
    world: 1,
    name: 'Bug Report #503',
    theme: 'terminal',
    hint: 'Freeze the sweeping beam, then phase past the lock.',
    playerStart: { x: 2, y: 12 },
    legend: { ...LEGEND },
    map: [
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '........................................',
      '###########.......######################',
      '###########.......######################',
      '###########.......######################',
    ],
    objects: [
      { type: 'patch.block', id: 'br3-beam', base: 'hazard', x: 10, y: 13, w: 8, h: 1, travel: 2, label: 'Drift Beam' },
      { type: 'patch.block', id: 'br3-gate', base: 'wall', x: 24, y: 9, w: 1, h: 4, label: 'Mutex Gate' },
      { type: 'patch.block', id: 'br3-bug', base: 'bug', x: 28, y: 12, w: 1, h: 1, travel: 4, label: 'Race Bug' },
      { type: 'coin', x: 20, y: 12 },
      { type: 'coin', x: 31, y: 11 },
      { type: 'goal', x: 36, y: 12 },
    ],
  },
];

let presetCursor = 0;

export interface AiBugRoomSpec {
  name?: string;
  hint?: string;
  bridgeWidth?: number;
  bugTravel?: number;
  gateHeight?: number;
}

function isAiBugRoomSpec(value: unknown): value is AiBugRoomSpec {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export type AskBugRoomFn = (
  prompt: string,
  guard: (value: unknown) => value is AiBugRoomSpec,
  options?: AskOptions,
) => Promise<AiBugRoomSpec | null>;

export interface BugChamberResult {
  level: LevelDef;
  source: 'ai' | 'offline';
}

export async function generateBugChamber(
  ask: AskBugRoomFn = askJson,
  forceLive = false,
): Promise<BugChamberResult> {
  const fallback = OFFLINE_CHAMBERS[presetCursor % OFFLINE_CHAMBERS.length]!;
  presetCursor += 1;

  if (!forceLive && !debuggerEnabled) {
    return { level: fallback, source: 'offline' };
  }

  try {
    const aiRoom = await ask(
      'Return JSON for a Decodify Bug Report chamber: {"name": string (max 24 chars), ' +
        '"hint": string (max 60 chars), "bridgeWidth": 5|6|7, "bugTravel": 2|3|4, "gateHeight": 3|4}.',
      isAiBugRoomSpec,
      {
        system: 'Output valid JSON only with concise programming bug-report flavor.',
        temperature: 0.7,
        timeoutMs: 4000,
      },
    );
    if (!aiRoom || typeof aiRoom !== 'object') {
      return { level: fallback, source: 'offline' };
    }
    const bridgeW = aiRoom.bridgeWidth === 5 || aiRoom.bridgeWidth === 7 ? aiRoom.bridgeWidth : 6;
    const bugTravel = aiRoom.bugTravel === 2 || aiRoom.bugTravel === 4 ? aiRoom.bugTravel : 3;
    const gateH = aiRoom.gateHeight === 3 ? 3 : 4;
    const name =
      typeof aiRoom.name === 'string' && aiRoom.name.trim().length > 0
        ? aiRoom.name.replace(/[<>"'`]/g, '').trim().slice(0, 24)
        : 'AI Bug Report';
    const hint =
      typeof aiRoom.hint === 'string' && aiRoom.hint.trim().length > 0
        ? aiRoom.hint.replace(/[<>"'`]/g, '').trim().slice(0, 60)
        : fallback.hint;

    const pit = '.'.repeat(bridgeW);
    const midGround = '#'.repeat(23 - 10 - bridgeW);
    const floorRow = '##########' + pit + midGround + '...' + '#'.repeat(14);
    const candidate: LevelDef = {
      id: 'bug-report',
      world: 1,
      name,
      theme: 'terminal',
      hint,
      playerStart: { x: 2, y: 12 },
      legend: { ...LEGEND },
      map: [
        ...Array.from({ length: 8 }, () => '.'.repeat(40)),
        '..........................===========...',
        ...Array.from({ length: 4 }, () => '..............................#.........'),
        floorRow,
        floorRow,
        floorRow,
      ],
      objects: [
        { type: 'patch.block', id: 'ai-gap', base: 'hazard', x: 10, y: 13, w: bridgeW, h: 1, label: 'AI Fault' },
        { type: 'patch.block', id: 'ai-bug', base: 'bug', x: 18, y: 12, w: 1, h: 1, travel: bugTravel, label: 'Patrol Bug' },
        { type: 'patch.block', id: 'ai-lift', base: 'floor', x: 23, y: 13, w: 3, h: 1, label: 'Lift Plate' },
        { type: 'patch.block', id: 'ai-gate', base: 'wall', x: 30, y: 8 - gateH, w: 1, h: gateH, label: 'AI Gate' },
        { type: 'coin', x: 27, y: 7 },
        { type: 'coin', x: 33, y: 7 },
        { type: 'goal', x: 36, y: 7 },
      ],
    };

    const check = validateLevel(candidate);
    if (check.errors.length === 0) {
      return { level: candidate, source: 'ai' };
    }
    return { level: fallback, source: 'offline' };
  } catch {
    return { level: fallback, source: 'offline' };
  }
}
