export type AppDeploymentMode = 'saas' | 'local';

export const APP_MODE: AppDeploymentMode =
  import.meta.env.VITE_APP_MODE === 'local' ? 'local' : 'saas';

/** Owner-only full local mode (Live AI Edit Bar, unlimited local downloads, reference tools) */
export const IS_OWNER_LOCAL_MODE = APP_MODE === 'local';

/** Public production SaaS mode (Login/Signup gate, UPI/Wallet payment unlock, worldwide auto-edit styles) */
export const IS_SAAS_PRODUCTION = !IS_OWNER_LOCAL_MODE;

/** Strict 60-second max raw video upload duration for SaaS users */
export const MAX_RAW_VIDEO_SECONDS = 60;
