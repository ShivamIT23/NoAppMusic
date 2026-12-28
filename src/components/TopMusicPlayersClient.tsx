'use client';

import Link from 'next/link';
import Box from '@mui/material/Box';
import Button from '@mui/material/Button';
import Chip from '@mui/material/Chip';
import Container from '@mui/material/Container';
import Stack from '@mui/material/Stack';
import Typography from '@mui/material/Typography';
import ArrowBackRoundedIcon from '@mui/icons-material/ArrowBackRounded';
import OpenInNewRoundedIcon from '@mui/icons-material/OpenInNewRounded';
import PlayArrowRoundedIcon from '@mui/icons-material/PlayArrowRounded';
import CheckRoundedIcon from '@mui/icons-material/CheckRounded';
import { ThemeToggle } from '@/components/ThemeToggle';

export interface MusicPlayerEntry {
  rank: number;
  slug: string;
  tier: 'Free' | 'Paid';
  title: string;
  shortName: string;
  url: string;
  isInternal?: boolean;
  pricingNote: string;
  platforms: string;
  offlineSupport: string;
  loginRequired: string;
  formats: string;
  bestFor: string;
  summary: string;
  highlights: string[];
  caveat: string;
}

export interface FaqItem {
  question: string;
  answer: string;
}

interface TopMusicPlayersClientProps {
  players: MusicPlayerEntry[];
  faqs: FaqItem[];
  lastUpdated: string;
  jsonLd: Record<string, unknown>;
}

const FOOTER_LINKS = [
  { href: '/', label: 'Web Player' },
  { href: '/top-10-music-players', label: 'Top 10 Music Players' },
  { href: '/pricing', label: 'Pricing' },
  { href: '/extension', label: 'Extension' },
  { href: '/privacy', label: 'Privacy Policy' },
  { href: '/terms', label: 'Terms' }
];

const POPULAR_TOPICS = [
  'best music player',
  'free music player',
  'offline music player',
  'local music player',
  'web music player',
  'browser MP3 player',
  'FLAC music player',
  'no app music player',
  'music player without login',
  '5-band equalizer player',
  'audio visualizer player',
  'desktop & mobile music players'
];

