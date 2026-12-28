import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPageLayout, { type LegalSection } from '@/components/LegalPageLayout';

const SITE_URL = 'https://noappmusic.online';
const LAST_UPDATED = 'December 28, 2026';

export const metadata: Metadata = {
  title: 'Privacy Policy — NoAppMusic',
  description:
    'Read the NoAppMusic Privacy Policy. Learn how our local-first, offline web music player keeps your audio files on your device with zero uploads, plus details on optional cloud sync, cookies, and Google AdSense.',
  keywords: [
    'NoAppMusic privacy policy',
    'local music player privacy',
    'offline music player no upload',
    'zero upload music player',
    'NoAppMusic data handling',
    'OpnixLabs privacy'
  ],
  alternates: { canonical: '/privacy' },
  openGraph: {
    title: 'Privacy Policy — NoAppMusic',
    description:
      'NoAppMusic is built local-first. Your local audio files never leave your device unless you explicitly choose optional cloud backup.',
    type: 'website',
    url: `${SITE_URL}/privacy`,
    siteName: 'NoAppMusic',
    images: [{ url: `${SITE_URL}/image/logo.png`, alt: 'NoAppMusic logo' }]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Privacy Policy — NoAppMusic',
    description:
      'How NoAppMusic protects your privacy with zero-upload local playback, on-device storage, and optional cloud sync.',
    images: [`${SITE_URL}/image/logo.png`]
  }
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': `${SITE_URL}/privacy#webpage`,
      url: `${SITE_URL}/privacy`,
      name: 'Privacy Policy — NoAppMusic',
      description: 'Privacy Policy for NoAppMusic, operated by OpnixLabs.',
      dateModified: '2026-12-28',
      isPartOf: { '@id': `${SITE_URL}/#website` }
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'NoAppMusic', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Privacy Policy', item: `${SITE_URL}/privacy` }
      ]
    }
  ]
};

