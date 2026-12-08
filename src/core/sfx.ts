import { bus } from '@/core/EventBus';

export type Sound =
  | 'SOLID'
  | 'BOUNCE'
  | 'PHASE'
  | 'reject'
  | 'jump'
  | 'coin'
  | 'death'
  | 'clear'
  | 'checkpoint'
  | 'core'
  | 'undo'
  | 'link'
  | 'ttl'
  | 'ui';

type Note = {
  from: number;
  to: number;
  time: number;
  wave: OscillatorType;
  vol?: number;
  at?: number;
};

const notes: Record<Sound, Note[]> = {
  SOLID: [
    { from: 196, to: 196, time: 0.14, wave: 'square', vol: 0.05 },
    { from: 247, to: 247, time: 0.15, wave: 'square', vol: 0.038, at: 0.03 },
  ],
  BOUNCE: [{ from: 310, to: 860, time: 0.2, wave: 'sine', vol: 0.08 }],
  PHASE: [
    { from: 1160, to: 920, time: 0.16, wave: 'triangle', vol: 0.048 },
    { from: 1220, to: 1360, time: 0.18, wave: 'triangle', vol: 0.038, at: 0.03 },
  ],
  undo: [
    { from: 660, to: 420, time: 0.11, wave: 'triangle', vol: 0.055 },
    { from: 420, to: 280, time: 0.1, wave: 'triangle', vol: 0.045, at: 0.05 },
  ],
  link: [
    { from: 587, to: 880, time: 0.12, wave: 'sine', vol: 0.06 },
    { from: 880, to: 1175, time: 0.14, wave: 'sine', vol: 0.05, at: 0.06 },
  ],
  ttl: [{ from: 460, to: 210, time: 0.13, wave: 'triangle', vol: 0.042 }],
  ui: [{ from: 640, to: 720, time: 0.04, wave: 'sine', vol: 0.032 }],
  reject: [{ from: 130, to: 85, time: 0.11, wave: 'sawtooth', vol: 0.05 }],
  jump: [{ from: 220, to: 370, time: 0.08, wave: 'triangle', vol: 0.042 }],
  coin: [{ from: 760, to: 1040, time: 0.09, wave: 'sine', vol: 0.06 }],
  death: [{ from: 320, to: 72, time: 0.25, wave: 'triangle', vol: 0.075 }],
  clear: [
    { from: 392, to: 392, time: 0.13, wave: 'triangle', vol: 0.07 },
    { from: 494, to: 494, time: 0.14, wave: 'triangle', vol: 0.07, at: 0.09 },
    { from: 659, to: 659, time: 0.24, wave: 'triangle', vol: 0.075, at: 0.19 },
  ],
  checkpoint: [
    { from: 440, to: 620, time: 0.14, wave: 'sine', vol: 0.07 },
    { from: 700, to: 700, time: 0.16, wave: 'sine', vol: 0.065, at: 0.085 },
  ],
  core: [
    { from: 523, to: 523, time: 0.11, wave: 'triangle', vol: 0.075 },
    { from: 659, to: 659, time: 0.12, wave: 'triangle', vol: 0.075, at: 0.075 },
    { from: 784, to: 1046, time: 0.2, wave: 'sine', vol: 0.08, at: 0.15 },
  ],
};

const DUCK_SOUNDS = new Set<Sound>([
  'SOLID',
  'BOUNCE',
  'PHASE',
  'undo',
  'link',
  'core',
  'checkpoint',
  'clear',
]);

const MUTE_KEY = 'decodify.muted.v1';
let context: AudioContext | undefined;
let muted = false;
let duckUntil = 0;

export function isMuted(): boolean {
  return muted;
}

function unlockAudio(): void {
  if (muted) return;
  try {
    const ctor =
      window.AudioContext ??
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!ctor) return;
    context ??= new ctor();
    if (context.state === 'suspended') void context.resume().catch(() => undefined);
  } catch {
    // In a restricted browser the game can continue silently.
  }
}

