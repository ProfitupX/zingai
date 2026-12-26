import { execFile } from 'child_process';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
import fs from 'fs';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

export interface VideoProbeInfo {
  durationSec: number;
  width: number;
  height: number;
  fps: number;
}

export interface SilenceGap {
  startSec: number;
  endSec: number;
  durationSec: number;
}

export interface SpeechWindow {
  startSec: number;
  endSec: number;
}

function getFfmpeg(): string {
  if (!ffmpegPath) {
    throw new Error('ffmpeg-static binary not found');
  }
  return ffmpegPath;
}

function getFfprobe(): string {
  return ffprobeStatic.path;
}

export async function probeVideo(videoPath: string): Promise<VideoProbeInfo> {
  const { stdout } = await execFileAsync(getFfprobe(), [
    '-v',
    'error',
    '-select_streams',
    'v:0',
    '-show_entries',
    'stream=width,height,r_frame_rate,duration:format=duration',
    '-of',
    'json',
    videoPath,
  ]);

  const parsed = JSON.parse(stdout);
  const stream = parsed.streams?.[0] || {};
  const format = parsed.format || {};

  let fps = 30;
  if (typeof stream.r_frame_rate === 'string' && stream.r_frame_rate.includes('/')) {
    const [num, den] = stream.r_frame_rate.split('/').map(Number);
    if (den > 0 && num > 0) {
      fps = Math.round(num / den);
    }
  }

  const durationSec = Number(format.duration || stream.duration || 10);
  return {
    durationSec: Number.isFinite(durationSec) ? durationSec : 10,
    width: Number(stream.width || 1080),
    height: Number(stream.height || 1920),
    fps: fps > 0 && fps <= 120 ? fps : 30,
  };
}

export async function extractAudioWav(
  videoPath: string,
  outputWavPath: string
): Promise<void> {
  await execFileAsync(getFfmpeg(), [
    '-y',
    '-i',
    videoPath,
    '-vn',
    '-acodec',
    'pcm_s16le',
    '-ar',
    '16000',
    '-ac',
    '1',
    outputWavPath,
  ]);
}

export async function compressVideoForGemini(
  inputPath: string,
  outputPath: string,
  maxDurationSec = 45
): Promise<void> {
  await execFileAsync(getFfmpeg(), [
    '-y',
    '-i',
    inputPath,
    '-t',
    String(maxDurationSec),
    '-vf',
    'scale=480:-2,fps=10',
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '30',
    '-c:a',
    'aac',
    '-b:a',
    '48k',
    '-ac',
    '1',
    '-movflags',
    '+faststart',
    outputPath,
  ]);
}

export async function extractKeyframes(
  videoPath: string,
  outDir: string,
  durationSec: number,
  count = 6
): Promise<string[]> {
  const framePaths: string[] = [];
  const safeDur = Math.max(1, durationSec);

  for (let i = 0; i < count; i++) {
    const ratio = (i + 0.5) / count;
    const timestamp = Math.min(safeDur - 0.15, Math.max(0.05, safeDur * ratio));
    const outPath = `${outDir}/kf_${i}.jpg`;
    await execFileAsync(getFfmpeg(), [
      '-y',
      '-ss',
      timestamp.toFixed(2),
      '-i',
      videoPath,
      '-frames:v',
      '1',
      '-vf',
      'scale=480:-2',
      '-q:v',
      '4',
      outPath,
    ]);
    framePaths.push(outPath);
  }
  return framePaths;
}

