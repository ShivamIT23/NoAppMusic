import NoAppMusicClient from '@/components/NoAppMusicClient';
import { getGoBackendUrl } from '@/lib/server/goProxy';

export const dynamic = 'force-dynamic';

async function fetchInitialSiteContent(): Promise<Record<string, unknown> | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const res = await fetch(`${getGoBackendUrl()}/api/site-content/default`, {
      cache: 'no-store',
      signal: controller.signal
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { ok?: boolean; content?: Record<string, unknown> };
    return data?.content && typeof data.content === 'object' ? data.content : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

export default async function HomePage() {
  const serverMode = process.env.ENABLE_LOCAL_DISK === 'true' ? 'local' : 'proxy';
  const initialSiteContent = await fetchInitialSiteContent();
  return <NoAppMusicClient serverMode={serverMode} initialSiteContent={initialSiteContent} />;
}