export function playSound(name: Sound): void {
  if (muted || !context || context.state !== 'running') return;
  const now = context.currentTime;
  if (DUCK_SOUNDS.has(name)) {
    duckUntil = Math.max(duckUntil, now + 0.45);
  }
  for (const note of notes[name]) {
    const start = now + (note.at ?? 0);
    const stop = start + note.time;
    const oscillator = context.createOscillator();
    const envelope = context.createGain();
    oscillator.type = note.wave;
    oscillator.frequency.setValueAtTime(note.from, start);
    oscillator.frequency.exponentialRampToValueAtTime(note.to, stop);
    envelope.gain.setValueAtTime(0.001, start);
    envelope.gain.linearRampToValueAtTime(note.vol ?? 0.065, start + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.001, stop);
    oscillator.connect(envelope).connect(context.destination);
    oscillator.addEventListener(
      'ended',
      () => {
        oscillator.disconnect();
        envelope.disconnect();
      },
      { once: true },
    );
    oscillator.start(start);
    oscillator.stop(stop + 0.01);
  }
}

export function installSound(): void {
  try {
    muted = localStorage.getItem(MUTE_KEY) === '1';
  } catch {
    /* Storage is optional. */
  }
  window.addEventListener('pointerdown', unlockAudio);
  window.addEventListener('keydown', (event) => {
    if (event.code === 'KeyM' && !event.repeat) {
      muted = !muted;
      try {
        localStorage.setItem(MUTE_KEY, muted ? '1' : '0');
      } catch {
        /* Use in-memory mute. */
      }
      bus.emit('toast', { text: muted ? 'Sound muted' : 'Sound on' });
      bus.emit('assist:changed', {});
    }
    unlockAudio();
  });
  bus.on('patch:applied', ({ token }) => playSound(token));
  bus.on('patch:rejected', () => playSound('reject'));
  bus.on('checkpoint:saved', () => playSound('checkpoint'));
}

let musicTimer: ReturnType<typeof setInterval> | undefined;
let musicStep = 0;
let musicLayers = 0;
let musicTempoMs = 260;

const BASS_NOTES = [110, 110, 130.81, 146.83, 110, 110, 164.81, 146.83];
const ARP_NOTES = [220, 261.63, 329.63, 392.0, 440, 392.0, 329.63, 293.66];

function tickMusic(): void {
  if (muted || !context || context.state !== 'running') return;
  const now = context.currentTime;
  const duck = now < duckUntil ? 0.62 : 1;
  const bassFreq = BASS_NOTES[musicStep % BASS_NOTES.length]!;
  const playLayer = (freq: number, wave: OscillatorType, vol: number, dur: number) => {
    if (!context) return;
    const osc = context.createOscillator();
    const gain = context.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0005, now);
    gain.gain.linearRampToValueAtTime(vol * duck, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0005, now + dur);
    osc.connect(gain).connect(context.destination);
    osc.addEventListener(
      'ended',
      () => {
        osc.disconnect();
        gain.disconnect();
      },
      { once: true },
    );
    osc.start(now);
    osc.stop(now + dur + 0.01);
  };

  playLayer(bassFreq, 'triangle', 0.022, 0.17);
  if (musicLayers >= 1 && musicStep % 2 === 0) {
    playLayer(ARP_NOTES[musicStep % ARP_NOTES.length]!, 'sine', 0.015, 0.13);
  }
  if (musicLayers >= 3 && musicStep % 4 === 2) {
    playLayer(ARP_NOTES[musicStep % ARP_NOTES.length]! * 1.5, 'sine', 0.01, 0.11);
  }
  musicStep += 1;
}

export function startMusic(layers = 0, tempoMs = 260): void {
  musicLayers = layers;
  musicTempoMs = Math.max(150, Math.min(340, tempoMs));
  if (musicTimer) clearInterval(musicTimer);
  musicTimer = setInterval(tickMusic, musicTempoMs);
}

export function setMusicState(layers: number, tempoMs = musicTempoMs): void {
  const clamped = Math.max(150, Math.min(340, tempoMs));
  musicLayers = layers;
  if (clamped !== musicTempoMs && musicTimer) {
    musicTempoMs = clamped;
    clearInterval(musicTimer);
    musicTimer = setInterval(tickMusic, musicTempoMs);
  }
}

export function stopMusic(): void {
  if (musicTimer) {
    clearInterval(musicTimer);
    musicTimer = undefined;
  }
}
