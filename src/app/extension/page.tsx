import type { Metadata } from 'next';
import ExtensionPageClient from '@/components/ExtensionPageClient';

export const metadata: Metadata = {
  title: 'Browser Extension — NoAppMusic',
  description:
    'Download the free NoAppMusic browser extension (Chrome, Edge, Brave) to control playback, volume amplifier (300%), shuffle, repeat, and always-on-top mini player from any tab.',
  alternates: { canonical: '/extension' }
};

export default function ExtensionPage() {
  return <ExtensionPageClient />;
}
