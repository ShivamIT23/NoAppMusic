'use client';

import * as React from 'react';
import { flushSync } from 'react-dom';
import LightModeRoundedIcon from '@mui/icons-material/LightModeRounded';
import DarkModeRoundedIcon from '@mui/icons-material/DarkModeRounded';

export type Theme = 'light' | 'dark';

interface ThemeContextType {
  theme: Theme;
  setTheme: (theme: Theme, event?: React.MouseEvent | MouseEvent) => void;
  toggleTheme: (event?: React.MouseEvent | MouseEvent) => void;
  mounted: boolean;
}

declare global {
  interface Window {
    __NOAPPMUSIC_SET_THEME__?: (theme: Theme) => void;
    __NOAPPMUSIC_TOGGLE_THEME__?: () => void;
  }
}

const ThemeContext = React.createContext<ThemeContextType | undefined>(undefined);

const STORAGE_KEY = 'theme';
const APP_STATE_KEY = 'noappmusic_state_v1';

export const VIEW_TRANSITION_INK_STYLES = `
::view-transition-old(root),
::view-transition-new(root) {
  animation: none;
  mix-blend-mode: normal;
}
::view-transition-old(root) {
  z-index: 1;
}
::view-transition-new(root) {
  z-index: 999;
  -webkit-mask-image: url('/ink.png');
  mask-image: url('/ink.png');
  -webkit-mask-size: 2500% 100%;
  mask-size: 2500% 100%;
  -webkit-mask-repeat: no-repeat;
  mask-repeat: no-repeat;
  animation: ink-reveal 0.85s steps(24) forwards;
}
@keyframes ink-reveal {
  0% {
    -webkit-mask-position: 0% 0%;
    mask-position: 0% 0%;
  }
  100% {
    -webkit-mask-position: 100% 0%;
    mask-position: 100% 0%;
  }
}
@media (max-width: 820px) {
  ::view-transition-new(root) {
    -webkit-mask-image: none;
    mask-image: none;
    animation: button-circle-reveal 0.5s cubic-bezier(0.22, 1, 0.36, 1) forwards;
  }
}
@keyframes button-circle-reveal {
  0% {
    clip-path: circle(0% at var(--theme-x, 90%) var(--theme-y, 32px));
  }
  100% {
    clip-path: circle(150% at var(--theme-x, 90%) var(--theme-y, 32px));
  }
}
@media (prefers-reduced-motion: reduce) {
  ::view-transition-new(root) {
    animation: none;
    -webkit-mask-image: none;
    mask-image: none;
    clip-path: none;
  }
}
`;

export function ThemeScript() {
  const scriptContent = `(function(){try{var t=localStorage.getItem("${STORAGE_KEY}");if(t!=="dark"&&t!=="light"){try{var s=JSON.parse(localStorage.getItem("${APP_STATE_KEY}")||"{}");if(s&&(s.theme==="dark"||s.theme==="light"))t=s.theme;}catch(e){}}var d=window.matchMedia("(prefers-color-scheme: dark)").matches;var theme=t==="dark"||t==="light"?t:(d?"dark":"light");var r=document.documentElement;if(theme==="dark"){r.classList.add("dark");r.removeAttribute("data-theme");}else{r.classList.remove("dark");r.setAttribute("data-theme","light");}}catch(e){}})()`;
  return (
    <>
      <script dangerouslySetInnerHTML={{ __html: scriptContent }} />
      <style dangerouslySetInnerHTML={{ __html: VIEW_TRANSITION_INK_STYLES }} />
    </>
  );
}

