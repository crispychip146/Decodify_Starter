import type { PatchMode } from './patchRules';

export interface Wallet {
  coins: number;
  levelCoins: number;
  score: number;
}

export class CompilerRun {
  private checkpoint?: {
    x: number;
    y: number;
    wallet: Wallet;
    pickups: Set<number>;
    patches: Record<string, PatchMode>;
  };
  private pickups = new Set<number>();
  private uncommittedPatches = 0;
  deaths = 0;
  patches = 0;
  blockedPatches = 0;
  elapsedMs = 0;

  constructor(private readonly entry: Wallet) {}

  get spawn(): { x: number; y: number } | undefined {
    return this.checkpoint;
  }

  get committedPatches(): Readonly<Record<string, PatchMode>> {
    return this.checkpoint?.patches ?? {};
  }

  collect(index: number): void {
    this.pickups.add(index);
  }

  hasCollected(index: number): boolean {
    return this.pickups.has(index);
  }

  recordPatch(): void {
    this.patches += 1;
    this.uncommittedPatches += 1;
  }

  reachCheckpoint(
    x: number,
    y: number,
    wallet: Wallet,
    patchSnapshot: Record<string, PatchMode> = {},
  ): boolean {
    if (this.checkpoint && this.checkpoint.x === x && this.checkpoint.y === y) return false;
    this.checkpoint = {
      x,
      y,
      wallet,
      pickups: new Set(this.pickups),
      patches: { ...patchSnapshot },
    };
    this.uncommittedPatches = 0;
    return true;
  }

  respawn(): Wallet {
    this.pickups = new Set(this.checkpoint?.pickups ?? []);
    return this.checkpoint?.wallet ?? this.entry;
  }

  consumeRollbackCount(): number {
    const count = this.uncommittedPatches;
    this.uncommittedPatches = 0;
    return count;
  }

  restart(): void {
    this.checkpoint = undefined;
    this.pickups.clear();
    this.uncommittedPatches = 0;
    this.deaths = 0;
    this.patches = 0;
    this.blockedPatches = 0;
    this.elapsedMs = 0;
  }
}
