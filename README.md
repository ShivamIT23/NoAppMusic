# NoAppMusic (Next.js + TypeScript)

A local-first, offline-ready web music player built with **Next.js (App Router)**, **TypeScript**, **React**, and the **Web Audio API**. Play music straight from your own folders or audio files with zero uploads, no login required, and full server API routes for direct local disk streaming and optional online music discovery.

Live URL: [https://noappmusic.online](https://noappmusic.online)

## Features

- **Zero-upload local folder & file playback** — open folders, scan subfolders recursively, drag-and-drop MP3, FLAC, WAV, M4A, OGG, AAC, OPUS, WebM, and WMA files, or pick single/multiple audio files to play immediately
- **YouTube Music-style playlists** — create playlists with a searchable song picker across opened folders, added files, and built-in mixes; save to playlist with toggleable checkmarks; export self-contained **JSON** or **`.m3u`**; import JSON backups
- **No login / no accounts** — everything stays local in `localStorage` and IndexedDB (only files added to playlists or liked are persisted as blobs; opened folders remain zero-copy)
- **Black & white themes + 6 accent colors** — persistent dark/light toggle with dynamic accent theming across buttons, pills, toggles, and banners
- **Direct disk streaming API (`src/app/api/*`)** — auto-detects OS Music folders and streams audio straight from disk with HTTP 206 Range seeking
- **5-band Graphic Equalizer**, loudness normalization, **4-mode Canvas Visualizer**, **synced lyrics**, sleep timer, playback speed, and listening stats (**Your Mini Wrapped**)
- **Offline-ready PWA** — Service Worker (`public/sw.js`) caches the app shell and assets
- **Built-in SEO & AI discoverability** — Next.js Metadata API, JSON-LD `@graph`, `src/app/robots.ts`, `src/app/sitemap.ts`, `public/llms.txt`, and `public/llms-full.txt`

## Project Structure

```text
src/
  app/
    layout.tsx              # Root metadata, SEO, JSON-LD, theme init, CSS imports
    page.tsx                # Server Component passing local/proxy mode
    robots.ts               # /robots.txt
    sitemap.ts              # /sitemap.xml
    health/route.ts         # GET /health
    api/
      status/route.ts
      browse/route.ts
      pick-folder/route.ts
      folders/{route.ts, add/route.ts, rescan/route.ts, remove/route.ts}
      stream/[trackId]/route.ts
      online/{trending/route.ts, search/route.ts, stream/audius/[trackId]/route.ts}
  components/
    NoAppMusicClient.tsx    # App shell + engine loader
  lib/server/
    localMusic.ts           # Zero-upload folder scanner & HTTP Range streamer
    onlineMusic.ts          # Audius & iTunes discovery + Audius stream proxy
  styles/                   # style.css, body.css, footer.css
  types/noappmusic.ts       # Shared TypeScript interfaces
public/
  engine/                   # data.js, audio.js, script.js (Web Audio & player engine)
  image/                    # Icons, SVG/PNG logo, artwork
  manifest.webmanifest
  sw.js
  llms.txt
  llms-full.txt
  favicon.ico
```

## Run Locally

```bash
npm install
npm run dev
```

Open `http://127.0.0.1:3000` (or double-click `start-player.bat` on Windows for a production build + local server).

## Production & Cloud Deployment

```bash
npm run check   # TypeScript check + engine JS syntax check
npm run build
npm run start
```

Set these environment variables when deploying to a public/cloud host (Render, Railway, Fly.io, Vercel, etc.) so server filesystem endpoints are disabled while keeping the Audius proxy and all browser-local playback features enabled:

- `CLOUD_MODE=true` *(or `DISABLE_LOCAL_DISK=true`; automatically disabled on Vercel when `VERCEL=1`)*
- `PORT=3000` *(usually injected automatically)*
- Health check path: `/health`

## Made by

**Made by [Shivam Gupta](https://shivam-gupta.in) · [OpnixLabs](https://opnixlabs.com)**

- [opnixlabs.com](https://opnixlabs.com)
- [opnixlabs.in](https://opnixlabs.in)
- [shivam-gupta.in](https://shivam-gupta.in)
- [truehook.opnixlabs.com](https://truehook.opnixlabs.com)
