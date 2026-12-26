/**
 * Resolves backend API & media asset paths across local dev proxy, monolithic Node hosting,
 * and decoupled Netlify / Vercel frontend deployments via optional VITE_API_BASE_URL.
 */
export function getApiBaseUrl(): string {
  const raw =
    typeof import.meta !== 'undefined' && import.meta.env?.VITE_API_BASE_URL
      ? String(import.meta.env.VITE_API_BASE_URL).trim()
      : '';
  return raw.replace(/\/+$/, '');
}

export function apiUrl(pathOrUrl: string): string {
  if (!pathOrUrl) return pathOrUrl;
  if (/^(https?|blob|data):/i.test(pathOrUrl)) return pathOrUrl;
  const base = getApiBaseUrl();
  if (!base) return pathOrUrl;
  return pathOrUrl.startsWith('/') ? `${base}${pathOrUrl}` : `${base}/${pathOrUrl}`;
}

/**
 * Safely parses JSON from API responses so static-host 404/HTML pages
 * (e.g. Vercel "The page could not be found") surface clear instructions
 * instead of "Unexpected token 'T', ... is not valid JSON".
 */
export async function parseApiJson<T = Record<string, unknown>>(
  res: Response,
  fallbackError = 'Request failed'
): Promise<T> {
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : {};
  } catch {
    const missingApiBase = !getApiBaseUrl();
    const isStaticHost404 =
      res.status === 404 || /the page could not be found|<!doctype html|<html/i.test(text);
    if (isStaticHost404 && missingApiBase) {
      throw new Error(
        `Video processing backend is not connected on this host (HTTP ${res.status}). Host the full-stack app on Render/Railway (npm run start), or set VITE_API_BASE_URL in your frontend host settings.`
      );
    }
    const snippet = text.replace(/\s+/g, ' ').trim().slice(0, 140);
    throw new Error(
      `Server returned HTTP ${res.status}${snippet ? ` (${snippet})` : ''}. Check GEMINI_API_KEY & server logs.`
    );
  }

  if (!res.ok) {
    const errObj = parsed as { error?: string; message?: string } | null;
    throw new Error(errObj?.error || errObj?.message || `${fallbackError} (HTTP ${res.status})`);
  }

  return parsed as T;
}

export interface PolledRenderJobState {
  status: 'queued' | 'bundling' | 'rendering' | 'done' | 'error';
  progress?: number;
  outputUrl?: string;
  exportedFilePath?: string;
  error?: string;
}

/**
 * Polls a background render job until completion or terminal failure, surfacing 404 restarts
 * or repeated proxy/network drops cleanly instead of hanging at the last progress percentage.
 */
export function subscribeRenderJob<T extends PolledRenderJobState>(
  jobId: string,
  handlers: {
    onUpdate: (data: T) => void;
    onError: (message: string) => void;
  },
  intervalMs = 850
): () => void {
  let active = true;
  let consecutiveFailures = 0;

  const timer = setInterval(async () => {
    try {
      const res = await fetch(apiUrl(`/api/render/${jobId}`));
      if (!active) return;

      if (res.status === 404) {
        clearInterval(timer);
        handlers.onError('Render session was interrupted or server restarted. Please click Export again.');
        return;
      }

      const data = await parseApiJson<T>(res, 'Failed to check render status');
      if (!active) return;

      consecutiveFailures = 0;
      handlers.onUpdate(data);

      if (data.status === 'done' || data.status === 'error') {
        clearInterval(timer);
      }
    } catch (err) {
      if (!active) return;
      consecutiveFailures += 1;
      if (consecutiveFailures >= 4) {
        clearInterval(timer);
        const detail = err instanceof Error ? err.message : 'Lost connection to render server';
        handlers.onError(
          `Render server disconnected (${detail}). Free disk space on C:/workspace and restart local server if needed.`
        );
      }
    }
  }, intervalMs);

  return () => {
    active = false;
    clearInterval(timer);
  };
}
