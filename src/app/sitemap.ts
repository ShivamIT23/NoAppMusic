import type { MetadataRoute } from 'next';

export default function sitemap(): MetadataRoute.Sitemap {
  return [
    {
      url: 'https://noappmusic.online/',
      lastModified: new Date('2026-12-22'),
      changeFrequency: 'weekly',
      priority: 1.0,
      images: ['https://noappmusic.online/image/logo.png']
    },
    {
      url: 'https://noappmusic.online/top-10-music-players',
      lastModified: new Date('2026-12-28'),
      changeFrequency: 'monthly',
      priority: 0.9
    },
    {
      url: 'https://noappmusic.online/pricing',
      lastModified: new Date('2026-12-22'),
      changeFrequency: 'monthly',
      priority: 0.8
    },
    {
      url: 'https://noappmusic.online/extension',
      lastModified: new Date('2026-12-23'),
      changeFrequency: 'monthly',
      priority: 0.8
    },
    {
      url: 'https://noappmusic.online/privacy',
      lastModified: new Date('2026-12-28'),
      changeFrequency: 'yearly',
      priority: 0.5
    },
    {
      url: 'https://noappmusic.online/terms',
      lastModified: new Date('2026-12-28'),
      changeFrequency: 'yearly',
      priority: 0.5
    },
    {
      url: 'https://noappmusic.online/refund',
      lastModified: new Date('2026-12-28'),
      changeFrequency: 'yearly',
      priority: 0.5
    }
  ];
}
