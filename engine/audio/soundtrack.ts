import type { SoundtrackId } from "@/types/wrapped";

/**
 * Procedural soundtracks. Every score is synthesized in the browser with the
 * Web Audio API (OfflineAudioContext) so there are no audio assets to fetch:
 * the same generated buffer feeds live preview and the exported video mux.
 */

const SAMPLE_RATE = 44100;
const cache = new Map<string, Promise<AudioBuffer>>();

type OfflineCtor = typeof OfflineAudioContext;

function getOfflineCtor(): OfflineCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { OfflineAudioContext?: OfflineCtor; webkitOfflineAudioContext?: OfflineCtor };
  return w.OfflineAudioContext ?? w.webkitOfflineAudioContext ?? null;
}

export function isAudioSupported(): boolean {
  return typeof window !== "undefined" && (typeof AudioContext !== "undefined" || typeof (window as unknown as { webkitAudioContext?: unknown }).webkitAudioContext !== "undefined");
}

function makeNoiseBuffer(ctx: BaseAudioContext, seconds: number): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * seconds));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    // Slight low-pass smoothing for a warmer noise bed.
    last = last * 0.35 + white * 0.65;
    data[i] = last;
  }
  return buf;
}


interface Rig {
  ctx: OfflineAudioContext;
  dry: GainNode;
  wetSend: GainNode;
  master: GainNode;
  noise: AudioBuffer;
}

function buildRig(ctx: OfflineAudioContext, wetLevel = 0.35, tailSeconds = 2.5): Rig {
  const master = ctx.createGain();
  master.gain.value = 0.85;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -16;
  comp.knee.value = 24;
  comp.ratio.value = 3;
  comp.attack.value = 0.008;
  comp.release.value = 0.25;
  master.connect(comp);
  comp.connect(ctx.destination);

  const dry = ctx.createGain();
  dry.gain.value = 1;
  dry.connect(master);

  // Lightweight feedback-delay reverb: a fraction of the cost of convolution
  // and plenty for a background score.
  const wet = ctx.createGain();
  wet.gain.value = wetLevel;
  const tapA = ctx.createDelay(1);
  tapA.delayTime.value = 0.109;
  const lpA = ctx.createBiquadFilter();
  lpA.type = "lowpass";
  lpA.frequency.value = 2800;
  const fbA = ctx.createGain();
  fbA.gain.value = Math.min(0.52, 0.46 * (tailSeconds / 2.5));
  wet.connect(tapA);
  tapA.connect(lpA);
  lpA.connect(fbA);
  fbA.connect(tapA);
  lpA.connect(master);
  const tapB = ctx.createDelay(1);
  tapB.delayTime.value = 0.163;
  const lpB = ctx.createBiquadFilter();
  lpB.type = "lowpass";
  lpB.frequency.value = 2200;
  const fbB = ctx.createGain();
  fbB.gain.value = Math.min(0.48, 0.4 * (tailSeconds / 2.5));
  wet.connect(tapB);
  tapB.connect(lpB);
  lpB.connect(fbB);
  fbB.connect(tapB);
  lpB.connect(master);

  return { ctx, dry, wetSend: wet, master, noise: makeNoiseBuffer(ctx, 2) };
}

function route(rig: Rig, node: AudioNode, wetAmount = 0): void {
  node.connect(rig.dry);
  if (wetAmount > 0) {
    const send = rig.ctx.createGain();
    send.gain.value = wetAmount;
    node.connect(send);
    send.connect(rig.wetSend);
  }
}

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// ---------------------------------------------------------------------------
// Shared instruments
// ---------------------------------------------------------------------------

function playPad(
  rig: Rig,
  midi: number,
  start: number,
  dur: number,
  gainPeak: number,
  opts: { type?: OscillatorType; cutoff?: number; detune?: number; attack?: number; release?: number; wet?: number } = {},
): void {
  const { ctx } = rig;
  const type = opts.type ?? "sawtooth";
  const cutoff = opts.cutoff ?? 900;
  const attack = opts.attack ?? 0.7;
  const release = opts.release ?? 1.1;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = midiToFreq(midi);
  osc.detune.value = opts.detune ?? 0;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.value = cutoff;
  filter.Q.value = 0.6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), start + attack);
  g.gain.setValueAtTime(Math.max(0.0002, gainPeak), Math.max(start + attack, start + dur - release));
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(filter);
  filter.connect(g);
  route(rig, g, opts.wet ?? 0.5);
  osc.start(start);
  osc.stop(start + dur + 0.05);
}

