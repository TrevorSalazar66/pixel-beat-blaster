// 8-bit style synthesis with the Web Audio API (no external audio files).
// Uses shared reusable DSP buses and cached noise buffer to prevent WebAudio node leaks on mobile.

export type TrackId = "kick" | "snare" | "hat" | "synth";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let driveBus1: AudioNode | null = null;
let driveBus2: AudioNode | null = null;
let cachedNoise: AudioBuffer | null = null;

/** Curva de distorcao (drive) usada nas variacoes B e C (calculada uma unica vez). */
function makeDriveCurve(amount: number) {
  const n = 512;
  const curve = new Float32Array(n);
  const k = amount * 60;
  for (let i = 0; i < n; i++) {
    const x = (i * 2) / n - 1;
    curve[i] = ((1 + k) * x) / (1 + k * Math.abs(x));
  }
  return curve;
}

const DRIVE_CURVE_1 = makeDriveCurve(0.35);
const DRIVE_CURVE_2 = makeDriveCurve(0.8);

function initBuses(ac: AudioContext, dest: AudioNode) {
  const s1 = ac.createWaveShaper();
  s1.curve = DRIVE_CURVE_1;
  s1.oversample = "none";
  const t1 = ac.createBiquadFilter();
  t1.type = "highshelf";
  t1.frequency.value = 2600;
  t1.gain.value = 5;
  const g1 = ac.createGain();
  g1.gain.value = 0.78;
  s1.connect(t1).connect(g1).connect(dest);
  driveBus1 = s1;

  const s2 = ac.createWaveShaper();
  s2.curve = DRIVE_CURVE_2;
  s2.oversample = "none";
  const t2 = ac.createBiquadFilter();
  t2.type = "lowpass";
  t2.frequency.value = 1500;
  const g2 = ac.createGain();
  g2.gain.value = 0.7;
  s2.connect(t2).connect(g2).connect(dest);
  driveBus2 = s2;

  const len = Math.floor(ac.sampleRate * 0.35);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  cachedNoise = buf;
}

export function getAudio(): AudioContext {
  if (!ctx) {
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.28;
    master.connect(ctx.destination);
    initBuses(ctx, master);
  }
  if (ctx.state === "suspended") void ctx.resume();
  return ctx;
}

function variantBus(variant: 0 | 1 | 2): AudioNode {
  getAudio();
  if (variant === 1 && driveBus1) return driveBus1;
  if (variant === 2 && driveBus2) return driveBus2;
  return master as AudioNode;
}

export function playTrack(track: TrackId, time?: number, variant: 0 | 1 | 2 = 0) {
  try {
    const ac = getAudio();
    if (ac.state !== "running") return;
    const t = Math.max(ac.currentTime, time ?? ac.currentTime);
    const dest = variantBus(variant);

    if (track === "kick") {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      osc.type = variant === 2 ? "sawtooth" : "square";
      osc.frequency.setValueAtTime(variant === 1 ? 200 : variant === 2 ? 130 : 160, t);
      osc.frequency.exponentialRampToValueAtTime(
        variant === 2 ? 28 : 40,
        t + (variant === 1 ? 0.1 : 0.16),
      );
      g.gain.setValueAtTime(0.9, t);
      g.gain.exponentialRampToValueAtTime(
        0.001,
        t + (variant === 1 ? 0.12 : variant === 2 ? 0.26 : 0.18),
      );
      osc.connect(g).connect(dest);
      osc.start(t);
      osc.stop(t + 0.3);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
      };
      return;
    }

    if (track === "snare" || track === "hat") {
      if (!cachedNoise) return;
      const isSnare = track === "snare";
      const src = ac.createBufferSource();
      src.buffer = cachedNoise;
      src.playbackRate.value = variant === 2 ? 0.72 : variant === 1 ? 1.25 : 1;
      const filter = ac.createBiquadFilter();
      filter.type = variant === 2 ? "bandpass" : "highpass";
      filter.frequency.value = isSnare ? (variant === 2 ? 700 : 1200) : variant === 2 ? 3200 : 6000;
      if (variant === 2) filter.Q.value = 2.5;
      const g = ac.createGain();
      const dur = isSnare ? (variant === 2 ? 0.28 : 0.18) : 0.06;
      g.gain.setValueAtTime(isSnare ? 0.6 : 0.3, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      src.connect(filter).connect(g).connect(dest);
      src.start(t, 0, dur + 0.04);
      src.onended = () => {
        src.disconnect();
        filter.disconnect();
        g.disconnect();
      };
      return;
    }

    // synth: short arpeggio blip
    const notes =
      variant === 1
        ? [659.25, 987.77, 1318.5]
        : variant === 2
          ? [130.81, 98, 65.41]
          : [523.25, 784, 1046.5];
    notes.forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      const nt = t + i * 0.045;
      const dur = variant === 2 ? 0.28 : 0.12;
      osc.type = variant === 2 ? "sawtooth" : variant === 1 ? "square" : "triangle";
      osc.frequency.setValueAtTime(f, nt);
      g.gain.setValueAtTime(0.0001, nt);
      g.gain.linearRampToValueAtTime(variant === 2 ? 0.55 : 0.45, nt + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, nt + dur);
      osc.connect(g).connect(dest);
      osc.start(nt);
      osc.stop(nt + dur + 0.03);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
      };
    });
  } catch {
    /* ignore transient WebAudio scheduling errors */
  }
}

/** Death: synth slowing down with a pitch-bend downwards. */
export function playDeath() {
  try {
    const ac = getAudio();
    if (ac.state !== "running") return;
    const t = ac.currentTime;
    const dest = master as AudioNode;
    [220, 165, 110].forEach((f, i) => {
      const osc = ac.createOscillator();
      const g = ac.createGain();
      const nt = t + i * 0.18;
      osc.type = "square";
      osc.frequency.setValueAtTime(f, nt);
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, f / 6), nt + 0.9);
      g.gain.setValueAtTime(0.35, nt);
      g.gain.exponentialRampToValueAtTime(0.001, nt + 1.1);
      osc.connect(g).connect(dest);
      osc.start(nt);
      osc.stop(nt + 1.15);
      osc.onended = () => {
        osc.disconnect();
        g.disconnect();
      };
    });
  } catch {
    /* ignore */
  }
}

/** Master volume (0 – 1). */
export function setMasterVolume(v: number) {
  try {
    getAudio();
    if (master) master.gain.value = Math.max(0, Math.min(1, v));
  } catch {
    /* ignore */
  }
}
