'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import { ThemeToggle } from '@/components/ThemeToggle';

export interface LegalSection {
  id: string;
  num: string;
  title: string;
  body: ReactNode;
}

interface LegalPageLayoutProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  lastUpdated: string;
  activePath: '/privacy' | '/terms' | '/refund';
  sections: LegalSection[];
  jsonLd: Record<string, unknown>;
}

const LEGAL_LINKS = [
  { href: '/top-10-music-players', label: 'Top 10 Music Players' },
  { href: '/privacy', label: 'Privacy Policy' },
  { href: '/terms', label: 'Terms & Conditions' },
  { href: '/refund', label: 'Refund Policy' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/extension', label: 'Extension' }
];

export default function LegalPageLayout({
  eyebrow,
  title,
  subtitle,
  lastUpdated,
  activePath,
  sections,
  jsonLd
}: LegalPageLayoutProps) {
  return (
    <Box
      data-os-scroll
      sx={{
        height: '100vh',
        minHeight: '100dvh',
        width: '100%',
        overflowY: 'auto',
        overflowX: 'hidden',
        bgcolor: 'background.default',
        color: 'text.primary'
      }}
    >
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <header
        className="topbar select-none"
        role="banner"
        style={{
          position: 'sticky',
          top: 0,
          zIndex: 50,
          display: 'flex',
          justifyContent: 'space-between'
        }}
      >
        <div className="topbar-left flex items-center gap-3">
          <Link href="/" className="brand-btn" aria-label="NoAppMusic Home" style={{ textDecoration: 'none' }}>
            <img src="/image/logo.svg" alt="NoAppMusic" className="brand-logo" />
            <span className="brand-name">NoAppMusic</span>
          </Link>
        </div>

        <div className="topbar-right flex items-center gap-2">
          <Button
            component={Link}
            href="/"
            variant="outlined"
            size="small"
            startIcon={<ArrowBackRoundedIcon fontSize="small" />}
            sx={{ whiteSpace: 'nowrap', px: 1.75 }}
          >
            Player
          </Button>
          <ThemeToggle />
        </div>
      </header>

      <Container maxWidth="md" component="main" sx={{ py: { xs: 5, md: 8 } }}>
        {/* Breadcrumb */}
        <nav aria-label="Breadcrumb">
          <Stack
            direction="row"
            spacing={1}
            sx={{
              mb: 3,
              fontFamily: 'var(--font-mono)',
              fontSize: 11.5,
              color: 'var(--text-muted)',
              letterSpacing: '0.04em'
            }}
          >
            <Link href="/" style={{ textDecoration: 'none', color: 'var(--text-muted)' }}>
              NoAppMusic
            </Link>
            <span aria-hidden="true">/</span>
            <span style={{ color: 'var(--text-primary)' }}>{title}</span>
          </Stack>
        </nav>

        {/* Page Hero */}
        <Box sx={{ borderBottom: '1px solid var(--rule-strong)', pb: 4, mb: 5 }}>
          <Typography
            variant="overline"
            sx={{
              fontFamily: 'var(--font-mono)',
              color: 'var(--accent)',
              letterSpacing: '0.12em',
              fontWeight: 700,
              display: 'block',
              mb: 1.25
            }}
          >
            {eyebrow}
          </Typography>
          <Typography
            variant="h1"
            component="h1"
            sx={{
              fontFamily: 'var(--font-serif)',
              fontSize: { xs: '2.4rem', md: '3.4rem' },
              lineHeight: 1.06,
              letterSpacing: '-0.02em',
              fontWeight: 400,
              mb: 2
            }}
          >
            {title}
          </Typography>
          <Typography
            variant="body1"
            color="text.secondary"
            sx={{ maxWidth: 680, lineHeight: 1.65, mb: 2 }}
          >
            {subtitle}
          </Typography>
          <Typography
            variant="caption"
            sx={{
              fontFamily: 'var(--font-mono)',
              color: 'var(--text-muted)',
              fontSize: 11.5
            }}
          >
            Last updated: {lastUpdated} • Effective immediately • Operator: OpnixLabs
          </Typography>
        </Box>

        {/* Quick Table of Contents */}
        <Box
          component="nav"
          aria-label="Page sections"
          sx={{
            border: '1px solid var(--rule)',
            p: { xs: 2.25, md: 3 },
            mb: 5
          }}
        >
          <Typography
            variant="overline"
            sx={{
              fontFamily: 'var(--font-mono)',
              color: 'var(--text-muted)',
              letterSpacing: '0.1em',
              display: 'block',
              mb: 1.5
            }}
          >
            Contents
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr' },
              gap: 1
            }}
          >
            {sections.map(s => (
              <a
                key={s.id}
                href={`#${s.id}`}
                style={{
                  fontSize: 13,
                  color: 'var(--text-secondary)',
                  textDecoration: 'none',
                  display: 'flex',
                  gap: 8,
                  alignItems: 'baseline'
                }}
              >
                <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11, color: 'var(--accent)' }}>
                  {s.num}
                </span>
                <span>{s.title}</span>
              </a>
            ))}
          </Box>
        </Box>

        {/* Sections */}
        <Stack spacing={4.5} component="article">
          {sections.map(s => (
            <Box
              key={s.id}
              id={s.id}
              component="section"
              sx={{
                scrollMarginTop: 84,
                borderTop: '1px solid var(--rule)',
                pt: 3.5
              }}
            >
              <Stack direction="row" spacing={1.5} sx={{ alignItems: 'baseline', mb: 1.5 }}>
                <Typography
                  component="span"
                  sx={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 12,
                    fontWeight: 700,
                    color: 'var(--accent)'
                  }}
                >
                  {s.num}
                </Typography>
                <Typography
                  variant="h2"
                  component="h2"
                  sx={{
                    fontSize: { xs: '1.2rem', md: '1.35rem' },
                    fontWeight: 700,
                    letterSpacing: '-0.01em'
                  }}
                >
                  {s.title}
                </Typography>
              </Stack>
              <Box
                sx={{
                  color: 'text.secondary',
                  fontSize: 14.5,
                  lineHeight: 1.75,
                  '& p': { mb: 1.5 },
                  '& p:last-child': { mb: 0 },
                  '& ul': { pl: 2.5, mb: 1.5, listStyleType: 'disc' },
                  '& li': { mb: 0.75 },
                  '& strong': { color: 'text.primary', fontWeight: 600 },
                  '& a': {
                    color: 'var(--accent)',
                    textDecoration: 'underline',
                    textUnderlineOffset: '3px'
                  }
                }}
              >
                {s.body}
              </Box>
            </Box>
          ))}
        </Stack>

        {/* Legal Footer Navigation */}
        <Box
          component="footer"
          sx={{
            mt: 8,
            pt: 4,
            pb: 2,
            borderTop: '1px solid var(--rule-strong)'
          }}
        >
          <Stack
            direction={{ xs: 'column', sm: 'row' }}
            spacing={2}
            sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' }, mb: 2.5 }}
          >
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2.5 }}>
              {LEGAL_LINKS.map(link => (
                <Link
                  key={link.href}
                  href={link.href}
                  style={{
                    fontSize: 13,
                    fontWeight: activePath === link.href ? 700 : 500,
                    color: activePath === link.href ? 'var(--accent)' : 'var(--text-secondary)',
                    textDecoration: 'none'
                  }}
                >
                  {link.label}
                </Link>
              ))}
            </Stack>
            <Typography
              variant="caption"
              sx={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}
            >
              © 2026 OpnixLabs
            </Typography>
          </Stack>
          <Typography variant="caption" color="text.secondary" sx={{ lineHeight: 1.6, display: 'block' }}>
            Questions? Visit{' '}
            <a href="https://opnixlabs.com" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>
              opnixlabs.com
            </a>{' '}
            or{' '}
            <a href="https://shivam-gupta.in" target="_blank" rel="noopener noreferrer" style={{ color: 'var(--accent)' }}>
              shivam-gupta.in
            </a>{' '}
            or open an issue on{' '}
            <a
              href="https://github.com/ShivamIT23/Collab_Spotify_Project"
              target="_blank"
              rel="noopener noreferrer"
              style={{ color: 'var(--accent)' }}
            >
              GitHub
            </a>
            .
          </Typography>
        </Box>
      </Container>
    </Box>
  );
}
