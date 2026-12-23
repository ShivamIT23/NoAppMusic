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
    }
  ];
}
