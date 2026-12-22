# NoAppMusic

A local-first, offline-ready web music player built with pure HTML5, CSS3, JavaScript, and the Web Audio API. Play music straight from your own folders with zero uploads and no app install required.

## Features

- **Local-first folder playback (zero uploads)** — open folders, scan subfolders recursively, drag-and-drop MP3, FLAC, WAV, M4A, OGG, AAC & OPUS files
- **Works offline** — Service Worker caches the app shell (`sw.js`) and PWA manifest (`manifest.webmanifest`) so NoAppMusic launches and plays local music with no internet
- **Direct disk streaming (optional `node server.js`)** — auto-detects OS Music folders and streams audio straight from disk with HTTP Range seeking
- **5-band Graphic Equalizer**, loudness normalization, and **4-mode Canvas Visualizer**
- **Synced lyrics**, playlists with drag-and-drop reordering, sleep timer, playback speed, and listening stats
- **Optional online discovery** — Audius full-length streams & iTunes 30-second previews when online (automatically paused offline)
- **Built-in Web Audio synthesizer mixes** for instant offline playback before adding folders

## Deploy Live

### Option 1: GitHub Pages (Recommended — Free Static Hosting)

This repository includes [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), which publishes only the public frontend files (`index.html`, CSS, JS, `sw.js`, `manifest.webmanifest`, `favicon.ico`, `image/`, `.nojekyll`).

1. Commit and push your changes to `main`.
2. In your GitHub repository, open **Settings → Pages**.
3. Under **Build and deployment → Source**, choose **GitHub Actions**.
4. The site deploys automatically to `https://shivamit23.github.io/Collab_Spotify_Project/`.

### Option 2: Vercel / Netlify / Cloudflare Pages

Import this GitHub repository with:

- **Framework Preset:** Other / Static
- **Build Command:** *(leave empty)*
- **Output Directory:** `.`

*(Avoid exposing `local-folders.json` — it is excluded by `.gitignore`.)*

### Option 3: Cloud Node.js Proxy (Render / Railway / Fly.io)

Deploy `server.js` if you want Audius audio streams proxied from your own origin (keeps EQ & visualizer active on streams whose upstream node omits CORS headers):

- **Start Command:** `npm start`
- **Health Check Path:** `/health`
- **Environment Variables:**
  - `HOST=0.0.0.0`
  - `CLOUD_MODE=true`
  - `PORT` *(usually injected automatically by the host)*

In cloud proxy mode, all local filesystem endpoints (`/api/browse`, `/api/pick-folder`, `/api/folders*`, `/api/stream/*`) and sensitive static files (`server.js`, `local-folders.json`, `start-player.bat`, `package.json`, `README.md`, dotfiles) are automatically disabled/blocked.

## Run Locally

- **Static / Browser mode:** Open `index.html` or serve the folder with any static server.
- **Direct local music streaming (Windows):** Double-click `start-player.bat`, or run:
  ```bash
  node server.js
  ```
  Then open `http://127.0.0.1:5173`.

## Made by

**Made by [Shivam Gupta](https://shivam-gupta.in) · [OpnixLabs](https://opnixlabs.com)**

- [opnixlabs.com](https://opnixlabs.com)
- [opnixlabs.in](https://opnixlabs.in)
- [shivam-gupta.in](https://shivam-gupta.in)
- [truehook.opnixlabs.com](https://truehook.opnixlabs.com)
