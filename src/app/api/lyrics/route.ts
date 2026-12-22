export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface LyricLine {
  time: number;
  text: string;
}

interface LyricsPayload {
  ok: true;
  found: boolean;
  synced: boolean;
  source: string;
  trackName?: string;
  artistName?: string;
  lines: LyricLine[];
  plainLyrics?: string;
}

interface CacheEntry {
  ts: number;
  data: LyricsPayload;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const USER_AGENT = 'NoAppMusic/2.0 (https://noappmusic.online)';

const globalForLyrics = globalThis as typeof globalThis & {
  __noappmusicLyricsCache?: Map<string, CacheEntry>;
};

function getCache(): Map<string, CacheEntry> {
  if (!globalForLyrics.__noappmusicLyricsCache) {
    globalForLyrics.__noappmusicLyricsCache = new Map();
  }
  return globalForLyrics.__noappmusicLyricsCache;
}

function cleanQueryText(raw: string): string {
  return raw
    .replace(/\.(mp3|wav|flac|m4a|mp4|ogg|opus|aac|webm|wma)$/i, '')
    .replace(/[\(\[]\s*(official\s*(music\s*)?video|official\s*audio|lyric(s)?(\s*video)?|visualizer|hd|hq|4k|320\s*kbps|128\s*kbps|remastered(\s*\d{4})?|audio\s*only|mp3|free\s*download|full\s*song|video\s*song)\s*[\)\]]/gi, ' ')
    .replace(/\b(official\s*video|official\s*audio|lyric\s*video|320\s*kbps|128\s*kbps)\b/gi, ' ')
    .replace(/[_]+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/[-–—]\s*$/, '')
    .trim();
}

function isPlaceholderArtist(artist: string): boolean {
  const lower = artist.trim().toLowerCase();
  return !lower || ['local artist', 'unknown', 'unknown artist', 'various artists', 'audius artist', 'artist'].includes(lower);
}

function parseLrc(lrc: string): LyricLine[] {
  const out: LyricLine[] = [];
  const rows = lrc.split(/\r?\n/);
  const tsRegex = /\[(\d{1,3}):(\d{2})(?:\.(\d{1,3}))?\]/g;

  for (const row of rows) {
    const times: number[] = [];
    let match: RegExpExecArray | null;
    tsRegex.lastIndex = 0;
    while ((match = tsRegex.exec(row)) !== null) {
      const min = parseInt(match[1], 10);
      const sec = parseInt(match[2], 10);
      const fracRaw = match[3] || '0';
      const frac = parseInt(fracRaw, 10) / Math.pow(10, fracRaw.length);
      times.push(Math.round((min * 60 + sec + frac) * 100) / 100);
    }
    if (!times.length) continue;
    const text = row.replace(tsRegex, '').trim();
    if (!text) continue;
    for (const time of times) {
      out.push({ time, text });
    }
  }

  out.sort((a, b) => a.time - b.time);
  return out;
}

function plainToLines(plain: string, durationSec: number): LyricLine[] {
  const rawLines = plain
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(l => l.length > 0);
  if (!rawLines.length) return [];
  const dur = Math.max(30, durationSec || 180);
  const step = Math.max(1.5, (dur - 6) / rawLines.length);
  return rawLines.map((text, idx) => ({
    time: Math.round(idx * step * 10) / 10,
    text
  }));
}

async function fetchJson(url: string, timeoutMs = 7000): Promise<unknown | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      headers: { Accept: 'application/json', 'User-Agent': USER_AGENT },
      signal: controller.signal,
      cache: 'no-store'
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

interface LrcLibTrack {
  trackName?: string;
  artistName?: string;
  albumName?: string;
  duration?: number;
  instrumental?: boolean;
  syncedLyrics?: string | null;
  plainLyrics?: string | null;
}

function buildPayloadFromLrcLib(item: LrcLibTrack, fallbackDuration: number): LyricsPayload | null {
  if (item.syncedLyrics && item.syncedLyrics.trim()) {
    const parsed = parseLrc(item.syncedLyrics);
    if (parsed.length > 0) {
      return {
        ok: true,
        found: true,
        synced: true,
        source: 'LRCLIB',
        trackName: item.trackName,
        artistName: item.artistName,
        lines: parsed,
        plainLyrics: item.plainLyrics || undefined
      };
    }
  }
  if (item.plainLyrics && item.plainLyrics.trim()) {
    const lines = plainToLines(item.plainLyrics, Number(item.duration) || fallbackDuration);
    if (lines.length > 0) {
      return {
        ok: true,
        found: true,
        synced: false,
        source: 'LRCLIB',
        trackName: item.trackName,
        artistName: item.artistName,
        lines,
        plainLyrics: item.plainLyrics
      };
    }
  }
  return null;
}

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const rawTitle = (searchParams.get('title') || '').trim();
  const rawArtist = (searchParams.get('artist') || '').trim();
  const rawAlbum = (searchParams.get('album') || '').trim();
  const duration = Math.max(0, Math.round(Number(searchParams.get('duration') || 0)));