function playPluck(
  rig: Rig,
  midi: number,
  start: number,
  gainPeak: number,
  dur: number,
  opts: { type?: OscillatorType; cutoff?: number; cutoffEnd?: number; wet?: number; attack?: number; detune?: number } = {},
): void {
  const { ctx } = rig;
  const osc = ctx.createOscillator();
  osc.type = opts.type ?? "triangle";
  osc.frequency.value = midiToFreq(midi);
  osc.detune.value = opts.detune ?? 0;
  const filter = ctx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(opts.cutoff ?? 4200, start);
  filter.frequency.exponentialRampToValueAtTime(opts.cutoffEnd ?? 900, start + dur);
  filter.Q.value = 0.8;
  const g = ctx.createGain();
  const atk = opts.attack ?? 0.004;
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gainPeak), start + atk);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  osc.connect(filter);
  filter.connect(g);
  route(rig, g, opts.wet ?? 0.4);
  osc.start(start);
  osc.stop(start + dur + 0.03);
}

function playKick(rig: Rig, start: number, gainPeak = 0.9): void {
  const { ctx } = rig;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(148, start);
  osc.frequency.exponentialRampToValueAtTime(42, start + 0.12);
  const g = ctx.createGain();
  g.gain.setValueAtTime(gainPeak, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + 0.34);
  osc.connect(g);
  g.connect(rig.dry);
  osc.start(start);
  osc.stop(start + 0.36);
}

function playNoiseHit(
  rig: Rig,
  start: number,
  gainPeak: number,
  dur: number,
  filterType: BiquadFilterType,
  freq: number,
  wet = 0.2,
  q = 0.8,
): void {
  const { ctx } = rig;
  const src = ctx.createBufferSource();
  src.buffer = rig.noise;
  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.frequency.value = freq;
  filter.Q.value = q;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gainPeak, start);
  g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
  src.connect(filter);
  filter.connect(g);
  route(rig, g, wet);
  src.start(start, Math.random() * 1.4);
  src.stop(start + dur + 0.02);
}

function playTimpani(rig: Rig, start: number, midi: number, gainPeak: number): void {
  const { ctx } = rig;
  const osc = ctx.createOscillator();
  osc.type = "sine";
  osc.frequency.setValueAtTime(midiToFreq(midi) * 1.6, start);
  osc.frequency.exponentialRampToValueAtTime(midiToFreq(midi), start + 0.09);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, start);
  g.gain.exponentialRampToValueAtTime(gainPeak, start + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, start + 1.15);
  osc.connect(g);
  route(rig, g, 0.55);
  osc.start(start);
  osc.stop(start + 1.2);
  playNoiseHit(rig, start, gainPeak * 0.28, 0.14, "lowpass", 420, 0.4);
}

// ---------------------------------------------------------------------------
// Composition — "Rewind" (default score; one of five switchable tracks)
// ---------------------------------------------------------------------------

/**
 * One bright, bouncy synth-pop cut that fits a year-in-review story: glossy
 * pads, a plucked arpeggio, a round four-on-the-floor pulse and claps on two
 * and four. 118 BPM in C major: C — G — Am — F.
 */
const WRAPPED_PROGRESSION: number[][] = [
  [48, 55, 60, 64], // C
  [43, 55, 59, 62], // G
  [45, 57, 60, 64], // Am
  [41, 53, 57, 60], // F
];

