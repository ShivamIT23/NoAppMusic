'use client';

import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { AppRouterCacheProvider } from '@mui/material-nextjs/v15-appRouter';
import { ThemeProvider, createTheme } from '@mui/material/styles';

interface ThemeState {
  mode: 'dark' | 'light';
  accent: string;
}

function getContrastHex(hex: string): string {
  const clean = hex.replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.62 ? '#0d0c14' : '#ffffff';
}

function readDomTheme(): ThemeState {
  if (typeof document === 'undefined') {
    return { mode: 'dark', accent: '#e84118' };
  }
  const root = document.documentElement;
  const mode = root.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  const rawAccent = getComputedStyle(root).getPropertyValue('--accent').trim();
  const accent = /^#[0-9a-fA-F]{6}$/.test(rawAccent) ? rawAccent : '#e84118';
  return { mode, accent };
}

export default function ThemeRegistry({ children }: { children: ReactNode }) {
  const [themeState, setThemeState] = useState<ThemeState>({ mode: 'dark', accent: '#e84118' });

  useEffect(() => {
    setThemeState(readDomTheme());

    const observer = new MutationObserver(() => {
      const next = readDomTheme();
      setThemeState(prev =>
        prev.mode === next.mode && prev.accent === next.accent ? prev : next
      );
    });

    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme', 'style']
    });

    return () => observer.disconnect();
  }, []);

  const theme = useMemo(() => {
    const isLight = themeState.mode === 'light';
    const contrastText = getContrastHex(themeState.accent);

    return createTheme({
      palette: {
        mode: themeState.mode,
        primary: {
          main: themeState.accent,
          contrastText
        },
        background: {
          default: isLight ? '#f5f4f0' : '#0c0c0c',
          paper: isLight ? '#ffffff' : '#141414'
        },
        text: {
          primary: isLight ? '#111111' : '#f2f1ed',
          secondary: isLight ? '#5f5d57' : '#96938c'
        },
        divider: isLight ? 'rgba(17,17,17,0.12)' : 'rgba(242,241,237,0.12)'
      },
      shape: {
        borderRadius: 4
      },
      typography: {
        fontFamily:
          "var(--font-plus-jakarta-sans), 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif",
        h1: { fontFamily: "var(--font-instrument-serif), 'Instrument Serif', Georgia, serif" },
        h2: { fontFamily: "var(--font-instrument-serif), 'Instrument Serif', Georgia, serif" },
        h3: { fontFamily: "var(--font-instrument-serif), 'Instrument Serif', Georgia, serif" },
        h4: { fontFamily: "var(--font-plus-jakarta-sans), sans-serif" },
        h5: { fontFamily: "var(--font-plus-jakarta-sans), sans-serif" },
        h6: { fontFamily: "var(--font-plus-jakarta-sans), sans-serif" },
        button: {
          textTransform: 'none',
          fontWeight: 600
        }
      },
      components: {
        MuiDialog: {
          styleOverrides: {
            paper: {
              borderRadius: 2,
              border: isLight ? '1px solid rgba(17,17,17,0.22)' : '1px solid rgba(242,241,237,0.22)',
              backgroundImage: 'none',
              boxShadow: isLight
                ? '0 24px 64px rgba(17,17,17,0.16)'
                : '0 24px 64px rgba(0,0,0,0.68)'
            }
          }
        },
        MuiBackdrop: {
          styleOverrides: {
            root: {
              backdropFilter: 'none',
              backgroundColor: isLight ? 'rgba(17, 17, 17, 0.36)' : 'rgba(0, 0, 0, 0.72)'
            }
          }
        },
        MuiButton: {
          defaultProps: {
            disableElevation: true
          },
          styleOverrides: {
            root: {
              borderRadius: 2,
              padding: '9px 20px',
              fontSize: 13.5,
              fontWeight: 600
            },
            sizeLarge: {
              padding: '11px 24px',
              fontSize: 14.5
            }
          }
        },
        MuiOutlinedInput: {
          styleOverrides: {
            root: {
              borderRadius: 12,
              backgroundColor: isLight ? '#f8f8fa' : 'rgba(255,255,255,0.04)',
              transition: 'background-color 150ms ease, box-shadow 150ms ease',
              '&:hover': {
                backgroundColor: isLight ? '#f2f2f5' : 'rgba(255,255,255,0.07)'
              },
              '&.Mui-focused': {
                backgroundColor: isLight ? '#ffffff' : 'rgba(255,255,255,0.06)'
              }
            }
          }
        },
        MuiMenu: {
          styleOverrides: {
            paper: {
              borderRadius: 14,
              border: isLight ? '1px solid rgba(0,0,0,0.08)' : '1px solid rgba(255,255,255,0.1)',
              backgroundImage: 'none',
              boxShadow: isLight
                ? '0 16px 40px rgba(0,0,0,0.14)'
                : '0 16px 40px rgba(0,0,0,0.6)'
            }
          }
        },
        MuiCard: {
          styleOverrides: {
            root: {
              borderRadius: 20,
              backgroundImage: 'none'
            }
          }
        },
        MuiAlert: {
          styleOverrides: {
            root: {
              borderRadius: 12
            }
          }
        },
        MuiChip: {
          styleOverrides: {
            root: {
              fontWeight: 700
            }
          }
        }
      }
    });
  }, [themeState.mode, themeState.accent]);

  return (
    <AppRouterCacheProvider options={{ key: 'mui', enableCssLayer: true }}>
      <ThemeProvider theme={theme}>{children}</ThemeProvider>
    </AppRouterCacheProvider>
  );
}
