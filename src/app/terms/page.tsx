import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPageLayout, { type LegalSection } from '@/components/LegalPageLayout';

const SITE_URL = 'https://noappmusic.online';
const LAST_UPDATED = 'December 28, 2026';

export const metadata: Metadata = {
  title: 'Terms & Conditions — NoAppMusic',
  description:
    'Read the Terms & Conditions for using NoAppMusic, including local offline playback, optional cloud sync subscriptions, acceptable use, intellectual property, and third-party audio services.',
  keywords: [
    'NoAppMusic terms and conditions',
    'NoAppMusic terms of service',
    'local music player terms',
    'OpnixLabs terms of use'
  ],
  alternates: { canonical: '/terms' },
  openGraph: {
    title: 'Terms & Conditions — NoAppMusic',
    description:
      'Terms governing your use of the NoAppMusic web player, browser extension, Android APK, and optional cloud sync subscriptions.',
    type: 'website',
    url: `${SITE_URL}/terms`,
    siteName: 'NoAppMusic',
    images: [{ url: `${SITE_URL}/image/logo.png`, alt: 'NoAppMusic logo' }]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Terms & Conditions — NoAppMusic',
    description:
      'Terms & Conditions for NoAppMusic by OpnixLabs — local-first music player and optional cloud sync.',
    images: [`${SITE_URL}/image/logo.png`]
  }
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': `${SITE_URL}/terms#webpage`,
      url: `${SITE_URL}/terms`,
      name: 'Terms & Conditions — NoAppMusic',
      description: 'Terms & Conditions for using NoAppMusic, operated by OpnixLabs.',
      dateModified: '2026-12-28',
      isPartOf: { '@id': `${SITE_URL}/#website` }
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'NoAppMusic', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Terms & Conditions', item: `${SITE_URL}/terms` }
      ]
    }
  ]
};

const SECTIONS: LegalSection[] = [
  {
    id: 'acceptance',
    num: '01',
    title: 'Acceptance of Terms',
    body: (
      <p>
        By accessing or using <strong>NoAppMusic</strong> (at{' '}
        <a href={SITE_URL}>noappmusic.online</a>), its browser extension, Android application, or
        optional cloud sync services operated by <strong>OpnixLabs</strong>, you agree to be bound by
        these Terms &amp; Conditions and our <Link href="/privacy">Privacy Policy</Link>. If you do
        not agree with any part of these terms, please discontinue use of the service.
      </p>
    )
  },
  {
    id: 'service',
    num: '02',
    title: 'Description of Service',
    body: (
      <>
        <p>
          NoAppMusic provides a free, local-first, offline-capable music player that plays audio
          files directly from your device with features including a 5-band equalizer, audio
          visualizer, playlists, and synced lyrics.
        </p>
        <p>
          We also offer optional paid plans (see <Link href="/pricing">Pricing</Link>) for
          cross-device playlist syncing and personal cloud song backups. We may modify, improve, or
          discontinue specific features from time to time while aiming to preserve core local
          playback functionality.
        </p>
      </>
    )
  },
  {
    id: 'user-content',
    num: '03',
    title: 'Your Content & Copyright Responsibility',
    body: (
      <>
        <p>
          You retain full ownership of all audio files, playlists, and metadata you play locally or
          upload to your private cloud account.
        </p>
        <ul>
          <li>
            You confirm that you own the rights to, or have permission to access and store, any audio
            files you upload to NoAppMusic cloud storage.
          </li>
          <li>
            Cloud storage is intended strictly for <strong>personal backup and playback</strong>, not
            for public distribution, piracy, or unauthorized sharing of copyrighted material.
          </li>
          <li>
            We reserve the right to remove content or suspend accounts that violate copyright law or
            these terms upon receiving a valid takedown notice.
          </li>
        </ul>
      </>
    )
  },
  {
    id: 'accounts',
    num: '04',
    title: 'Accounts, Billing & Subscriptions',
    body: (
      <>
        <ul>
          <li>
            No account is required for local offline playback. Optional accounts must use accurate
            contact information and keep login credentials confidential.
          </li>
          <li>
            Paid plans (Plus and Pro) are billed on a recurring monthly basis at the price displayed
            on our <Link href="/pricing">Pricing page</Link> at the time of subscription.
          </li>
          <li>
            You may cancel your subscription at any time. Cancellation and refund eligibility are
            governed by our <Link href="/refund">Refund Policy</Link>.
          </li>
        </ul>
      </>
    )
  },
  {
    id: 'third-party',
    num: '05',
    title: 'Third-Party Streams & Services',
    body: (
      <p>
        Optional online discovery, previews, and lyrics are provided through independent third-party
        services (such as Audius, iTunes Search, and lyrics providers). NoAppMusic does not own or
        control third-party catalogs, availability, audio quality, or external links, and is not
        responsible for interruptions or changes made by those services.
      </p>
    )
  },
  {
    id: 'acceptable-use',
    num: '06',
    title: 'Acceptable Use',
    body: (
      <>
        <p>You agree not to:</p>
        <ul>
          <li>Attempt to gain unauthorized access to our servers, databases, or other users&apos; accounts.</li>
          <li>Abuse cloud upload quotas, API endpoints, or automated scraping to disrupt the service.</li>
          <li>Upload malicious executables, scripts, or illegal content disguised as audio files.</li>
          <li>Misrepresent NoAppMusic or remove attribution in violation of applicable licenses.</li>
        </ul>
      </>
    )
  },
  {
    id: 'disclaimers',
    num: '07',
    title: 'Disclaimer & Limitation of Liability',
    body: (
      <>
        <p>
          NoAppMusic is provided on an <strong>&ldquo;as is&rdquo;</strong> and{' '}
          <strong>&ldquo;as available&rdquo;</strong> basis without warranties of any kind, whether
          express or implied, including uninterrupted availability, lossless compatibility on every
          browser/device, or permanent retention of browser-cached data.
        </p>
        <p>
          To the maximum extent permitted by applicable law, OpnixLabs and its creators shall not be
          liable for any indirect, incidental, special, or consequential damages resulting from your
          use of or inability to use the service.
        </p>
      </>
    )
  },
  {
    id: 'contact',
    num: '08',
    title: 'Updates & Contact',
    body: (
      <p>
        We may revise these Terms &amp; Conditions from time to time. Continued use of NoAppMusic
        after updates are posted constitutes acceptance of the revised terms. For questions regarding
        these terms, reach us via{' '}
        <a href="https://opnixlabs.com" target="_blank" rel="noopener noreferrer">
          opnixlabs.com
        </a>
        ,{' '}
        <a href="https://shivam-gupta.in" target="_blank" rel="noopener noreferrer">
          shivam-gupta.in
        </a>
        , or{' '}
        <a
          href="https://github.com/ShivamIT23/Collab_Spotify_Project"
          target="_blank"
          rel="noopener noreferrer"
        >
          GitHub
        </a>
        .
      </p>
    )
  }
];

export default function TermsPage() {
  return (
    <LegalPageLayout
      eyebrow="Legal & Terms"
      title="Terms & Conditions"
      subtitle="Clear, plain-English terms covering your use of the NoAppMusic local player, browser extension, Android app, and optional cloud sync subscriptions."
      lastUpdated={LAST_UPDATED}
      activePath="/terms"
      sections={SECTIONS}
      jsonLd={JSON_LD}
    />
  );
}
