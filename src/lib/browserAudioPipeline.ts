import { CustomBgmSpec, CustomSfxSpec, ReelProject } from '../types/timeline';

export interface SilenceGap {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface SpeechWindow {
  startSec: number;
  endSec: number;
}

export interface ExtractedBrowserAudio {
  audioBase64: string;
  mimeType: 'audio/wav';
  durationSec: number;
  speechWindows: SpeechWindow[];
  silences: SilenceGap[];
}

const SYNTH_SAMPLE_RATE = 44100;
const AI_ASR_SAMPLE_RATE = 12000;

function getAudioContextCtor(): typeof AudioContext {
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) {
    throw new Error('Your browser does not support Web Audio decoding.');
  }
  return Ctor;
}

function encodeFloat32ToWavBuffer(samples: Float32Array, sampleRate: number): ArrayBuffer {
  const numSamples = samples.length;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, Math.round(clamped * 32767), true);
    offset += 2;
  }
  return buffer;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const sub = bytes.subarray(i, Math.min(i + chunkSize, bytes.length));
    binary += String.fromCharCode(...sub);
  }
  return btoa(binary);
}

function mixAudioBufferToMono(audioBuffer: AudioBuffer): Float32Array {
  const len = audioBuffer.length;
  const numChannels = Math.max(1, audioBuffer.numberOfChannels);
  if (numChannels === 1) {
    return new Float32Array(audioBuffer.getChannelData(0));
  }
  const mono = new Float32Array(len);
  for (let ch = 0; ch < numChannels; ch++) {
    const data = audioBuffer.getChannelData(ch);
    for (let i = 0; i < len; i++) {
      mono[i] += data[i] / numChannels;
    }
  }
  return mono;
}

function resampleMonoBoxed(
  samples: Float32Array,
  fromRate: number,
  toRate: number
): Float32Array {
  if (fromRate === toRate) return samples;
  const ratio = fromRate / toRate;
  const outLen = Math.max(1, Math.floor(samples.length / ratio));
  const out = new Float32Array(outLen);

  for (let i = 0; i < outLen; i++) {
    const start = Math.floor(i * ratio);
    const end = Math.min(samples.length, Math.max(start + 1, Math.floor((i + 1) * ratio)));
    let sum = 0;
    for (let j = start; j < end; j++) {
      sum += samples[j];
    }
    out[i] = sum / Math.max(1, end - start);
  }
  return out;
}

function detectSilencesAndSpeech(
  mono: Float32Array,
  sampleRate: number,
  durationSec: number
): { silences: SilenceGap[]; speechWindows: SpeechWindow[] } {
  const stepSec = 0.02; // 20ms windows
  const winLen = Math.max(1, Math.floor(sampleRate * stepSec));
  const numFrames = Math.floor(mono.length / winLen);

  if (numFrames < 4) {
    return {
      silences: [],
      speechWindows: [{ startSec: 0, endSec: Number(durationSec.toFixed(2)) }],
    };
  }

  const rmsValues = new Float32Array(numFrames);
  const sorted = new Float32Array(numFrames);

  for (let f = 0; f < numFrames; f++) {
    const offset = f * winLen;
    let sumSq = 0;
    for (let j = 0; j < winLen; j++) {
      const s = mono[offset + j];
      sumSq += s * s;
    }
    const rms = Math.sqrt(sumSq / winLen);
    rmsValues[f] = rms;
    sorted[f] = rms;
  }

  sorted.sort();
  const noiseFloor = sorted[Math.floor(numFrames * 0.14)] || 0.005;
  // Conservative true-silence gate so quiet storytelling words & natural breaths are preserved
  const silenceThreshold = Math.max(0.006, Math.min(0.032, noiseFloor * 1.9));

  const minSilenceFrames = Math.ceil(1.15 / stepSec); // Only cut awkward >= 1.15s dead air; keep storytelling pauses!
  const silences: SilenceGap[] = [];
  let silenceStartFrame: number | null = null;

  for (let f = 0; f < numFrames; f++) {
    const isSilent = rmsValues[f] < silenceThreshold;
    if (isSilent && silenceStartFrame === null) {
      silenceStartFrame = f;
    } else if (!isSilent && silenceStartFrame !== null) {
      const count = f - silenceStartFrame;
      if (count >= minSilenceFrames) {
        const s = Number((silenceStartFrame * stepSec).toFixed(2));
        const e = Number((f * stepSec).toFixed(2));
        silences.push({
          startSec: s,
          endSec: e,
          durationSec: Number((e - s).toFixed(2)),
        });
      }
      silenceStartFrame = null;
    }
  }

  if (silenceStartFrame !== null && numFrames - silenceStartFrame >= minSilenceFrames) {
    const s = Number((silenceStartFrame * stepSec).toFixed(2));
    const e = Number(durationSec.toFixed(2));
    if (e - s >= 1.15) {
      silences.push({
        startSec: s,
        endSec: e,
        durationSec: Number((e - s).toFixed(2)),
      });
    }
  }

  // Build speech windows with generous breathing pads (+0.18s tail / -0.14s lead-in)
  const speechWindows: SpeechWindow[] = [];
  let cursor = 0;
  for (const gap of silences) {
    const speechEnd = Math.min(durationSec, gap.startSec + 0.18);
    if (speechEnd - cursor >= 0.16) {
      speechWindows.push({
        startSec: Number(cursor.toFixed(2)),
        endSec: Number(speechEnd.toFixed(2)),
      });
    }
    cursor = Math.max(cursor, gap.endSec - 0.14);
  }
  if (durationSec - cursor >= 0.14) {
    speechWindows.push({
      startSec: Number(cursor.toFixed(2)),
      endSec: Number(durationSec.toFixed(2)),
    });
  }

  if (speechWindows.length === 0) {
    speechWindows.push({ startSec: 0, endSec: Number(durationSec.toFixed(2)) });
  }

  return { silences, speechWindows };
}

