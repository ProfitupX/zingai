# Tanglish Reel Studio — AI Editorial Video Editor

Turn raw vertical videos (`9:16`) into high-retention Instagram Reels with **Tanglish kinetic captions**, **3D crimson accent bars**, **minimalist white motion-graphic interstitial cards**, **light-sweep transitions**, and **1080×1920 @ 30fps MP4 export**.

## Features

- **AI Tanglish Director (Gemini Flash)**
  - **Spoken Tanglish / Tamil** mode: Transcribes Tamil/Tanglish speech into clean, modern Tanglish captions with word-level timestamps.
  - **English → Tanglish Hook** mode: Adapts English speech into natural creator-style Tanglish captions.
  - Auto-tags emphasis words (`regular`, `bold`, `red_box`, `script`, `bold_underline`) and converts key moments into White Cards.
- **Remotion Motion-Graphics Engine (`1080×1920`, `30fps`)**
  - **Kinetic Captions**: 3-font editorial typography (`Inter`/`Poppins`, `Montserrat ExtraBold`, `Caveat`/`Dancing Script`) with crimson 3D highlight pills and animated SVG brush underlines.
  - **White Motion-Graphic Cards**: Off-white studio canvas (`#F4F4F4`) with diagonal shadow gradients, subtle 1px grid (`#DCDCDC` @ 35%), `stat_3d_card`, `red_bar_card`, `icon_card`, and `editorial_mix`.
  - **Transitions & Audio**: Diagonal light-sweep flash transitions, procedurally synthesized SFX (`whoosh`, `pop`, `shutter`, `whoosh_pop`), and subtle ducked Lo-Fi BGM.
- **Interactive Studio Editor & MP4 Exporter**
  - Real-time `@remotion/player` 9:16 preview with Instagram Reels safe-zone guide.
  - Word-by-word Tanglish & typography editor, 1-click **Convert to White Card**, and full HD H.264 MP4 export via `@remotion/renderer` + `ffmpeg-static`.

## Quick Start

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure environment**
   ```bash
   cp .env.example .env
   ```
   Add your `GEMINI_API_KEY` to `.env`.

3. **Run in development (UI + API)**
   ```bash
   npm run dev
   ```
   Open `http://localhost:5173`.
