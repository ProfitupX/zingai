import fs from 'fs';
import path from 'path';

const SAMPLE_RATE = 44100;

function writeWav(filePath: string, samples: Float32Array) {
  const numSamples = samples.length;
  const buffer = Buffer.alloc(44 + numSamples * 2);

  // RIFF header
  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + numSamples * 2, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // Mono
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

function generateWhoosh(durationSec = 0.36): Float32Array {
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  let lp = 0;
  let hpPrev = 0;
  let hpOut = 0;

  for (let i = 0; i < n; i++) {
    const t = i / n;
    // Smooth bell envelope peaking at 42%
    const env = Math.sin(Math.PI * Math.pow(t, 0.75)) * (1 - t * 0.25);
    const white = Math.random() * 2 - 1;

    // Sweeping low-pass cutoff up then down
    const cutoff = 0.04 + 0.28 * Math.sin(Math.PI * t);
    lp += cutoff * (white - lp);

    // Gentle high-pass to keep it airy
    hpOut = 0.92 * (hpOut + lp - hpPrev);
    hpPrev = lp;

    out[i] = hpOut * env * 0.65;
  }
  return out;
}

function generatePop(durationSec = 0.14): Float32Array {
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);
  let phase = 0;

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const freq = 135 + 420 * Math.exp(-t * 48);
    phase += (2 * Math.PI * freq) / SAMPLE_RATE;
    const env = Math.exp(-t * 32) * (1 - Math.exp(-t * 400));
    const click = t < 0.008 ? (Math.random() * 2 - 1) * (1 - t / 0.008) * 0.25 : 0;
    out[i] = (Math.sin(phase) * env * 0.75 + click);
  }
  return out;
}

function generateShutter(durationSec = 0.16): Float32Array {
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    // Double transient mechanical click at 0ms and 42ms
    const c1 = t < 0.025 ? Math.exp(-t * 180) * (Math.random() * 2 - 1) * 0.6 : 0;
    const t2 = t - 0.042;
    const c2 = t2 >= 0 && t2 < 0.03 ? Math.exp(-t2 * 150) * (Math.random() * 2 - 1) * 0.45 : 0;
    const body = Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 60) * 0.25;
    out[i] = c1 + c2 + body;
  }
  return out;
}

function generateWhooshPop(): Float32Array {
  const whoosh = generateWhoosh(0.42);
  const pop = generatePop(0.16);
  const out = new Float32Array(whoosh.length);
  const popOffset = Math.floor(SAMPLE_RATE * 0.14);

  for (let i = 0; i < out.length; i++) {
    const p = i >= popOffset && i - popOffset < pop.length ? pop[i - popOffset] : 0;
    out[i] = Math.max(-0.95, Math.min(0.95, whoosh[i] * 0.7 + p * 0.75));
  }
  return out;
}

function generateLofiBeat(durationSec = 4.0): Float32Array {
  const n = Math.floor(SAMPLE_RATE * durationSec);
  const out = new Float32Array(n);

  // Warm minor-7th ambient pad + subtle soft pulse (120 BPM = 0.5s per beat)
  const chords = [
    [130.81, 155.56, 196.0, 233.08], // Cm7
    [116.54, 146.83, 174.61, 207.65], // Bbmaj7 / Ab feel
  ];

  for (let i = 0; i < n; i++) {
    const t = i / SAMPLE_RATE;
    const chordIdx = t < 2.0 ? 0 : 1;
    const chord = chords[chordIdx];

    let pad = 0;
    for (const freq of chord) {
      pad += Math.sin(2 * Math.PI * freq * t) * 0.06;
    }

    // Soft sidechain pulse every 0.5s
    const beatPhase = (t % 0.5) / 0.5;
    const duck = 0.55 + 0.45 * Math.min(1, beatPhase * 2.2);

    // Muted warm sub-kick on beats 0, 1.0, 2.0, 3.0
    const barBeat = t % 1.0;
    const kick =
      barBeat < 0.14
        ? Math.sin(2 * Math.PI * (55 + 90 * Math.exp(-barBeat * 35)) * barBeat) *
          Math.exp(-barBeat * 26) *
          0.22
        : 0;

    // Crossfade start/end for seamless loop
    const loopFade =
      t < 0.04 ? t / 0.04 : t > durationSec - 0.04 ? (durationSec - t) / 0.04 : 1;

    out[i] = (pad * duck + kick) * loopFade;
  }
  return out;
}

export function ensureSfxAssets(publicDir: string) {
  const sfxDir = path.join(publicDir, 'sfx');
  fs.mkdirSync(sfxDir, { recursive: true });

  const assets: Array<[string, () => Float32Array]> = [
    ['whoosh.wav', () => generateWhoosh()],
    ['pop.wav', () => generatePop()],
    ['shutter.wav', () => generateShutter()],
    ['whoosh_pop.wav', () => generateWhooshPop()],
    ['lofi_beat.wav', () => generateLofiBeat()],
  ];

  for (const [filename, generator] of assets) {
    const target = path.join(sfxDir, filename);
    if (!fs.existsSync(target)) {
      writeWav(target, generator());
    }
  }
}
