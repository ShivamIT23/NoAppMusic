/* ==========================================================================
   NoAppMusic — Built-in Offline Catalog, Procedural Album Art & Synced Lyrics
   Zero external dependencies; works offline and via file:// or http://
   ========================================================================== */

(function (global) {
  'use strict';

  // Helper: encode SVG string into a safe data URI
  function svgDataUri(svg) {
    return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg.trim());
  }

  // Deterministic pseudo-random helper for rich procedural covers
  function seededRand(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  // Generate crisp, unique SVG cover artwork per style
  function makeCover({ c1, c2, c3, accent, style, title, subtitle, seed = 1 }) {
    const r = seededRand(seed * 97 + 13);
    const id = 'g' + seed;
    let shapes = '';

    if (style === 'sunset') {
      shapes = `
        <circle cx="150" cy="148" r="76" fill="url(#sun${id})" opacity="0.95"/>
        <rect x="0" y="168" width="300" height="132" fill="${c3}" opacity="0.88"/>
        ${[0, 1, 2, 3, 4, 5, 6].map(i =>
          `<rect x="0" y="${174 + i * 16}" width="300" height="${2 + i * 0.9}" fill="${accent}" opacity="${0.32 - i * 0.035}"/>`
        ).join('')}
        ${[0, 1, 2, 3, 4, 5, 6, 7].map(i =>
          `<line x1="${150 + (i - 3.5) * 44}" y1="168" x2="${150 + (i - 3.5) * 140}" y2="300" stroke="${accent}" stroke-width="1.2" opacity="0.35"/>`
        ).join('')}
      `;
    } else if (style === 'orbital') {
      shapes = `
        <circle cx="150" cy="150" r="102" fill="none" stroke="${accent}" stroke-width="1.5" opacity="0.35"/>
        <circle cx="150" cy="150" r="72" fill="none" stroke="${accent}" stroke-width="2" opacity="0.55"/>
        <circle cx="150" cy="150" r="44" fill="url(#sun${id})"/>
        <ellipse cx="150" cy="150" rx="126" ry="34" transform="rotate(-24 150 150)" fill="none" stroke="#ffffff" stroke-width="3" opacity="0.72"/>
        <circle cx="236" cy="112" r="8" fill="#ffffff" opacity="0.9"/>
        <circle cx="62" cy="196" r="5" fill="${accent}" opacity="0.85"/>
        ${Array.from({ length: 18 }, () =>
          `<circle cx="${Math.round(r() * 300)}" cy="${Math.round(r() * 300)}" r="${(r() * 2 + 0.8).toFixed(1)}" fill="#fff" opacity="${(r() * 0.65 + 0.2).toFixed(2)}"/>`
        ).join('')}
      `;
    } else if (style === 'waves') {
      shapes = Array.from({ length: 9 }, (_, i) => {
        const y = 60 + i * 26;
        const amp = 16 + r() * 24;
        const op = (0.18 + i * 0.08).toFixed(2);
        return `<path d="M-10 ${y} Q 75 ${y - amp}, 150 ${y} T 310 ${y} L 310 310 L -10 310 Z" fill="${i % 2 ? c3 : accent}" opacity="${op}"/>`;
      }).join('');
    } else if (style === 'vinyl') {
      shapes = `
        <circle cx="150" cy="150" r="112" fill="#0d0d0d" opacity="0.92"/>
        ${[96, 82, 68, 56].map(rad =>
          `<circle cx="150" cy="150" r="${rad}" fill="none" stroke="#ffffff" stroke-width="1" opacity="0.14"/>`
        ).join('')}
        <path d="M150 150 L240 60 A120 120 0 0 1 262 105 Z" fill="#ffffff" opacity="0.1"/>
        <circle cx="150" cy="150" r="38" fill="url(#sun${id})"/>
        <circle cx="150" cy="150" r="10" fill="#121212"/>
      `;
    } else if (style === 'blocks') {
      shapes = Array.from({ length: 10 }, (_, i) => {
        const x = Math.round(r() * 220);
        const y = Math.round(r() * 220);
        const w = Math.round(45 + r() * 90);
        const h = Math.round(45 + r() * 90);
        const rot = Math.round((r() - 0.5) * 35);
        const col = [c3, accent, '#ffffff'][i % 3];
        return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="12" transform="rotate(${rot} ${x + w / 2} ${y + h / 2})" fill="${col}" opacity="${(0.18 + r() * 0.45).toFixed(2)}"/>`;
      }).join('');
    } else if (style === 'bars') {
      const bars = 22;
      shapes = Array.from({ length: bars }, (_, i) => {
        const h = Math.round(35 + Math.sin(i * 0.55 + seed) * 58 + r() * 75);
        const x = 18 + i * 12;
        return `<rect x="${x}" y="${150 - h / 2}" width="7" height="${h}" rx="3.5" fill="${i % 3 === 0 ? '#ffffff' : accent}" opacity="${(0.5 + r() * 0.45).toFixed(2)}"/>`;
      }).join('');
    } else if (style === 'botanical') {
      shapes = `
        <circle cx="215" cy="86" r="90" fill="${accent}" opacity="0.32"/>
        <path d="M150 280 C150 180, 90 120, 150 40 C210 120, 150 180, 150 280Z" fill="#ffffff" opacity="0.22"/>
        <path d="M150 260 C95 215, 52 165, 68 105 C118 118, 145 170, 150 260Z" fill="${c3}" opacity="0.72"/>
        <path d="M150 260 C205 215, 248 165, 232 105 C182 118, 155 170, 150 260Z" fill="${accent}" opacity="0.72"/>
        <line x1="150" y1="68" x2="150" y2="275" stroke="#ffffff" stroke-width="2" opacity="0.5"/>
      `;
    } else if (style === 'rain') {
      shapes = `
        <circle cx="150" cy="112" r="56" fill="#fff" opacity="0.16"/>
        <rect x="0" y="198" width="300" height="102" fill="#000" opacity="0.28"/>
        ${Array.from({ length: 28 }, () => {
          const x = Math.round(r() * 300);
          const y = Math.round(r() * 260);
          const l = Math.round(18 + r() * 38);
          return `<line x1="${x}" y1="${y}" x2="${x - 8}" y2="${y + l}" stroke="${accent}" stroke-width="${(1 + r() * 1.6).toFixed(1)}" opacity="${(0.25 + r() * 0.5).toFixed(2)}" stroke-linecap="round"/>`;
        }).join('')}
        <ellipse cx="150" cy="236" rx="88" ry="12" fill="none" stroke="#fff" stroke-width="1.5" opacity="0.35"/>
      `;
    } else {
      shapes = `
        <polygon points="150,36 264,234 36,234" fill="none" stroke="#fff" stroke-width="3" opacity="0.7"/>
        <polygon points="150,74 234,218 66,218" fill="${accent}" opacity="0.4"/>
        <circle cx="150" cy="166" r="46" fill="url(#sun${id})" opacity="0.88"/>
      `;
    }

    const safeTitle = (title || '').replace(/[<>&]/g, '');
    const safeSub = (subtitle || '').replace(/[<>&]/g, '');

    return svgDataUri(`
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
        <defs>
          <linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="${c1}"/>
            <stop offset="100%" stop-color="${c2}"/>
          </linearGradient>
          <linearGradient id="sun${id}" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.95"/>
            <stop offset="100%" stop-color="${accent}"/>
          </linearGradient>
          <linearGradient id="fade${id}" x1="0" y1="0.45" x2="0" y2="1">
            <stop offset="0%" stop-color="#000000" stop-opacity="0"/>
            <stop offset="100%" stop-color="#000000" stop-opacity="0.72"/>
          </linearGradient>
        </defs>
        <rect width="300" height="300" fill="url(#${id})"/>
        ${shapes}
        <rect width="300" height="300" fill="url(#fade${id})"/>
        ${safeTitle ? `<text x="20" y="256" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="23" font-weight="800" fill="#ffffff" letter-spacing="-0.4">${safeTitle}</text>` : ''}
        ${safeSub ? `<text x="20" y="278" font-family="system-ui,-apple-system,Segoe UI,sans-serif" font-size="11.5" font-weight="600" fill="rgba(255,255,255,0.82)" letter-spacing="1.6">${safeSub.toUpperCase()}</text>` : ''}
      </svg>
    `);
  }

  // Generate special Liked Songs cover
  const LIKED_COVER = svgDataUri(`
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 300">
      <defs>
        <linearGradient id="lg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#450af5"/>
          <stop offset="65%" stop-color="#8e8ee5"/>
          <stop offset="100%" stop-color="#c4efd9"/>
        </linearGradient>
      </defs>
      <rect width="300" height="300" fill="url(#lg)"/>
      <path d="M150 226 C150 226 68 172 68 118 C68 88 92 68 118 68 C134 68 145 78 150 88 C155 78 166 68 182 68 C208 68 232 88 232 118 C232 172 150 226 150 226Z" fill="#ffffff"/>
    </svg>
  `);

  const ARTISTS = [
    {
      id: 'a-neon',
      name: 'Neon Drift',
      verified: true,
      monthlyListeners: 4820410,
      color: '#d946ef',
      cover: makeCover({ c1: '#2e1065', c2: '#be185d', c3: '#0f172a', accent: '#f472b6', style: 'sunset', title: '', subtitle: '', seed: 101 }),
      bio: 'Analog synthwave duo blending midnight highway arpeggios with warm vintage tape drums. Recorded in Tokyo and Gothenburg.'
    },
    {
      id: 'a-rain',
      name: 'Sora & Rain',
      verified: true,
      monthlyListeners: 6150920,
      color: '#38bdf8',
      cover: makeCover({ c1: '#0f172a', c2: '#1e3a8a', c3: '#0c4a6e', accent: '#7dd3fc', style: 'rain', title: '', subtitle: '', seed: 102 }),
      bio: 'Lo-fi chillhop producer crafting late-night study beats layered with gentle rainfall, Rhodes chords, and dusty cassette warmth.'
    },
    {
      id: 'a-luna',
      name: 'Luna Vega',
      verified: true,
      monthlyListeners: 9240105,
      color: '#fb7185',
      cover: makeCover({ c1: '#881337', c2: '#4c1d95', c3: '#1e1b4b', accent: '#fda4af', style: 'orbital', title: '', subtitle: '', seed: 103 }),
      bio: 'Dream-pop vocalist and multi-instrumentalist known for shimmering synth hooks, intimate harmonies, and luminous stadium shows.'
    },
    {
      id: 'a-kai',
      name: 'Kairo Pulse',
      verified: true,
      monthlyListeners: 7315800,
      color: '#10b981',
      cover: makeCover({ c1: '#064e3b', c2: '#0f172a', c3: '#047857', accent: '#34d399', style: 'bars', title: '', subtitle: '', seed: 104 }),
      bio: 'Electronic producer fusing deep melodic house, crisp percussion, and hypnotic sub-bass grooves built for clubs and headphones.'
    },
    {
      id: 'a-velvet',
      name: 'Velvet Groove',
      verified: false,
      monthlyListeners: 2498300,
      color: '#f59e0b',
      cover: makeCover({ c1: '#78350f', c2: '#451a03', c3: '#92400e', accent: '#fcd34d', style: 'vinyl', title: '', subtitle: '', seed: 105 }),
      bio: 'Retro-funk and jazz-hop collective spinning silky basslines, brassy chord voicings, and golden-era vinyl swing.'
    },
    {
      id: 'a-amber',
      name: 'Amber Pines',
      verified: true,
      monthlyListeners: 3180200,
      color: '#84cc16',
      cover: makeCover({ c1: '#14532d', c2: '#3f6212', c3: '#052e16', accent: '#bef264', style: 'botanical', title: '', subtitle: '', seed: 106 }),
      bio: 'Indie folk songwriter weaving warm fingerpicked chords, calm morning horizons, and reflective storytelling.'
    },
    {
      id: 'a-mika',
      name: 'Mika Tan',
      verified: true,
      monthlyListeners: 5412090,
      color: '#f43f5e',
      cover: 'image/img1.jpg',
      bio: 'Hyper-melodic J-Pop and future-bass artist bringing sparkling anime-inspired energy, bright leads, and punchy beats.'
    },
    {
      id: 'a-clara',
      name: 'Clara Voss',
      verified: true,
      monthlyListeners: 1945700,
      color: '#818cf8',
      cover: makeCover({ c1: '#1e1b4b', c2: '#312e81', c3: '#0f172a', accent: '#a5b4fc', style: 'waves', title: '', subtitle: '', seed: 108 }),
      bio: 'Neoclassical pianist and ambient composer shaping intimate felt-piano miniatures and cinematic string textures.'
    }
  ];

  const ALBUMS = [
    {
      id: 'al-midnight',
      title: 'Midnight Telemetry',
      artistId: 'a-neon',
      year: 2025,
      type: 'Album',
      color: '#c026d3',
      cover: makeCover({ c1: '#1e1b4b', c2: '#a21caf', c3: '#09090b', accent: '#f472b6', style: 'sunset', title: 'Midnight', subtitle: 'Neon Drift', seed: 11 })
    },
    {
      id: 'al-rain',
      title: 'Rain on Windowpane',
      artistId: 'a-rain',
      year: 2024,
      type: 'Album',
      color: '#0284c7',
      cover: makeCover({ c1: '#0f172a', c2: '#0369a1', c3: '#082f49', accent: '#7dd3fc', style: 'rain', title: 'Rain Tape', subtitle: 'Sora & Rain', seed: 12 })
    },
    {
      id: 'al-starlight',
      title: 'Starlight Signals',
      artistId: 'a-luna',
      year: 2026,
      type: 'Album',
      color: '#e11d48',
      cover: makeCover({ c1: '#4c1d95', c2: '#be123c', c3: '#1e1b4b', accent: '#fda4af', style: 'orbital', title: 'Starlight', subtitle: 'Luna Vega', seed: 13 })
    },
    {
      id: 'al-horizon',
      title: 'Emerald Horizon',
      artistId: 'a-kai',
      year: 2025,
      type: 'EP',
      color: '#059669',
      cover: makeCover({ c1: '#022c22', c2: '#047857', c3: '#064e3b', accent: '#6ee7b7', style: 'bars', title: 'Horizon', subtitle: 'Kairo Pulse', seed: 14 })
    },
    {
      id: 'al-wax',
      title: 'Golden Wax Sessions',
      artistId: 'a-velvet',
      year: 2023,
      type: 'Album',
      color: '#d97706',
      cover: makeCover({ c1: '#451a03', c2: '#b45309', c3: '#78350f', accent: '#fde68a', style: 'vinyl', title: 'Golden Wax', subtitle: 'Velvet Groove', seed: 15 })
    },
    {
      id: 'al-moss',
      title: 'Morning in the Pines',
      artistId: 'a-amber',
      year: 2024,
      type: 'EP',
      color: '#65a30d',
      cover: makeCover({ c1: '#052e16', c2: '#3f6212', c3: '#1a2e05', accent: '#bef264', style: 'botanical', title: 'Quiet Woods', subtitle: 'Amber Pines', seed: 16 })
    },
    {
      id: 'al-bumble',
      title: 'Bumble Bee (Single)',
      artistId: 'a-mika',
      year: 2026,
      type: 'Single',
      color: '#db2777',
      cover: 'image/img1.jpg'
    },
    {
      id: 'al-felt',
      title: 'Quiet Hours in Eb',
      artistId: 'a-clara',
      year: 2025,
      type: 'Album',
      color: '#4f46e5',
      cover: makeCover({ c1: '#0f172a', c2: '#4338ca', c3: '#1e1b4b', accent: '#a5b4fc', style: 'waves', title: 'Quiet Hours', subtitle: 'Clara Voss', seed: 18 })
    }
  ];

  // Utility to create timed lyrics cleanly
  function buildLyrics(duration, lines) {
    const step = (duration - 6) / lines.length;
    return lines.map((text, idx) => ({
      time: Math.max(0, Math.round(idx * step * 10) / 10),
      text
    }));
  }

  // Track catalog — each track carries real musical synthesis DNA for audio.js
  // chord notes are MIDI numbers; synth presets define distinct timbres & feels
  const TRACKS = [
    {
      id: 't-1',
      title: 'Bumble Bee',
      artistId: 'a-mika',
      albumId: 'al-bumble',
      duration: 168,
      plays: 48921040,
      genre: 'Pop',
      dateAdded: '2026-12-10',
      explicit: false,
      color: '#e11d48',
      cover: 'image/img1.jpg',
      type: 'track',
      synth: {
        bpm: 128,
        preset: 'futurepop',
        root: 65,
        chords: [[53, 60, 65, 69], [55, 62, 67, 71], [57, 60, 64, 67], [50, 57, 62, 65]],
        melody: [77, 81, 84, 81, 79, 77, 76, 79, 81, 84, 88, 86, 84, 81, 79, 77],
        bassPattern: [1, 0, 1, 1, 0, 1, 0, 1],
        swing: 0,
        drums: 'pop'
      },
      lyrics: buildLyrics(168, [
        'Buzzing through the neon avenue tonight',
        'Every window glowing candy pink and bright',
        'Put your glasses on and catch the spinning light',
        'Heartbeat jumping to the stereo in flight',
        'Like a bumble bee chasing summer skies',
        'Sugar melodies dancing in your eyes',
        'Don’t slow down, let the sparkle multiply',
        'Turn the volume up until the speakers sigh',
        'Oh-oh, floating higher than the city glow',
        'Every chord is pulling us into the flow',
        'Spinning records faster as the streetlights fade',
        'Dancing on the rooftop in the songs we made',
        'Buzzing through the static with a golden spark',
        'Sweetest little rhythm cutting through the dark',
        'Stay right here until the morning starts to shine',
        'Forever in this chorus, yours and mine'
      ])
    },
    {
      id: 't-2',
      title: 'Midnight Highway',
      artistId: 'a-neon',
      albumId: 'al-midnight',
      duration: 214,
      plays: 64120500,
      genre: 'Electronic',
      dateAdded: '2026-12-08',
      explicit: false,
      color: '#d946ef',
      cover: makeCover({ c1: '#2e1065', c2: '#be185d', c3: '#09090b', accent: '#f472b6', style: 'sunset', title: 'Midnight', subtitle: 'Highway', seed: 2 }),
      type: 'track',
      synth: {
        bpm: 112,
        preset: 'synthwave',
        root: 57,
        chords: [[45, 52, 57, 60], [41, 48, 53, 57], [48, 55, 60, 64], [43, 50, 55, 59]],
        melody: [69, 72, 76, 72, 74, 72, 69, 67, 69, 72, 79, 76, 74, 71, 69, 64],
        bassPattern: [1, 1, 1, 1, 1, 1, 1, 1],
        swing: 0,
        drums: 'synthwave'
      },
      lyrics: buildLyrics(214, [
        'Taillights blur into a ribbon made of red',
        'Dashboard glowing softly with the words unsaid',
        'Out past the harbor where the skyline falls away',
        'Chrome mirrors catching the electric dusk of gray',
        'We drive on through the midnight highway glow',
        'Tape deck spinning songs from long ago',
        'No destination written on the open road',
        'Just basslines humming through the radio code',
        'Palm trees flickering beneath the violet sky',
        'Counting yellow markers as the hours fly',
        'Hold onto the moment while the synths unwind',
        'Leave the heavy shadows twenty miles behind',
        'Dawn is still a whisper on the eastern bend',
        'Let this analog horizon never end'
      ])
    },
    {
      id: 't-3',
      title: 'Rain on Windowpane',
      artistId: 'a-rain',
      albumId: 'al-rain',
      duration: 186,
      plays: 82341009,
      genre: 'Lo-Fi',
      dateAdded: '2026-12-06',
      explicit: false,
      color: '#38bdf8',
      cover: makeCover({ c1: '#0f172a', c2: '#1d4ed8', c3: '#082f49', accent: '#7dd3fc', style: 'rain', title: 'Rain', subtitle: 'Lo-Fi Tape', seed: 3 }),
      type: 'track',
      synth: {
        bpm: 78,
        preset: 'lofi',
        root: 60,
        chords: [[48, 55, 59, 62], [45, 52, 55, 59], [41, 48, 52, 55], [43, 50, 53, 57]],
        melody: [72, 0, 74, 76, 0, 71, 69, 0, 67, 72, 0, 74, 76, 79, 76, 0],
        bassPattern: [1, 0, 0, 1, 0, 0, 1, 0],
        swing: 0.14,
        drums: 'lofi',
        crackle: true
      },
      lyrics: buildLyrics(186, [
        '♪ Soft rain tapping on the bedroom glass ♪',
        'Steam curls upward from a porcelain cup',
        'Yellow streetlamps pooling on the quiet curb',
        'Pages turning slowly while the city sleeps',
        '♪ Warm Rhodes chords drifting in the mist ♪',
        'Every distant siren softens into blue',
        'Hours move like shadows on the wooden floor',
        'Nothing left to chase before the morning light',
        '♪ Dusty vinyl crackle — breathe it in ♪',
        'Safe inside the hush of falling rain'
      ])
    },
    {
      id: 't-4',
      title: 'Starlight Signals',
      artistId: 'a-luna',
      albumId: 'al-starlight',
      duration: 228,
      plays: 97412830,
      genre: 'Pop',
      dateAdded: '2026-12-12',
      explicit: false,
      color: '#fb7185',
      cover: makeCover({ c1: '#4c1d95', c2: '#be123c', c3: '#1e1b4b', accent: '#fda4af', style: 'orbital', title: 'Starlight', subtitle: 'Signals', seed: 4 }),
      type: 'track',
      synth: {
        bpm: 104,
        preset: 'dreampop',
        root: 62,
        chords: [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61]],
        melody: [74, 78, 81, 78, 76, 74, 71, 74, 76, 78, 81, 83, 81, 78, 76, 74],
        bassPattern: [1, 0, 1, 0, 1, 0, 1, 0],
        swing: 0,
        drums: 'pop'
      },
      lyrics: buildLyrics(228, [
        'Sending tiny signals past the satellite line',
        'Tracing constellations with a silver design',
        'Every quiet wish is drifting out in space',
        'Waiting for an echo in this weightless place',
        'Can you hear the starlight calling back to me',
        'Glowing like a lighthouse over gravity',
        'Meet me in the orbit where the colors bend',
        'Where the midnight silence meets a brand new end',
        'Pulsing on a frequency we both know well',
        'Soft enough to whisper, bright enough to tell',
        'Falling through the velvet of a painted sky',
        'Dancing on the shimmer as the moons roll by',
        'Hold my hand and listen to the cosmic hum',
        'Every bright horizon has already come'
      ])
    },
    {
      id: 't-5',
      title: 'Emerald Pulse',
      artistId: 'a-kai',
      albumId: 'al-horizon',
      duration: 242,
      plays: 53841220,
      genre: 'Electronic',
      dateAdded: '2026-12-03',
      explicit: false,
      color: '#10b981',
      cover: makeCover({ c1: '#022c22', c2: '#059669', c3: '#064e3b', accent: '#6ee7b7', style: 'bars', title: 'Emerald', subtitle: 'Deep House', seed: 5 }),
      type: 'track',
      synth: {
        bpm: 122,
        preset: 'house',
        root: 53,
        chords: [[41, 48, 53, 56], [43, 50, 55, 58], [46, 53, 58, 61], [44, 51, 56, 60]],
        melody: [65, 68, 72, 0, 70, 68, 67, 0, 65, 72, 75, 0, 73, 72, 68, 65],
        bassPattern: [0, 1, 0, 1, 0, 1, 0, 1],
        swing: 0.04,
        drums: 'house'
      },
      lyrics: buildLyrics(242, [
        '♪ Deep sub-bass rolling under laser green ♪',
        'Four on the floor, let the rhythm breathe',
        'Hands up slowly as the filter opens wide',
        'Lost in the pocket of the midnight tide',
        '♪ Feel the kick drum echo through the room ♪',
        'Shimmering hi-hats cutting through the gloom',
        'One heartbeat shared across a hundred faces',
        'Chasing electric dawn in hidden places'
      ])
    },
    {
      id: 't-6',
      title: 'Golden Wax',
      artistId: 'a-velvet',
      albumId: 'al-wax',
      duration: 198,
      plays: 31204990,
      genre: 'Jazz',
      dateAdded: '2026-12-01',
      explicit: false,
      color: '#f59e0b',
      cover: makeCover({ c1: '#451a03', c2: '#b45309', c3: '#78350f', accent: '#fde68a', style: 'vinyl', title: 'Golden Wax', subtitle: 'Funk Groove', seed: 6 }),
      type: 'track',
      synth: {
        bpm: 96,
        preset: 'funk',
        root: 58,
        chords: [[46, 53, 56, 60], [49, 56, 59, 63], [51, 58, 61, 65], [48, 55, 58, 62]],
        melody: [70, 73, 75, 77, 0, 75, 73, 70, 68, 70, 0, 73, 75, 77, 80, 77],
        bassPattern: [1, 0, 1, 1, 0, 1, 1, 0],
        swing: 0.16,
        drums: 'funk',
        crackle: true
      },
      lyrics: buildLyrics(198, [
        'Drop the needle gently on the honey groove',
        'Velvet bassline telling every shoe to move',
        'Candlelight is flickering against the brass',
        'Warmest golden records stacked in colored glass',
        'Sway a little closer to the Fender tone',
        'Every crackle makes the corner feel like home',
        'Let the snare snap lightly on the backbeat swing',
        'Nothing quite as timeless as the soul we bring'
      ])
    },
    {
      id: 't-7',
      title: 'Pinecone Morning',
      artistId: 'a-amber',
      albumId: 'al-moss',
      duration: 205,
      plays: 28740110,
      genre: 'Indie',
      dateAdded: '2026-11-28',
      explicit: false,
      color: '#84cc16',
      cover: makeCover({ c1: '#052e16', c2: '#3f6212', c3: '#1a2e05', accent: '#bef264', style: 'botanical', title: 'Morning', subtitle: 'Amber Pines', seed: 7 }),
      type: 'track',
      synth: {
        bpm: 88,
        preset: 'acoustic',
        root: 64,
        chords: [[52, 59, 64, 68], [49, 56, 61, 64], [45, 52, 57, 61], [47, 54, 59, 63]],
        melody: [76, 74, 71, 68, 71, 74, 76, 79, 76, 73, 71, 68, 69, 71, 73, 76],
        bassPattern: [1, 0, 0, 0, 1, 0, 1, 0],
        swing: 0.06,
        drums: 'soft'
      },
      lyrics: buildLyrics(205, [
        'Sunlight slips between the cedar branches low',
        'Footprints in the clover where the rivers go',
        'Pour another mug and watch the mountain steam',
        'Every quiet morning feels a bit like dream',
        'Take it slow, let the breeze unwind',
        'Leave the crowded avenue far behind',
        'Humming softly with the sparrows on the wire',
        'Sparks of amber drifting from the campfire'
      ])
    },
    {
      id: 't-8',
      title: 'Nocturne in Glass',
      artistId: 'a-clara',
      albumId: 'al-felt',
      duration: 256,
      plays: 19450320,
      genre: 'Classical',
      dateAdded: '2026-11-25',
      explicit: false,
      color: '#818cf8',
      cover: makeCover({ c1: '#0f172a', c2: '#3730a3', c3: '#1e1b4b', accent: '#c7d2fe', style: 'waves', title: 'Nocturne', subtitle: 'Felt Piano', seed: 8 }),
      type: 'track',
      synth: {
        bpm: 66,
        preset: 'piano',
        root: 63,
        chords: [[51, 58, 63, 67], [46, 53, 58, 62], [48, 55, 60, 63], [44, 51, 56, 60]],
        melody: [75, 79, 77, 75, 74, 70, 72, 74, 75, 82, 80, 79, 77, 75, 74, 75],
        bassPattern: [1, 0, 0, 0, 0, 0, 0, 0],
        swing: 0,
        drums: 'none'
      },
      lyrics: buildLyrics(256, [
        '♪ Instrumental — Felt Piano & Soft Strings ♪',
        '♪ Movement I: Winter Reflections ♪',
        '♪ Movement II: Distant Lanterns ♪',
        '♪ Movement III: Still Water in E♭ ♪',
        '♪ Coda: Fading Echoes ♪'
      ])
    },
    {
      id: 't-9',
      title: 'Neon Arcade',
      artistId: 'a-neon',
      albumId: 'al-midnight',
      duration: 192,
      plays: 41082300,
      genre: 'Gaming',
      dateAdded: '2026-12-05',
      explicit: false,
      color: '#a855f7',
      cover: makeCover({ c1: '#3b0764', c2: '#0f172a', c3: '#7e22ce', accent: '#22d3ee', style: 'blocks', title: 'Arcade', subtitle: 'Neon Drift', seed: 9 }),
      type: 'track',
      synth: {
        bpm: 136,
        preset: 'synthwave',
        root: 60,
        chords: [[48, 55, 60, 63], [44, 51, 56, 60], [46, 53, 58, 62], [43, 50, 55, 59]],
        melody: [72, 75, 79, 75, 80, 79, 75, 74, 72, 75, 82, 79, 77, 75, 74, 71],
        bassPattern: [1, 1, 1, 1, 1, 1, 1, 1],
        swing: 0,
        drums: 'synthwave'
      },
      lyrics: buildLyrics(192, [
        'Insert a quarter, watch the pixel sky ignite',
        'CRT reflections burning cyan in the night',
        'High score flashing faster than a laser beam',
        'Racing down the grid inside a retro dream',
        'Level up the tempo, lock into the zone',
        'Every synth arpeggio claims a cosmic throne',
        'Press start again before the credits disappear',
        'The golden arcade glow is always shining here'
      ])
    },
    {
      id: 't-10',
      title: 'Cassette Dreams',
      artistId: 'a-rain',
      albumId: 'al-rain',
      duration: 174,
      plays: 55102900,
      genre: 'Focus',
      dateAdded: '2026-12-09',
      explicit: false,
      color: '#0ea5e9',
      cover: makeCover({ c1: '#0c4a6e', c2: '#1e293b', c3: '#0369a1', accent: '#bae6fd', style: 'vinyl', title: 'Cassette', subtitle: 'Study Beats', seed: 10 }),
      type: 'track',
      synth: {
        bpm: 82,
        preset: 'lofi',
        root: 55,
        chords: [[43, 50, 55, 59], [45, 52, 55, 59], [48, 55, 59, 62], [47, 54, 57, 62]],
        melody: [71, 74, 76, 0, 74, 71, 69, 0, 67, 69, 71, 74, 0, 71, 69, 67],
        bassPattern: [1, 0, 0, 1, 0, 1, 0, 0],
        swing: 0.15,
        drums: 'lofi',
        crackle: true
      },
      lyrics: buildLyrics(174, [
        '♪ Rewind Side A — focus mode engaged ♪',
        'Warm tape hiss underneath the quiet keys',
        'Coffee cooling slowly by the glowing screen',
        'One line at a time until the picture clears',
        '♪ Soft brush snare keeping steady time ♪',
        'Every small idea blooming in the calm'
      ])
    },
    {
      id: 't-11',
      title: 'Velvet Horizon',
      artistId: 'a-luna',
      albumId: 'al-starlight',
      duration: 210,
      plays: 60883400,
      genre: 'Chill',
      dateAdded: '2026-12-11',
      explicit: false,
      color: '#f43f5e',
      cover: makeCover({ c1: '#831843', c2: '#312e81', c3: '#be185d', accent: '#fbcfe8', style: 'waves', title: 'Velvet', subtitle: 'Horizon', seed: 21 }),
      type: 'track',
      synth: {
        bpm: 98,
        preset: 'dreampop',
        root: 60,
        chords: [[48, 55, 60, 64], [45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 59]],
        melody: [72, 76, 79, 76, 74, 72, 69, 72, 74, 77, 81, 79, 76, 74, 72, 71],
        bassPattern: [1, 0, 1, 0, 1, 0, 1, 0],
        swing: 0.02,
        drums: 'soft'
      },
      lyrics: buildLyrics(210, [
        'Tide pools mirror clouds of apricot and rose',
        'Salt air drifting gently where the walkway goes',
        'Turn the volume low enough to hear the sea',
        'Every wave is singing back in harmony',
        'Stay until the lantern moon begins to climb',
        'Wrapped inside a velvet pocket out of time'
      ])
    },
    {
      id: 't-12',
      title: 'Bassline Republic',
      artistId: 'a-kai',
      albumId: 'al-horizon',
      duration: 224,
      plays: 47290100,
      genre: 'Workout',
      dateAdded: '2026-12-07',
      explicit: true,
      color: '#14b8a6',
      cover: makeCover({ c1: '#042f2e', c2: '#115e59', c3: '#0f172a', accent: '#2dd4bf', style: 'prism', title: 'Republic', subtitle: 'Energy Mix', seed: 22 }),
      type: 'track',
      synth: {
        bpm: 132,
        preset: 'house',
        root: 50,
        chords: [[38, 45, 50, 53], [41, 48, 53, 56], [43, 50, 55, 58], [45, 52, 57, 60]],
        melody: [62, 65, 69, 62, 70, 69, 65, 62, 64, 67, 72, 69, 67, 65, 64, 62],
        bassPattern: [1, 1, 0, 1, 1, 0, 1, 1],
        swing: 0,
        drums: 'house'
      },
      lyrics: buildLyrics(224, [
        'Lock in the stride, feel the adrenaline rise',
        'Sweat on the pavement, fire in your eyes',
        'Push past the chorus when the drop hits hard',
        'No brakes tonight on this boulevard',
        'Bassline heavy, rhythm crystal clear',
        'Turn every second into higher gear'
      ])
    },
    {
      id: 't-13',
      title: 'Smooth Operator 88',
      artistId: 'a-velvet',
      albumId: 'al-wax',
      duration: 201,
      plays: 25610400,
      genre: 'Jazz',
      dateAdded: '2026-11-30',
      explicit: false,
      color: '#fbbf24',
      cover: makeCover({ c1: '#713f12', c2: '#1c1917', c3: '#a16207', accent: '#fde047', style: 'bars', title: 'Smooth 88', subtitle: 'Late Jazz', seed: 23 }),
      type: 'track',
      synth: {
        bpm: 92,
        preset: 'funk',
        root: 62,
        chords: [[50, 57, 60, 64], [45, 52, 55, 59], [48, 55, 59, 62], [43, 50, 54, 57]],
        melody: [74, 0, 76, 79, 77, 74, 72, 0, 71, 74, 76, 0, 79, 77, 74, 71],
        bassPattern: [1, 0, 1, 0, 0, 1, 0, 1],
        swing: 0.18,
        drums: 'funk'
      },
      lyrics: buildLyrics(201, [
        'Spotlight hums across the checkered lounge floor',
        'Silky chord progressions walking through the door',
        'Finger snaps echo like a ticking golden clock',
        'Coolest little groove on this side of the block'
      ])
    },
    {
      id: 't-14',
      title: 'Cedar Trails',
      artistId: 'a-amber',
      albumId: 'al-moss',
      duration: 194,
      plays: 17840900,
      genre: 'Chill',
      dateAdded: '2026-11-22',
      explicit: false,
      color: '#65a30d',
      cover: makeCover({ c1: '#14532d', c2: '#0f172a', c3: '#15803d', accent: '#a3e635', style: 'sunset', title: 'Cedar', subtitle: 'Acoustic', seed: 24 }),
      type: 'track',
      synth: {
        bpm: 84,
        preset: 'acoustic',
        root: 59,
        chords: [[47, 54, 59, 63], [44, 51, 56, 59], [40, 47, 52, 56], [42, 49, 54, 58]],
        melody: [71, 75, 78, 75, 73, 71, 68, 71, 73, 75, 78, 80, 78, 75, 73, 71],
        bassPattern: [1, 0, 0, 0, 1, 0, 0, 0],
        swing: 0.05,
        drums: 'soft'
      },
      lyrics: buildLyrics(194, [
        'Mossy stones guide us past the bend in the creek',
        'Cool pine needles soft beneath our feet',
        'Clouds drift slowly over ridges of blue',
        'Every winding trail leads back to you'
      ])
    },
    {
      id: 't-15',
      title: 'Prism Drift',
      artistId: 'a-kai',
      albumId: 'al-horizon',
      duration: 218,
      plays: 36910200,
      genre: 'Electronic',
      dateAdded: '2026-12-04',
      explicit: false,
      color: '#06b6d4',
      cover: makeCover({ c1: '#164e63', c2: '#312e81', c3: '#0891b2', accent: '#67e8f9', style: 'prism', title: 'Prism Drift', subtitle: 'Synth Lab', seed: 25 }),
      type: 'track',
      synth: {
        bpm: 118,
        preset: 'futurepop',
        root: 64,
        chords: [[52, 59, 64, 67], [48, 55, 60, 64], [50, 57, 62, 66], [47, 54, 59, 62]],
        melody: [76, 79, 83, 79, 81, 79, 76, 74, 76, 83, 86, 83, 81, 79, 76, 74],
        bassPattern: [1, 0, 1, 1, 0, 1, 0, 1],
        swing: 0,
        drums: 'house'
      },
      lyrics: buildLyrics(218, [
        'Split the morning sunlight through a crystal pane',
        'Seven ribbons shimmering inside the rain',
        'Floating over basslines crisp as winter air',
        'Colors blooming softly everywhere'
      ])
    },
    {
      id: 't-16',
      title: 'Static Reverie',
      artistId: 'a-clara',
      albumId: 'al-felt',
      duration: 235,
      plays: 14230700,
      genre: 'Focus',
      dateAdded: '2026-11-20',
      explicit: false,
      color: '#6366f1',
      cover: makeCover({ c1: '#1e1b4b', c2: '#0f172a', c3: '#4f46e5', accent: '#818cf8', style: 'orbital', title: 'Reverie', subtitle: 'Ambient', seed: 26 }),
      type: 'track',
      synth: {
        bpm: 62,
        preset: 'piano',
        root: 57,
        chords: [[45, 52, 57, 60], [41, 48, 53, 57], [48, 55, 60, 64], [43, 50, 55, 59]],
        melody: [69, 72, 76, 74, 72, 69, 67, 69, 72, 79, 76, 74, 72, 71, 69, 72],
        bassPattern: [1, 0, 0, 0, 0, 0, 0, 0],
        swing: 0,
        drums: 'none'
      },
      lyrics: buildLyrics(235, [
        '♪ Ambient Piano & Tape Pad ♪',
        '♪ Breathe in for four counts ♪',
        '♪ Hold for four counts ♪',
        '♪ Release into quiet space ♪'
      ])
    },
    // Podcast / Audio episodes (powers the "Podcasts" pill!)
    {
      id: 'p-1',
      title: 'Ep. 42 — How Analog Synths Defined Pop',
      artistId: 'a-neon',
      albumId: 'al-midnight',
      duration: 312,
      plays: 1280400,
      genre: 'Podcasts',
      dateAdded: '2026-12-14',
      explicit: false,
      color: '#9333ea',
      cover: makeCover({ c1: '#581c87', c2: '#1e1b4b', c3: '#9333ea', accent: '#e9d5ff', style: 'blocks', title: 'SYNTH POD', subtitle: 'Episode 42', seed: 31 }),
      type: 'podcast',
      synth: {
        bpm: 72,
        preset: 'lofi',
        root: 56,
        chords: [[44, 51, 56, 60], [46, 53, 58, 61]],
        melody: [68, 0, 72, 0, 70, 0, 68, 0],
        bassPattern: [1, 0, 0, 0, 1, 0, 0, 0],
        swing: 0.08,
        drums: 'soft'
      },
      lyrics: buildLyrics(312, [
        '[Host] Welcome back to Frequency Stories!',
        '[Host] Today we trace the warm sawtooth wave from 1978 studios to modern pop.',
        '[Guest] It really started with imperfect oscillators drifting slightly out of tune.',
        '[Guest] That tiny wobble is what gives vintage synths their human heartbeat.',
        '[Host] Up next, we break down sidechain compression and midnight chord voicings.',
        '[Host] Thanks for listening — drop a like to save this episode to your library!'
      ])
    },
    {
      id: 'p-2',
      title: 'Ep. 19 — Designing Sound for Deep Focus',
      artistId: 'a-rain',
      albumId: 'al-rain',
      duration: 284,
      plays: 942100,
      genre: 'Podcasts',
      dateAdded: '2026-12-09',
      explicit: false,
      color: '#0284c7',
      cover: makeCover({ c1: '#075985', c2: '#0f172a', c3: '#0ea5e9', accent: '#bae6fd', style: 'waves', title: 'DEEP MIND', subtitle: 'Episode 19', seed: 32 }),
      type: 'podcast',
      synth: {
        bpm: 68,
        preset: 'piano',
        root: 60,
        chords: [[48, 55, 60, 64], [45, 52, 57, 60]],
        melody: [72, 0, 76, 0, 74, 0, 71, 0],
        bassPattern: [1, 0, 0, 0, 0, 0, 0, 0],
        swing: 0,
        drums: 'none'
      },
      lyrics: buildLyrics(284, [
        '[Host] Welcome to Deep Mind Audio.',
        '[Host] Why does gentle rain make coding and writing feel effortless?',
        '[Guest] Predictable ambient textures mask sudden distracting spikes in volume.',
        '[Guest] Pairing soft chords between 65 and 85 BPM encourages relaxed concentration.',
        '[Host] Try activating the Sleep Timer or EQ Late Night preset while listening!'
      ])
    }
  ];

  const DEFAULT_PLAYLISTS = [
    {
      id: 'pl-daily-1',
      name: 'Daily Mix 1',
      description: 'Mika Tan, Luna Vega, Neon Drift and more',
      creator: 'NoAppMusic',
      pinned: true,
      color: '#db2777',
      cover: makeCover({ c1: '#be185d', c2: '#312e81', c3: '#db2777', accent: '#fbcfe8', style: 'sunset', title: 'Daily Mix 1', subtitle: 'Made for you', seed: 41 }),
      trackIds: ['t-1', 't-4', 't-2', 't-11', 't-15', 't-9']
    },
    {
      id: 'pl-focus',
      name: 'Deep Focus',
      description: 'Keep calm and focus with ambient piano and lo-fi tape.',
      creator: 'NoAppMusic',
      pinned: true,
      color: '#0284c7',
      cover: makeCover({ c1: '#0c4a6e', c2: '#0f172a', c3: '#0369a1', accent: '#7dd3fc', style: 'rain', title: 'Deep Focus', subtitle: 'Study & Code', seed: 42 }),
      trackIds: ['t-3', 't-10', 't-8', 't-16', 't-14']
    },
    {
      id: 'pl-night',
      name: 'Night Drive',
      description: 'Synthwave, pulsing bass, and neon highway grooves.',
      creator: 'NoAppMusic',
      pinned: false,
      color: '#7c3aed',
      cover: makeCover({ c1: '#2e1065', c2: '#09090b', c3: '#7c3aed', accent: '#c4b5fd', style: 'orbital', title: 'Night Drive', subtitle: 'After Hours', seed: 43 }),
      trackIds: ['t-2', 't-9', 't-5', 't-12', 't-15']
    },
    {
      id: 'pl-energy',
      name: 'Energy Boost',
      description: 'High-BPM tracks to kick your session into overdrive.',
      creator: 'NoAppMusic',
      pinned: false,
      color: '#059669',
      cover: makeCover({ c1: '#064e3b', c2: '#0f172a', c3: '#10b981', accent: '#6ee7b7', style: 'bars', title: 'Energy', subtitle: 'High BPM', seed: 44 }),
      trackIds: ['t-12', 't-1', 't-5', 't-9', 't-15']
    },
    {
      id: 'pl-lounge',
      name: 'Sunday Vinyl Lounge',
      description: 'Warm jazz-hop, acoustic mornings, and golden wax.',
      creator: 'NoAppMusic',
      pinned: false,
      color: '#d97706',
      cover: makeCover({ c1: '#451a03', c2: '#92400e', c3: '#b45309', accent: '#fde68a', style: 'vinyl', title: 'Vinyl Lounge', subtitle: 'Warm Picks', seed: 45 }),
      trackIds: ['t-6', 't-13', 't-7', 't-14', 't-3']
    },
    {
      id: 'pl-pods',
      name: 'Audio Stories & Tech',
      description: 'Curated episodes on sound design, music theory, and focus.',
      creator: 'NoAppMusic',
      pinned: false,
      color: '#6d28d9',
      cover: makeCover({ c1: '#4c1d95', c2: '#1e293b', c3: '#6d28d9', accent: '#ddd6fe', style: 'blocks', title: 'Podcasts', subtitle: 'Original Audio', seed: 46 }),
      trackIds: ['p-1', 'p-2']
    }
  ];

  const CATEGORIES = [
    { id: 'Pop', name: 'Pop', color: '#e11d48', cover: makeCover({ c1: '#9f1239', c2: '#fb7185', c3: '#be123c', accent: '#ffe4e6', style: 'orbital', title: '', subtitle: '', seed: 61 }) },
    { id: 'Electronic', name: 'Electronic', color: '#059669', cover: makeCover({ c1: '#065f46', c2: '#10b981', c3: '#047857', accent: '#a7f3d0', style: 'bars', title: '', subtitle: '', seed: 62 }) },
    { id: 'Lo-Fi', name: 'Lo-Fi', color: '#0284c7', cover: makeCover({ c1: '#075985', c2: '#38bdf8', c3: '#0369a1', accent: '#e0f2fe', style: 'rain', title: '', subtitle: '', seed: 63 }) },
    { id: 'Chill', name: 'Chill', color: '#4f46e5', cover: makeCover({ c1: '#3730a3', c2: '#818cf8', c3: '#4338ca', accent: '#e0e7ff', style: 'waves', title: '', subtitle: '', seed: 64 }) },
    { id: 'Focus', name: 'Focus', color: '#475569', cover: makeCover({ c1: '#1e293b', c2: '#64748b', c3: '#334155', accent: '#cbd5e1', style: 'prism', title: '', subtitle: '', seed: 65 }) },
    { id: 'Jazz', name: 'Jazz', color: '#d97706', cover: makeCover({ c1: '#92400e', c2: '#fbbf24', c3: '#b45309', accent: '#fef3c7', style: 'vinyl', title: '', subtitle: '', seed: 66 }) },
    { id: 'Workout', name: 'Workout', color: '#dc2626', cover: makeCover({ c1: '#991b1b', c2: '#f97316', c3: '#b91c1c', accent: '#fed7aa', style: 'bars', title: '', subtitle: '', seed: 67 }) },
    { id: 'Indie', name: 'Indie', color: '#65a30d', cover: makeCover({ c1: '#365314', c2: '#84cc16', c3: '#4d7c0f', accent: '#ecfccb', style: 'botanical', title: '', subtitle: '', seed: 68 }) },
    { id: 'Gaming', name: 'Gaming', color: '#7c3aed', cover: makeCover({ c1: '#4c1d95', c2: '#a855f7', c3: '#6d28d9', accent: '#f3e8ff', style: 'blocks', title: '', subtitle: '', seed: 69 }) },
    { id: 'Classical', name: 'Classical', color: '#4338ca', cover: makeCover({ c1: '#1e1b4b', c2: '#6366f1', c3: '#312e81', accent: '#c7d2fe', style: 'waves', title: '', subtitle: '', seed: 70 }) },
    { id: 'Podcasts', name: 'Podcasts', color: '#0f766e', cover: makeCover({ c1: '#134e4a', c2: '#14b8a6', c3: '#0d9488', accent: '#ccfbf1', style: 'sunset', title: '', subtitle: '', seed: 71 }) },
    { id: 'Local', name: 'Local Files', color: '#15803d', cover: makeCover({ c1: '#14532d', c2: '#22c55e', c3: '#166534', accent: '#dcfce7', style: 'vinyl', title: '', subtitle: '', seed: 72 }) }
  ];

  const NOTIFICATIONS = [
    { id: 'n1', title: 'Welcome to NoAppMusic', body: 'Open any local music folder or drag & drop audio files — zero uploads, works offline.', time: 'Now', unread: true },
    { id: 'n2', title: 'Offline Mode Ready', body: 'App shell caches automatically so you can open and play your folders without internet.', time: 'Today', unread: true },
    { id: 'n3', title: 'Built-in 5-Band EQ & Visualizer', body: 'Shape your local MP3, FLAC, WAV & M4A files with real-time Web Audio effects.', time: 'Tip', unread: false }
  ];

  const PLAYLIST_COLOR_SWATCHES = [
    { c1: '#be185d', c2: '#312e81', c3: '#db2777', accent: '#fbcfe8', style: 'sunset' },
    { c1: '#065f46', c2: '#0f172a', c3: '#10b981', accent: '#6ee7b7', style: 'bars' },
    { c1: '#0c4a6e', c2: '#1e1b4b', c3: '#0ea5e9', accent: '#bae6fd', style: 'waves' },
    { c1: '#78350f', c2: '#1c1917', c3: '#d97706', accent: '#fde68a', style: 'vinyl' },
    { c1: '#4c1d95', c2: '#1e293b', c3: '#8b5cf6', accent: '#ddd6fe', style: 'orbital' },
    { c1: '#14532d', c2: '#365314', c3: '#84cc16', accent: '#d9f99d', style: 'botanical' },
    { c1: '#881337', c2: '#09090b', c3: '#f43f5e', accent: '#fecdd3', style: 'blocks' },
    { c1: '#164e63', c2: '#0f172a', c3: '#06b6d4', accent: '#a5f3fc', style: 'prism' }
  ];

  global.SPOTIFY_DATA = {
    ARTISTS,
    ALBUMS,
    TRACKS,
    DEFAULT_PLAYLISTS,
    CATEGORIES,
    NOTIFICATIONS,
    LIKED_COVER,
    PLAYLIST_COLOR_SWATCHES,
    makeCover
  };
})(window);
