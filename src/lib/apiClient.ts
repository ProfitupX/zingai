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