function composeWrapped(ctx: OfflineAudioContext, duration: number): void {
  const rig = buildRig(ctx, 0.34);
  const bpm = 118;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const bars = Math.ceil(duration / bar) + 1;
  const eighth = beat / 2;
  const sixteenth = beat / 4;

  // Bright arpeggio shape, one octave above the chord tones.
  const arpShape = [0, 1, 2, 3, 2, 1, 2, 3, 0, 2, 1, 3, 2, 1, 3, 2];

  for (let b = 0; b < bars; b++) {
    const barStart = b * bar;
    const chord = WRAPPED_PROGRESSION[b % WRAPPED_PROGRESSION.length];
    const isLastBar = barStart + bar > duration;

    // --- Warm pad bed ------------------------------------------------------
    chord.slice(0, 3).forEach((midi, i) => {
      playPad(rig, midi + 12, barStart, bar + 0.2, 0.036, {
        type: i === 0 ? "triangle" : "sawtooth",
        cutoff: 1500 + i * 280,
        detune: i % 2 === 0 ? -7 : 7,
        attack: 0.18,
        release: 0.4,
        wet: 0.5,
      });
    });

    // --- Bass: bouncing eighth notes on the root, octave lift on the offbeat
    for (let e = 0; e < 8; e++) {
      const t = barStart + e * eighth;
      if (t > duration + 0.2) break;
      const midi = chord[0] - 12 + (e % 4 === 2 ? 12 : 0);
      const accent = e % 4 === 0 ? 0.2 : e % 2 === 0 ? 0.155 : 0.12;
      playPluck(rig, midi, t, accent, eighth * 1.15, {
        type: "triangle",
        cutoff: 720,
        cutoffEnd: 260,
        wet: 0.06,
        attack: 0.006,
      });
    }

    // --- Pluck arpeggio ----------------------------------------------------
    for (let s = 0; s < 16; s++) {
      const t = barStart + s * sixteenth;
      if (t > duration + 0.15) break;
      const idx = arpShape[s];
      const midi = chord[idx % chord.length] + 12 + (s % 8 >= 4 ? 12 : 0);
      const lead = b >= 2;
      if (s % 2 === 0 || b % 2 === 1) {
        playPluck(rig, midi, t, s % 4 === 0 ? 0.062 : 0.044, 0.34, {
          type: s % 4 === 0 ? "triangle" : "square",
          cutoff: 3600,
          cutoffEnd: 1100,
          wet: 0.42,
          attack: 0.004,
        });
      }
      // A second high sparkle enters once the story is under way.
      if (lead && s % 4 === 0) {
        playPluck(rig, midi + 12, t, 0.026, 0.5, {
          type: "sine",
          cutoff: 5200,
          cutoffEnd: 2200,
          wet: 0.6,
          attack: 0.006,
        });
      }
    }

    // --- Drums: four-on-the-floor pulse, claps on 2 & 4, offbeat hats -------
    for (let q = 0; q < 4; q++) {
      const t = barStart + q * beat;
      if (t > duration + 0.15) break;
      playKick(rig, t, 0.78);
      if (q === 1 || q === 3) {
        // Clap: two quick noise bursts plus a snare body.
        playNoiseHit(rig, t, 0.3, 0.16, "bandpass", 1600, 0.32, 0.9);
        playNoiseHit(rig, t + 0.014, 0.22, 0.12, "bandpass", 1900, 0.28, 0.9);
        playPluck(rig, 55, t, 0.07, 0.13, { type: "triangle", cutoff: 1500, cutoffEnd: 320, wet: 0.16 });
      }
      // Offbeat eighth hats + quiet sixteenth shaker.
      playNoiseHit(rig, t + eighth, 0.09, 0.05, "highpass", 7200, 0.08, 0.7);
      playNoiseHit(rig, t + sixteenth * 3, 0.038, 0.03, "highpass", 8400, 0.05, 0.7);
    }

    // A soft open-hat lift at the end of every fourth bar.
    if (b % 4 === 3 && !isLastBar) {
      playNoiseHit(rig, barStart + beat * 3.5, 0.14, 0.34, "highpass", 6200, 0.22, 0.6);
    }
  }

  // --- Opening chime + closing resolution -----------------------------------
  playPluck(rig, 84, 0.02, 0.1, 1.4, { type: "triangle", cutoff: 4200, cutoffEnd: 900, wet: 0.65, attack: 0.01 });
  playPluck(rig, 88, 0.12, 0.08, 1.2, { type: "triangle", cutoff: 4200, cutoffEnd: 900, wet: 0.65, attack: 0.01 });

  // Resolve on a bright C major hit right before the end.
  const finalStart = Math.max(0, duration - 0.95);
  if (duration > 1.6) {
    [60, 64, 67, 72].forEach((midi, i) => {
      playPluck(rig, midi, finalStart + i * 0.035, 0.085, 1.3, {
        type: "triangle",
        cutoff: 3800,
        cutoffEnd: 800,
        wet: 0.65,
        attack: 0.01,
      });
    });
    playKick(rig, finalStart, 0.7);
  }
}

