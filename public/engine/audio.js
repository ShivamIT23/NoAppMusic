/* ==========================================================================
   NoAppMusic — Dual-Mode Web Audio Engine
   1) Local audio file & folder playback (.mp3, .wav, .ogg, .m4a, .flac, .aac)
   2) Built-in offline Web Audio Synthesizer fallback (drums, bass, pad, lead)
   Shared 5-band Graphic Equalizer, Compressor, Volume, & AnalyserNode
   ========================================================================== */

(function (global) {
  'use strict';

  const EQ_BANDS = [
    { freq: 60, label: '60Hz', type: 'lowshelf' },
    { freq: 230, label: '230Hz', type: 'peaking' },
    { freq: 910, label: '910Hz', type: 'peaking' },
    { freq: 3600, label: '3.6kHz', type: 'peaking' },
    { freq: 14000, label: '14kHz', type: 'highshelf' }
  ];

  const EQ_PRESETS = {
    Flat: [0, 0, 0, 0, 0],
    'Bass Boost': [6, 4, 0, -1, 0],
    Vocal: [-2, 1, 4, 3, 1],
    Electronic: [4, 2, -1, 3, 5],
    Acoustic: [2, 2, 1, 2, 3],
    'Late Night': [-3, 1, 2, -2, -4],
    Rock: [5, 2, -1, 2, 4]
  };

  function midiToFreq(m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  }

  // Tiny 1-second silent 8kHz mono PCM WAV used as an unmuted keep-alive element
  // so mobile browsers (Android Chrome / iOS Safari) display the OS notification,
  // lock-screen controls, and keep background playback active for Web Audio synth tracks.
  function createSilentWavDataUri() {
    const sampleRate = 8000;
    const numSamples = sampleRate; // 1 second
    const buffer = new ArrayBuffer(44 + numSamples * 2);
    const view = new DataView(buffer);
    const writeStr = (off, str) => {
      for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
    };
    writeStr(0, 'RIFF');
    view.setUint32(4, 36 + numSamples * 2, true);
    writeStr(8, 'WAVE');
    writeStr(12, 'fmt ');
    view.setUint32(16, 16, true); // PCM chunk size
    view.setUint16(20, 1, true); // PCM format
    view.setUint16(22, 1, true); // mono
    view.setUint32(24, sampleRate, true);
    view.setUint32(28, sampleRate * 2, true); // byte rate
    view.setUint16(32, 2, true); // block align
    view.setUint16(34, 16, true); // bits per sample
    writeStr(36, 'data');
    view.setUint32(40, numSamples * 2, true);
    // Samples are all 0 (silence)
    let binary = '';
    const bytes = new Uint8Array(buffer);
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
    return 'data:audio/wav;base64,' + btoa(binary);
  }

  function configureMobileAudioEl(el) {
    el.preload = 'auto';
    el.playsInline = true;
    try {
      el.setAttribute('playsinline', '');
      el.setAttribute('webkit-playsinline', '');
    } catch (e) {}
    return el;
  }

  class SpotifyAudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.musicBus = null;
      this.reverbSend = null;
      this.delaySend = null;
      this.compressor = null;
      this.limiter = null;
      this.analyser = null;
      this.eqFilters = [];
      this.noiseBuffer = null;

      this.mode = 'synth'; // 'synth' | 'local'
      this.sourceKind = 'synth'; // 'synth' | 'local' | 'online'
      this.track = null;
      this.isPlaying = false;
      this.volume = 0.72;
      this.volumeBoost = 1; // 1.0 = 100%, up to 3.0 = 300%
      this.muted = false;
      this.playbackRate = 1;
      this.normalize = true;
      this.eqGains = [0, 0, 0, 0, 0];

      // Synth clock
      this.synthPosition = 0;
      this.lastTickWall = 0;
      this.stepIndex = 0;
      this.nextStepTime = 0;
      this.schedulerTimer = null;
      this.crackleSource = null;

      // Local / online audio element (routed through Web Audio EQ & Analyser)
      this.audioEl = configureMobileAudioEl(new Audio());
      this.audioEl.crossOrigin = 'anonymous';
      this.localSourceNode = null;

      // CORS-free fallback element for external online streams whose CDN omits CORS headers
      this.fallbackAudioEl = configureMobileAudioEl(new Audio());
      this.usingFallback = false;
      this._currentMediaUrl = '';

      // Silent looping keep-alive element so synth tracks trigger mobile OS notification & lock screen
      this.keepAliveEl = configureMobileAudioEl(new Audio());
      this.keepAliveEl.loop = true;
      this.keepAliveEl.volume = 1;
      this.keepAliveEl.muted = false;
      this._keepAliveSrc = '';
      this._bgTickTimer = null;

      // Visualizer fallback buffers
      this.freqData = new Uint8Array(128);
      this.timeData = new Uint8Array(128);

      // Callbacks
      this.onEnded = null;
      this.onTimeUpdate = null;
      this.onError = null;
      this.onPlayStateChange = null;
      this.rafId = null;

      const bindMediaEvents = (el, isFallback) => {
        el.addEventListener('ended', () => {
          if (this.mode === 'local' && this.usingFallback === isFallback && this.onEnded) {
            this.onEnded();
          }
        });
        el.addEventListener('loadedmetadata', () => {
          if (this.mode === 'local' && this.usingFallback === isFallback && this.onTimeUpdate) {
            this.onTimeUpdate(this.getCurrentTime(), this.getDuration());
          }
        });
        el.addEventListener('durationchange', () => {
          if (this.mode === 'local' && this.usingFallback === isFallback && this.onTimeUpdate) {
            this.onTimeUpdate(this.getCurrentTime(), this.getDuration());
          }
        });
        el.addEventListener('timeupdate', () => {
          if (this.mode === 'local' && this.usingFallback === isFallback && this.onTimeUpdate) {
            this.onTimeUpdate(this.getCurrentTime(), this.getDuration());
          }
        });
        el.addEventListener('seeked', () => {
          if (this.mode === 'local' && this.usingFallback === isFallback && this.onTimeUpdate) {
            this.onTimeUpdate(this.getCurrentTime(), this.getDuration());
          }
        });
        el.addEventListener('play', () => {
          if (this.mode === 'local' && this.usingFallback === isFallback && !this.isPlaying) {
            this.isPlaying = true;
            this.ensureContext();
            this.startProgressLoop();
            if (this.onPlayStateChange) this.onPlayStateChange(true);
          }
        });
        el.addEventListener('pause', () => {
          // Ignore pause triggered by track switching/ended
          if (this.mode === 'local' && this.usingFallback === isFallback && this.isPlaying && !el.ended) {
            this.isPlaying = false;
            this.stopProgressLoop();
            if (this.onPlayStateChange) this.onPlayStateChange(false);
          }
        });
        el.addEventListener('error', () => {
          if (this.mode !== 'local' || this.usingFallback !== isFallback) return;
          if (!isFallback && this.sourceKind === 'online' && this._tryFallbackPlayback()) {
            return;
          }
          if (this.onError) {
            this.onError(this.track, el.error);
          }
        });
      };
      bindMediaEvents(this.audioEl, false);
      bindMediaEvents(this.fallbackAudioEl, true);

      // Sync OS/hardware play/pause on the silent keep-alive element when in synth mode
      this.keepAliveEl.addEventListener('play', () => {
        if (this.mode === 'synth' && !this.isPlaying && this.track) {
          this.play();
          if (this.onPlayStateChange) this.onPlayStateChange(true);
        }
      });
      this.keepAliveEl.addEventListener('pause', () => {
        if (this.mode === 'synth' && this.isPlaying) {
          this.pause();
          if (this.onPlayStateChange) this.onPlayStateChange(false);
        }
      });
    }

    _ensureKeepAliveSrc() {
      if (!this._keepAliveSrc) {
        try {
          this._keepAliveSrc = createSilentWavDataUri();
          this.keepAliveEl.src = this._keepAliveSrc;
        } catch (e) {}
      }
    }

    _startKeepAlive() {
      this._ensureKeepAliveSrc();
      if (!this._keepAliveSrc) return;
      this.keepAliveEl.volume = 1;
      this.keepAliveEl.muted = false;
      this.keepAliveEl.play().catch(() => {});
    }

    _stopKeepAlive() {
      try {
        this.keepAliveEl.pause();
      } catch (e) {}
    }

    resumeIfInterrupted() {
      if (this.isPlaying && this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      if (this.isPlaying && this.mode === 'synth' && this.keepAliveEl.paused) {
        this._startKeepAlive();
      }
    }

    _activeEl() {
      return this.usingFallback ? this.fallbackAudioEl : this.audioEl;
    }

    _tryFallbackPlayback() {
      if (!this._currentMediaUrl) return false;
      const resumeAt = isFinite(this.audioEl.currentTime) ? this.audioEl.currentTime : 0;
      this.usingFallback = true;
      this.audioEl.pause();
      this.fallbackAudioEl.src = this._currentMediaUrl;
      this.fallbackAudioEl.volume = this.muted ? 0 : this.volume;
      this.fallbackAudioEl.playbackRate = this.playbackRate;
      if (resumeAt > 0) {
        try { this.fallbackAudioEl.currentTime = resumeAt; } catch (e) {}
      }
      if (this.isPlaying) {
        this.fallbackAudioEl.play().catch(err => {
          if (this.onError) this.onError(this.track, err);
        });
      }
      return true;
    }

    ensureContext() {
      if (this.ctx) {
        if (this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;

      this.ctx = new AudioCtx();

      // Master signal chain: musicBus -> EQ[0..4] -> compressor -> masterGain (vol * boost) -> safety limiter -> analyser -> destination
      this.musicBus = this.ctx.createGain();
      this.musicBus.gain.value = 0.95;

      this.eqFilters = EQ_BANDS.map((band, i) => {
        const f = this.ctx.createBiquadFilter();
        f.type = band.type;
        f.frequency.value = band.freq;
        f.Q.value = 1.05;
        f.gain.value = this.eqGains[i] || 0;
        return f;
      });

      this.compressor = this.ctx.createDynamicsCompressor();
      this._applyCompressor();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this._effectiveGain();

      // Soft safety limiter prevents harsh digital clipping when boosted > 100%
      this.limiter = this.ctx.createDynamicsCompressor();
      this.limiter.threshold.value = -1;
      this.limiter.knee.value = 6;
      this.limiter.ratio.value = 12;
      this.limiter.attack.value = 0.002;
      this.limiter.release.value = 0.12;

      this.analyser = this.ctx.createAnalyser();
      this.analyser.fftSize = 256;
      this.analyser.smoothingTimeConstant = 0.82;
      this.freqData = new Uint8Array(this.analyser.frequencyBinCount);
      this.timeData = new Uint8Array(this.analyser.frequencyBinCount);

      // Connect EQ chain
      let node = this.musicBus;
      for (const f of this.eqFilters) {
        node.connect(f);
        node = f;
      }
      node.connect(this.compressor);
      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.limiter);
      this.limiter.connect(this.analyser);
      this.analyser.connect(this.ctx.destination);

      // Shared white-noise buffer for snares/hats/vinyl crackle
      const sr = this.ctx.sampleRate;
      this.noiseBuffer = this.ctx.createBuffer(1, sr * 2, sr);
      const out = this.noiseBuffer.getChannelData(0);
      for (let i = 0; i < out.length; i++) {
        out[i] = Math.random() * 2 - 1;
      }

      // Lush generated impulse reverb
      const revLen = Math.floor(sr * 1.9);
      const revBuf = this.ctx.createBuffer(2, revLen, sr);
      for (let ch = 0; ch < 2; ch++) {
        const data = revBuf.getChannelData(ch);
        for (let i = 0; i < revLen; i++) {
          data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / revLen, 2.8);
        }
      }
      const convolver = this.ctx.createConvolver();
      convolver.buffer = revBuf;
      this.reverbSend = this.ctx.createGain();
      this.reverbSend.gain.value = 0.24;
      this.reverbSend.connect(convolver);
      convolver.connect(this.musicBus);

      // Stereo ping-style feedback delay
      const delay = this.ctx.createDelay(1.0);
      delay.delayTime.value = 0.32;
      const fb = this.ctx.createGain();
      fb.gain.value = 0.28;
      const dFilter = this.ctx.createBiquadFilter();
      dFilter.type = 'lowpass';
      dFilter.frequency.value = 2600;
      this.delaySend = this.ctx.createGain();
      this.delaySend.gain.value = 0.2;
      this.delaySend.connect(delay);
      delay.connect(dFilter);
      dFilter.connect(fb);
      fb.connect(delay);
      dFilter.connect(this.musicBus);

      // Route local audio element through the exact same EQ/Analyser/Amplifier graph
      try {
        this.localSourceNode = this.ctx.createMediaElementSource(this.audioEl);
        this.localSourceNode.connect(this.musicBus);
        // Let masterGain solely control volume + boost (avoid multiplying volume twice)
        this.audioEl.volume = 1;
      } catch (e) {
        // Ignore if already attached
      }
    }

    _applyCompressor() {
      if (!this.compressor) return;
      if (this.normalize) {
        this.compressor.threshold.value = -16;
        this.compressor.knee.value = 24;
        this.compressor.ratio.value = 4;
        this.compressor.attack.value = 0.006;
        this.compressor.release.value = 0.18;
      } else {
        this.compressor.threshold.value = 0;
        this.compressor.ratio.value = 1;
      }
    }

    setNormalize(enabled) {
      this.normalize = !!enabled;
      this._applyCompressor();
    }

    _effectiveGain() {
      return this.muted ? 0 : this.volume * this.volumeBoost;
    }

    _syncOutputGain() {
      // When routed through Web Audio, keep audioEl at 1.0 so masterGain applies exact volume * boost
      this.audioEl.volume = this.localSourceNode ? 1 : (this.muted ? 0 : this.volume);
      this.fallbackAudioEl.volume = this.muted ? 0 : Math.min(1, this.volume * this.volumeBoost);
      if (this.masterGain && this.ctx) {
        this.masterGain.gain.setTargetAtTime(this._effectiveGain(), this.ctx.currentTime, 0.02);
      }
    }

    setVolume(val) {
      this.volume = Math.max(0, Math.min(1, Number(val)));
      this._syncOutputGain();
    }

    setVolumeBoost(factor) {
      const n = Number(factor);
      this.volumeBoost = isFinite(n) ? Math.max(1, Math.min(3, n)) : 1;
      this._syncOutputGain();
    }

    setMuted(muted) {
      this.muted = !!muted;
      this._syncOutputGain();
    }

    setPlaybackRate(rate) {
      this.playbackRate = Math.max(0.5, Math.min(2, Number(rate) || 1));
      this.audioEl.playbackRate = this.playbackRate;
      this.fallbackAudioEl.playbackRate = this.playbackRate;
    }

    setEQ(gains) {
      this.eqGains = gains.slice(0, 5).map(g => Math.max(-12, Math.min(12, Number(g) || 0)));
      this.eqFilters.forEach((f, i) => {
        if (this.ctx) {
          f.gain.setTargetAtTime(this.eqGains[i], this.ctx.currentTime, 0.03);
        } else {
          f.gain.value = this.eqGains[i];
        }
      });
    }

    load(track, autoplay = false) {
      this.stopScheduler();
      this.stopCrackle();
      this.track = track;
      this.synthPosition = 0;
      this.stepIndex = 0;
      this.usingFallback = false;
      this.fallbackAudioEl.pause();
      this.fallbackAudioEl.removeAttribute('src');

      const mediaUrl = track && (track.streamUrl || track.localUrl);
      this._currentMediaUrl = mediaUrl || '';
      if (mediaUrl) {
        this.mode = 'local';
        this.sourceKind = track.provider ? 'online' : 'local';
        this._stopKeepAlive();
        this.audioEl.src = mediaUrl;
        this.audioEl.currentTime = 0;
        this.audioEl.playbackRate = this.playbackRate;
        if (autoplay) this.play();
      } else {
        this.mode = 'synth';
        this.sourceKind = 'synth';
        this.audioEl.pause();
        if (autoplay) this.play();
        else this._stopKeepAlive();
      }
    }

    play() {
      if (!this.track) return;
      this.ensureContext();
      this.isPlaying = true;

      if (this.mode === 'local') {
        this._stopKeepAlive();
        const el = this._activeEl();
        el.volume = this.localSourceNode && !this.usingFallback ? 1 : (this.muted ? 0 : Math.min(1, this.volume * this.volumeBoost));
        el.playbackRate = this.playbackRate;
        el.play().catch(err => {
          if (!this.usingFallback && this.sourceKind === 'online' && err && err.name === 'NotSupportedError') {
            if (this._tryFallbackPlayback()) return;
          }
          if (err && err.name === 'NotSupportedError' && this.onError) {
            this.onError(this.track, err);
          }
        });
      } else {
        this.lastTickWall = performance.now();
        this._startKeepAlive();
        if (this.ctx) {
          this.nextStepTime = this.ctx.currentTime + 0.04;
          const bpm = (this.track.synth && this.track.synth.bpm) || 100;
          const stepDur = 60 / bpm / 2; // 8th-note steps
          this.stepIndex = Math.floor(this.synthPosition / stepDur);
          if (this.track.synth && this.track.synth.crackle) {
            this.startCrackle();
          }
          this.startScheduler();
        }
      }
      this.startProgressLoop();
      if (this.onPlayStateChange) this.onPlayStateChange(true);
    }

    pause() {
      this.isPlaying = false;
      this.stopScheduler();
      this.stopCrackle();
      this._stopKeepAlive();
      if (this.mode === 'local') {
        this.audioEl.pause();
        this.fallbackAudioEl.pause();
      }
      this.stopProgressLoop();
      if (this.onPlayStateChange) this.onPlayStateChange(false);
    }

    seek(seconds) {
      if (!this.track) return;
      const dur = this.getDuration();
      const clamped = Math.max(0, Math.min(dur, seconds));
      if (this.mode === 'local') {
        try {
          this._activeEl().currentTime = clamped;
        } catch (e) {}
      } else {
        this.synthPosition = clamped;
        const bpm = (this.track.synth && this.track.synth.bpm) || 100;
        const stepDur = 60 / bpm / 2;
        this.stepIndex = Math.floor(clamped / stepDur);
        this.lastTickWall = performance.now();
      }
    }

    getCurrentTime() {
      if (!this.track) return 0;
      if (this.mode === 'local') {
        const cur = this._activeEl().currentTime;
        return isFinite(cur) ? cur : 0;
      }
      return this.synthPosition;
    }

    getDuration() {
      if (!this.track) return 0;
      if (this.mode === 'local') {
        const dur = this._activeEl().duration;
        if (isFinite(dur) && dur > 0) return dur;
      }
      return this.track.duration || 180;
    }

    _advanceSynthClock() {
      if (!this.isPlaying || this.mode !== 'synth') return false;
      const now = performance.now();
      const dt = (now - this.lastTickWall) / 1000;
      this.lastTickWall = now;
      this.synthPosition += Math.max(0, dt) * this.playbackRate;
      if (this.synthPosition >= this.getDuration()) {
        this.synthPosition = this.getDuration();
        this.pause();
        if (this.onEnded) this.onEnded();
        return true;
      }
      return false;
    }

    startProgressLoop() {
      this.stopProgressLoop();
      const tick = () => {
        if (!this.isPlaying) return;
        if (this._advanceSynthClock()) return;
        if (this.onTimeUpdate) {
          this.onTimeUpdate(this.getCurrentTime(), this.getDuration());
        }
        this.rafId = requestAnimationFrame(tick);
      };
      this.rafId = requestAnimationFrame(tick);
      // Background timer fallback: requestAnimationFrame stops when tab is hidden or phone screen is locked
      this._bgTickTimer = setInterval(() => {
        if (!this.isPlaying || !document.hidden) return;
        if (this._advanceSynthClock()) return;
        if (this.onTimeUpdate) {
          this.onTimeUpdate(this.getCurrentTime(), this.getDuration());
        }
      }, 500);
    }

    stopProgressLoop() {
      if (this.rafId) {
        cancelAnimationFrame(this.rafId);
        this.rafId = null;
      }
      if (this._bgTickTimer) {
        clearInterval(this._bgTickTimer);
        this._bgTickTimer = null;
      }
    }

    startScheduler() {
      this.stopScheduler();
      this.schedulerTimer = setInterval(() => this._scheduleAhead(), 30);
    }

    stopScheduler() {
      if (this.schedulerTimer) {
        clearInterval(this.schedulerTimer);
        this.schedulerTimer = null;
      }
    }

    startCrackle() {
      if (!this.ctx || !this.noiseBuffer || this.crackleSource) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;

      const hp = this.ctx.createBiquadFilter();
      hp.type = 'bandpass';
      hp.frequency.value = 3200;
      hp.Q.value = 0.8;

      const g = this.ctx.createGain();
      g.gain.value = 0.012;

      src.connect(hp);
      hp.connect(g);
      g.connect(this.musicBus);
      src.start();
      this.crackleSource = src;
    }

    stopCrackle() {
      if (this.crackleSource) {
        try {
          this.crackleSource.stop();
        } catch (e) {}
        this.crackleSource = null;
      }
    }

    _scheduleAhead() {
      if (!this.ctx || !this.isPlaying || this.mode !== 'synth' || !this.track) return;
      const s = this.track.synth || {};
      const bpm = (s.bpm || 100) * this.playbackRate;
      const stepDur = 60 / bpm / 2; // 8th notes
      const lookahead = 0.14;

      if (this.nextStepTime < this.ctx.currentTime - 0.1) {
        this.nextStepTime = this.ctx.currentTime + 0.02;
      }

      while (this.nextStepTime < this.ctx.currentTime + lookahead) {
        const swingOffset = (this.stepIndex % 2 === 1) ? stepDur * (s.swing || 0) : 0;
        this._triggerStep(this.stepIndex, this.nextStepTime + swingOffset, stepDur, s);
        this.nextStepTime += stepDur;
        this.stepIndex++;
      }
    }

    _triggerStep(step, time, stepDur, s) {
      const barStep = step % 8;
      const chords = s.chords || [[48, 55, 60, 64]];
      const chordIdx = Math.floor(step / 8) % chords.length;
      const chord = chords[chordIdx];
      const melody = s.melody || [72];
      const bassPat = s.bassPattern || [1, 0, 1, 0, 1, 0, 1, 0];
      const preset = s.preset || 'lofi';
      const drumMode = s.drums || 'soft';

      // Fade in first bar slightly & calm intro/outro progression
      const progress = this.synthPosition / Math.max(1, this.getDuration());
      const section = (progress < 0.08 || progress > 0.9) ? 'intro'
        : (Math.floor(step / 32) % 3 === 1 ? 'chorus' : 'verse');

      // 1. Drums
      if (drumMode !== 'none' && section !== 'intro') {
        if (drumMode === 'house') {
          if (barStep % 2 === 0) this._kick(time, 0.72, 115);
          if (barStep === 2 || barStep === 6) this._clap(time, 0.24);
          if (barStep % 2 === 1) this._hat(time, 0.11, true);
          else this._hat(time, 0.04, false);
        } else if (drumMode === 'synthwave' || drumMode === 'pop') {
          if (barStep === 0 || barStep === 4) this._kick(time, 0.68, 125);
          if (drumMode === 'pop' && barStep === 5) this._kick(time, 0.38, 110);
          if (barStep === 2 || barStep === 6) this._snare(time, 0.26);
          this._hat(time, barStep % 2 === 0 ? 0.05 : 0.08, false);
        } else if (drumMode === 'lofi' || drumMode === 'funk') {
          if (barStep === 0 || (drumMode === 'funk' && barStep === 3) || barStep === 5) {
            this._kick(time, 0.56, 95);
          }
          if (barStep === 2 || barStep === 6) this._snare(time, 0.16);
          this._hat(time, barStep % 2 === 0 ? 0.045 : 0.032, false);
        } else if (drumMode === 'soft') {
          if (barStep === 0) this._kick(time, 0.35, 82);
          if (barStep === 4) this._hat(time, 0.04, false);
        }
      }

      // 2. Warm Chord Pad on beat 1 of each bar (and soft re-attack on beat 3 for chorus)
      if (barStep === 0 || (section === 'chorus' && barStep === 4 && preset !== 'piano')) {
        const dur = (section === 'chorus' && preset !== 'piano') ? stepDur * 4.2 : stepDur * 7.8;
        this._chord(chord, time, dur, preset);
      }

      // 3. Bassline
      if (bassPat[barStep] && section !== 'intro') {
        const bassNote = chord[0] - (preset === 'house' || preset === 'synthwave' ? 12 : 0);
        this._bass(bassNote, time, stepDur * 0.88, preset);
      }

      // 4. Melody / Arpeggio
      const mNote = melody[step % melody.length];
      if (mNote && mNote > 0) {
        const octaveBump = (section === 'chorus' && (preset === 'futurepop' || preset === 'synthwave')) ? 0 : 0;
        if (section !== 'intro' || barStep % 2 === 0) {
          this._lead(mNote + octaveBump, time, stepDur * (preset === 'piano' ? 2.4 : 1.15), preset, section === 'chorus' ? 1.15 : 0.85);
        }
      }
    }

    _kick(time, level, startFreq = 120) {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(startFreq, time);
      osc.frequency.exponentialRampToValueAtTime(38, time + 0.14);

      gain.gain.setValueAtTime(level, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.24);

      osc.connect(gain);
      gain.connect(this.musicBus);
      osc.start(time);
      osc.stop(time + 0.25);
    }

    _snare(time, level) {
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;

      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.value = 1850;
      filter.Q.value = 0.8;

      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(level, time);
      gain.gain.exponentialRampToValueAtTime(0.001, time + 0.14);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicBus);
      if (this.reverbSend) gain.connect(this.reverbSend);
      src.start(time);
      src.stop(time + 0.15);

      // Tiny body tone
      const body = this.ctx.createOscillator();
      const bg = this.ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(195, time);
      body.frequency.exponentialRampToValueAtTime(110, time + 0.08);
      bg.gain.setValueAtTime(level * 0.45, time);
      bg.gain.exponentialRampToValueAtTime(0.001, time + 0.09);
      body.connect(bg);
      bg.connect(this.musicBus);
      body.start(time);
      body.stop(time + 0.1);
    }

    _clap(time, level) {
      if (!this.noiseBuffer) return;
      for (let i = 0; i < 2; i++) {
        const t = time + i * 0.012;
        const src = this.ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        const hp = this.ctx.createBiquadFilter();
        hp.type = 'bandpass';
        hp.frequency.value = 1400;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(level * (i === 0 ? 0.8 : 0.65), t);
        g.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
        src.connect(hp);
        hp.connect(g);
        g.connect(this.musicBus);
        if (this.reverbSend) g.connect(this.reverbSend);
        src.start(t);
        src.stop(t + 0.14);
      }
    }

    _hat(time, level, open) {
      if (!this.noiseBuffer) return;
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const hp = this.ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = open ? 6500 : 8200;
      const g = this.ctx.createGain();
      const dur = open ? 0.16 : 0.045;
      g.gain.setValueAtTime(level, time);
      g.gain.exponentialRampToValueAtTime(0.001, time + dur);
      src.connect(hp);
      hp.connect(g);
      g.connect(this.musicBus);
      src.start(time);
      src.stop(time + dur + 0.01);
    }

    _bass(midi, time, dur, preset) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      const freq = midiToFreq(Math.max(28, Math.min(55, midi)));
      osc.type = (preset === 'synthwave' || preset === 'house') ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(preset === 'synthwave' ? 620 : 380, time);
      filter.frequency.exponentialRampToValueAtTime(160, time + dur);
      filter.Q.value = preset === 'house' ? 3.5 : 1.5;

      const peak = preset === 'piano' ? 0.14 : 0.24;
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicBus);
      osc.start(time);
      osc.stop(time + dur + 0.02);
    }

    _chord(notes, time, dur, preset) {
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = preset === 'lofi' ? 900 : preset === 'piano' ? 1400 : preset === 'synthwave' ? 1650 : 1900;

      const bus = this.ctx.createGain();
      const vol = preset === 'piano' ? 0.08 : 0.065;
      bus.gain.setValueAtTime(0.001, time);
      bus.gain.linearRampToValueAtTime(vol, time + (preset === 'piano' ? 0.02 : 0.09));
      bus.gain.exponentialRampToValueAtTime(0.001, time + dur);

      filter.connect(bus);
      bus.connect(this.musicBus);
      if (this.reverbSend) bus.connect(this.reverbSend);

      notes.forEach((n, idx) => {
        const osc = this.ctx.createOscillator();
        osc.type = preset === 'synthwave' ? 'sawtooth' : (preset === 'funk' ? 'triangle' : (idx % 2 === 0 ? 'triangle' : 'sine'));
        osc.frequency.setValueAtTime(midiToFreq(n), time);
        osc.detune.setValueAtTime((idx - 1.5) * (preset === 'lofi' ? 7 : 5), time);
        osc.connect(filter);
        osc.start(time);
        osc.stop(time + dur + 0.04);
      });
    }

    _lead(midi, time, dur, preset, energy = 1) {
      const osc = this.ctx.createOscillator();
      const filter = this.ctx.createBiquadFilter();
      const gain = this.ctx.createGain();

      osc.type = (preset === 'futurepop' || preset === 'synthwave') ? 'square'
        : preset === 'house' ? 'sawtooth'
        : preset === 'acoustic' ? 'triangle'
        : 'sine';
      osc.frequency.setValueAtTime(midiToFreq(midi), time);

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(preset === 'lofi' ? 1500 : preset === 'piano' ? 2200 : 3200, time);
      filter.frequency.exponentialRampToValueAtTime(800, time + dur);

      const peak = (preset === 'piano' ? 0.14 : preset === 'futurepop' ? 0.075 : preset === 'synthwave' ? 0.065 : 0.105) * energy;
      gain.gain.setValueAtTime(0.001, time);
      gain.gain.linearRampToValueAtTime(peak, time + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, time + dur);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicBus);
      if (this.delaySend && preset !== 'piano') gain.connect(this.delaySend);
      if (this.reverbSend) gain.connect(this.reverbSend);

      osc.start(time);
      osc.stop(time + dur + 0.03);
    }

    getFrequencyData() {
      if (this.analyser && this.isPlaying) {
        this.analyser.getByteFrequencyData(this.freqData);
        return this.freqData;
      }
      // Smooth idle wave decay
      for (let i = 0; i < this.freqData.length; i++) {
        this.freqData[i] = Math.max(0, Math.floor(this.freqData[i] * 0.9));
      }
      return this.freqData;
    }

    getTimeDomainData() {
      if (this.analyser && this.isPlaying) {
        this.analyser.getByteTimeDomainData(this.timeData);
        return this.timeData;
      }
      this.timeData.fill(128);
      return this.timeData;
    }
  }

  global.SPOTIFY_AUDIO = {
    EQ_BANDS,
    EQ_PRESETS,
    SpotifyAudioEngine
  };
})(window);
