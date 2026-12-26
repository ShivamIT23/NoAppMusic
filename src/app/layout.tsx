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
  title: 'NoAppMusic — Local & Offline Music Player',
  description:
    'NoAppMusic — Free local & offline web music player at noappmusic.online. Play MP3, FLAC, WAV, M4A & OGG straight from your folders with zero uploads, no login required, 5-band EQ, visualizer, playlists, and synced lyrics.',
  keywords: [
    'NoAppMusic',
    'local music player',
    'offline music player',
    'web music player',
    'browser mp3 player',
    'flac web player',
    'no upload music player',
    'equalizer',
    'audio visualizer',
    'no login music player'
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
      { url: '/image/logo.svg?v=3', type: 'image/svg+xml' },
      { url: '/favicon.ico?v=3', sizes: 'any' },
      { url: '/image/favicon-32x32.png?v=3', sizes: '32x32', type: 'image/png' },
      { url: '/image/favicon-16x16.png?v=3', sizes: '16x16', type: 'image/png' }
    ],
    shortcut: ['/favicon.ico?v=3'],
    apple: [{ url: '/image/apple-touch-icon.png?v=3', sizes: '180x180' }]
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
      description: 'Free local-first, offline-ready web music player with zero uploads and no login required.',
      inLanguage: 'en',
      publisher: {
        '@type': 'Organization',
        name: 'OpnixLabs',
        url: 'https://opnixlabs.com'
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
