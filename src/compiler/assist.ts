const ASSIST_KEY = 'decodify.assist.v1';

export interface AssistSettings {
  reducedEffects: boolean;
  extendedReach: boolean;
  crtScanlines: boolean;
  highContrast: boolean;
  ghostEnabled: boolean;
}

const defaults = (): AssistSettings => ({
  reducedEffects: false,
  extendedReach: false,
  crtScanlines: false,
  highContrast: false,
  ghostEnabled: true,
});

const state: AssistSettings = loadAssist();

function loadAssist(): AssistSettings {
  try {
    if (typeof window === 'undefined' || typeof localStorage === 'undefined') return defaults();
    const raw = localStorage.getItem(ASSIST_KEY);
    if (!raw) return defaults();
    const parsed = JSON.parse(raw) as Partial<AssistSettings>;
    return {
      reducedEffects: parsed.reducedEffects === true,
      extendedReach: parsed.extendedReach === true,
      crtScanlines: parsed.crtScanlines === true,
      highContrast: parsed.highContrast === true,
      ghostEnabled: parsed.ghostEnabled !== false,
    };
  } catch {
    return defaults();
  }
}

function saveAssist(): void {
  try {
    if (typeof window !== 'undefined' && typeof localStorage !== 'undefined') {
      localStorage.setItem(ASSIST_KEY, JSON.stringify(state));
    }
  } catch {
    // Private browsing or Node tests.
  }
}

export function getAssist(): Readonly<AssistSettings> {
  return state;
}

export function toggleReducedEffects(): boolean {
  state.reducedEffects = !state.reducedEffects;
  saveAssist();
  return state.reducedEffects;
}

export function toggleExtendedReach(): boolean {
  state.extendedReach = !state.extendedReach;
  saveAssist();
  return state.extendedReach;
}

export function toggleCrtScanlines(): boolean {
  state.crtScanlines = !state.crtScanlines;
  saveAssist();
  return state.crtScanlines;
}

export function toggleHighContrast(): boolean {
  state.highContrast = !state.highContrast;
  saveAssist();
  return state.highContrast;
}

export function toggleGhostEnabled(): boolean {
  state.ghostEnabled = !state.ghostEnabled;
  saveAssist();
  return state.ghostEnabled;
}

export function patchReachMultiplier(): number {
  return state.extendedReach ? 1.5 : 1;
}

export function resetAssist(): void {
  Object.assign(state, defaults());
  saveAssist();
}
