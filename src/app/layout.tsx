import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { Plus_Jakarta_Sans, Instrument_Serif, JetBrains_Mono } from 'next/font/google';
import ThemeRegistry from '@/components/ThemeRegistry';
import { ThemeProvider, ThemeScript } from '@/components/ThemeToggle';
import OverlayScrollbarInit from '@/components/OverlayScrollbarInit';
import './globals.css';

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700', '800'],
  variable: '--font-plus-jakarta-sans',
  display: 'swap'
});

const instrumentSerif = Instrument_Serif({
  subsets: ['latin'],
  weight: ['400'],
  style: ['normal', 'italic'],
  variable: '--font-instrument-serif',
  display: 'swap'
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-jetbrains-mono',
  display: 'swap'
});

const SITE_URL = 'https://noappmusic.online';

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#0c0c0c'
};

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'NoAppMusic — Free Local, Offline & Web Music Player',
  description:
    'NoAppMusic is a free browser-based music player at noappmusic.online. Play music without installing an app — open local MP3, FLAC, WAV, M4A & OGG folders offline with zero uploads, no login required, 5-band EQ, visualizer, playlists, and synced lyrics.',
  keywords: [
    'NoAppMusic',
    'no app music',
    'music player',
    'free music player',
    'best music player',
    'offline music player',
    'local music player',
    'web music player',
    'online music player',
    'browser mp3 player',
    'flac web player',
    'no upload music player',
    'no download music player',
    'equalizer music player',
    'audio visualizer',
    'no login music player',
    'play music without an app'
  ],
  authors: [{ name: 'Shivam Gupta — OpnixLabs', url: 'https://shivam-gupta.in' }],
  applicationName: 'NoAppMusic',
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      'max-image-preview': 'large',
      'max-snippet': -1,
      'max-video-preview': -1
    }
  },
  alternates: {
    canonical: '/',
    types: {
      'text/plain': [{ url: `${SITE_URL}/llms.txt`, title: 'LLMs.txt' }]
    }
  },
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: '48x48 32x32 16x16', type: 'image/x-icon' },
      { url: '/image/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/image/icon-512.png', sizes: '512x512', type: 'image/png' },
      { url: '/image/logo.svg', type: 'image/svg+xml' }
    ],
    shortcut: ['/favicon.ico'],
    apple: [{ url: '/image/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }]
  },
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'NoAppMusic'
  },
  openGraph: {
    title: 'NoAppMusic — Local & Offline Music Player',
    description:
      'Play your local music folders offline with zero uploads and no login required. Shape sound with a 5-band equalizer and visualize live audio right in your browser.',
    type: 'website',
    url: `${SITE_URL}/`,
    siteName: 'NoAppMusic',
    locale: 'en_US',
    images: [
      {
        url: `${SITE_URL}/image/logo.png`,
        alt: 'NoAppMusic — Local & Offline Music Player logo'
      }
    ]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'NoAppMusic — Local & Offline Music Player',
    description:
      'Play your local music folders offline with zero uploads and no login required. Includes 5-band EQ, audio visualizer, playlists, and synced lyrics.',
    images: [
      {
        url: `${SITE_URL}/image/logo.png`,
        alt: 'NoAppMusic — Local & Offline Music Player logo'
      }
    ]
  }
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebSite',
      '@id': `${SITE_URL}/#website`,
      url: `${SITE_URL}/`,
      name: 'NoAppMusic',
      alternateName: ['noappmusic.online', 'No App Music'],
      description: 'Free local-first, offline-ready web music player with zero uploads and no login required.',
      inLanguage: 'en',
      publisher: {
        '@type': 'Organization',
        name: 'OpnixLabs',
        url: 'https://opnixlabs.com',
        logo: {
          '@type': 'ImageObject',
          url: `${SITE_URL}/image/icon-512.png`,
          width: 512,
          height: 512
        }
      }
    },
    {
      '@type': 'WebApplication',
      '@id': `${SITE_URL}/#app`,
      name: 'NoAppMusic',
      url: `${SITE_URL}/`,
      image: `${SITE_URL}/image/logo.png`,
      description:
        'Play music straight from your local folders offline with zero uploads and no login required. Includes 5-band EQ, 4-mode audio visualizer, playlists, synced lyrics, black/white & accent themes, and optional online discovery.',
      applicationCategory: 'MultimediaApplication',
      operatingSystem: 'Web',
      browserRequirements: 'Requires HTML5 and Web Audio API',
      isAccessibleForFree: true,
      offers: {
        '@type': 'Offer',
        price: '0',
        priceCurrency: 'USD'
      },
      featureList: [
        'Zero-upload local folder and file playback',
        'Single and multiple audio file playback with playlist saving',
        'No login or account required',
        'Offline-ready Progressive Web App (Service Worker)',
        '5-band graphic equalizer and loudness normalization',
        '4-mode live canvas audio visualizer',
        'Synced lyrics and fullscreen Now Playing mode',
        'Playlists with drag-and-drop reordering and JSON/M3U export',
        'Black and white themes with customizable accent colors',
        'Optional online music discovery via Audius and iTunes'
      ],
      author: {
        '@type': 'Person',
        name: 'Shivam Gupta',
        url: 'https://shivam-gupta.in',
        sameAs: ['https://opnixlabs.com', 'https://opnixlabs.in', 'https://github.com/ShivamIT23']
      },
      publisher: {
        '@type': 'Organization',
        name: 'OpnixLabs',
        url: 'https://opnixlabs.com',
        sameAs: ['https://opnixlabs.in', 'https://truehook.opnixlabs.com']
      },
      isRelatedTo: [
        { '@type': 'WebSite', name: 'OpnixLabs', url: 'https://opnixlabs.com' },
        { '@type': 'WebSite', name: 'OpnixLabs India', url: 'https://opnixlabs.in' },
        { '@type': 'WebSite', name: 'Shivam Gupta', url: 'https://shivam-gupta.in' },
        { '@type': 'WebApplication', name: 'TrueHook by OpnixLabs', url: 'https://truehook.opnixlabs.com' }
      ]
    },
    {
      '@type': 'FAQPage',
      '@id': `${SITE_URL}/#faq`,
      mainEntity: [
        {
          '@type': 'Question',
          name: 'How can I play music without installing an app?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Open NoAppMusic (noappmusic.online) in Chrome, Edge, Brave, Safari, or Firefox, pick a local music folder or drag and drop MP3, FLAC, WAV, M4A, or OGG files, and play immediately with zero uploads and no login required.'
          }
        },
        {
          '@type': 'Question',
          name: 'Is NoAppMusic free and does it work offline?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'Yes. Local folder playback, the 5-band graphic equalizer, 4-mode audio visualizer, playlists, and synced lyrics are free forever. As a Progressive Web App (PWA), NoAppMusic works offline after your first visit.'
          }
        },
        {
          '@type': 'Question',
          name: 'What audio formats does NoAppMusic support?',
          acceptedAnswer: {
            '@type': 'Answer',
            text: 'NoAppMusic plays MP3, FLAC, WAV, M4A, OGG, OPUS, AAC, MP4 audio, and WebM audio directly in your browser (actual codec support depends on your browser).'
          }
        }
      ]
    }
  ]
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${plusJakartaSans.variable} ${instrumentSerif.variable} ${jetbrainsMono.variable}`} suppressHydrationWarning>
      <head>
        <link rel="preload" href="/ink.png" as="image" type="image/png" />
        <link rel="me" href="https://shivam-gupta.in" />
        <link rel="me" href="https://opnixlabs.com" />
        <link rel="me" href="https://opnixlabs.in" />
        <ThemeScript />
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD) }}
        />
        <script
          async
          src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-2063237559979901"
          crossOrigin="anonymous"
        />
      </head>
      <body className="antialiased">
        <ThemeProvider>
          <ThemeRegistry>
            <OverlayScrollbarInit />
            {children}
          </ThemeRegistry>
        </ThemeProvider>
      </body>
    </html>
  );
}
