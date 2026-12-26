import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { PromoProject } from '../src/types/promo';
import { ReelProject } from '../src/types/timeline';

export interface RenderJobStatus {
  id: string;
  status: 'queued' | 'bundling' | 'rendering' | 'done' | 'error';
  progress: number;
  outputUrl?: string;
  exportedFilePath?: string;
  error?: string;
}

const INITIAL_SYS_TMP = os.tmpdir();
const WORKSPACE_TMP_DIR = path.resolve(process.cwd(), '.remotion-tmp');
const FIVE_GB = 5 * 1024 * 1024 * 1024;
const MIN_RENDER_FREE_BYTES = 300 * 1024 * 1024;

let cachedBundleLocation: string | null = null;
let bundlingPromise: Promise<string> | null = null;

function getFreeBytes(dirPath: string): number {
  try {
    fs.mkdirSync(dirPath, { recursive: true });
    const stat = fs.statfsSync(dirPath);
    return Number(stat.bavail) * Number(stat.bsize);
  } catch {
    return 0;
  }
}

/**
 * Deletes stale Remotion temp directories from prior crashed or finished runs
 * so neither C:\ nor workspace temp grows unboundedly.
 */
export function cleanupStaleRemotionTempDirs(maxAgeMs = 15 * 60 * 1000): void {
  const dirs = new Set([INITIAL_SYS_TMP, os.tmpdir(), WORKSPACE_TMP_DIR]);
  const now = Date.now();

  for (const baseDir of dirs) {
    try {
      if (!fs.existsSync(baseDir)) continue;
      for (const entry of fs.readdirSync(baseDir, { withFileTypes: true })) {
        if (!entry.isDirectory()) continue;
        if (!/^remotion-(webpack-bundle-|v4\.)/i.test(entry.name)) continue;
        const fullPath = path.join(baseDir, entry.name);
        if (cachedBundleLocation && path.resolve(fullPath) === path.resolve(cachedBundleLocation)) {
          continue;
        }
        try {
          const st = fs.statSync(fullPath);
          if (now - st.mtimeMs >= maxAgeMs) {
            fs.rmSync(fullPath, { recursive: true, force: true });
          }
        } catch {
          // Ignore directories locked by another running process
        }
      }
    } catch {
      // Ignore permission errors
    }
  }
}

/**
 * Ensures Remotion, Chromium headless, and ffmpeg stitch buffers use a drive with
 * ample free disk space (preferring .remotion-tmp on workspace drive if C: is tight).
 */
export function ensureSafeRemotionTempEnv(): void {
  cleanupStaleRemotionTempDirs(10 * 60 * 1000);
  const currentTmpFree = getFreeBytes(os.tmpdir());
  const workspaceFree = getFreeBytes(WORKSPACE_TMP_DIR);

  if (currentTmpFree < FIVE_GB && workspaceFree > currentTmpFree) {
    fs.mkdirSync(WORKSPACE_TMP_DIR, { recursive: true });
    process.env.TEMP = WORKSPACE_TMP_DIR;
    process.env.TMP = WORKSPACE_TMP_DIR;
    process.env.TMPDIR = WORKSPACE_TMP_DIR;
  }
}

function assertDiskSpaceAvailable(outputPath: string): void {
  ensureSafeRemotionTempEnv();
  const activeTmp = os.tmpdir();
  const tmpFree = getFreeBytes(activeTmp);
  const outDir = path.dirname(path.resolve(outputPath));
  const outFree = getFreeBytes(outDir);

  if (tmpFree > 0 && tmpFree < MIN_RENDER_FREE_BYTES) {
    throw new Error(
      `Low disk space in temp folder (${activeTmp}: ${Math.round(tmpFree / 1024 / 1024)} MB free). Free at least 500 MB before rendering.`
    );
  }
  if (outFree > 0 && outFree < MIN_RENDER_FREE_BYTES) {
    throw new Error(
      `Low disk space in output folder (${outDir}: ${Math.round(outFree / 1024 / 1024)} MB free). Free at least 500 MB before rendering.`
    );
  }
}

async function getServeUrl(): Promise<string> {
  ensureSafeRemotionTempEnv();
  if (cachedBundleLocation && fs.existsSync(cachedBundleLocation)) {
    return cachedBundleLocation;
  }
  cachedBundleLocation = null;

  if (!bundlingPromise) {
    bundlingPromise = bundle({
      entryPoint: path.resolve(process.cwd(), 'src/remotion/index.ts'),
      publicDir: path.resolve(process.cwd(), 'public'),
      webpackOverride: (config) => ({
        ...config,
        resolve: {
          ...config.resolve,
          extensionAlias: {
            '.js': ['.ts', '.tsx', '.js', '.jsx'],
            '.mjs': ['.mts', '.mjs'],
          },
        },
      }),
    })
      .then((loc) => {
        cachedBundleLocation = loc;
        return loc;
      })
      .finally(() => {
        bundlingPromise = null;
      });
  }
  return bundlingPromise;
}

interface MediaRenderTask {
  compositionId: 'ReelComposition' | 'PromoReelComposition';
  inputProps: Record<string, unknown>;
  outputPath: string;
  crf: number;
  baseCacheMb?: number;
  onStatus: (patch: Partial<RenderJobStatus>) => void;
}

