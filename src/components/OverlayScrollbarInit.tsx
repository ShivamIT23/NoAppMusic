'use client';

import { useEffect } from 'react';
import { usePathname } from 'next/navigation';
import { OverlayScrollbars } from 'overlayscrollbars';
import 'overlayscrollbars/overlayscrollbars.css';

function getOsTheme(): 'os-theme-light' | 'os-theme-dark' {
  if (typeof document === 'undefined') return 'os-theme-dark';
  return document.documentElement.getAttribute('data-theme') === 'light'
    ? 'os-theme-dark'
    : 'os-theme-light';
}

/**
 * Initializes OverlayScrollbars on all [data-os-scroll] containers across
 * routes and syncs scrollbar handle contrast automatically on theme changes.
 *
 * Note on OverlayScrollbars built-in theme names:
 *  - `os-theme-light` = light handle (designed for dark backgrounds)
 *  - `os-theme-dark`  = dark handle  (designed for light backgrounds)
 */
export default function OverlayScrollbarInit() {
  const pathname = usePathname();

  useEffect(() => {
    const instances = new Map<HTMLElement, ReturnType<typeof OverlayScrollbars>>();

    const attachAll = () => {
      const osTheme = getOsTheme();
      document.querySelectorAll<HTMLElement>('[data-os-scroll]').forEach(el => {
        const existing = OverlayScrollbars(el);
        if (existing) {
          existing.options({ scrollbars: { theme: osTheme } });
          instances.set(el, existing);
          return;
        }
        const instance = OverlayScrollbars(el, {
          overflow: {
            x: 'hidden',
            y: 'scroll'
          },
          scrollbars: {
            theme: osTheme,
            autoHide: 'scroll',
            autoHideDelay: 600,
            dragScroll: true,
            clickScroll: true
          }
        });
        instances.set(el, instance);
      });
    };

    const syncThemes = () => {
      const osTheme = getOsTheme();
      instances.forEach(inst => {
        try {
          inst.options({ scrollbars: { theme: osTheme } });
        } catch {
          // Instance may already be destroyed after route change
        }
      });
    };

    attachAll();
    const raf = requestAnimationFrame(attachAll);

    const observer = new MutationObserver(syncThemes);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'class']
    });

    window.addEventListener('noappmusic:theme-changed', syncThemes);

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      window.removeEventListener('noappmusic:theme-changed', syncThemes);
      instances.forEach(inst => {
        try {
          inst.destroy();
        } catch {
          // Ignore teardown errors on unmounted nodes
        }
      });
      instances.clear();
    };
  }, [pathname]);

  return null;
}
