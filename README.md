# ZingAI — AI Shorts & Reels Editing SaaS

Turn raw talking-head clips (`<= 60s`) into viral `9:16` Shorts & Reels with Romanized captions (Tanglish, Hinglish, Kanglish, Teluglish, Arabizi, and global dialects), animated motion visuals + exact photo inserts, dynamic soundtrack/SFX synthesis, live preview, and `1080×1920` MP4 export gated by account login + UPI/Wallet checkout.

## Why Vercel Alone Shows `404 ("The page could not be found")` on Video Upload

Video analysis (`FFmpeg` audio/silence cutting) and `1080×1920` MP4 rendering require a long-running Node server (which exceeds Vercel/Netlify static-host limits).

Choose either hosting setup below:

### Option 1 (Recommended — 1-Click All-in-One Full Stack on Render or Railway)
Hosts **both** the UI (`dist/`) and the video processing + MP4 export API (`/api/*`) on one URL using the included [Dockerfile](Dockerfile) and [render.yaml](render.yaml):
1. Connect `ProfitupX/zingai` to **Render** (Blueprint / Docker) or **Railway**.
2. Set Environment Variables:
   - `GEMINI_API_KEY` *(required)*
   - `GEMINI_MODEL=gemini-3.1-flash-lite`
   - `GEMINI_MOTION_MODEL=gemini-3-flash-preview`
   - `VITE_SUPABASE_URL` & `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `GOOGLE_SEARCH_API_KEY` & `GOOGLE_SEARCH_CX` *(optional)*
3. Deploy — `/api/analyze` and MP4 exports work immediately on the same URL.

### Option 2 (Vercel or Netlify Frontend + Render/Railway Backend)
If you keep the frontend on **Vercel** or **Netlify**:
1. Deploy the Node backend first on **Render / Railway** (Option 1 above) to get its URL, e.g. `https://zingai-saas.onrender.com`.
2. In Vercel/Netlify Project Settings → **Environment Variables**, add:
   - `VITE_API_BASE_URL=https://zingai-saas.onrender.com`
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_PUBLISHABLE_KEY`
3. **Redeploy Vercel/Netlify** so Vite embeds `VITE_API_BASE_URL` into `dist/`.

## Local Development

```bash
npm install
cp .env.example .env
# Set GEMINI_API_KEY in .env
npm run dev
```

Open `http://localhost:5173`.
