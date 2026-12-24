import NoAppMusicClient from '@/components/NoAppMusicClient';

export const dynamic = 'force-dynamic';

export default function HomePage() {
  const serverMode = process.env.ENABLE_LOCAL_DISK === 'true' ? 'local' : 'proxy';
  return <NoAppMusicClient serverMode={serverMode} />;
}
