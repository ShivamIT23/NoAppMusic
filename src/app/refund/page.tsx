import type { Metadata } from 'next';
import Link from 'next/link';
import LegalPageLayout, { type LegalSection } from '@/components/LegalPageLayout';

const SITE_URL = 'https://noappmusic.online';
const LAST_UPDATED = 'December 28, 2026';

export const metadata: Metadata = {
  title: 'Refund & Cancellation Policy — NoAppMusic',
  description:
    'Learn how cancellations and refunds work for NoAppMusic Plus and Pro monthly cloud sync plans. Local offline playback is always free forever.',
  keywords: [
    'NoAppMusic refund policy',
    'NoAppMusic cancellation policy',
    'cancel NoAppMusic subscription',
    'NoAppMusic billing support',
    'OpnixLabs refund'
  ],
  alternates: { canonical: '/refund' },
  openGraph: {
    title: 'Refund & Cancellation Policy — NoAppMusic',
    description:
      'Cancel your NoAppMusic cloud sync subscription anytime. Read our transparent refund eligibility and billing resolution policy.',
    type: 'website',
    url: `${SITE_URL}/refund`,
    siteName: 'NoAppMusic',
    images: [{ url: `${SITE_URL}/image/logo.png`, alt: 'NoAppMusic logo' }]
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Refund & Cancellation Policy — NoAppMusic',
    description:
      'Transparent cancellation and refund terms for NoAppMusic Plus & Pro monthly plans.',
    images: [`${SITE_URL}/image/logo.png`]
  }
};

const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@type': 'WebPage',
      '@id': `${SITE_URL}/refund#webpage`,
      url: `${SITE_URL}/refund`,
      name: 'Refund & Cancellation Policy — NoAppMusic',
      description: 'Refund and cancellation policy for NoAppMusic optional cloud sync plans.',
      dateModified: '2026-12-28',
      isPartOf: { '@id': `${SITE_URL}/#website` }
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'NoAppMusic', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: 'Refund Policy', item: `${SITE_URL}/refund` }
      ]
    }
  ]
};

const SECTIONS: LegalSection[] = [
  {
    id: 'free-forever',
    num: '01',
    title: 'Local Playback Is Always Free',
    body: (
      <p>
        Core <strong>NoAppMusic</strong> features — including local folder playback, offline PWA
        support, the 5-band equalizer, audio visualizer, synced lyrics, browser extension, and
        Android APK — are completely free forever and require no payment or subscription. This
        Refund &amp; Cancellation Policy applies strictly to optional paid cloud sync subscriptions
        (<strong>Plus</strong> and <strong>Pro</strong>) listed on our{' '}
        <Link href="/pricing">Pricing page</Link>.
      </p>
    )
  },
  {
    id: 'cancellation',
    num: '02',
    title: 'Cancelling Your Subscription',
    body: (
      <>
        <p>You can cancel your monthly subscription at any time with no cancellation fees.</p>
        <ul>
          <li>
            When you cancel, your paid plan remains active until the end of your current monthly
            billing period.
          </li>
          <li>
            After the billing period ends, your account automatically moves back to the{' '}
            <strong>Free</strong> plan without deleting your local playlists or local audio files.
          </li>
          <li>
            You will not be billed again for future cycles after cancellation is completed.
          </li>
        </ul>
      </>
    )
  },
  {
    id: 'eligibility',
    num: '03',
    title: 'Refund Eligibility',
    body: (
      <>
        <p>We aim to handle every refund request fairly and promptly. Refunds may be granted under the following conditions:</p>
        <ul>
          <li>
            <strong>First-Time Purchase (7-Day Window):</strong> If you subscribed to Plus or Pro for
            the first time and are unsatisfied, you may request a full refund within{' '}
            <strong>7 calendar days</strong> of your initial payment.
          </li>
          <li>
            <strong>Duplicate or Accidental Charges:</strong> Any verified duplicate charge or
            unintentional billing error is eligible for a full refund regardless of the date.
          </li>
          <li>
            <strong>Extended Service Outage:</strong> If a verified outage caused by NoAppMusic
            prevents access to paid cloud features for more than 72 consecutive hours, you may
            request a prorated refund or billing credit.
          </li>
        </ul>
      </>
    )
  },
  {
    id: 'non-refundable',
    num: '04',
    title: 'Non-Refundable Situations',
    body: (
      <ul>
        <li>Partial months after the initial 7-day first-time purchase window has passed.</li>
        <li>Renewal charges where a subscription was not cancelled prior to the renewal date (though we review genuine accidental renewals on a case-by-case basis).</li>
        <li>Accounts suspended or terminated for violations of our <Link href="/terms">Terms &amp; Conditions</Link>, such as copyright abuse or fraudulent activity.</li>
      </ul>
    )
  },
  {
    id: 'how-to-request',
    num: '05',
    title: 'How to Request a Refund',
    body: (
      <>
        <p>To request a refund or resolve a billing question, contact us with:</p>
        <ul>
          <li>The email address registered with your NoAppMusic account.</li>
          <li>The plan name (Plus or Pro) and approximate date of charge.</li>
          <li>A brief description of the issue or reason for your request.</li>
        </ul>
        <p>
          You can reach OpnixLabs through{' '}
          <a href="https://opnixlabs.com" target="_blank" rel="noopener noreferrer">
            opnixlabs.com
          </a>{' '}
          or{' '}
          <a href="https://shivam-gupta.in" target="_blank" rel="noopener noreferrer">
            shivam-gupta.in
          </a>
          . Please do <strong>not</strong> share sensitive payment details (such as full card
          numbers or passwords) in public GitHub issues.
        </p>
      </>
    )
  },
  {
    id: 'processing-time',
    num: '06',
    title: 'Processing Time',
    body: (
      <p>
        Approved refunds are issued back to the original payment method. Once processed on our end,
        banks and payment providers typically take <strong>5 to 10 business days</strong> to reflect
        the credit on your statement.
      </p>
    )
  }
];

export default function RefundPage() {
  return (
    <LegalPageLayout
      eyebrow="Billing & Refunds"
      title="Refund & Cancellation Policy"
      subtitle="Transparent terms for optional NoAppMusic Plus and Pro cloud sync subscriptions. Cancel anytime — local offline playback always stays free."
      lastUpdated={LAST_UPDATED}
      activePath="/refund"
      sections={SECTIONS}
      jsonLd={JSON_LD}
    />
  );
}
