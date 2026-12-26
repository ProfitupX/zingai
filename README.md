# ZingAI — AI Shorts & Reels Editing SaaS

Pure JavaScript/TypeScript SaaS platform for turning raw talking-head clips (`<= 60s`) into viral `9:16` Shorts & Reels with **Gemini AI Romanized captions** (Tanglish, Hinglish, Kanglish, Teluglish, Arabiglish, and custom global dialects), **AI-generated animated motion graphics + exact entity photo inserts**, **dynamic BGM/SFX synthesis**, **Remotion studio preview**, and **1080×1920 MP4 export** gated by **Supabase Auth + UPI/Wallet unlock**.

## Hosting Guide (SaaS Production Mode)

By default, `npm run build` and `npm run start` run in strict **`saas` production mode** (`VITE_APP_MODE=saas`, `CAPTIONGLOW_MODE=saas`).

### 1. Database Setup (Supabase)
Run the SQL migration in your Supabase SQL Editor:
- [supabase/migrations/20261225_captionglow_saas.sql](supabase/migrations/20261225_captionglow_saas.sql)

### 2. Frontend Hosting (Vercel or Netlify)
`vercel.json` and `netlify.toml` are preconfigured for zero-config SPA deploys:
- **Build Command**: `npm run build`
- **Output Directory**: `dist`
- **Environment Variables**:
  - `VITE_SUPABASE_URL` — your Supabase project URL
  - `VITE_SUPABASE_PUBLISHABLE_KEY` — your Supabase publishable/anon key
  - `VITE_API_BASE_URL` — URL of your deployed Node/Remotion API server (for example `https://zingai-api.onrender.com`)

### 3. Full-Stack / Render API Hosting (Render, Railway, Fly.io, or VPS)
Hosts both the REST + FFmpeg + Remotion MP4 rendering server (`/api/*`) and static `dist/` frontend from one service:
- **Build Command**: `npm install && npm run build`
- **Start Command**: `npm run start`
- **Environment Variables**:
  - `GEMINI_API_KEY` — required for Gemini multimodal captioning & motion generation
  - `GEMINI_MODEL` — defaults to `gemini-3.1-flash-lite`
  - `GEMINI_MOTION_MODEL` — defaults to `gemini-3-flash-preview`
  - `VITE_SUPABASE_URL` & `VITE_SUPABASE_PUBLISHABLE_KEY`
  - `GOOGLE_SEARCH_API_KEY` & `GOOGLE_SEARCH_CX` *(optional, for enhanced Google Custom Search image fallback)*

## Local Development

```bash
npm install
cp .env.example .env
# Set GEMINI_API_KEY in .env
npm run dev
```

Open `http://localhost:5173`.
