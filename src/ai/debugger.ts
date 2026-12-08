import { askLines } from '@/ai/client';
import type { CompilerRun } from '@/compiler/CompilerRun';

const env = import.meta.env ?? {};
export const debuggerEnabled =
  env.VITE_DEBUGGER_AI !== 'false' &&
  (env.VITE_DEBUGGER_AI === 'true' || Boolean(env.VITE_AI_BASE_URL));

export const DEBUGGER_TIMEOUT_MS = 4000;

export type AskLinesFn = typeof askLines;

export async function requestDebuggerLines(
  level: string,
  run: Pick<CompilerRun, 'patches' | 'deaths' | 'blockedPatches'>,
  signal: AbortSignal,
  ask: AskLinesFn = askLines,
): Promise<string[] | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), DEBUGGER_TIMEOUT_MS);
  });

  try {
    const lines = await Promise.race([
      ask(
        `Stage: ${level}. Successful patches: ${run.patches}. Falls or deaths: ${run.deaths}. ` +
          `Blocked SOLID attempts: ${run.blockedPatches}.`,
        {
          system:
            'You are the friendly Debugger NPC in Decodify. Write up to two short lines, at most 80 characters each. ' +
            'Use the counts to encourage the player. SOLID makes a floor, BOUNCE launches, PHASE opens a gate. ' +
            'Do not invent controls, locations or mechanics. Reply with plain text.',
          temperature: 0.65,
          timeoutMs: DEBUGGER_TIMEOUT_MS,
          signal,
        },
      ),
      timeout,
    ]);
    if (!lines) return null;
    const clean = lines
      .map((line) => line.replace(/[<>"'`]/g, '').replace(/^[-*•\d.)\s]+/, '').trim())
      .filter((line) => line.length > 0 && line.length <= 80 && !/[\r\n]/.test(line))
      .slice(0, 2);
    return clean.length > 0 ? clean : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function requestAdaptiveHint(
  level: string,
  targetLabel: string | undefined,
  token: string,
  verdict: string,
  run: Pick<CompilerRun, 'patches' | 'deaths' | 'blockedPatches'>,
  signal: AbortSignal,
  ask: AskLinesFn = askLines,
): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), 3500);
  });
  try {
    const lines = await Promise.race([
      ask(
        `Stage: ${level}. Aimed at: ${targetLabel ?? 'none'}. Token: ${token}. Verdict: ${verdict}. ` +
          `Deaths: ${run.deaths}. Blocked SOLID: ${run.blockedPatches}.`,
        {
          system:
            'Give ONE concise gameplay hint (max 75 characters) for Decodify. ' +
            'SOLID builds floors/freezes bugs, BOUNCE launches, PHASE opens gates. Plain text only.',
          temperature: 0.4,
          timeoutMs: 3500,
          signal,
        },
      ),
      timeout,
    ]);
    if (!lines) return null;
    const clean = lines
      .map((line) => line.replace(/[<>"'`]/g, '').replace(/^[-*•\d.)\s]+/, '').trim())
      .find((line) => line.length > 0 && line.length <= 75 && !/[\r\n]/.test(line));
    return clean ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export async function requestPrReview(
  levelName: string,
  elapsedSec: number,
  patches: number,
  deaths: number,
  signal: AbortSignal,
  ask: AskLinesFn = askLines,
): Promise<string | null> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), 3500);
  });
  try {
    const lines = await Promise.race([
      ask(
        `PR review for stage "${levelName}": clear time ${elapsedSec.toFixed(1)}s, ` +
          `${patches} patches, ${deaths} deaths.`,
        {
          system:
            'Write ONE witty pull-request code review line (max 82 chars) for a Decodify run. ' +
            'Plain text only, no quotes or markdown.',
          temperature: 0.7,
          timeoutMs: 3500,
          signal,
        },
      ),
      timeout,
    ]);
    if (!lines) return null;
    const clean = lines
      .map((line) => line.replace(/[<>"'`]/g, '').replace(/^[-*•\d.)\s]+/, '').trim())
      .find((line) => line.length > 0 && line.length <= 82 && !/[\r\n]/.test(line));
    return clean ?? null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