// ---------------------------------------------------------------------------
// Composition — "Neon" — synth wave, arpeggiated chords, tight kick. 120 BPM, Am — F — C — G.
// ---------------------------------------------------------------------------

const NEON_PROGRESSION: number[][] = [
  [45, 52, 57, 60], // Am
  [41, 53, 57, 60], // F
  [48, 55, 60, 64], // C
  [43, 55, 59, 62], // G
];

function composeNeon(ctx: OfflineAudioContext, duration: number): void {
  const rig = buildRig(ctx, 0.38, 1.8);
  const bpm = 120;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const bars = Math.ceil(duration / bar) + 1;
  const eighth = beat / 2;

  for (let b = 0; b < bars; b++) {
    const barStart = b * bar;
    const chord = NEON_PROGRESSION[b % NEON_PROGRESSION.length];
    const isLastBar = barStart + bar > duration;

    for (let e = 0; e < 8; e++) {
      const t = barStart + e * eighth;
      if (t > duration + 0.15) break;
      const idx = e % chord.length;
      const midi = chord[idx] + 12;
      playPluck(rig, midi, t, 0.05, eighth * 1.1, {
        type: "sawtooth",
        cutoff: 4600,
        cutoffEnd: 1400,
        wet: 0.5,
        attack: 0.003,
      });
    }

    for (let q = 0; q < 4; q++) {
      const t = barStart + q * beat;
      if (t > duration + 0.15) break;
      playKick(rig, t, 0.85);
      playPluck(rig, chord[0] - 24, t, 0.16, beat * 0.95, {
        type: "sine",
        cutoff: 260,
        cutoffEnd: 120,
        wet: 0.05,
        attack: 0.004,
      });
    }

    if (!isLastBar) {
      playNoiseHit(rig, barStart + beat * 2, 0.08, 0.4, "highpass", 8000, 0.2, 0.6);
    }
  }

  playPluck(rig, 72, 0.03, 0.06, 1.4, { type: "triangle", cutoff: 5200, cutoffEnd: 1000, wet: 0.6, attack: 0.01 });
  const fstart = Math.max(0, duration - 0.95);
  if (duration > 1.6) {
    [57, 60, 64, 67].forEach((midi, i) => {
      playPluck(rig, midi, fstart + i * 0.04, 0.08, 1.2, { type: "triangle", cutoff: 4200, cutoffEnd: 800, wet: 0.6, attack: 0.01 });
    });
    playKick(rig, fstart, 0.75);
  }
}

// ---------------------------------------------------------------------------
// Composition — "Hyper" — fast, bright, maximalist. 150 BPM, C — G — Am — F.
// ---------------------------------------------------------------------------

const HYPER_PROGRESSION: number[][] = [
  [48, 55, 60, 64], // C
  [43, 55, 59, 62], // G
  [45, 57, 60, 64], // Am
  [41, 53, 57, 60], // F
];