export default function TopMusicPlayersClient({
  players,
  faqs,
  lastUpdated,
  jsonLd
}: TopMusicPlayersClientProps) {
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

      <Container maxWidth="lg" component="main" sx={{ py: { xs: 5, md: 8 } }}>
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
            <span style={{ color: 'var(--text-primary)' }}>Top 10 Music Players</span>
          </Stack>
        </nav>

        {/* Hero */}
        <Box sx={{ borderBottom: '1px solid var(--rule-strong)', pb: 4.5, mb: 5 }}>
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
            2026 Comparison Guide · Free &amp; Paid
          </Typography>
          <Typography
            variant="h1"
            component="h1"
            sx={{
              fontFamily: 'var(--font-serif)',
              fontSize: { xs: '2.35rem', sm: '3rem', md: '3.6rem' },
              lineHeight: 1.06,
              letterSpacing: '-0.02em',
              fontWeight: 400,
              mb: 2,
              maxWidth: 880
            }}
          >
            Top 10 Best Music Players in 2026 (Free &amp; Paid)
          </Typography>
          <Typography
            variant="body1"
            color="text.secondary"
            sx={{ maxWidth: 760, lineHeight: 1.7, mb: 2.5, fontSize: 15.5 }}
          >
            Looking for the best <strong>music player</strong> to play local MP3, FLAC, WAV, M4A, or OGG files—or to
            listen to music in your browser <strong>without installing an app</strong>? We compared the top 10 free and
            paid music players across web, Windows, macOS, Linux, Android, and iOS so you can pick the right player for
            offline playback, sound quality, equalizer controls, and privacy.
          </Typography>

          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.5} sx={{ mb: 2.5 }}>
            <Button
              component={Link}
              href="/"
              variant="contained"
              startIcon={<PlayArrowRoundedIcon />}
              sx={{ px: 2.5, py: 1 }}
            >
              Launch #1 Free Web Player (NoAppMusic)
            </Button>
            <Button
              component="a"
              href="#comparison-table"
              variant="outlined"
              sx={{ px: 2.25, py: 1 }}
            >
              Jump to Comparison Table
            </Button>
          </Stack>

          <Typography
            variant="caption"
            sx={{
              fontFamily: 'var(--font-mono)',
              color: 'var(--text-muted)',
              fontSize: 11.5,
              display: 'block'
            }}
          >
            Last updated: {lastUpdated} • 5 Free Players &amp; 5 Paid Players • Curated by NoAppMusic (OpnixLabs)
          </Typography>
        </Box>

        {/* Quick Jump List */}
        <Box
          component="nav"
          aria-label="Top 10 music players quick list"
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
            Quick List — Jump to Any Player
          </Typography>
          <Box
            sx={{
              display: 'grid',
              gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
              gap: 1.15
            }}
          >
            {players.map(player => (
              <a
                key={player.slug}
                href={`#${player.slug}`}
                style={{
                  fontSize: 13.5,
                  color: player.rank === 1 ? 'var(--text-primary)' : 'var(--text-secondary)',
                  fontWeight: player.rank === 1 ? 600 : 400,
                  textDecoration: 'none',
                  display: 'flex',
                  gap: 10,
                  alignItems: 'baseline'
                }}
              >
                <span
                  style={{
                    fontFamily: 'var(--font-mono)',
                    fontSize: 11.5,
                    fontWeight: 700,
                    color: player.rank === 1 ? 'var(--accent)' : 'var(--text-muted)',
                    minWidth: 24
                  }}
                >
                  #{player.rank}
                </span>
                <span>{player.title}</span>
              </a>
            ))}
          </Box>
        </Box>

        {/* Detailed Rankings */}
        <Stack spacing={3.5} component="article" aria-label="Detailed top 10 music player reviews">
          {players.map(player => {
            const isTopPick = player.rank === 1;
            return (
              <Box
                key={player.slug}
                id={player.slug}
                component="section"
                sx={{
                  scrollMarginTop: 84,
                  border: '1px solid',
                  borderColor: isTopPick ? 'var(--accent)' : 'var(--rule)',
                  p: { xs: 2.5, md: 3.5 },
                  bgcolor: isTopPick ? 'rgba(255, 255, 255, 0.02)' : 'transparent'
                }}
              >
                <Stack
                  direction={{ xs: 'column', sm: 'row' }}
                  spacing={1.5}
                  sx={{
                    justifyContent: 'space-between',
                    alignItems: { sm: 'flex-start' },
                    mb: 1.5
                  }}
                >
                  <Stack direction="row" spacing={1} sx={{ flexWrap: 'wrap', alignItems: 'center', gap: 1 }}>
                    <Typography
                      component="span"
                      sx={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 12,
                        fontWeight: 700,
                        color: isTopPick ? 'var(--accent)' : 'var(--text-muted)'
                      }}
                    >
                      #{player.rank}
                    </Typography>
                    <Chip
                      label={player.tier}
                      size="small"
                      variant={player.tier === 'Free' ? 'filled' : 'outlined'}
                      color={player.tier === 'Free' ? 'primary' : 'default'}
                      sx={{
                        fontFamily: 'var(--font-mono)',
                        fontSize: 10.5,
                        fontWeight: 700,
                        height: 22,
                        letterSpacing: '0.06em'
                      }}
                    />
                    {isTopPick && (
                      <Chip
                        label="EDITOR'S #1 PICK"
                        size="small"
                        variant="outlined"
                        color="primary"
                        sx={{
                          fontFamily: 'var(--font-mono)',
                          fontSize: 10.5,
                          fontWeight: 700,
                          height: 22,
                          letterSpacing: '0.06em'
                        }}
                      />
                    )}
                  </Stack>

                  <Typography
                    variant="caption"
                    sx={{
                      fontFamily: 'var(--font-mono)',
                      fontSize: 11.5,
                      color: 'var(--text-muted)',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    {player.pricingNote}
                  </Typography>
                </Stack>

                <Typography
                  variant="h2"
                  component="h2"
                  sx={{
                    fontSize: { xs: '1.28rem', md: '1.52rem' },
                    fontWeight: 700,
                    letterSpacing: '-0.015em',
                    lineHeight: 1.25,
                    mb: 1.25
                  }}
                >
                  {player.title}
                </Typography>

                <Typography
                  variant="body1"
                  color="text.secondary"
                  sx={{ lineHeight: 1.72, fontSize: 14.75, mb: 2 }}
                >
                  {player.summary}
                </Typography>

                <Box
                  sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', sm: 'repeat(2, 1fr)', md: 'repeat(4, 1fr)' },
                    gap: 1.5,
                    borderTop: '1px solid var(--rule)',
                    borderBottom: '1px solid var(--rule)',
                    py: 1.5,
                    mb: 2
                  }}
                >
                  <Box>
                    <Typography variant="caption" sx={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', display: 'block', fontSize: 10.5 }}>
                      PLATFORMS
                    </Typography>
                    <Typography variant="body2" sx={{ fontSize: 13, fontWeight: 500 }}>
                      {player.platforms}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', display: 'block', fontSize: 10.5 }}>
                      OFFLINE MODE
                    </Typography>
                    <Typography variant="body2" sx={{ fontSize: 13, fontWeight: 500 }}>
                      {player.offlineSupport}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', display: 'block', fontSize: 10.5 }}>
                      LOGIN NEEDED
                    </Typography>
                    <Typography variant="body2" sx={{ fontSize: 13, fontWeight: 500 }}>
                      {player.loginRequired}
                    </Typography>
                  </Box>
                  <Box>
                    <Typography variant="caption" sx={{ fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', display: 'block', fontSize: 10.5 }}>
                      BEST FOR
                    </Typography>
                    <Typography variant="body2" sx={{ fontSize: 13, fontWeight: 500 }}>
                      {player.bestFor}
                    </Typography>
                  </Box>
                </Box>

                <Box
                  component="ul"
                  sx={{
                    listStyle: 'none',
                    p: 0,
                    m: 0,
                    mb: 2,
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                    gap: 1
                  }}
                >
                  {player.highlights.map(item => (
                    <Box
                      component="li"
                      key={item}
                      sx={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        gap: 1,
                        fontSize: 13.75,
                        color: 'text.secondary',
                        lineHeight: 1.5
                      }}
                    >
                      <CheckRoundedIcon
                        sx={{
                          fontSize: 16,
                          color: isTopPick ? 'var(--accent)' : 'text.primary',
                          mt: '2px',
                          flexShrink: 0
                        }}
                      />
                      <span>{item}</span>
                    </Box>
                  ))}
                </Box>

                <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mb: 2, fontSize: 12.75 }}>
                  <strong>Supported formats:</strong> {player.formats} &nbsp;•&nbsp; <strong>Keep in mind:</strong> {player.caveat}
                </Typography>

                <Stack direction="row" spacing={1.5} sx={{ flexWrap: 'wrap', gap: 1 }}>
                  {player.isInternal ? (
                    <Button
                      component={Link}
                      href={player.url}
                      variant="contained"
                      size="small"
                      startIcon={<PlayArrowRoundedIcon fontSize="small" />}
                    >
                      Open NoAppMusic Free
                    </Button>
                  ) : (
                    <Button
                      component="a"
                      href={player.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      variant="outlined"
                      size="small"
                      endIcon={<OpenInNewRoundedIcon fontSize="small" />}
                    >
                      Visit {player.shortName}
                    </Button>
                  )}
                  {isTopPick && (
                    <Button component={Link} href="/extension" variant="outlined" size="small">
                      Get Browser Extension
                    </Button>
                  )}
                </Stack>
              </Box>
            );
          })}
        </Stack>

        {/* Side-by-Side Comparison Table */}
        <Box id="comparison-table" component="section" sx={{ mt: 7, scrollMarginTop: 84 }}>
          <Typography
            variant="h2"
            component="h2"
            sx={{
              fontFamily: 'var(--font-serif)',
              fontSize: { xs: '1.85rem', md: '2.35rem' },
              fontWeight: 400,
              letterSpacing: '-0.02em',
              mb: 1
            }}
          >
            Side-by-Side Comparison
          </Typography>
          <Typography variant="body2" color="text.secondary" sx={{ mb: 2.5, maxWidth: 680 }}>
            Quickly compare all 10 free and paid music players by price, offline capability, login requirement, and platform support.
          </Typography>

          <Box sx={{ overflowX: 'auto', border: '1px solid var(--rule)' }}>
            <Box
              component="table"
              sx={{
                width: '100%',
                minWidth: 720,
                borderCollapse: 'collapse',
                fontSize: 13.25,
                '& th': {
                  textAlign: 'left',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 11,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  color: 'var(--text-muted)',
                  p: 1.5,
                  borderBottom: '1px solid var(--rule-strong)'
                },
                '& td': {
                  p: 1.5,
                  borderBottom: '1px solid var(--rule)',
                  color: 'text.secondary',
                  verticalAlign: 'top'
                },
                '& tbody tr:last-child td': { borderBottom: 'none' }
              }}
            >
              <thead>
                <tr>
                  <th>#</th>
                  <th>Music Player</th>
                  <th>Type</th>
                  <th>Platforms</th>
                  <th>Offline</th>
                  <th>No Login</th>
                  <th>Best For</th>
                </tr>
              </thead>
              <tbody>
                {players.map(p => (
                  <tr key={p.slug}>
                    <td style={{ fontFamily: 'var(--font-mono)', fontWeight: 700, color: p.rank === 1 ? 'var(--accent)' : 'inherit' }}>
                      {p.rank}
                    </td>
                    <td style={{ color: 'var(--text-primary)', fontWeight: p.rank === 1 ? 700 : 500 }}>
                      ({p.tier}) {p.shortName}
                    </td>
                    <td>{p.pricingNote}</td>
                    <td>{p.platforms}</td>
                    <td>{p.offlineSupport}</td>
                    <td>{p.loginRequired === 'No' ? 'Yes' : p.loginRequired}</td>
                    <td>{p.bestFor}</td>
                  </tr>
                ))}
              </tbody>
            </Box>
          </Box>
        </Box>

        {/* How to Play Music Without an App */}
        <Box component="section" sx={{ mt: 7, borderTop: '1px solid var(--rule-strong)', pt: 4.5 }}>
          <Typography
            variant="h2"
            component="h2"
            sx={{
              fontFamily: 'var(--font-serif)',
              fontSize: { xs: '1.85rem', md: '2.35rem' },
              fontWeight: 400,
              letterSpacing: '-0.02em',
              mb: 1.5
            }}
          >
            How to Play Music in Your Browser Without Installing an App
          </Typography>
          <Typography variant="body1" color="text.secondary" sx={{ maxWidth: 780, lineHeight: 1.75, mb: 2 }}>
            If you don’t want to download heavy desktop software or sign up for a monthly streaming subscription,
            a browser-based local music player like <Link href="/" style={{ color: 'var(--accent)' }}>NoAppMusic</Link> lets
            you listen immediately:
          </Typography>
          <Box
            component="ol"
            sx={{
              pl: 2.5,
              maxWidth: 760,
              color: 'text.secondary',
              lineHeight: 1.8,
              fontSize: 14.5,
              '& li': { mb: 0.75 },
              '& strong': { color: 'text.primary' }
            }}
          >
            <li><strong>Open NoAppMusic in any modern browser</strong> (Chrome, Edge, Brave, Safari, or Firefox) at <code>noappmusic.online</code>.</li>
            <li><strong>Select a music folder or drag-and-drop audio files</strong> (MP3, FLAC, WAV, M4A, OGG, AAC, OPUS).</li>
            <li><strong>Play instantly with zero uploads</strong> — your audio stays on your device, with a 5-band equalizer, visualizer, playlists, and synced lyrics built in.</li>
          </Box>
        </Box>

        {/* FAQ */}
        <Box id="faq" component="section" sx={{ mt: 7, borderTop: '1px solid var(--rule-strong)', pt: 4.5 }}>
          <Typography
            variant="h2"
            component="h2"
            sx={{
              fontFamily: 'var(--font-serif)',
              fontSize: { xs: '1.85rem', md: '2.35rem' },
              fontWeight: 400,
              letterSpacing: '-0.02em',
              mb: 2.5
            }}
          >
            Frequently Asked Questions
          </Typography>
          <Stack spacing={2.5}>
            {faqs.map(faq => (
              <Box
                key={faq.question}
                sx={{
                  borderBottom: '1px solid var(--rule)',
                  pb: 2.25
                }}
              >
                <Typography
                  variant="h3"
                  component="h3"
                  sx={{ fontSize: '1.08rem', fontWeight: 700, mb: 0.75 }}
                >
                  {faq.question}
                </Typography>
                <Typography variant="body2" color="text.secondary" sx={{ lineHeight: 1.72, maxWidth: 820 }}>
                  {faq.answer}
                </Typography>
              </Box>
            ))}
          </Stack>
        </Box>

        {/* Related Topics */}
        <Box component="section" sx={{ mt: 6, pt: 3.5, borderTop: '1px solid var(--rule)' }}>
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
            Topics Covered in This Guide
          </Typography>
          <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 1 }}>
            {POPULAR_TOPICS.map(topic => (
              <Chip
                key={topic}
                label={topic}
                size="small"
                variant="outlined"
                sx={{ fontSize: 12, color: 'text.secondary' }}
              />
            ))}
          </Stack>
        </Box>

        {/* Footer */}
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
            sx={{ justifyContent: 'space-between', alignItems: { sm: 'center' } }}
          >
            <Stack direction="row" sx={{ flexWrap: 'wrap', gap: 2.5 }}>
              {FOOTER_LINKS.map(link => (
                <Link
                  key={link.href}
                  href={link.href}
                  style={{
                    fontSize: 13,
                    fontWeight: link.href === '/top-10-music-players' ? 700 : 500,
                    color: link.href === '/top-10-music-players' ? 'var(--accent)' : 'var(--text-secondary)',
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
        </Box>
      </Container>
    </Box>
  );
}
