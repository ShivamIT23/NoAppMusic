import type { OnlineTrackRecord } from '@/types/noappmusic';

const APP_NAME = 'NoAppMusic';
const AUDIUS_API_HOSTS = ['api.audius.co', 'discoveryprovider.audius.co'];
const ONLINE_CACHE_TTL_MS = 5 * 60 * 1000;

interface CacheEntry<T> {
  ts: number;
  data: T;
}

const globalForOnline = globalThis as typeof globalThis & {
  __noappmusicOnlineCache?: Map<string, CacheEntry<unknown>>;
};

function getCache(): Map<string, CacheEntry<unknown>> {
  if (!globalForOnline.__noappmusicOnlineCache) {
    globalForOnline.__noappmusicOnlineCache = new Map();
  }
  return globalForOnline.__noappmusicOnlineCache;
}

async function fetchJsonWithTimeout(urlStr: string, timeoutMs = 8000): Promise<unknown> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(urlStr, {
      headers: { Accept: 'application/json', 'User-Agent': APP_NAME },
      signal: controller.signal,
      cache: 'no-store'
    });
    if (!res.ok) throw new Error(`Upstream HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

interface RawAudiusTrack {
  id?: string | number;
  title?: string;
  mood?: string;
  genre?: string;
  duration?: number;
  play_count?: number;
  artwork?: Record<string, string>;
  user?: {
    name?: string;
    handle?: string;
    is_verified?: boolean;
    profile_picture?: Record<string, string>;
  };
}

function mapAudiusTrack(t: RawAudiusTrack): OnlineTrackRecord | null {
  if (!t || !t.id || !t.title) return null;
  const art = t.artwork || {};
  const cover = art['480x480'] || art['1000x1000'] || art['150x150'] || '';
  const user = t.user || {};
  const avatar = (user.profile_picture && (user.profile_picture['480x480'] || user.profile_picture['150x150'])) || cover;
  return {
    id: 'aud-' + String(t.id),
    providerId: String(t.id),
    provider: 'audius',
    title: String(t.title),
    artistName: String(user.name || user.handle || 'Audius Artist'),
    artistVerified: !!user.is_verified,
    artistCover: avatar,
    albumName: t.mood || t.genre || 'Audius Single',
    duration: Number(t.duration) || 180,
    plays: Number(t.play_count) || 0,
    genre: String(t.genre || 'Music'),
    cover,
    streamUrl: `/api/online/stream/audius/${encodeURIComponent(String(t.id))}`,
    fullLength: true
  };
}

interface RawItunesTrack {
  trackId?: string | number;
  previewUrl?: string;
  artworkUrl100?: string;
  trackName?: string;
  artistName?: string;
  collectionName?: string;
  primaryGenreName?: string;
}

function mapItunesTrack(item: RawItunesTrack): OnlineTrackRecord | null {
  if (!item || !item.trackId || !item.previewUrl) return null;
  const art = String(item.artworkUrl100 || '').replace('100x100bb', '480x480bb');
  return {
    id: 'itn-' + String(item.trackId),
    providerId: String(item.trackId),
    provider: 'itunes',
    title: String(item.trackName || 'Untitled'),
    artistName: String(item.artistName || 'Artist'),
    artistVerified: false,
    artistCover: art,
    albumName: String(item.collectionName || 'Single'),
    duration: 30,
    plays: 0,
    genre: String(item.primaryGenreName || 'Pop'),
    cover: art,
    streamUrl: String(item.previewUrl),
    fullLength: false
  };
}

async function fetchAudius(pathAndQuery: string): Promise<{ host: string; tracks: OnlineTrackRecord[] }> {
  let lastErr: unknown = null;
  for (const host of AUDIUS_API_HOSTS) {
    try {
      const sep = pathAndQuery.includes('?') ? '&' : '?';
      const data = (await fetchJsonWithTimeout(
        `https://${host}${pathAndQuery}${sep}app_name=${APP_NAME}`
      )) as { data?: RawAudiusTrack[] };
      if (data && Array.isArray(data.data)) {
        return {
          host,
          tracks: data.data.map(mapAudiusTrack).filter((t): t is OnlineTrackRecord => t !== null)
        };
      }
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error('Audius unavailable');
}

