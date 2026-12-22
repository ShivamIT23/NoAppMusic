import NoAppMusicClient from '@/components/NoAppMusicClient';
import { isLocalDiskEnabled } from '@/lib/server/localMusic';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const serverMode = isLocalDiskEnabled() ? 'local' : 'proxy';
  return <NoAppMusicClient serverMode={serverMode} />;
}
