---
name: noappmusic-audio-effects
description: >-
  Guidelines for preserving NoAppMusic's 5-band equalizer, loudness
  normalization, volume amplification (up to 300% with safety limiter), and
  4-mode audio visualizer across Web Audio and optional native Android audio
  engines. Activate when modifying EQ bands/presets, compressor, volume boost,
  AnalyserNode visualization, or evaluating native Android audio effects.
---

# NoAppMusic Audio Effects

Preserves feature parity for NoAppMusic's DSP chain (`public/engine/audio.js`) whenever playback runs in WebView or migrates to native Android (`Media3 ExoPlayer`).

> Complements installed skills: `android-media3-exoplayer` and `android-performance-audit`.

## Activation Conditions
- Editing `EQ_BANDS`, `EQ_PRESETS`, `setEQ`, `setNormalize`, `setVolumeBoost`, or `analyser` in `public/engine/audio.js`.
- Evaluating or implementing native Android replacements for EQ, loudness boost, compression, or visualizer spectrum data.
- Debugging silent visualizers, distorted/clipping boost, or effects failing on online Audius streams.

## Core Architectural Rules
- **Verify Web Audio vs. native parity before switching playback engines.** Do not migrate playback to `ExoPlayer` without planning replacements for every active DSP feature below.
- Preserve exact equalizer band frequencies and gain bounds (`[-12 dB, +12 dB]`).
- Keep the safety limiter active whenever `volumeBoost > 1.0` (up to `3.0` / 300%) to prevent harsh digital clipping and speaker damage.
- Keep the 4-mode canvas visualizer responsive even when an external stream lacks CORS headers or audio is paused.

## Project-Specific Feature Matrix (Web Audio → Native Replacement)

| Feature in `audio.js` | Web Audio Implementation | Native Android Replacement (if moving to ExoPlayer) |
| :--- | :--- | :--- |
| **5-band Graphic EQ** (`60, 230, 910, 3600, 14000 Hz`) | `BiquadFilterNode` (`lowshelf`, `peaking`, `highshelf`) | `android.media.audiofx.Equalizer` (band-mapped) or Media3 `AudioProcessor` biquad filter bank |
| **Volume Boost (100%–300%)** | `masterGain` (`volume * volumeBoost`) | `android.media.audiofx.LoudnessEnhancer` (mB gain) |
| **Safety Limiter** | `DynamicsCompressorNode` (`-1 dB`, ratio `12`) | `DynamicsProcessing` (API 28+) limiter stage or custom PCM soft-clip in `AudioProcessor` |
| **Loudness Normalization** | `DynamicsCompressorNode` (`-16 dB`, ratio `4`) | `DynamicsProcessing` MBC/limiter (API 28+) or ReplayGain/normalization gain |
| **Audio Visualizer (4 modes)** | `AnalyserNode` (`fftSize = 256`, `smoothing = 0.82`) | Media3 `AudioProcessor` FFT stream (preferred, avoids `RECORD_AUDIO`!) or `Visualizer` API |

> **Important**: Android's legacy `android.media.audiofx.Visualizer` requires `RECORD_AUDIO` runtime permission on many devices. Prefer keeping playback on WebView `AudioContext` **or** tapping decoded PCM inside a custom Media3 `AudioProcessor` if using ExoPlayer.

## Project-Specific Implementation Guidelines

### 1. Exact EQ Band Specification
```javascript
const EQ_BANDS = [
  { freq: 60,    label: '60Hz',   type: 'lowshelf' },
  { freq: 230,   label: '230Hz',  type: 'peaking' },
  { freq: 910,   label: '910Hz',  type: 'peaking' },
  { freq: 3600,  label: '3.6kHz', type: 'peaking' },
  { freq: 14000, label: '14kHz',  type: 'highshelf' }
];
```
Presets: `Flat`, `Bass Boost`, `Vocal`, `Electronic`, `Acoustic`, `Late Night`, `Rock`.

### 2. Smooth Parameter Transitions
Use `setTargetAtTime(value, ctx.currentTime, 0.02..0.03)` (never abrupt jumps) when updating `masterGain` or EQ filter gains to avoid audible zipper clicks.

### 3. Untainted CORS for `MediaStore` Streams
For Web Audio EQ and `AnalyserNode` to process `MediaStore` audio inside the APK, `MainActivity.serveAudioStream` **must** serve from the same origin (`https://noappmusic.online/__native_media__/audio/<id>`) and include `Access-Control-Allow-Origin: https://noappmusic.online`. Without this, `MediaElementAudioSourceNode` outputs silence.

## Security Requirements
- Do not request `RECORD_AUDIO` unless the user explicitly enables a feature that requires microphone/system capture.
- Clamp EQ gains strictly to `[-12, 12]`, volume to `[0, 1]`, and boost to `[1, 3]`.
- Always apply limiter compression after boost so distorted spikes cannot harm hardware or user hearing.

## Error Handling & Fallback Strategies
- On Audius streams without CORS headers (`fallbackAudioEl`), Web Audio EQ/analyser cannot attach; gracefully cap volume to `Math.min(1, volume * boost)` and keep UI visualizer animating with a gentle fallback pattern.
- If a device rejects `Equalizer` / `LoudnessEnhancer` instantiation (common on some OEM ROMs), catch `UnsupportedOperationException` / `RuntimeException` and leave playback unaffected.
- Always release native `AudioEffect` instances when the audio session ID changes or service is destroyed.

## Android API Compatibility (`minSdk 24` – `targetSdk 35`)
- `Equalizer` & `LoudnessEnhancer`: available since API 9 / API 19 (safe on `minSdk 24`).
- `DynamicsProcessing`: requires **API 28+** (`Build.VERSION_CODES.P`) — must be version-guarded.
- Web Audio API (`AudioContext`, `BiquadFilterNode`, `AnalyserNode`, `DynamicsCompressorNode`): universally supported in modern Android System WebView.

## Performance & Memory Optimization
- Reuse `freqData` and `timeData` `Uint8Array` buffers across animation frames (zero GC churn).
- Pause visualizer canvas rendering when `document.hidden` is true or the visualizer panel is closed.
- If implementing a native FFT bridge for visualizers, send downsampled 32–64 uint8 bins at ~20–30 FPS max (never raw PCM arrays over the JS bridge).

## Testing & Verification Checklist
- [ ] Adjusting each of the 5 EQ sliders produces audible change on local `MediaStore` tracks inside the APK.
- [ ] Volume boost above 100% increases loudness without harsh clipping on peaks.
- [ ] Switching EQ presets is click-free and persists across reloads.
- [ ] All 4 visualizer modes animate live with local tracks and offline synth mixes.
- [ ] `LoudnessEnhancer` / `DynamicsProcessing` failures (if added) never interrupt audio playback.

## Official Android Documentation References
- [AudioEffect](https://developer.android.com/reference/android/media/audiofx/AudioEffect)
- [Equalizer](https://developer.android.com/reference/android/media/audiofx/Equalizer)
- [LoudnessEnhancer](https://developer.android.com/reference/android/media/audiofx/LoudnessEnhancer)
- [DynamicsProcessing (API 28+)](https://developer.android.com/reference/android/media/audiofx/DynamicsProcessing)
- [Media3 AudioProcessor](https://developer.android.com/reference/androidx/media3/common/audio/AudioProcessor)