const SECTIONS: LegalSection[] = [
  {
    id: 'overview',
    num: '01',
    title: 'Local-First Overview',
    body: (
      <>
        <p>
          <strong>NoAppMusic</strong> (operated by <strong>OpnixLabs</strong> at{' '}
          <a href={SITE_URL}>noappmusic.online</a>) is designed as a local-first, offline-ready music
          player. You can play MP3, FLAC, WAV, M4A, OGG, and AAC files directly from your device
          without creating an account or uploading your music to any server.
        </p>
        <p>
          This Privacy Policy explains what stays exclusively on your device, what limited data is
          processed when you use optional features (like cloud backup or online music discovery), and
          how third-party services such as Google AdSense operate on the website.
        </p>
      </>
    )
  },
  {
    id: 'local-files',
    num: '02',
    title: 'Local Audio Files & Device Storage',
    body: (
      <>
        <p>
          When you select local folders or audio files in your browser or Android app, playback runs
          entirely inside your device using standard browser APIs (File System Access API / Web Audio
          API) or Android&apos;s MediaStore API.
        </p>
        <ul>
          <li>
            <strong>Zero Automatic Uploads:</strong> Local audio files are never automatically
            uploaded, scanned, or transmitted to our servers.
          </li>
          <li>
            <strong>Browser Storage:</strong> Playlists, EQ settings, theme preferences, listening
            history, and folder indexes are stored locally in your browser&apos;s{' '}
            <strong>localStorage</strong> and <strong>IndexedDB</strong>.
          </li>
          <li>
            <strong>Full User Control:</strong> You can clear your local library, playlists, and
            cached data at any time through browser site settings or the in-app Settings panel.
          </li>
        </ul>
      </>
    )
  },
  {
    id: 'optional-cloud',
    num: '03',
    title: 'Optional Cloud Accounts & Sync',
    body: (
      <>
        <p>
          If you voluntarily sign up for a NoAppMusic account to sync playlists or back up songs via
          our <Link href="/pricing">Free, Plus, or Pro plans</Link>, we process only the information
          needed to deliver that feature:
        </p>
        <ul>
          <li>Account details such as your name, email address, and securely hashed password.</li>
          <li>Authentication session cookies required to keep you signed in securely.</li>
          <li>
            Playlists, metadata, and audio files you <em>explicitly choose</em> to upload to cloud
            storage.
          </li>
          <li>Subscription plan status and billing records for paid plans.</li>
        </ul>
        <p>We never sell, rent, or trade your personal information or uploaded music to third parties.</p>
      </>
    )
  },
  {
    id: 'online-discovery',
    num: '04',
    title: 'Online Music Discovery & Lyrics',
    body: (
      <>
        <p>
          When you use optional online features such as trending discovery, search, or synced lyrics,
          your search query or track metadata (title and artist) may be sent to third-party APIs
          including <strong>Audius</strong>, <strong>iTunes Search</strong>, and lyrics providers to
          fetch playable streams and lyrics. These services operate under their own privacy policies.
        </p>
      </>
    )
  },
  {
    id: 'cookies-ads',
    num: '05',
    title: 'Cookies & Google AdSense',
    body: (
      <>
        <p>
          NoAppMusic uses essential cookies and local storage for theme settings, player state, and
          optional login sessions. We also display advertisements served by{' '}
          <strong>Google AdSense</strong> to help keep the local player free for everyone.
        </p>
        <ul>
          <li>
            Third-party vendors, including Google, use cookies to serve ads based on a user&apos;s
            prior visits to this website or other websites.
          </li>
          <li>
            Google&apos;s use of advertising cookies enables it and its partners to serve ads to users
            based on their visits to NoAppMusic and other sites on the internet.
          </li>
          <li>
            You may opt out of personalized advertising by visiting{' '}
            <a href="https://adssettings.google.com" target="_blank" rel="noopener noreferrer">
              Google Ads Settings
            </a>{' '}
            or learn more at{' '}
            <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener noreferrer">
              Google&apos;s Advertising Policy
            </a>
            .
          </li>
        </ul>
      </>
    )
  },
  {
    id: 'extension-apk',
    num: '06',
    title: 'Browser Extension & Android APK',
    body: (
      <>
        <ul>
          <li>
            <strong>Browser Extension:</strong> Uses only minimal permissions (<code>tabs</code>,{' '}
            <code>scripting</code>, <code>storage</code>) to locate and control your open NoAppMusic
            tab. It collects zero analytics and communicates with no remote tracking servers. See the{' '}
            <Link href="/extension">Extension page</Link> for full details.
          </li>
          <li>
            <strong>Android App (APK):</strong> Requests audio/media storage permission strictly to
            discover and play music stored on your phone. Background playback notifications use
            Android&apos;s standard MediaSession API.
          </li>
        </ul>
      </>
    )
  },
  {
    id: 'security-rights',
    num: '07',
    title: 'Data Security & Your Rights',
    body: (
      <>
        <p>
          We apply modern security practices including HTTPS encryption, HTTP-only session cookies,
          and password hashing for optional accounts. Depending on your region (such as GDPR or CCPA),
          you have the right to request access to, correction of, or deletion of any personal data
          associated with your cloud account.
        </p>
        <p>
          If you have any privacy questions or wish to delete your account and cloud data, please
          reach out through{' '}
          <a href="https://opnixlabs.com" target="_blank" rel="noopener noreferrer">
            opnixlabs.com
          </a>
          ,{' '}
          <a href="https://shivam-gupta.in" target="_blank" rel="noopener noreferrer">
            shivam-gupta.in
          </a>
          , or our{' '}
          <a
            href="https://github.com/ShivamIT23/Collab_Spotify_Project/issues"
            target="_blank"
            rel="noopener noreferrer"
          >
            GitHub Issues page
          </a>
          .
        </p>
      </>
    )
  },
  {
    id: 'changes',
    num: '08',
    title: 'Changes to This Policy',
    body: (
      <p>
        We may update this Privacy Policy periodically to reflect new features, legal requirements,
        or operational improvements. Any changes will be published on this page with an updated
        &ldquo;Last updated&rdquo; date.
      </p>
    )
  }
];

export default function PrivacyPage() {
  return (
    <LegalPageLayout
      eyebrow="Legal & Privacy"
      title="Privacy Policy"
      subtitle="NoAppMusic is built local-first: your music stays on your device with zero forced uploads or mandatory accounts. Here is a clear breakdown of how data works across the web player, extension, Android app, and optional cloud plans."
      lastUpdated={LAST_UPDATED}
      activePath="/privacy"
      sections={SECTIONS}
      jsonLd={JSON_LD}
    />
  );
}