export async function detectSilences(
  audioOrVideoPath: string,
  noiseDb = -32,
  minDuration = 0.42
): Promise<SilenceGap[]> {
  try {
    const { stderr } = await execFileAsync(getFfmpeg(), [
      '-i',
      audioOrVideoPath,
      '-af',
      `silencedetect=noise=${noiseDb}dB:d=${minDuration}`,
      '-f',
      'null',
      '-',
    ]);

    const gaps: SilenceGap[] = [];
    let currentStart: number | null = null;

    for (const line of stderr.split(/\r?\n/)) {
      const startMatch = line.match(/silence_start:\s*([\d.]+)/);
      if (startMatch) {
        currentStart = parseFloat(startMatch[1]);
      }
      const endMatch = line.match(/silence_end:\s*([\d.]+)\s*\|\s*silence_duration:\s*([\d.]+)/);
      if (endMatch && currentStart !== null) {
        gaps.push({
          startSec: currentStart,
          endSec: parseFloat(endMatch[1]),
          durationSec: parseFloat(endMatch[2]),
        });
        currentStart = null;
      }
    }
    return gaps;
  } catch {
    return [];
  }
}

/**
 * Computes physical Voice Activity Windows (50ms RMS energy envelope) directly from
 * 16kHz PCM16 mono WAV data so AI word timestamps stay strictly locked to real speech.
 */
export function extractSpeechWindowsFromWav(wavPath: string): SpeechWindow[] {
  try {
    const buf = fs.readFileSync(wavPath);
    if (buf.length <= 44) return [];

    // Locate the 'data' subchunk safely (standard WAVs may carry LIST/INFO chunks before data)
    let dataOffset = 44;
    let dataBytes = buf.length - 44;
    for (let pos = 12; pos + 8 <= buf.length; ) {
      const chunkId = buf.toString('ascii', pos, pos + 4);
      const chunkSize = buf.readUInt32LE(pos + 4);
      if (chunkId === 'data') {
        dataOffset = pos + 8;
        dataBytes = Math.min(chunkSize, buf.length - dataOffset);
        break;
      }
      pos += 8 + chunkSize + (chunkSize % 2);
    }

    const totalSamples = Math.floor(dataBytes / 2);
    if (totalSamples < 800) return [];

    const samples = new Int16Array(buf.buffer, buf.byteOffset + dataOffset, totalSamples);
    const binSec = 0.05;
    const binSamples = Math.floor(16000 * binSec); // 800 samples = 50ms
    const rmsBins: number[] = [];

    for (let i = 0; i < totalSamples; i += binSamples) {
      let sumSq = 0;
      const end = Math.min(totalSamples, i + binSamples);
      for (let j = i; j < end; j++) {
        const n = samples[j] / 32768;
        sumSq += n * n;
      }
      rmsBins.push(Math.sqrt(sumSq / Math.max(1, end - i)));
    }

    if (rmsBins.length === 0) return [];
    const sorted = [...rmsBins].sort((a, b) => a - b);
    const p90 = sorted[Math.floor(sorted.length * 0.9)] || 0.05;
    const threshold = Math.max(0.008, Math.min(0.018, p90 * 0.1));

    const active = rmsBins.map((r) => r > threshold);
    // Bridge brief inter-word micro-pauses (<= 250ms = 5 bins)
    for (let i = 0; i < active.length; i++) {
      if (!active[i]) {
        let gap = 0;
        while (i + gap < active.length && !active[i + gap]) gap++;
        if (gap <= 5 && i > 0 && i + gap < active.length) {
          for (let k = i; k < i + gap; k++) active[k] = true;
        }
        i += gap;
      }
    }

    const windows: SpeechWindow[] = [];
    let inWin = false;
    let winStart = 0;
    const totalSec = totalSamples / 16000;

    for (let i = 0; i < active.length; i++) {
      if (active[i] && !inWin) {
        inWin = true;
        winStart = Math.max(0, i * binSec - 0.04);
      } else if (!active[i] && inWin) {
        inWin = false;
        const winEnd = Math.min(totalSec, i * binSec + 0.06);
        if (winEnd - winStart >= 0.15) {
          windows.push({ startSec: +winStart.toFixed(2), endSec: +winEnd.toFixed(2) });
        }
      }
    }
    if (inWin) {
      windows.push({ startSec: +winStart.toFixed(2), endSec: +totalSec.toFixed(2) });
    }

    return windows;
  } catch {
    return [];
  }
}