function composeHyper(ctx: OfflineAudioContext, duration: number): void {
  const rig = buildRig(ctx, 0.42, 1.4);
  const bpm = 150;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const bars = Math.ceil(duration / bar) + 1;
  const sixteenth = beat / 4;

  const arpShape = [0, 2, 1, 3, 0, 3, 1, 2, 2, 0, 3, 1];

  for (let b = 0; b < bars; b++) {
    const barStart = b * bar;
    const chord = HYPER_PROGRESSION[b % HYPER_PROGRESSION.length];
    const isLastBar = barStart + bar > duration;

    for (let s = 0; s < 16; s++) {
      const t = barStart + s * sixteenth;
      if (t > duration + 0.12) break;
      const midi = chord[arpShape[s % arpShape.length] % chord.length] + 12 + (s % 4 < 2 ? 12 : 0);
      playPluck(rig, midi, t, s % 4 === 0 ? 0.05 : 0.032, 0.26, {
        type: s % 2 === 0 ? "triangle" : "square",
        cutoff: 5400,
        cutoffEnd: 900,
        wet: 0.45,
        attack: 0.002,
      });
    }

    for (let q = 0; q < 4; q++) {
      const t = barStart + q * beat;
      if (t > duration + 0.12) break;
      playKick(rig, t, 0.82);
    }

    if (!isLastBar) {
      playNoiseHit(rig, barStart + beat, 0.25, 0.14, "bandpass", 2200, 0.3, 0.9);
      playNoiseHit(rig, barStart + beat * 3, 0.25, 0.14, "bandpass", 2400, 0.3, 0.9);
    }
  }

  playPluck(rig, 84, 0.02, 0.04, 1.3, { type: "square", cutoff: 6000, cutoffEnd: 1000, wet: 0.6, attack: 0.002 });
  const hstart = Math.max(0, duration - 0.95);
  if (duration > 1.6) {
    [60, 64, 67, 72].forEach((midi, i) => {
      playPluck(rig, midi, hstart + i * 0.025, 0.09, 1.4, { type: "square", cutoff: 4800, cutoffEnd: 700, wet: 0.6, attack: 0.002 });
    });
    playKick(rig, hstart, 0.8);
  }
}

// ---------------------------------------------------------------------------
// Composition — "Sunrise" — festival house: bright arp, four-on-the-floor. 118 BPM, F — C — G — Am.
// ---------------------------------------------------------------------------

const SUNRISE_PROGRESSION: number[][] = [
  [41, 53, 57, 60], // F
  [48, 55, 60, 64], // C
  [43, 55, 59, 62], // G
  [45, 57, 60, 64], // Am
];

function composeSunrise(ctx: OfflineAudioContext, duration: number): void {
  const rig = buildRig(ctx, 0.44, 2.0);
  const bpm = 118;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const bars = Math.ceil(duration / bar) + 1;
  const eighth = beat / 2;
  const sixteenth = beat / 4;

  for (let b = 0; b < bars; b++) {
    const barStart = b * bar;
    const chord = SUNRISE_PROGRESSION[b % SUNRISE_PROGRESSION.length];
    const isLastBar = barStart + bar > duration;

    // Warm pad bed.
    chord.slice(0, 3).forEach((midi, i) => {
      playPad(rig, midi + 12, barStart, bar + 0.2, 0.03, {
        type: i === 0 ? "triangle" : "sawtooth",
        cutoff: 1500 + i * 260,
        detune: i % 2 === 0 ? -6 : 6,
        attack: 0.3,
        release: 0.4,
        wet: 0.5,
      });
    });

    // Rising eighth-note arp.
    for (let e = 0; e < 8; e++) {
      const t = barStart + e * eighth;
      if (t > duration + 0.15) break;
      const midi = chord[e % chord.length] + 24;
      playPluck(rig, midi, t, e % 2 === 0 ? 0.05 : 0.034, 0.3, {
        type: "triangle",
        cutoff: 5200,
        cutoffEnd: 1200,
        wet: 0.42,
        attack: 0.003,
      });
    }

    // Four-on-the-floor + claps + offbeat hats.
    for (let q = 0; q < 4; q++) {
      const t = barStart + q * beat;
      if (t > duration + 0.15) break;
      playKick(rig, t, 0.78);
      if (q === 1 || q === 3) {
        playNoiseHit(rig, t, 0.24, 0.14, "bandpass", 1800, 0.3, 0.9);
      }
      playNoiseHit(rig, t + eighth, 0.08, 0.05, "highpass", 7600, 0.08, 0.7);
    }

    // Bouncing bass on the root.
    for (let e = 0; e < 8; e++) {
      const t = barStart + e * eighth;
      if (t > duration + 0.15) break;
      playPluck(rig, chord[0] - 12 + (e % 4 === 2 ? 12 : 0), t, e % 4 === 0 ? 0.16 : 0.1, eighth * 1.1, {
        type: "triangle",
        cutoff: 680,
        cutoffEnd: 240,
        wet: 0.05,
        attack: 0.005,
      });
    }

    // Open hat lift each fourth bar.
    if (b % 4 === 3 && !isLastBar) {
      playNoiseHit(rig, barStart + beat * 3.5, 0.12, 0.3, "highpass", 6400, 0.2, 0.6);
    }
  }

  playPluck(rig, 72, 0.02, 0.07, 1.3, { type: "triangle", cutoff: 4600, cutoffEnd: 900, wet: 0.6, attack: 0.01 });
  const sstart = Math.max(0, duration - 0.95);
  if (duration > 1.6) {
    [53, 57, 60, 65].forEach((midi, i) => {
      playPluck(rig, midi, sstart + i * 0.04, 0.08, 1.2, { type: "triangle", cutoff: 4000, cutoffEnd: 800, wet: 0.6, attack: 0.01 });
    });
    playKick(rig, sstart, 0.7);
  }
}