  const title = cleanQueryText(rawTitle);
  const artist = isPlaceholderArtist(rawArtist) ? '' : cleanQueryText(rawArtist);
  const album = cleanQueryText(rawAlbum);

  if (!title) {
    return Response.json({ ok: false, error: 'Track title is required' }, { status: 400 });
  }

  const cacheKey = `${title.toLowerCase()}|${artist.toLowerCase()}|${duration ? Math.round(duration / 10) : 0}`;
  const cache = getCache();
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return Response.json(cached.data, { headers: { 'Cache-Control': 'public, max-age=3600' } });
  }

  // 1. Try exact match on LRCLIB when artist is known
  if (artist) {
    const qs = new URLSearchParams({
      track_name: title,
      artist_name: artist
    });
    if (album && album.toLowerCase() !== 'local files' && album.toLowerCase() !== 'single') {
      qs.set('album_name', album);
    }
    if (duration > 0) qs.set('duration', String(duration));

    const exact = (await fetchJson(`https://lrclib.net/api/get?${qs.toString()}`)) as LrcLibTrack | null;
    if (exact) {
      const payload = buildPayloadFromLrcLib(exact, duration);
      if (payload) {
        cache.set(cacheKey, { ts: Date.now(), data: payload });
        return Response.json(payload, { headers: { 'Cache-Control': 'public, max-age=3600' } });
      }
    }
  }

  // 2. Try LRCLIB search (works even with messy filenames or missing artist)
  const searchQuery = artist ? `${artist} ${title}` : title;
  const searchRes = (await fetchJson(
    `https://lrclib.net/api/search?q=${encodeURIComponent(searchQuery)}`
  )) as LrcLibTrack[] | null;

  if (Array.isArray(searchRes) && searchRes.length > 0) {
    const withLyrics = searchRes.filter(
      it => (it.syncedLyrics && it.syncedLyrics.trim()) || (it.plainLyrics && it.plainLyrics.trim())
    );
    if (withLyrics.length > 0) {
      withLyrics.sort((a, b) => {
        const aSync = a.syncedLyrics && a.syncedLyrics.trim() ? 1 : 0;
        const bSync = b.syncedLyrics && b.syncedLyrics.trim() ? 1 : 0;
        if (aSync !== bSync) return bSync - aSync;
        if (duration > 0 && a.duration && b.duration) {
          return Math.abs(a.duration - duration) - Math.abs(b.duration - duration);
        }
        return 0;
      });
      const best = buildPayloadFromLrcLib(withLyrics[0], duration);
      if (best) {
        cache.set(cacheKey, { ts: Date.now(), data: best });
        return Response.json(best, { headers: { 'Cache-Control': 'public, max-age=3600' } });
      }
    }
  }

  // 3. Fallback to Lyrics.ovh (plain lyrics) when artist is known
  if (artist) {
    const ovh = (await fetchJson(
      `https://api.lyrics.ovh/v1/${encodeURIComponent(artist)}/${encodeURIComponent(title)}`
    )) as { lyrics?: string } | null;
    if (ovh && typeof ovh.lyrics === 'string' && ovh.lyrics.trim()) {
      const cleaned = ovh.lyrics.trim();
      const lines = plainToLines(cleaned, duration || 180);
      if (lines.length > 0) {
        const payload: LyricsPayload = {
          ok: true,
          found: true,
          synced: false,
          source: 'Lyrics.ovh',
          trackName: title,
          artistName: artist,
          lines,
          plainLyrics: cleaned
        };
        cache.set(cacheKey, { ts: Date.now(), data: payload });
        return Response.json(payload, { headers: { 'Cache-Control': 'public, max-age=3600' } });
      }
    }
  }

  const notFound: LyricsPayload = {
    ok: true,
    found: false,
    synced: false,
    source: 'none',
    lines: []
  };
  cache.set(cacheKey, { ts: Date.now() - (CACHE_TTL_MS - 10 * 60 * 1000), data: notFound });
  return Response.json(notFound, { headers: { 'Cache-Control': 'no-store' } });
}