export async function probeVideoDurationBrowser(file: Blob): Promise<number> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    const finish = (dur: number) => {
      URL.revokeObjectURL(url);
      video.removeAttribute('src');
      resolve(dur);
    };
    video.onloadedmetadata = () => {
      const d = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      finish(d);
    };
    video.onerror = () => finish(0);
    video.src = url;
  });
}

/**
 * Extracts a lightweight 12kHz mono WAV (<= ~1.9 MB base64 for 60s) and physical
 * silence/speech windows directly in the user's browser — zero WASM or server upload.
 */
export async function extractBrowserAudioForAi(
  file: File | Blob
): Promise<ExtractedBrowserAudio> {
  const Ctor = getAudioContextCtor();
  const ctx = new Ctor();
  try {
    const arr = await file.arrayBuffer();
    let audioBuffer: AudioBuffer | null = null;
    try {
      audioBuffer = await ctx.decodeAudioData(arr);
    } catch {
      audioBuffer = null;
    }

    if (!audioBuffer) {
      const fallbackDur = Math.max(1, await probeVideoDurationBrowser(file));
      const silentSamples = new Float32Array(Math.floor(AI_ASR_SAMPLE_RATE * Math.min(2, fallbackDur)));
      const wavBuf = encodeFloat32ToWavBuffer(silentSamples, AI_ASR_SAMPLE_RATE);
      return {
        audioBase64: arrayBufferToBase64(wavBuf),
        mimeType: 'audio/wav',
        durationSec: Number(fallbackDur.toFixed(2)),
        speechWindows: [{ startSec: 0, endSec: Number(fallbackDur.toFixed(2)) }],
        silences: [],
      };
    }

    const durationSec = Math.max(0.5, audioBuffer.duration);
    const mono = mixAudioBufferToMono(audioBuffer);
    const { silences, speechWindows } = detectSilencesAndSpeech(
      mono,
      audioBuffer.sampleRate,
      durationSec
    );
    const mono12k = resampleMonoBoxed(mono, audioBuffer.sampleRate, AI_ASR_SAMPLE_RATE);
    const wavBuffer = encodeFloat32ToWavBuffer(mono12k, AI_ASR_SAMPLE_RATE);

    return {
      audioBase64: arrayBufferToBase64(wavBuffer),
      mimeType: 'audio/wav',
      durationSec: Number(durationSec.toFixed(2)),
      speechWindows,
      silences,
    };
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Decodes an uploaded user song or SFX file in-browser, normalizes & trims it, and returns a blob URL.
 */
export async function normalizeUploadedAudioToBlobUrl(
  file: File,
  maxDurationSec: number
): Promise<string> {
  const Ctor = getAudioContextCtor();
  const ctx = new Ctor();
  try {
    const arr = await file.arrayBuffer();
    const audioBuffer = await ctx.decodeAudioData(arr);
    const mono = mixAudioBufferToMono(audioBuffer);
    const resampled = resampleMonoBoxed(mono, audioBuffer.sampleRate, SYNTH_SAMPLE_RATE);
    const maxSamples = Math.min(
      resampled.length,
      Math.max(1, Math.floor(maxDurationSec * SYNTH_SAMPLE_RATE))
    );
    const trimmed = resampled.subarray(0, maxSamples);
    // Gentle peak normalize + 30ms fade edges
    let peak = 0;
    for (let i = 0; i < trimmed.length; i++) {
      const a = Math.abs(trimmed[i]);
      if (a > peak) peak = a;
    }
    const normScale = peak > 0.01 ? 0.88 / peak : 1;
    const out = new Float32Array(trimmed.length);
    const fadeSamples = Math.min(Math.floor(SYNTH_SAMPLE_RATE * 0.03), Math.floor(out.length / 4));
    for (let i = 0; i < out.length; i++) {
      let env = 1;
      if (i < fadeSamples) env = i / Math.max(1, fadeSamples);
      else if (i > out.length - fadeSamples) env = (out.length - i) / Math.max(1, fadeSamples);
      out[i] = Math.max(-1, Math.min(1, trimmed[i] * normScale * env));
    }
    const wav = encodeFloat32ToWavBuffer(out, SYNTH_SAMPLE_RATE);
    return URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
  } finally {
    await ctx.close().catch(() => {});
  }
}

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * Pure browser synthesis of bespoke SFX WAV matching server/customAudioSynth.ts 1:1.
 */
export function synthesizeCustomSfxBlobUrl(spec: CustomSfxSpec): string {
  const durSec = Math.max(0.08, Math.min(1.2, (spec.durationMs || 320) / 1000));
  const n = Math.floor(SYNTH_SAMPLE_RATE * durSec);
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
    const t = i / SYNTH_SAMPLE_RATE;

    if (spec.kind === 'noise_sweep') {
      const env = Math.sin(Math.PI * Math.pow(progress, 0.7)) * (1 - progress * 0.2);
      const white = Math.random() * 2 - 1;
      const sweepRatio =
        (fStart + (fEnd - fStart) * Math.pow(progress, 0.85)) / (SYNTH_SAMPLE_RATE * 0.25);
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
      phase += (2 * Math.PI * freq) / SYNTH_SAMPLE_RATE;
      const env = Math.exp(-t * 5.8) * (1 - Math.exp(-t * 360));
      const click = t < 0.02 ? (Math.random() * 2 - 1) * Math.exp(-t * 160) * 0.32 : 0;
      out[i] = Math.tanh(Math.sin(phase) * env * 0.92 + click);
    } else if (spec.kind === 'glitch_burst') {
      const step = Math.floor(progress * 6);
      const freq = fStart * (1 + ((step * 37) % 5) * 0.22);
      phase += (2 * Math.PI * freq) / SYNTH_SAMPLE_RATE;
      const gate = (progress * 6) % 1 < 0.65 ? 1 : 0.15;
      const env = (1 - progress) * gate;
      const raw = Math.sign(Math.sin(phase)) * 0.35 + (Math.random() * 2 - 1) * 0.2;
      out[i] = raw * env;
    } else {
      const freq = fEnd + (fStart - fEnd) * Math.exp(-t * 28);
      phase += (2 * Math.PI * freq) / SYNTH_SAMPLE_RATE;
      phase2 += (2 * Math.PI * freq * (1 + detune)) / SYNTH_SAMPLE_RATE;
      const env = Math.exp(-t * (4.5 / durSec)) * (1 - Math.exp(-t * 420));
      const osc = Math.sin(phase) * 0.65 + Math.sin(phase2) * 0.35;
      const sub = spec.subImpact
        ? Math.sin(2 * Math.PI * 58 * t) * Math.exp(-t * 10) * 0.35
        : 0;
      out[i] = Math.tanh(osc * env + sub);
    }
  }

  const wav = encodeFloat32ToWavBuffer(out, SYNTH_SAMPLE_RATE);
  return URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
}

/**
 * Pure browser synthesis of seamless BGM loop WAV matching server/customAudioSynth.ts 1:1.
 */
export function composeCustomBgmBlobUrl(spec: CustomBgmSpec): string {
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
  const n = Math.floor(SYNTH_SAMPLE_RATE * totalSec);
  const out = new Float32Array(n);

  const arpOffsets =
    Array.isArray(spec.arpOffsets) && spec.arpOffsets.length >= 4
      ? spec.arpOffsets
      : [0, 3, 7, 10, 7, 3, 5, 7];

  const brightness = Math.max(0.15, Math.min(0.95, spec.brightness ?? 0.5));
  let hatFilter = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SYNTH_SAMPLE_RATE;
    const barIdx = Math.min(numBars - 1, Math.floor(t / barSec));
    const chord = chords[barIdx];
    const barLocalT = t - barIdx * barSec;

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
        keys +=
          (Math.sin(2 * Math.PI * f * t) +
            brightness * 0.2 * Math.sin(2 * Math.PI * f * 1.5 * t)) *
          0.055;
      }
    }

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

    const bassHz = midiToHz((chord[0] || 60) - 24);
    const bassSig = Math.sin(2 * Math.PI * bassHz * t) * 0.16;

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

    const duck = 0.62 + 0.38 * Math.min(1, (beatT / beatSec) * 2.2);
    const loopFade =
      t < 0.06 ? t / 0.06 : t > totalSec - 0.06 ? (totalSec - t) / 0.06 : 1;

    out[i] = Math.tanh(((keys + arpSig) * duck + bassSig + drums) * 0.92) * loopFade;
  }

  const wav = encodeFloat32ToWavBuffer(out, SYNTH_SAMPLE_RATE);
  return URL.createObjectURL(new Blob([wav], { type: 'audio/wav' }));
}