// ---------------------------------------------------------------------------
// Composition — "Midnight" — dark driving synth: square arp, deep sub. 122 BPM, Am — F — C — G.
// ---------------------------------------------------------------------------

const MIDNIGHT_PROGRESSION: number[][] = [
  [45, 52, 57, 60], // Am
  [41, 53, 57, 60], // F
  [48, 55, 60, 64], // C
  [43, 55, 59, 62], // G
];

function composeMidnight(ctx: OfflineAudioContext, duration: number): void {
  const rig = buildRig(ctx, 0.4, 2.4);
  const bpm = 122;
  const beat = 60 / bpm;
  const bar = beat * 4;
  const bars = Math.ceil(duration / bar) + 1;
  const sixteenth = beat / 4;

  const shape = [0, 1, 2, 3, 2, 1, 0, 2, 3, 1, 2, 0, 3, 2, 1, 0];

  for (let b = 0; b < bars; b++) {
    const barStart = b * bar;
    const chord = MIDNIGHT_PROGRESSION[b % MIDNIGHT_PROGRESSION.length];

    // Dark low pad.
    chord.slice(0, 3).forEach((midi, i) => {
      playPad(rig, midi, barStart, bar + 0.3, 0.026, {
        type: "sawtooth",
        cutoff: 800 + i * 160,
        detune: i % 2 === 0 ? -5 : 5,
        attack: 0.4,
        release: 0.4,
        wet: 0.55,
      });
    });

    // Driving square arp on sixteenths.
    for (let x = 0; x < 16; x++) {
      const t = barStart + x * sixteenth;
      if (t > duration + 0.12) break;
      const midi = chord[shape[x] % chord.length] + 12;
      playPluck(rig, midi, t, x % 4 === 0 ? 0.045 : 0.028, 0.2, {
        type: "square",
        cutoff: 4200,
        cutoffEnd: 900,
        wet: 0.4,
        attack: 0.002,
      });
    }

    // Kick every beat + deep sub.
    for (let q = 0; q < 4; q++) {
      const t = barStart + q * beat;
      if (t > duration + 0.12) break;
      playKick(rig, t, 0.8);
      playPluck(rig, chord[0] - 24, t, 0.15, beat * 0.9, {
        type: "sine",
        cutoff: 240,
        cutoffEnd: 100,
        wet: 0.04,
        attack: 0.004,
      });
    }

    // Snare on 2 & 4.
    if (barStart + bar <= duration) {
      playNoiseHit(rig, barStart + beat, 0.2, 0.12, "bandpass", 2100, 0.3, 0.9);
      playNoiseHit(rig, barStart + beat * 3, 0.2, 0.12, "bandpass", 2100, 0.3, 0.9);
    }
  }

  playPluck(rig, 45, 0.03, 0.09, 1.2, { type: "square", cutoff: 3600, cutoffEnd: 700, wet: 0.55, attack: 0.01 });
  const mstart = Math.max(0, duration - 0.95);
  if (duration > 1.6) {
    [45, 48, 52, 57].forEach((midi, i) => {
      playPluck(rig, midi, mstart + i * 0.05, 0.08, 1.3, { type: "triangle", cutoff: 3800, cutoffEnd: 700, wet: 0.6, attack: 0.01 });
    });
    playKick(rig, mstart, 0.7);
  }
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/** Normalize loudness and add gentle fades at both ends of the timeline. */
function polishBuffer(buffer: AudioBuffer, duration: number): void {
  const chans = buffer.numberOfChannels;
  const fadeIn = Math.min(0.25, duration * 0.08);
  const fadeOut = Math.min(1.4, duration * 0.2);
  const sr = buffer.sampleRate;
  let peak = 0;
  for (let ch = 0; ch < chans; ch++) {
    const d = buffer.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const a = Math.abs(d[i]);
      if (a > peak) peak = a;
    }
  }
  const target = 0.86;
  const gain = peak > 0.001 ? Math.min(2.4, target / peak) : 1;
  for (let ch = 0; ch < chans; ch++) {
    const d = buffer.getChannelData(ch);
    for (let i = 0; i < d.length; i++) {
      const t = i / sr;
      let env = 1;
      if (t < fadeIn) env = t / fadeIn;
      const fromEnd = duration - t;
      if (fromEnd < fadeOut) env = Math.min(env, Math.max(0, fromEnd / fadeOut));
      // Soft clip.
      const v = d[i] * gain * env;
      d[i] = Math.tanh(v * 1.15) / Math.tanh(1.15);
    }
  }
}

