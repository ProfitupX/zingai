import { bundle } from '@remotion/bundler';
import { renderMedia, selectComposition } from '@remotion/renderer';
import path from 'path';
import { ReelProject } from '../src/types/timeline';

export interface RenderJobStatus {
  id: string;
  status: 'queued' | 'bundling' | 'rendering' | 'done' | 'error';
  progress: number;
  outputUrl?: string;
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
    };

    onStatus({ status: 'rendering', progress: 12 });
    const composition = await selectComposition({
      serveUrl,
      id: 'ReelComposition',
      inputProps,
    });

    await renderMedia({
      composition,
      serveUrl,
      codec: 'h264',
      outputLocation: outputPath,
      inputProps,
      crf: 18,
      pixelFormat: 'yuv420p',
      onProgress: ({ progress }) => {
        const pct = Math.min(99, Math.max(12, Math.round(12 + progress * 87)));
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
