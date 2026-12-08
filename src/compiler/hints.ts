import type { PatchVerdict } from './patchRules';

export function chooseHint(levelId: string, label: string | undefined, view: PatchVerdict): string {
  if (view.verdict === 'blocked')
    return 'Step out of the target, then patch it solid from the edge.';
  if (label?.includes('Gate') || label?.includes('Shield'))
    return 'Select 3 (PHASE), face the gate, then press E.';
  if (label?.includes('Plate')) return 'Select 2 (BOUNCE), press E, then step onto the plate.';
  if (label?.includes('Cloud') || label?.includes('Corruption')) {
    return 'Select 1 (SOLID) to cross, or 2 (BOUNCE) when your next landing is above you.';
  }
  if (levelId === '1-4')
    return 'Follow the coins up. A cyan platform is solid. Green arrows mean it will launch you.';
  if (levelId === '1-5')
    return 'Follow the lit core nodes. Scan the next obstruction with 1, 2, or 3.';
  return 'Face a bracketed object. 1 = SOLID, 2 = BOUNCE, 3 = PHASE. Press E to apply.';
}
