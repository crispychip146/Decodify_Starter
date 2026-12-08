export class BreakpointMeter {
  active = false;
  remainingMs: number;

  constructor(
    readonly maxMs = 3200,
    readonly rechargeRate = 0.45,
  ) {
    this.remainingMs = maxMs;
  }

  get ratio(): number {
    return this.maxMs > 0 ? Math.max(0, Math.min(1, this.remainingMs / this.maxMs)) : 0;
  }

  toggle(): boolean {
    if (this.active) {
      this.active = false;
      return false;
    }
    if (this.remainingMs < 250) return false;
    this.active = true;
    return true;
  }

  setActive(next: boolean): void {
    if (next && this.remainingMs < 250) return;
    this.active = next;
  }

  update(deltaMs: number): boolean {
    const dt = Math.max(0, Math.min(deltaMs, 100));
    if (this.active) {
      this.remainingMs = Math.max(0, this.remainingMs - dt);
      if (this.remainingMs === 0) {
        this.active = false;
      }
    } else {
      this.remainingMs = Math.min(this.maxMs, this.remainingMs + dt * this.rechargeRate);
    }
    return this.active;
  }

  reset(): void {
    this.active = false;
    this.remainingMs = this.maxMs;
  }
}
