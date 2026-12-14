import { execFile } from 'child_process';
import ffmpegPath from 'ffmpeg-static';
import ffprobeStatic from 'ffprobe-static';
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