export async function getOnlineTrending(genre = '', limit = 24) {
  const safeLimit = Math.max(5, Math.min(50, Number(limit) || 24));
  const key = `trend:${genre}:${safeLimit}`;
  const cache = getCache();
  const cached = cache.get(key) as CacheEntry<{ ok: true; provider: 'audius'; tracks: OnlineTrackRecord[] }> | undefined;
  if (cached && Date.now() - cached.ts < ONLINE_CACHE_TTL_MS) return cached.data;

  const qs = genre
    ? `/v1/tracks/trending?time=week&limit=${safeLimit}&genre=${encodeURIComponent(genre)}`
    : `/v1/tracks/trending?time=week&limit=${safeLimit}`;
  const { tracks } = await fetchAudius(qs);
  const result = { ok: true as const, provider: 'audius' as const, tracks };
  cache.set(key, { ts: Date.now(), data: result });
  return result;
}

export async function getOnlineSearch(query: string, provider: 'audius' | 'itunes' = 'audius', limit = 20) {
  const q = query.trim();
  if (!q) return { ok: true as const, provider, tracks: [] as OnlineTrackRecord[] };
  const safeLimit = Math.max(5, Math.min(40, Number(limit) || 20));
  const key = `search:${provider}:${q.toLowerCase()}:${safeLimit}`;
  const cache = getCache();
  const cached = cache.get(key) as CacheEntry<{ ok: true; provider: 'audius' | 'itunes'; tracks: OnlineTrackRecord[] }> | undefined;
  if (cached && Date.now() - cached.ts < ONLINE_CACHE_TTL_MS) return cached.data;

  let tracks: OnlineTrackRecord[] = [];
  if (provider === 'itunes') {
    const data = (await fetchJsonWithTimeout(
      `https://itunes.apple.com/search?media=music&entity=song&limit=${safeLimit}&term=${encodeURIComponent(q)}`
    )) as { results?: RawItunesTrack[] };
    tracks = Array.isArray(data?.results)
      ? data.results.map(mapItunesTrack).filter((t): t is OnlineTrackRecord => t !== null)
      : [];
  } else {
    const out = await fetchAudius(`/v1/tracks/search?query=${encodeURIComponent(q)}&limit=${safeLimit}`);
    tracks = out.tracks;
  }
  const result = { ok: true as const, provider, tracks };
  cache.set(key, { ts: Date.now(), data: result });
  return result;
}

export async function fetchAudiusStreamResponse(trackId: string, rangeHeader: string | null): Promise<Response> {
  let lastError: unknown = null;
  for (const host of AUDIUS_API_HOSTS) {
    const targetUrl = `https://${host}/v1/tracks/${encodeURIComponent(trackId)}/stream?app_name=${APP_NAME}`;
    const headers: Record<string, string> = { 'User-Agent': APP_NAME };
    if (rangeHeader) headers.Range = rangeHeader;

    try {
      const upRes = await fetch(targetUrl, {
        headers,
        redirect: 'follow',
        cache: 'no-store'
      });
      if (upRes.status >= 400) {
        lastError = new Error(`Audius HTTP ${upRes.status}`);
        continue;
      }
      const resHeaders = new Headers();
      resHeaders.set('Content-Type', upRes.headers.get('content-type') || 'audio/mpeg');
      resHeaders.set('Accept-Ranges', upRes.headers.get('accept-ranges') || 'bytes');
      resHeaders.set('Cache-Control', 'no-cache');
      const contentLen = upRes.headers.get('content-length');
      const contentRange = upRes.headers.get('content-range');
      if (contentLen) resHeaders.set('Content-Length', contentLen);
      if (contentRange) resHeaders.set('Content-Range', contentRange);
      return new Response(upRes.body, {
        status: upRes.status,
        headers: resHeaders
      });
    } catch (e) {
      lastError = e;
    }
  }
  const msg = lastError instanceof Error ? lastError.message : 'Could not stream track from Audius';
  return new Response(msg, { status: 502, headers: { 'Content-Type': 'text/plain' } });
}