const COMPOSERS: Record<Exclude<SoundtrackId, "none">, (ctx: OfflineAudioContext, duration: number) => void> = {
  wrapped: composeWrapped,
  neon: composeNeon,
  hyper: composeHyper,
  sunrise: composeSunrise,
  midnight: composeMidnight,
};

export async function renderSoundtrack(id: SoundtrackId, duration: number): Promise<AudioBuffer | null> {
  if (id === "none") return null;
  const dur = Math.max(1, Math.min(120, duration));
  const key = `${id}:${dur.toFixed(2)}`;
  const existing = cache.get(key);
  if (existing) return existing;

  const Ctor = getOfflineCtor();
  if (!Ctor) return null;

  const promise = (async () => {
    const frames = Math.ceil((dur + 0.25) * SAMPLE_RATE);
    const ctx = new Ctor(2, frames, SAMPLE_RATE);
    COMPOSERS[id](ctx, dur);
    const rendered = await ctx.startRendering();
    // Trim/pad to the requested duration so A/V stay in lockstep on export.
    const exactFrames = Math.max(1, Math.ceil(dur * SAMPLE_RATE));
    const out = new AudioBuffer({ length: exactFrames, numberOfChannels: 2, sampleRate: SAMPLE_RATE });
    for (let ch = 0; ch < 2; ch++) {
      const src = rendered.getChannelData(ch);
      const dst = out.getChannelData(ch);
      dst.set(src.subarray(0, Math.min(src.length, exactFrames)));
    }
    polishBuffer(out, dur);
    return out;
  })();

  // Don't cache failures forever.
  promise.catch(() => cache.delete(key));
  cache.set(key, promise);
  return promise;
}

export function clearSoundtrackCache(): void {
  cache.clear();
}

/**
 * Realtime preview player. Plays the same offline-rendered buffer that export
 * muxes, driven by an AudioContext so pauses/seek/volume stay sample-accurate.
 */
export class SoundtrackPlayer {
  private ctx: AudioContext | null = null;
  private source: AudioBufferSourceNode | null = null;
  private gain: GainNode | null = null;
  private buffer: AudioBuffer | null = null;
  private bufferKey = "";
  private loadingKey = "";
  private loadingPromise: Promise<AudioBuffer | null> | null = null;
  private playing = false;
  private startedAt = 0;
  private startOffset = 0;
  private volume = 0.8;
  private onEnded: (() => void) | null = null;

  setOnEnded(cb: (() => void) | null): void {
    this.onEnded = cb;
  }

