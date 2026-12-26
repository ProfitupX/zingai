import fs from 'fs';
import path from 'path';
import { CustomBgmSpec, CustomSfxSpec } from '../src/types/timeline';

const SAMPLE_RATE = 44100;

function writeWav(filePath: string, samples: Float32Array) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const numSamples = samples.length;
  const buffer = Buffer.alloc(44 + numSamples * 2);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + numSamples * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(1, 22);
  buffer.writeUInt32LE(SAMPLE_RATE, 24);
  buffer.writeUInt32LE(SAMPLE_RATE * 2, 28);
  buffer.writeUInt16LE(2, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(numSamples * 2, 40);

  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    buffer.writeInt16LE(Math.round(clamped * 32767), 44 + i * 2);
  }
  fs.writeFileSync(filePath, buffer);
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Synthesizes a completely unique SFX WAV directly from Gemini's custom synthesis recipe.
 */
export function synthesizeCustomSfx(spec: CustomSfxSpec, outPath: string): string {
  const durSec = Math.max(0.08, Math.min(1.2, (spec.durationMs || 320) / 1000));
  const n = Math.floor(SAMPLE_RATE * durSec);
  const out = new Float32Array(n);

  const fStart = Math.max(35, Math.min(6000, spec.startFreqHz || 420));
  const fEnd = Math.max(35, Math.min(6000, spec.endFreqHz || 110));
  const res = Math.max(0.05, Math.min(0.95, spec.resonance ?? 0.4));
  const detune = Math.max(0, Math.min(0.05, spec.harmonicDetune ?? 0.01));

  let phase = 0;
  let phase2 = 0;
  let lp = 0;
  let bp = 0;

  for (let i = 0; i < n; i++) {
    const progress = i / n;
    const t = i / SAMPLE_RATE;

    if (spec.kind === 'noise_sweep') {
      const env = Math.sin(Math.PI * Math.pow(progress, 0.7)) * (1 - progress * 0.2);
      const white = Math.random() * 2 - 1;
      const sweepRatio =
        (fStart + (fEnd - fStart) * Math.pow(progress, 0.85)) / (SAMPLE_RATE * 0.25);
      const cutoff = Math.max(0.02, Math.min(0.85, sweepRatio));
      lp += cutoff * (white - lp);
      bp = res * bp + (1 - res) * (white - lp);
      const sub = spec.subImpact
        ? Math.sin(2 * Math.PI * (65 - 25 * progress) * t) * Math.exp(-t * 14) * 0.28
        : 0;
      out[i] = Math.tanh((lp * 0.7 + bp * 0.3) * env * 1.1 + sub);
    } else if (spec.kind === 'chime_chord') {
      const env = Math.exp(-t * (6.5 / durSec)) * (1 - Math.exp(-t * 400));
      const s1 = Math.sin(2 * Math.PI * fStart * t);
      const s2 = Math.sin(2 * Math.PI * (fStart * 1.25) * t) * 0.65;
      const s3 = Math.sin(2 * Math.PI * (fStart * 1.5) * t) * 0.45;
      const s4 = Math.sin(2 * Math.PI * (fStart * 2.0) * t) * 0.2;
      out[i] = (s1 + s2 + s3 + s4) * env * 0.35;
    } else if (spec.kind === 'sub_impact') {
      const freq = fEnd + (fStart - fEnd) * Math.exp(-t * 18);
      phase += (2 * Math.PI * freq) / SAMPLE_RATE;
      const env = Math.exp(-t * 5.8) * (1 - Math.exp(-t * 360));
      const click = t < 0.02 ? (Math.random() * 2 - 1) * Math.exp(-t * 160) * 0.32 : 0;
      out[i] = Math.tanh(Math.sin(phase) * env * 0.92 + click);
    } else if (spec.kind === 'glitch_burst') {
      const step = Math.floor(progress * 6);
      const freq = fStart * (1 + ((step * 37) % 5) * 0.22);
      phase += (2 * Math.PI * freq) / SAMPLE_RATE;
      const gate = (progress * 6) % 1 < 0.65 ? 1 : 0.15;
      const env = (1 - progress) * gate;
      const raw = Math.sign(Math.sin(phase)) * 0.35 + (Math.random() * 2 - 1) * 0.2;
      out[i] = raw * env;
    } else {
      // 'tone_pop' / 'sweep_impact'
      const freq = fEnd + (fStart - fEnd) * Math.exp(-t * 28);
      phase += (2 * Math.PI * freq) / SAMPLE_RATE;
      phase2 += (2 * Math.PI * freq * (1 + detune)) / SAMPLE_RATE;
      const env = Math.exp(-t * (4.5 / durSec)) * (1 - Math.exp(-t * 420));
      const osc = Math.sin(phase) * 0.65 + Math.sin(phase2) * 0.35;
      const sub = spec.subImpact
        ? Math.sin(2 * Math.PI * 58 * t) * Math.exp(-t * 10) * 0.35
        : 0;
      out[i] = Math.tanh(osc * env + sub);
    }
  }

  writeWav(outPath, out);
  return path.basename(outPath);
}