function syncDomTheme(nextTheme: Theme, persist = true) {
  const root = document.documentElement;
  if (nextTheme === 'dark') {
    root.classList.add('dark');
    root.removeAttribute('data-theme');
  } else {
    root.classList.remove('dark');
    root.setAttribute('data-theme', 'light');
  }

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', nextTheme === 'light' ? '#f5f4f0' : '#0c0c0c');

  if (persist) {
    try {
      localStorage.setItem(STORAGE_KEY, nextTheme);
      document.cookie = `${STORAGE_KEY}=${nextTheme}; path=/; max-age=31536000; SameSite=Lax`;
      const raw = localStorage.getItem(APP_STATE_KEY);
      const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
      parsed.theme = nextTheme;
      localStorage.setItem(APP_STATE_KEY, JSON.stringify(parsed));
    } catch {
      // Storage access restricted
    }
  }
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [theme, setThemeState] = React.useState<Theme>('dark');
  const [mounted, setMounted] = React.useState(false);

  const applyTheme = React.useCallback((nextTheme: Theme, notifyEngine = true) => {
    syncDomTheme(nextTheme, true);
    setThemeState(nextTheme);
    if (notifyEngine && typeof window !== 'undefined') {
      window.dispatchEvent(
        new CustomEvent('noappmusic:theme-changed', { detail: { theme: nextTheme } })
      );
    }
  }, []);

  const setThemeWithTransition = React.useCallback(
    (nextTheme: Theme, event?: React.MouseEvent | MouseEvent) => {
      if (nextTheme === theme) return;

      // Record click / button center so mobile circular reveal originates from the button
      if (typeof document !== 'undefined') {
        let x = window.innerWidth - 52;
        let y = 30;
        const target = event?.currentTarget as HTMLElement | null;
        if (target && typeof target.getBoundingClientRect === 'function') {
          const rect = target.getBoundingClientRect();
          x = rect.left + rect.width / 2;
          y = rect.top + rect.height / 2;
        } else if (event && typeof event.clientX === 'number' && event.clientX > 0) {
          x = event.clientX;
          y = event.clientY;
        }
        document.documentElement.style.setProperty('--theme-x', `${Math.round(x)}px`);
        document.documentElement.style.setProperty('--theme-y', `${Math.round(y)}px`);
      }

      const doc = document as Document & {
        startViewTransition?: (cb: () => void) => unknown;
      };

      if (
        typeof document === 'undefined' ||
        typeof doc.startViewTransition !== 'function' ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      ) {
        applyTheme(nextTheme);
        return;
      }

      doc.startViewTransition(() => {
        flushSync(() => {
          applyTheme(nextTheme);
        });
      });
    },
    [theme, applyTheme]
  );

  const toggleTheme = React.useCallback((event?: React.MouseEvent | MouseEvent) => {
    setThemeWithTransition(theme === 'dark' ? 'light' : 'dark', event);
  }, [theme, setThemeWithTransition]);

  React.useEffect(() => {
    setMounted(true);
    try {
      const savedTheme = localStorage.getItem(STORAGE_KEY) as Theme | null;
      if (savedTheme === 'dark' || savedTheme === 'light') {
        setThemeState(savedTheme);
        syncDomTheme(savedTheme, false);
      } else {
        const isLightAttr = document.documentElement.getAttribute('data-theme') === 'light';
        const isDarkClass = document.documentElement.classList.contains('dark');
        const resolved: Theme = isLightAttr ? 'light' : isDarkClass ? 'dark' : 'dark';
        setThemeState(resolved);
        syncDomTheme(resolved, false);
      }
    } catch {
      // DOM access unavailable
    }

    // Preload 25-frame ink sprite in memory for zero first-click latency
    try {
      const img = new Image();
      img.src = '/ink.png';
    } catch {
      // Preload failed silently
    }

    const handleStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && (e.newValue === 'light' || e.newValue === 'dark')) {
        applyTheme(e.newValue);
      } else if (e.key === APP_STATE_KEY && e.newValue) {
        try {
          const parsed = JSON.parse(e.newValue) as { theme?: string };
          if (parsed.theme === 'light' || parsed.theme === 'dark') {
            applyTheme(parsed.theme);
          }
        } catch {
          // Ignore malformed JSON
        }
      }
    };

    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, [applyTheme]);

  // Expose bridge for legacy engine controls (Settings switch)
  React.useEffect(() => {
    window.__NOAPPMUSIC_SET_THEME__ = setThemeWithTransition;
    window.__NOAPPMUSIC_TOGGLE_THEME__ = toggleTheme;
    return () => {
      delete window.__NOAPPMUSIC_SET_THEME__;
      delete window.__NOAPPMUSIC_TOGGLE_THEME__;
    };
  }, [setThemeWithTransition, toggleTheme]);

  return (
    <ThemeContext.Provider
      value={{
        theme,
        setTheme: setThemeWithTransition,
        toggleTheme,
        mounted
      }}
    >
      <style dangerouslySetInnerHTML={{ __html: VIEW_TRANSITION_INK_STYLES }} />
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const context = React.useContext(ThemeContext);
  if (!context) {
    return {
      theme: 'dark' as Theme,
      setTheme: () => {},
      toggleTheme: () => {},
      mounted: true
    };
  }
  return context;
}

export interface ThemeToggleProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  showLabel?: boolean;
}

export function ThemeToggle({
  className = 'icon-btn',
  showLabel = false,
  onClick,
  ...props
}: ThemeToggleProps) {
  const { theme, toggleTheme, mounted } = useTheme();

  if (!mounted) {
    return (
      <button
        type="button"
        disabled
        aria-hidden="true"
        className={`group/button opacity-60 ${className}`.trim()}
        {...props}
      >
        <span className="inline-block h-[18px] w-[18px] shrink-0" />
        {showLabel && <span className="truncate">Theme</span>}
      </button>
    );
  }

  const isDark = theme === 'dark';
  const label = isDark ? 'Switch to light theme' : 'Switch to dark theme';

  return (
    <button
      type="button"
      onClick={e => {
        toggleTheme(e);
        onClick?.(e);
      }}
      aria-label={label}
      aria-pressed={!isDark}
      title={label}
      className={`group/button ${className}`.trim()}
      {...props}
    >
      {isDark ? (
        <LightModeRoundedIcon
          id="themeSunIcon"
          sx={{ fontSize: 18 }}
          className="shrink-0 transition-transform duration-200 [@media(hover:hover)]:group-hover/button:rotate-45"
        />
      ) : (
        <DarkModeRoundedIcon
          id="themeMoonIcon"
          sx={{ fontSize: 18 }}
          className="shrink-0 transition-transform duration-200 [@media(hover:hover)]:group-hover/button:-rotate-12"
        />
      )}
      {showLabel && (
        <span className="truncate">{isDark ? 'Light mode' : 'Dark mode'}</span>
      )}
    </button>
  );
}
