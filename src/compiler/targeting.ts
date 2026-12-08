export interface Bounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

interface Target extends Bounds {
  id: string;
}

export function pickTarget<T extends Target>(
  player: { x: number; y: number; facing: number },
  targets: readonly T[],
  reach = 160,
): T | undefined {
  let best: T | undefined;
  let bestScore = Infinity;

  for (const target of targets) {
    const x = Math.min(target.right, Math.max(target.left, player.x));
    const y = Math.min(target.bottom, Math.max(target.top, player.y));
    const dx = x - player.x;
    const dy = y - player.y;
    if (dx * player.facing < -24) continue;
    const distance = Math.hypot(dx, dy);
    if (distance > reach) continue;
    const score = distance + Math.abs(dy) * 0.5;
    if (score < bestScore || (score === bestScore && best && target.id < best.id)) {
      best = target;
      bestScore = score;
    }
  }

  return best;
}

export function patchRect(x: number, y: number, tile: number, w: number, h: number) {
  // The factory receives the center of the first tile, not the object's center.
  return {
    x: x + ((w - 1) * tile) / 2,
    y: y + ((h - 1) * tile) / 2,
    width: w * tile,
    height: h * tile,
  };
}

export function overlaps(a: Bounds, b: Bounds): boolean {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}
