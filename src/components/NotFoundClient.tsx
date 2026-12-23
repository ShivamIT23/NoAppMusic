'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import gsap from 'gsap';

const TOTAL_SECONDS = 244; // 4:04
const INITIAL_SECONDS = 84; // 1:24

function fmtTime(sec: number): string {
  const s = Math.max(0, Math.min(TOTAL_SECONDS, Math.floor(sec)));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r < 10 ? '0' : ''}${r}`;
}

const LEFT_BARS = [18, 28, 16, 38, 24, 52, 34, 46, 22, 60, 40, 28, 48, 30, 18];
const RIGHT_BARS = [20, 34, 50, 26, 44, 58, 30, 42, 22, 54, 36, 24, 32, 18, 14];

function WaveformIcon({ color = '#14121b', size = 20 }: { color?: string; size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="none" aria-hidden="true">
      <rect x="2.5" y="9.5" width="2.2" height="5" rx="1.1" fill={color} />
      <rect x="6.5" y="6" width="2.2" height="12" rx="1.1" fill={color} />
      <rect x="10.9" y="3" width="2.2" height="18" rx="1.1" fill={color} />
      <rect x="15.3" y="6.5" width="2.2" height="11" rx="1.1" fill={color} />
      <rect x="19.3" y="9.5" width="2.2" height="5" rx="1.1" fill={color} />
    </svg>
  );
}

function LibraryIcon() {
  return (
    <svg viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
      <path d="M4 4v12" stroke="#bda5ff" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M8.5 4v12" stroke="#bda5ff" strokeWidth="1.9" strokeLinecap="round" />
      <path d="M12.6 4.4l3.6 11.2" stroke="#bda5ff" strokeWidth="1.9" strokeLinecap="round" />
    </svg>
  );
}

export default function NotFoundClient() {
  const [isPlaying, setIsPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(INITIAL_SECONDS);
  const [menuOpen, setMenuOpen] = useState(false);

  const rootRef = useRef<HTMLDivElement | null>(null);
  const vinylRef = useRef<SVGGElement | null>(null);
  const armRef = useRef<SVGGElement | null>(null);
  const spinTweenRef = useRef<gsap.core.Tween | null>(null);

  // Entrance choreography matching clean Figma feel
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || !rootRef.current) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        '.nf-reveal',
        { y: 18, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.65,
          stagger: 0.08,
          ease: 'power3.out',
          clearProps: 'transform,opacity'
        }
      );

      spinTweenRef.current = gsap.to(vinylRef.current, {
        rotation: 360,
        duration: 9,
        repeat: -1,
        ease: 'none',
        transformOrigin: '100px 100px',
        paused: true
      });
    }, rootRef);

    return () => {
      spinTweenRef.current?.kill();
      ctx.revert();
    };
  }, []);

  // Sync vinyl rotation + tonearm position + bars with play/pause state
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (!prefersReduced) {
      if (isPlaying) spinTweenRef.current?.play();
      else spinTweenRef.current?.pause();

      if (armRef.current) {
        gsap.to(armRef.current, {
          rotation: isPlaying ? 8 : 0,
          duration: 0.55,
          ease: 'power2.out',
          transformOrigin: '140px 22px'
        });
      }
    }

    if (!isPlaying) return;
    const id = setInterval(() => {
      setElapsed(prev => (prev >= TOTAL_SECONDS ? 0 : prev + 1));
    }, 1000);
    return () => clearInterval(id);
  }, [isPlaying]);

  const progressPct = Math.min(100, Math.max(0, (elapsed / TOTAL_SECONDS) * 100));

  const handleSeek = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
    setElapsed(Math.round(pct * TOTAL_SECONDS));
  };

  return (
    <div
      ref={rootRef}
      style={{
        position: 'relative',
        height: '100vh',
        width: '100%',
        overflowY: 'auto',
        backgroundColor: '#121116',
        color: '#f5f4f8',
        display: 'flex',
        flexDirection: 'column',
        fontFamily:
          "var(--font-plus-jakarta-sans), 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif"
      }}
    >
      <style>{`
        .nf-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 20px 36px;
          position: relative;
          z-index: 20;
        }
        .nf-brand {
          display: inline-flex;
          align-items: center;
          gap: 12px;
          color: #f5f4f8;
          text-decoration: none;
          font-size: 18px;
          font-weight: 700;
          letter-spacing: -0.3px;
        }
        .nf-brand-icon {
          width: 38px;
          height: 38px;
          border-radius: 11px;
          background: #bda5ff;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .nf-nav-desktop {
          display: flex;
          align-items: center;
          gap: 32px;
        }
        .nf-nav-link {
          color: #c8c5d4;
          font-size: 14px;
          font-weight: 500;
          text-decoration: none;
          transition: color 160ms ease;
        }
        .nf-nav-link:hover {
          color: #bda5ff;
        }
        .nf-menu-btn {
          display: none;
          width: 42px;
          height: 42px;
          border-radius: 11px;
          background: #1c1b22;
          border: 1px solid rgba(255, 255, 255, 0.08);
          color: #f5f4f8;
          align-items: center;
          justify-content: center;
          cursor: pointer;
        }
        .nf-mobile-drawer {
          position: absolute;
          top: 72px;
          right: 20px;
          min-width: 190px;
          background: #1c1b22;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 14px;
          padding: 8px;
          display: flex;
          flex-direction: column;
          gap: 2px;
          box-shadow: 0 18px 42px rgba(0, 0, 0, 0.55);
          z-index: 30;
        }
        .nf-mobile-drawer a {
          padding: 10px 14px;
          border-radius: 9px;
          color: #f5f4f8;
          font-size: 14px;
          font-weight: 500;
          text-decoration: none;
        }
        .nf-mobile-drawer a:hover {
          background: rgba(189, 165, 255, 0.14);
          color: #bda5ff;
        }

        .nf-main {
          flex: 1;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 24px 24px 40px;
          text-align: center;
        }

        .nf-hero-graphic {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 0;
          margin-bottom: 34px;
          user-select: none;
          cursor: pointer;
        }
        .nf-eq-side {
          display: flex;
          align-items: center;
          gap: 4px;
          height: 86px;
          opacity: 0.5;
        }
        .nf-eq-side.left {
          margin-right: -14px;
        }
        .nf-eq-side.right {
          margin-left: -14px;
        }
        .nf-eq-bar {
          width: 3px;
          border-radius: 99px;
          background: linear-gradient(180deg, rgba(189, 165, 255, 0.55) 0%, rgba(189, 165, 255, 0.14) 100%);
          transition: transform 240ms ease;
        }
        .nf-eq-bar.active {
          animation: nfPulse 1.1s ease-in-out infinite alternate;
        }
        @keyframes nfPulse {
          0% { transform: scaleY(0.45); opacity: 0.4; }
          100% { transform: scaleY(1.18); opacity: 0.9; }
        }
        .nf-four {
          font-size: clamp(92px, 14vw, 152px);
          font-weight: 800;
          line-height: 0.9;
          color: #f5f4f8;
          letter-spacing: -4px;
          position: relative;
          z-index: 2;
        }
        .nf-vinyl-svg {
          width: clamp(148px, 22vw, 220px);
          height: clamp(148px, 22vw, 220px);
          margin: 0 -10px;
          position: relative;
          z-index: 3;
          flex-shrink: 0;
        }

        .nf-title {
          font-size: clamp(32px, 4.4vw, 48px);
          font-weight: 800;
          letter-spacing: -1px;
          line-height: 1.12;
          margin: 0 0 14px;
          color: #f5f4f8;
        }
        .nf-sub {
          font-size: 16px;
          line-height: 1.55;
          color: #9c99a8;
          max-width: 440px;
          margin: 0 0 30px;
        }
        .nf-sub-mobile { display: none; }

        .nf-actions {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 14px;
          margin-bottom: 24px;
          width: 100%;
          max-width: 440px;
        }
        .nf-btn-primary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          height: 50px;
          padding: 0 28px;
          border-radius: 999px;
          background: #bda5ff;
          color: #14121b;
          font-size: 14.5px;
          font-weight: 700;
          text-decoration: none;
          transition: background 160ms ease, transform 160ms ease;
          white-space: nowrap;
        }
        .nf-btn-primary:hover {
          background: #cbb8ff;
          transform: translateY(-1px);
        }
        .nf-btn-secondary {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 9px;
          height: 50px;
          padding: 0 28px;
          border-radius: 999px;
          background: transparent;
          border: 1px solid rgba(255, 255, 255, 0.14);
          color: #f5f4f8;
          font-size: 14.5px;
          font-weight: 600;
          text-decoration: none;
          transition: border-color 160ms ease, background 160ms ease, transform 160ms ease;
          white-space: nowrap;
        }
        .nf-btn-secondary:hover {
          border-color: rgba(189, 165, 255, 0.55);
          background: rgba(189, 165, 255, 0.08);
          transform: translateY(-1px);
        }

        .nf-hint {
          font-size: 13px;
          color: #7c7988;
        }
        .nf-hint-mobile { display: none; }

        /* Bottom Mini-Player */
        .nf-player {
          background: #18171d;
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          padding: 16px 36px 14px;
          display: flex;
          flex-direction: column;
          gap: 10px;
        }
        .nf-player-top {
          display: grid;
          grid-template-columns: 1fr auto 1fr;
          align-items: center;
          gap: 16px;
        }
        .nf-track-info {
          display: flex;
          align-items: center;
          gap: 14px;
          min-width: 0;
        }
        .nf-track-art {
          width: 44px;
          height: 44px;
          border-radius: 10px;
          background: #23212c;
          border: 1px solid rgba(255, 255, 255, 0.06);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
        }
        .nf-track-title {
          font-size: 14.5px;
          font-weight: 700;
          color: #f5f4f8;
          line-height: 1.25;
        }
        .nf-track-sub {
          font-size: 12.5px;
          color: #9c99a8;
        }
        .nf-controls {
          display: flex;
          align-items: center;
          gap: 18px;
        }
        .nf-ctrl-icon {
          background: none;
          border: none;
          color: #b7b4c4;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          padding: 6px;
          cursor: pointer;
          transition: color 150ms ease;
        }
        .nf-ctrl-icon:hover { color: #f5f4f8; }
        .nf-play-circle {
          width: 44px;
          height: 44px;
          border-radius: 50%;
          background: #bda5ff;
          border: none;
          color: #14121b;
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: background 150ms ease, transform 150ms ease;
        }
        .nf-play-circle:hover {
          background: #cbb8ff;
          transform: scale(1.05);
        }
        .nf-offline-label {
          justify-self: end;
          font-size: 13px;
          color: #9c99a8;
          white-space: nowrap;
        }

        .nf-progress-row {
          display: flex;
          align-items: center;
          gap: 12px;
          max-width: 1120px;
          width: 100%;
          margin: 0 auto;
        }
        .nf-time {
          font-size: 11.5px;
          color: #9c99a8;
          font-variant-numeric: tabular-nums;
          min-width: 30px;
        }
        .nf-seek {
          flex: 1;
          height: 5px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.14);
          cursor: pointer;
          overflow: hidden;
          position: relative;
        }
        .nf-seek-fill {
          height: 100%;
          border-radius: 999px;
          background: #bda5ff;
          transition: width 180ms linear;
        }

        /* Mobile Layout Matching Uploaded Phone Frame */
        @media (max-width: 640px) {
          .nf-header {
            padding: 16px 20px;
          }
          .nf-nav-desktop {
            display: none;
          }
          .nf-menu-btn {
            display: inline-flex;
          }
          .nf-eq-side {
            display: flex;
            height: 62px;
            gap: 3px;
          }
          .nf-eq-side.left { margin-right: -8px; }
          .nf-eq-side.right { margin-left: -8px; }
          .nf-sub-desktop, .nf-hint-desktop { display: none; }
          .nf-sub-mobile, .nf-hint-mobile { display: block; }
          .nf-actions {
            flex-direction: column;
            max-width: 340px;
            gap: 12px;
          }
          .nf-btn-primary,
          .nf-btn-secondary {
            width: 100%;
            height: 54px;
            font-size: 15.5px;
          }
          .nf-player {
            padding: 14px 18px 16px;
          }
          .nf-player-top {
            grid-template-columns: 1fr auto;
          }
          .nf-prev-btn,
          .nf-offline-label {
            display: none;
          }
          .nf-controls {
            gap: 10px;
          }
        }
      `}</style>

      {/* Top Navigation */}
      <header className="nf-header">
        <Link href="/" className="nf-brand" aria-label="NoAppMusic Home">
          <span className="nf-brand-icon">
            <WaveformIcon color="#14121b" size={20} />
          </span>
          <span>NoAppMusic</span>
        </Link>

        <nav className="nf-nav-desktop" aria-label="404 navigation">
          <Link href="/" className="nf-nav-link">Explore</Link>
          <Link href="/" className="nf-nav-link">My Library</Link>
          <Link href="/pricing" className="nf-nav-link">Pricing</Link>
        </nav>

        <button
          type="button"
          className="nf-menu-btn"
          aria-label="Open menu"
          aria-expanded={menuOpen}
          onClick={() => setMenuOpen(o => !o)}
        >
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <line x1="4" y1="7" x2="20" y2="7" />
            <line x1="4" y1="12" x2="20" y2="12" />
            <line x1="4" y1="17" x2="20" y2="17" />
          </svg>
        </button>

        {menuOpen && (
          <div className="nf-mobile-drawer" role="menu">
            <Link href="/" onClick={() => setMenuOpen(false)}>Explore</Link>
            <Link href="/" onClick={() => setMenuOpen(false)}>My Library</Link>
            <Link href="/pricing" onClick={() => setMenuOpen(false)}>Pricing</Link>
          </div>
        )}
      </header>

      {/* Center 404 Vinyl Turntable Stage */}
      <main className="nf-main">
        <div
          className="nf-hero-graphic nf-reveal"
          onClick={() => setIsPlaying(p => !p)}
          title={isPlaying ? 'Pause vinyl' : 'Spin vinyl'}
        >
          <div className="nf-eq-side left" aria-hidden="true">
            {LEFT_BARS.map((h, i) => (
              <span
                key={i}
                className={`nf-eq-bar${isPlaying ? ' active' : ''}`}
                style={{
                  height: `${h}px`,
                  animationDelay: `${(i * 0.09).toFixed(2)}s`
                }}
              />
            ))}
          </div>

          <span className="nf-four" aria-hidden="true">4</span>

          <svg
            className="nf-vinyl-svg"
            viewBox="0 0 200 200"
            role="img"
            aria-label="0 — vinyl record turntable"
          >
            {/* Outer vinyl disc */}
            <g ref={vinylRef}>
              <circle cx="100" cy="100" r="88" fill="#1b1a22" stroke="#3c3a46" strokeWidth="1.4" />
              <circle cx="100" cy="100" r="78" fill="none" stroke="#32303c" strokeWidth="1" />
              <circle cx="100" cy="100" r="69" fill="none" stroke="#383644" strokeWidth="1" />
              <circle cx="100" cy="100" r="60" fill="none" stroke="#2f2d38" strokeWidth="1" />
              <circle cx="100" cy="100" r="52" fill="none" stroke="#383644" strokeWidth="1" />
              <circle cx="100" cy="100" r="44" fill="none" stroke="#2e2c38" strokeWidth="1" />
              {/* Subtle glossy sheen lines */}
              <path d="M40 72 A64 64 0 0 1 82 38" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="2.5" strokeLinecap="round" />
              <path d="M120 160 A64 64 0 0 0 160 124" fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth="2" strokeLinecap="round" />
              {/* Center pastel lavender label */}
              <circle cx="100" cy="100" r="30" fill="#bda5ff" />
              <circle cx="100" cy="100" r="22" fill="none" stroke="rgba(20,18,27,0.16)" strokeWidth="1" />
              {/* Spindle hole */}
              <circle cx="100" cy="100" r="6.5" fill="#14121b" />
            </g>

            {/* Tonearm */}
            <g ref={armRef}>
              <path d="M126 22 L148 22" stroke="#c7c4d3" strokeWidth="6" strokeLinecap="round" />
              <path
                d="M140 24 L132 82 L117 97"
                fill="none"
                stroke="#c7c4d3"
                strokeWidth="5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              <circle cx="117" cy="97" r="6" fill="#bda5ff" />
            </g>
          </svg>

          <span className="nf-four" aria-hidden="true">4</span>

          <div className="nf-eq-side right" aria-hidden="true">
            {RIGHT_BARS.map((h, i) => (
              <span
                key={i}
                className={`nf-eq-bar${isPlaying ? ' active' : ''}`}
                style={{
                  height: `${h}px`,
                  animationDelay: `${(i * 0.08).toFixed(2)}s`
                }}
              />
            ))}
          </div>
        </div>

        <h1 className="nf-title nf-reveal">Oops, wrong track.</h1>

        <p className="nf-sub nf-sub-desktop nf-reveal">
          Looks like this page skipped a beat. Don&apos;t worry, the music doesn&apos;t have to stop.
        </p>
        <p className="nf-sub nf-sub-mobile nf-reveal">
          This page skipped a beat. Your music doesn&apos;t have to stop.
        </p>

        <div className="nf-actions nf-reveal">
          <Link href="/" className="nf-btn-primary">
            <svg viewBox="0 0 16 16" width="13" height="13" fill="currentColor" aria-hidden="true">
              <path d="M4 2.8v10.4L13 8 4 2.8z" />
            </svg>
            <span>Back to Music</span>
          </Link>
          <Link href="/" className="nf-btn-secondary">
            <LibraryIcon />
            <span>My Library</span>
          </Link>
        </div>

        <p className="nf-hint nf-hint-desktop nf-reveal">
          Offline? Your downloaded music is still in <span className='font-extrabold'> My Library</span>.
        </p>
        <p className="nf-hint nf-hint-mobile nf-reveal">
          Offline? Your downloads are still available.
        </p>
      </main>

      {/* Bottom Mini-Player Bar */}
      <footer className="nf-player" aria-label="404 mini player">
        <div className="nf-player-top">
          <div className="nf-track-info">
            <span className="nf-track-art">
              <WaveformIcon color="#bda5ff" size={20} />
            </span>
            <div>
              <div className="nf-track-title">Lost Frequencies</div>
              <div className="nf-track-sub">Local library</div>
            </div>
          </div>

          <div className="nf-controls">
            <button
              type="button"
              className="nf-ctrl-icon nf-prev-btn"
              aria-label="Restart track"
              onClick={() => setElapsed(0)}
            >
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <line x1="6" y1="6" x2="6" y2="18" />
                <polygon points="18 6 9 12 18 18 18 6" />
              </svg>
            </button>

            <button
              type="button"
              className="nf-play-circle"
              aria-label={isPlaying ? 'Pause' : 'Play'}
              onClick={() => setIsPlaying(p => !p)}
            >
              {isPlaying ? (
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                  <rect x="6" y="5" width="4.5" height="14" rx="1" />
                  <rect x="13.5" y="5" width="4.5" height="14" rx="1" />
                </svg>
              ) : (
                <svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true">
                  <path d="M8 5.5v13l10.5-6.5L8 5.5z" />
                </svg>
              )}
            </button>

            <button
              type="button"
              className="nf-ctrl-icon"
              aria-label="Skip track"
              onClick={() => setElapsed(INITIAL_SECONDS)}
            >
              <svg viewBox="0 0 24 24" width="19" height="19" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="6 6 15 12 6 18 6 6" />
                <line x1="18" y1="6" x2="18" y2="18" />
              </svg>
            </button>
          </div>

          <div className="nf-offline-label">Available offline</div>
        </div>

        <div className="nf-progress-row">
          <span className="nf-time">{fmtTime(elapsed)}</span>
          <div className="nf-seek" onClick={handleSeek} role="slider" aria-label="Track progress" aria-valuenow={elapsed} aria-valuemin={0} aria-valuemax={TOTAL_SECONDS}>
            <div className="nf-seek-fill" style={{ width: `${progressPct}%` }} />
          </div>
          <span className="nf-time" style={{ textAlign: 'right' }}>{fmtTime(TOTAL_SECONDS)}</span>
        </div>
      </footer>
    </div>
  );
}
