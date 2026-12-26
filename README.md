# ZingAI — AI Shorts & Reels Editing SaaS

Turn raw talking-head clips (`<= 60s`) into viral `9:16` Shorts & Reels with Romanized captions (Tanglish, Hinglish, Kanglish, Teluglish, Arabizi, and global dialects), animated motion visuals + exact photo inserts, bespoke soundtrack/SFX synthesis, live preview, and **on-device `1080×1920` MP4 export** gated by account login + UPI/Wallet checkout.

## Deploy 100% Free & 24/7 Online on Vercel (Recommended)

ZingAI now runs natively on **Vercel Free** with zero external Render/Railway servers required:
- **Browser Device Engine**: Raw videos never exceed Vercel's 4.5 MB limit — audio extraction (`12kHz` WAV `< 2 MB`), silence detection, bespoke BGM/SFX synthesis, IndexedDB caching, and final hardware `WebCodecs` `1080×1920` H.264 + AAC `.mp4` rendering all run locally on your user's laptop/phone!
- **Vercel Serverless Functions (`/api/*`)**: Handle lightweight Gemini ASR/Editorial Director (`/api/captions`), Stage 2 Motion + inline base64 photo scenes (`/api/motion`), and strict Supabase payment unlock gating (`/api/render-verify`) while keeping your `GEMINI_API_KEY` secret on the server.

### Vercel Setup
1. Import `ProfitupX/zingai` in **Vercel**.
2. Add Environment Variables in **Vercel Project Settings**:
   - `GEMINI_API_KEY` *(required)*
   - `GEMINI_MODEL=gemini-3.1-flash-lite` *(optional default)*
   - `GEMINI_MOTION_MODEL=gemini-3-flash-preview` *(optional default)*
   - `VITE_SUPABASE_URL` & `VITE_SUPABASE_PUBLISHABLE_KEY`
   - `GOOGLE_SEARCH_API_KEY` & `GOOGLE_SEARCH_CX` *(optional — enhances exact product photo search)*
3. Click **Deploy** — 24/7 online on Vercel Hobby Free without sleeping servers!

## Local SaaS & Owner Admin Development

```bash
npm install
cp .env.example .env
# Set GEMINI_API_KEY and SUPABASE_SERVICE_ROLE_KEY in .env
npm run dev
```

- SaaS mode: `http://localhost:5173`
- Owner Local + Admin Approval Mode (`#/admin`, `#/promo-maker`): `npm run dev:local`
