export class Encounter {
  round = 1;
  complete = false;

  constructor(readonly total: number) {}

  touch(round: number): boolean {
    if (this.complete || round !== this.round) return false;
    if (this.round === this.total) this.complete = true;
    else this.round += 1;
    return true;
  }
}
