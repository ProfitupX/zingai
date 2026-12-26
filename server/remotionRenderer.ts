import { bundle } from '@remotion/bundler';
import { renderMedia, renderStill, selectComposition } from '@remotion/renderer';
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

let cachedBundleLocation: string | null = null;
let bundlingPromise: Promise<string> | null = null;

async function getServeUrl(): Promise<string> {
  if (cachedBundleLocation) return cachedBundleLocation;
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
    }).then((loc) => {
      cachedBundleLocation = loc;
      return loc;
    });
  }
  return bundlingPromise;
}

export async function renderReelToMp4(
  project: ReelProject,
  outputPath: string,
  port: number,
  onStatus: (patch: Partial<RenderJobStatus>) => void
): Promise<void> {
  try {
    onStatus({ status: 'bundling', progress: 5 });
    const serveUrl = await getServeUrl();

    // Ensure Remotion headless renderer can fetch the uploaded source video reliably
    const filename = path.basename(project.sourceVideoPath || project.videoUrl);
    const localVideoUrl = filename
      ? `http://127.0.0.1:${port}/media/${encodeURIComponent(filename)}`
      : project.videoUrl;

    const inputProps = {
      project,
      showSafeZone: false,
      videoSrcOverride: localVideoUrl,
      mediaBaseUrl: `http://127.0.0.1:${port}`,
    };

    onStatus({ status: 'rendering', progress: 12 });
    const composition = await selectComposition({
      serveUrl,
      id: 'ReelComposition',
      inputProps,
    });

    const runRender = async (safeLowMemMode: boolean) => {
      await renderMedia({
        composition,
        serveUrl,
        codec: 'h264',
        outputLocation: outputPath,
        inputProps,
        crf: 19,
        pixelFormat: 'yuv420p',
        imageFormat: 'jpeg',
        jpegQuality: 92,
        x264Preset: 'veryfast',
        concurrency: safeLowMemMode ? 1 : 2,
        offthreadVideoCacheSizeInBytes: (safeLowMemMode ? 32 : 64) * 1024 * 1024,
        mediaCacheSizeInBytes: (safeLowMemMode ? 32 : 64) * 1024 * 1024,
        offthreadVideoThreads: 1,
        disallowParallelEncoding: safeLowMemMode,
        disableSharedMemoryCapture: safeLowMemMode,
        onProgress: ({ progress }) => {
          const pct = Math.min(99, Math.max(12, Math.round(12 + progress * 87)));
          onStatus({ status: 'rendering', progress: pct });
        },
      });
    };

    try {
      await runRender(false);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      console.warn(`Primary render hit error (${msg}); retrying in low-memory safe mode...`);
      onStatus({ status: 'rendering', progress: 14 });
      await runRender(true);
    }

    onStatus({ status: 'done', progress: 100 });
  } catch (err) {
    onStatus({
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
    });
  }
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
  try {
    onStatus({ status: 'bundling', progress: 5 });
    const serveUrl = await getServeUrl();

    const inputProps = {
      promo,
      beforeSrcOverride: toLocalLoopbackUrl(promo.beforeSourcePath || promo.beforeVideoUrl, port),
      afterSrcOverride: toLocalLoopbackUrl(promo.afterSourcePath || promo.afterVideoUrl, port),
      mediaBaseUrl: `http://127.0.0.1:${port}`,
    };

    onStatus({ status: 'rendering', progress: 12 });
    const composition = await selectComposition({
      serveUrl,
      id: 'PromoReelComposition',
      inputProps,
    });

    const runRender = async (safeLowMemMode: boolean) => {
      await renderMedia({
        composition,
        serveUrl,
        codec: 'h264',
        outputLocation: outputPath,
        inputProps,
        crf: 18,
        pixelFormat: 'yuv420p',
        imageFormat: 'jpeg',
        jpegQuality: 92,
        x264Preset: 'veryfast',
        concurrency: safeLowMemMode ? 1 : 2,
        offthreadVideoCacheSizeInBytes: (safeLowMemMode ? 32 : 64) * 1024 * 1024,
        mediaCacheSizeInBytes: (safeLowMemMode ? 32 : 64) * 1024 * 1024,
        offthreadVideoThreads: 1,
        disallowParallelEncoding: safeLowMemMode,
        disableSharedMemoryCapture: safeLowMemMode,
        onProgress: ({ progress }) => {
          const pct = Math.min(99, Math.max(12, Math.round(12 + progress * 87)));
          onStatus({ status: 'rendering', progress: pct });
        },
      });
    };

    try {
      await runRender(false);
    } catch (firstErr) {
      const msg = firstErr instanceof Error ? firstErr.message : String(firstErr);
      console.warn(`Primary promo render hit error (${msg}); retrying in low-memory safe mode...`);
      onStatus({ status: 'rendering', progress: 14 });
      await runRender(true);
    }

    onStatus({ status: 'done', progress: 100 });
  } catch (err) {
    onStatus({
      status: 'error',
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

export async function renderLogoMotionToMp4(
  variant: 'dark' | 'electric',
  subtitle: string,
  outputPath: string,
  onStatus: (patch: Partial<RenderJobStatus>) => void
): Promise<void> {
  try {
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