/**
 * Composes a bespoke seamless BGM loop WAV from Gemini's musical score spec.
 */
export function composeCustomBgm(spec: CustomBgmSpec, outPath: string): string {
  const bpm = Math.max(70, Math.min(145, spec.bpm || 96));
  const beatSec = 60 / bpm;
  const barSec = beatSec * 4;
  const chords =
    Array.isArray(spec.chords) && spec.chords.length >= 2
      ? spec.chords.slice(0, 4)
      : [
          [60, 63, 67, 70],
          [58, 62, 65, 69],
          [56, 60, 63, 67],
          [55, 59, 62, 65],
        ];
  const numBars = chords.length;
  const totalSec = barSec * numBars;
  const n = Math.floor(SAMPLE_RATE * totalSec);
  const out = new Float32Array(n);

  const arpOffsets =
    Array.isArray(spec.arpOffsets) && spec.arpOffsets.length >= 4
      ? spec.arpOffsets
      : [0, 3, 7, 10, 7, 3, 5, 7];

  const brightness = Math.max(0.15, Math.min(0.95, spec.brightness ?? 0.5));
  let hatFilter = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const barIdx = Math.min(numBars - 1, Math.floor(t / barSec));
    const chord = chords[barIdx];
    const barLocalT = t - barIdx * barSec;

    // 1. Polyphonic Pad / Keys
    let keys = 0;
    for (const midi of chord) {
      const f = midiToHz(midi);
      if (spec.instrument === 'warm_rhodes' || spec.instrument === 'piano_felt') {
        const keyEnv = Math.exp(-barLocalT * 1.1) * (1 - Math.exp(-barLocalT * 80));
        keys +=
          (Math.sin(2 * Math.PI * f * t) +
            brightness * 0.28 * Math.sin(2 * Math.PI * f * 2 * t)) *
          keyEnv *
          0.085;
      } else {
        // analog_pad / pluck_marimba / synth_bass
        keys +=
          (Math.sin(2 * Math.PI * f * t) +
            brightness * 0.2 * Math.sin(2 * Math.PI * f * 1.5 * t)) *
          0.055;
      }
    }

    // 2. Melodic Pluck / Arp Motif (eighth notes)
    const stepDur = beatSec / 2;
    const stepIdx = Math.floor(t / stepDur);
    const stepT = t % stepDur;
    const rootMidi = chord[0] || 60;
    const arpMidi = rootMidi + 12 + (arpOffsets[stepIdx % arpOffsets.length] ?? 0);
    const arpHz = midiToHz(arpMidi);
    const arpEnv = Math.exp(-stepT * (spec.instrument === 'pluck_marimba' ? 14 : 9));
    const arpSig =
      (Math.sin(2 * Math.PI * arpHz * stepT) +
        brightness * 0.25 * Math.sin(2 * Math.PI * arpHz * 2 * stepT)) *
      arpEnv *
      0.11;

    // 3. Bass Root
    const bassHz = midiToHz((chord[0] || 60) - 24);
    const bassSig = Math.sin(2 * Math.PI * bassHz * t) * 0.16;

    // 4. Drum Groove
    let drums = 0;
    const beatT = t % beatSec;
    if (spec.drumStyle !== 'none') {
      const kickPeriod = spec.drumStyle === 'cinematic_boom' ? beatSec * 2 : beatSec;
      const kT = t % kickPeriod;
      if (kT < 0.22) {
        drums +=
          Math.sin(2 * Math.PI * (46 + 90 * Math.exp(-kT * 32)) * kT) *
          Math.exp(-kT * (spec.drumStyle === 'cinematic_boom' ? 11 : 24)) *
          0.24;
      }

      if (spec.drumStyle === 'soft_lofi' || spec.drumStyle === 'minimal_click') {
        const hatT = (t + stepDur * 0.5) % stepDur;
        const white = Math.random() * 2 - 1;
        hatFilter = 0.72 * hatFilter + 0.28 * white;
        if (hatT < 0.03) {
          drums += (white - hatFilter) * Math.exp(-hatT * 130) * 0.07;
        }
      }
    }

    // Seamless crossfade loop edges + sidechain breathe
    const duck = 0.62 + 0.38 * Math.min(1, (beatT / beatSec) * 2.2);
    const loopFade =
      t < 0.06 ? t / 0.06 : t > totalSec - 0.06 ? (totalSec - t) / 0.06 : 1;

    out[i] = Math.tanh(((keys + arpSig) * duck + bassSig + drums) * 0.92) * loopFade;
  }

  writeWav(outPath, out);
  return path.basename(outPath);
}
