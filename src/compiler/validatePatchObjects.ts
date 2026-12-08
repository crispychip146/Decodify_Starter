import { PATCH_BASES, type PatchBase } from './patchRules';
import type { SpawnSpec } from '../types';

export function validatePatchObjects(
  objects: SpawnSpec[],
  width: number,
  height: number,
  fail: (message: string) => void,
): void {
  const ids = new Set<string>();
  const coreRounds: number[] = [];
  const patchRounds: number[] = [];
  const links: Array<{ from: string; to: string }> = [];

  for (const object of objects) {
    if (object.type === 'patch.block') {
      const { id, base, x, y, w, h } = object;
      const label = typeof id === 'string' && id.trim() ? id : '<unnamed>';
      if (label === '<unnamed>' || ids.has(label))
        fail(`patch.block requires a unique id: ${label}`);
      ids.add(label);
      if (!PATCH_BASES.includes(base as PatchBase)) fail(`patch.block ${label} has invalid base`);
      if (object.round !== undefined) {
        if (
          typeof object.round !== 'number' ||
          !Number.isInteger(object.round) ||
          object.round < 1
        ) {
          fail(`patch.block ${label} has an invalid round`);
        } else patchRounds.push(object.round);
      }
      if (object.ttlMs !== undefined) {
        if (typeof object.ttlMs !== 'number' || !Number.isFinite(object.ttlMs) || object.ttlMs < 1000) {
          fail(`patch.block ${label} has invalid ttlMs (must be >= 1000)`);
        }
      }
      if (object.link !== undefined) {
        if (typeof object.link !== 'string' || !object.link.trim()) {
          fail(`patch.block ${label} has invalid link target`);
        } else {
          links.push({ from: label, to: object.link.trim() });
        }
      }
      if (
        typeof w !== 'number' ||
        !Number.isInteger(w) ||
        w < 1 ||
        typeof h !== 'number' ||
        !Number.isInteger(h) ||
        h < 1
      ) {
        fail(`patch.block ${label} needs positive integer w and h`);
      } else if (
        !Number.isInteger(x) ||
        !Number.isInteger(y) ||
        x < 0 ||
        y < 0 ||
        x + w > width ||
        y + h > height
      ) {
        fail(`patch.block ${label} extends outside tile bounds or is off the tile grid`);
      } else if (
        object.travel !== undefined &&
        (typeof object.travel !== 'number' ||
          !Number.isFinite(object.travel) ||
          x + object.travel < 0 ||
          x + w + object.travel > width)
      ) {
        fail(`patch.block ${label} has invalid travel`);
      }
    } else if (object.type === 'core.node') {
      if (typeof object.round !== 'number' || !Number.isInteger(object.round) || object.round < 1) {
        fail('core.node requires a positive round number');
      } else coreRounds.push(object.round);
    } else if (object.type === 'checkpoint') {
      if (
        !Number.isInteger(object.x) ||
        !Number.isInteger(object.y) ||
        object.x < 0 ||
        object.y < 0 ||
        object.x >= width ||
        object.y >= height
      ) {
        fail('checkpoint needs an in-bounds tile position');
      }
    }
  }

  for (const { from, to } of links) {
    if (from === to) fail(`patch.block ${from} cannot link to itself`);
    else if (!ids.has(to)) fail(`patch.block ${from} links to missing target: ${to}`);
  }

  coreRounds.sort((a, b) => a - b);
  if (coreRounds.some((round, i) => round !== i + 1))
    fail('core.node rounds must be contiguous and unique');
  if (patchRounds.some((round) => !coreRounds.includes(round)))
    fail('patch.block round has no core.node');
}
