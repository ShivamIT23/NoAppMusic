'use client';

import { useEffect } from 'react';
import gsap from 'gsap';

/**
 * Editorial GSAP choreography for NoAppMusic.
 * Film-grade expo.out / power4.out motion: no bouncy SaaS gimmicks or glowing blobs.
 */
export default function MotionProvider() {
  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      // Quiet, architectural opening sequence
      const tl = gsap.timeline({ defaults: { ease: 'expo.out' } });
      tl.fromTo(
        '.topbar',
        { y: -12, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.7, clearProps: 'transform,opacity' }
      ).fromTo(
        '.player-bar',
        { y: 18, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.75, clearProps: 'transform,opacity' },
        '-=0.52'
      );
    });

    let rafId = 0;
    let lastSignature = '';

    const animateMainContent = () => {
      const mainContent = document.getElementById('mainContent');
      if (!mainContent) return;

      const headEl = mainContent.querySelector('h1, h2, .local-hero-card, .detail-hero');
      const sig = `${headEl?.tagName || ''}:${headEl?.textContent?.slice(0, 48) || ''}:${mainContent.children.length}`;
      if (sig === lastSignature) return;
      lastSignature = sig;

      const hero = mainContent.querySelectorAll(
        '.local-hero-card, .greeting-heading, .detail-hero, .home-top-pills, .section-head'
      );
      const cards = mainContent.querySelectorAll(
        '.quick-card, .media-card, .folder-card, .genre-tile, .stat-card, .local-dropzone, .settings-group'
      );
      const rows = mainContent.querySelectorAll('.track-row, .compact-track-row');

      gsap.killTweensOf([...hero, ...cards, ...rows]);

      if (hero.length) {
        gsap.fromTo(
          Array.from(hero).slice(0, 6),
          { y: 14, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.65,
            stagger: 0.05,
            ease: 'expo.out',
            clearProps: 'transform,opacity'
          }
        );
      }

      if (cards.length) {
        gsap.fromTo(
          Array.from(cards).slice(0, 14),
          { y: 16, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.6,
            stagger: 0.03,
            delay: 0.06,
            ease: 'power4.out',
            clearProps: 'transform,opacity'
          }
        );
      }

      if (rows.length) {
        gsap.fromTo(
          Array.from(rows).slice(0, 18),
          { y: 8, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.45,
            stagger: 0.018,
            delay: 0.08,
            ease: 'power3.out',
            clearProps: 'transform,opacity'
          }
        );
      }
    };

    const syncTopNavActive = () => {
      const activeMobileBtn = document.querySelector('.mobile-nav-btn.active') as HTMLElement | null;
      const activeKey = activeMobileBtn?.dataset.mnav || 'home';
      document.body.dataset.activeView = activeKey;
      document.querySelectorAll('.top-nav-tab').forEach(tab => {
        const el = tab as HTMLElement;
        el.classList.toggle('active', el.dataset.topnav === activeKey);
      });
    };

    const mainContentEl = document.getElementById('mainContent');
    const mainObserver = mainContentEl
      ? new MutationObserver(() => {
          cancelAnimationFrame(rafId);
          rafId = requestAnimationFrame(() => {
            animateMainContent();
            syncTopNavActive();
          });
        })
      : null;

    if (mainContentEl && mainObserver) {
      mainObserver.observe(mainContentEl, { childList: true });
      requestAnimationFrame(() => {
        animateMainContent();
        syncTopNavActive();
      });
    }

    const mobileNav = document.querySelector('.mobile-nav');
    const navObserver = mobileNav ? new MutationObserver(() => syncTopNavActive()) : null;
    if (mobileNav && navObserver) {
      navObserver.observe(mobileNav, { attributes: true, subtree: true, attributeFilter: ['class'] });
    }

    // Smooth architectural drawer & overlay transitions
    const sidebar = document.getElementById('sidebar');
    const sidebarObserver = sidebar
      ? new MutationObserver(muts => {
          for (const m of muts) {
            if (m.attributeName === 'class' && sidebar.classList.contains('mobile-open')) {
              const items = sidebar.querySelectorAll('.library-item');
              if (items.length) {
                gsap.fromTo(
                  Array.from(items).slice(0, 12),
                  { x: -10, opacity: 0 },
                  { x: 0, opacity: 1, duration: 0.4, stagger: 0.02, delay: 0.06, ease: 'power3.out', clearProps: 'transform,opacity' }
                );
              }
            }
          }
        })
      : null;
    if (sidebar && sidebarObserver) {
      sidebarObserver.observe(sidebar, { attributes: true, attributeFilter: ['class'] });
    }

    const rightPanel = document.getElementById('rightPanel');
    const rightObserver = rightPanel
      ? new MutationObserver(muts => {
          for (const m of muts) {
            if (m.attributeName === 'class' && !rightPanel.classList.contains('hidden')) {
              gsap.fromTo(
                rightPanel,
                { x: 32, opacity: 0 },
                { x: 0, opacity: 1, duration: 0.45, ease: 'expo.out', clearProps: 'transform,opacity' }
              );
            }
          }
        })
      : null;
    if (rightPanel && rightObserver) {
      rightObserver.observe(rightPanel, { attributes: true, attributeFilter: ['class'] });
    }

    const modalBackdrop = document.getElementById('modalBackdrop');
    const modalObserver = modalBackdrop
      ? new MutationObserver(muts => {
          for (const m of muts) {
            if (m.attributeName === 'class' && !modalBackdrop.classList.contains('hidden')) {
              const dialog = document.getElementById('modalDialog');
              if (dialog) {
                gsap.fromTo(
                  dialog,
                  { y: 14, opacity: 0 },
                  { y: 0, opacity: 1, duration: 0.38, ease: 'expo.out', clearProps: 'transform,opacity' }
                );
              }
            }
          }
        })
      : null;
    if (modalBackdrop && modalObserver) {
      modalObserver.observe(modalBackdrop, { attributes: true, attributeFilter: ['class'] });
    }

    const fsOverlay = document.getElementById('fullscreenOverlay');
    const fsObserver = fsOverlay
      ? new MutationObserver(muts => {
          for (const m of muts) {
            if (m.attributeName === 'class' && !fsOverlay.classList.contains('hidden')) {
              gsap.fromTo(
                fsOverlay,
                { opacity: 0 },
                { opacity: 1, duration: 0.45, ease: 'power3.out', clearProps: 'opacity' }
              );
              const art = document.getElementById('fsArtView');
              if (art && !art.classList.contains('hidden')) {
                gsap.fromTo(
                  art,
                  { y: 20, opacity: 0 },
                  { y: 0, opacity: 1, duration: 0.65, ease: 'expo.out', clearProps: 'transform,opacity' }
                );
              }
            }
          }
        })
      : null;
    if (fsOverlay && fsObserver) {
      fsObserver.observe(fsOverlay, { attributes: true, attributeFilter: ['class'] });
    }

    return () => {
      cancelAnimationFrame(rafId);
      mainObserver?.disconnect();
      navObserver?.disconnect();
      sidebarObserver?.disconnect();
      rightObserver?.disconnect();
      modalObserver?.disconnect();
      fsObserver?.disconnect();
      ctx.revert();
    };
  }, []);

  return null;
}