async function executeRemotionMediaRender({
  compositionId,
  inputProps,
  outputPath,
  crf,
  baseCacheMb = 96,
  onStatus,
}: MediaRenderTask): Promise<void> {
  try {
    assertDiskSpaceAvailable(outputPath);
    onStatus({ status: 'bundling', progress: 5 });
    const serveUrl = await getServeUrl();

    onStatus({ status: 'rendering', progress: 12 });
    const composition = await selectComposition({
      serveUrl,
      id: compositionId,
      inputProps,
    });

    const runPass = async (safeLowMemMode: boolean) => {
      await renderMedia({
        composition,
        serveUrl,
        codec: 'h264',
        outputLocation: outputPath,
        inputProps,
        crf,
        pixelFormat: 'yuv420p',
        imageFormat: 'jpeg',
        jpegQuality: safeLowMemMode ? 88 : 90,
        x264Preset: 'veryfast',
        concurrency: safeLowMemMode ? 1 : 2,
        offthreadVideoCacheSizeInBytes: (safeLowMemMode ? 48 : baseCacheMb) * 1024 * 1024,
        mediaCacheSizeInBytes: (safeLowMemMode ? 32 : 64) * 1024 * 1024,
        offthreadVideoThreads: safeLowMemMode ? 1 : 2,
        disallowParallelEncoding: safeLowMemMode,
        disableSharedMemoryCapture: safeLowMemMode,
        onProgress: ({ progress }) => {
          const pct = Math.min(99, Math.max(12, Math.round(12 + progress * 87)));
          onStatus({ status: 'rendering', progress: pct });
        },
      });
    };

    try {
      await runPass(false);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      console.warn(`Primary ${compositionId} render hit error (${msg}); retrying in low-memory safe mode...`);
      onStatus({ status: 'rendering', progress: 14 });
      await runPass(true);
    }

    onStatus({ status: 'done', progress: 100 });
  } catch (err) {
    onStatus({
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
    });
  } finally {
    cleanupStaleRemotionTempDirs(15 * 60 * 1000);
  }
}

export async function renderReelToMp4(
  project: ReelProject,
  outputPath: string,
  port: number,
  onStatus: (patch: Partial<RenderJobStatus>) => void
): Promise<void> {
  const filename = path.basename(project.sourceVideoPath || project.videoUrl);
  const localVideoUrl = filename
    ? `http://127.0.0.1:${port}/media/${encodeURIComponent(filename)}`
    : project.videoUrl;

  await executeRemotionMediaRender({
    compositionId: 'ReelComposition',
    inputProps: {
      project,
      showSafeZone: false,
      videoSrcOverride: localVideoUrl,
      mediaBaseUrl: `http://127.0.0.1:${port}`,
    },
    outputPath,
    crf: 19,
    baseCacheMb: 64,
    onStatus,
  });
}

function toLocalLoopbackUrl(urlOrPath: string | undefined, port: number): string {
  if (!urlOrPath) return '';
  if (/^https?:\/\//i.test(urlOrPath)) return urlOrPath;
  if (urlOrPath.startsWith('/renders/') || urlOrPath.startsWith('/media/')) {
    return `http://127.0.0.1:${port}${urlOrPath}`;
  }
  const base = path.basename(urlOrPath);
  return base ? `http://127.0.0.1:${port}/media/${encodeURIComponent(base)}` : '';
}

export async function renderPromoToMp4(
  promo: PromoProject,
  outputPath: string,
  port: number,
  onStatus: (patch: Partial<RenderJobStatus>) => void
): Promise<void> {
  await executeRemotionMediaRender({
    compositionId: 'PromoReelComposition',
    inputProps: {
      promo,
      beforeSrcOverride: toLocalLoopbackUrl(promo.beforeSourcePath || promo.beforeVideoUrl, port),
      afterSrcOverride: toLocalLoopbackUrl(promo.afterSourcePath || promo.afterVideoUrl, port),
      mediaBaseUrl: `http://127.0.0.1:${port}`,
    },
    outputPath,
    crf: 18,
    baseCacheMb: 128,
    onStatus,
  });
}

export async function renderLogoMotionToMp4(
  variant: 'dark' | 'electric',
  subtitle: string,
  outputPath: string,
  onStatus: (patch: Partial<RenderJobStatus>) => void
): Promise<void> {
  try {
    assertDiskSpaceAvailable(outputPath);
    onStatus({ status: 'bundling', progress: 8 });
    const serveUrl = await getServeUrl();
    const inputProps = { variant, subtitle };

    onStatus({ status: 'rendering', progress: 18 });
    const composition = await selectComposition({
      serveUrl,
      id: 'ZingLogoMotion',
      inputProps,
    });

    await renderMedia({
      composition,
      serveUrl,
      codec: 'h264',
      outputLocation: outputPath,
      inputProps,
      crf: 16,
      pixelFormat: 'yuv420p',
      x264Preset: 'fast',
      concurrency: 1,
      onProgress: ({ progress }) => {
        const pct = Math.min(99, Math.max(18, Math.round(18 + progress * 81)));
        onStatus({ status: 'rendering', progress: pct });
      },
    });
    onStatus({ status: 'done', progress: 100 });
  } catch (err) {
    onStatus({
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function renderLogoStillToPng(
  variant: 'dark' | 'electric',
  subtitle: string,
  outputPngPath: string,
  frame = 75
): Promise<void> {
  ensureSafeRemotionTempEnv();
  const serveUrl = await getServeUrl();
  const inputProps = { variant, subtitle };
  const composition = await selectComposition({
    serveUrl,
    id: 'ZingLogoMotion',
    inputProps,
  });
  await renderStill({
    composition,
    serveUrl,
    output: outputPngPath,
    frame,
    imageFormat: 'png',
    inputProps,
  });
}