/**
 * Ensures any project returned by Vercel Serverless or restored from storage retains
 * valid Open-Source BGM/SFX streams and uses synthetic WebAudio BGM fallback only if offline.
 */
export function hydrateProjectBrowserAudio(project: ReelProject): ReelProject {
  const bgmEnabled = project.style.bgmEnabled !== false;
  const needsBgmUrl =
    bgmEnabled &&
    (!project.customBgmUrl ||
      (!project.customBgmUrl.startsWith('blob:') &&
        !project.customBgmUrl.startsWith('/media/') &&
        !project.customBgmUrl.startsWith('/api/') &&
        !project.customBgmUrl.startsWith('http')));

  const customBgmUrl =
    needsBgmUrl && project.customBgmSpec
      ? composeCustomBgmBlobUrl(project.customBgmSpec)
      : project.customBgmUrl;

  const sfxEnabled = project.style.sfxEnabled !== false;
  const segments = project.segments.map((seg, idx) => {
    const hasTransition =
      (seg.runtimeTransition && seg.runtimeTransition.kind !== 'none') ||
      seg.transitionIn !== 'none';
    const wantsSfx = sfxEnabled && (seg.type === 'motion_highlight' || hasTransition);
    const hasValidSfx = Boolean(
      seg.customSfxUrl &&
        (seg.customSfxUrl.startsWith('blob:') ||
          seg.customSfxUrl.startsWith('/media/') ||
          seg.customSfxUrl.startsWith('/api/') ||
          seg.customSfxUrl.startsWith('http'))
    );
    if (!wantsSfx || hasValidSfx) return seg;

    const synthSpec: CustomSfxSpec = seg.customSfxSpec || {
      kind: hasTransition ? 'noise_sweep' : idx % 2 === 0 ? 'tone_pop' : 'chime_chord',
      startFreqHz: hasTransition ? 620 : 520,
      endFreqHz: hasTransition ? 160 : 880,
      durationMs: hasTransition ? 260 : 190,
      resonance: 0.48,
      subImpact: seg.type === 'motion_highlight',
    };
    return {
      ...seg,
      customSfxSpec: synthSpec,
      customSfxUrl: synthesizeCustomSfxBlobUrl(synthSpec),
    };
  });

  return {
    ...project,
    customBgmUrl,
    segments,
  };
}