  private ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    if (!this.ctx) {
      const w = window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext };
      const Ctor = w.AudioContext ?? w.webkitAudioContext;
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
      } catch {
        return null;
      }
    }
    return this.ctx;
  }

  async load(id: SoundtrackId, duration: number): Promise<AudioBuffer | null> {
    const key = `${id}:${duration.toFixed(2)}`;
    if (this.buffer && this.bufferKey === key) return this.buffer;
    if (id === "none") {
      this.buffer = null;
      this.bufferKey = key;
      return null;
    }
    // Compose once even if several chapter skips ask for the score at the same time.
    if (this.loadingPromise && this.loadingKey === key) return this.loadingPromise;
    this.loadingKey = key;
    const pending: Promise<AudioBuffer | null> = renderSoundtrack(id, duration)
      .then((buffer) => {
        if (this.loadingPromise === pending) {
          this.loadingPromise = null;
          this.loadingKey = "";
          if (buffer) {
            this.buffer = buffer;
            this.bufferKey = key;
          }
        }
        return buffer;
      })
      .catch((err) => {
        if (this.loadingPromise === pending) {
          this.loadingPromise = null;
          this.loadingKey = "";
        }
        throw err;
      });
    this.loadingPromise = pending;
    return pending;
  }

  get isPlaying(): boolean {
    return this.playing;
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.gain && this.ctx) {
      this.gain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.03);
    }
  }

  /** Current playback position in seconds derived from the audio clock. */
  get currentTime(): number {
    if (!this.playing || !this.ctx) return this.startOffset;
    return this.startOffset + (this.ctx.currentTime - this.startedAt);
  }

  async play(offset: number, volume?: number): Promise<boolean> {
    const ctx = this.ensureContext();
    if (!ctx) return false;
    if (volume != null) this.volume = Math.max(0, Math.min(1, volume));
    try {
      if (ctx.state === "suspended") {
        // Autoplay policies keep the context suspended until a user gesture.
        // Race the resume so a blocked autoplay attempt fails cleanly instead
        // of starting a stale buffer whenever the context eventually wakes up.
        const resumed = await Promise.race([
          ctx.resume().then(() => ctx.state === "running"),
          new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1500)),
        ]);
        if (!resumed) return false;
      }
    } catch {
      return false;
    }
    this.stopSource();
    this.startOffset = Math.max(0, offset);
    this.startedAt = ctx.currentTime;
    if (!this.buffer) {
      // "No score": still run the clock so callers can sync UI.
      this.playing = true;
      return true;
    }
    const source = ctx.createBufferSource();
    source.buffer = this.buffer;
    const gain = ctx.createGain();
    gain.gain.value = this.volume;
    source.connect(gain);
    gain.connect(ctx.destination);
    source.onended = () => {
      if (this.source === source) {
        this.playing = false;
        this.source = null;
        this.onEnded?.();
      }
    };
    this.source = source;
    this.gain = gain;
    this.playing = true;
    try {
      source.start(0, Math.min(this.startOffset, Math.max(0, this.buffer.duration - 0.01)));
    } catch {
      this.playing = false;
      return false;
    }
    return true;
  }

  private stopSource(): void {
    if (this.source) {
      const src = this.source;
      this.source = null;
      src.onended = null;
      try {
        src.stop();
      } catch {
        // already stopped
      }
      try {
        src.disconnect();
      } catch {
        // ignore
      }
    }
    if (this.gain) {
      try {
        this.gain.disconnect();
      } catch {
        // ignore
      }
      this.gain = null;
    }
  }

  pause(): void {
    if (this.ctx && this.playing) {
      this.startOffset = this.currentTime;
    }
    this.stopSource();
    this.playing = false;
  }

  stop(): void {
    this.stopSource();
    this.playing = false;
    this.startOffset = 0;
  }

  dispose(): void {
    this.stop();
    this.buffer = null;
    this.bufferKey = "";
    this.loadingPromise = null;
    this.loadingKey = "";
    if (this.ctx) {
      try {
        void this.ctx.close();
      } catch {
        // ignore
      }
      this.ctx = null;
    }
  }
}
