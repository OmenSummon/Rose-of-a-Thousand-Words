/**
 * Lightweight HTML5 Audio controller for /background-music.mp3
 * with procedural Web Audio crystalline chimes for flower ignition & finale,
 * adoption of synchronously unlocked <audio> across async chunk loading,
 * native play/pause/volumechange state sync, visibilitychange pause/resume,
 * and smooth fade-out on exit.
 */
export class AudioController {
  constructor(src = '/background-music.mp3', { existingAudio = null, playPromise = null } = {}) {
    this.primarySrc = src;
    this.fallbackSrc = '/public/background-music.mp3';
    this.audio = existingAudio || null;
    this.ownsAudio = !existingAudio;
    this.audioCtx = null;
    this.targetVolume = 0.58;
    this.isMuted = Boolean(existingAudio?.muted);
    this.isAvailable = true;
    this.pausedByVisibility = false;
    this.exiting = false;
    this.disposed = false;
    this.fadeRaf = null;
    this.onStateChange = () => {};

    this._onVisibilityChange = this._handleVisibilityChange.bind(this);
    this._onAudioPlay = () => this._emitState();
    this._onAudioPause = () => this._emitState();
    this._onAudioVolumeChange = () => this._emitState();
    this._onAudioError = () => {
      if (this.disposed) return;
      if (!this._triedFallback && this.audio) {
        this._triedFallback = true;
        this.audio.src = this.fallbackSrc;
        this.audio.load();
        return;
      }
      this.isAvailable = false;
      this._emitState();
    };
    this._triedFallback = false;

    document.addEventListener('visibilitychange', this._onVisibilityChange);

    const audio = this._ensureAudio();
    audio.__owner = this;

    if (playPromise && typeof playPromise.then === 'function') {
      if (!this.isMuted && !audio.muted) {
        this._animateVolume(this.targetVolume, 2000);
      }
      playPromise
        .then(() => {
          this._emitState();
        })
        .catch(() => {
          if (this.fadeRaf !== null) {
            cancelAnimationFrame(this.fadeRaf);
            this.fadeRaf = null;
          }
          audio.volume = 0;
          this._emitState();
        });
    } else if (!audio.paused && !audio.muted) {
      this._animateVolume(this.targetVolume, 2000);
    }
  }

  _ensureAudioContext() {
    if (this.isMuted || this.disposed) return null;
    if (!this.audioCtx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      this.audioCtx = new Ctx();
    }
    if (this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }
    return this.audioCtx;
  }

  /**
   * Plays an ascending celestial harp/celesta chime on each ignited winter bud (0..6).
   */
  playBloomChime(stepIndex = 0) {
    if (this.isMuted || this.disposed) return;
    try {
      const ctx = this._ensureAudioContext();
      if (!ctx) return;
      const scale = [523.25, 587.33, 659.25, 783.99, 987.77, 1046.5, 1318.51];
      const freq = scale[Math.max(0, Math.min(scale.length - 1, stepIndex))];
      const now = ctx.currentTime;

      for (const mult of [1, 2]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = mult === 1 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq * mult, now);

        const peak = mult === 1 ? 0.11 : 0.035;
        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.exponentialRampToValueAtTime(peak, now + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + (mult === 1 ? 1.45 : 0.85));

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 1.5);
      }
    } catch {
      // Never block interaction if audio fails
    }
  }

  /**
   * Plays a warm cascading major-9th celesta chord for the 7th bloom Grand Finale.
   */
  playFinaleChord() {
    if (this.isMuted || this.disposed) return;
    try {
      const ctx = this._ensureAudioContext();
      if (!ctx) return;
      const notes = [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98];
      const baseTime = ctx.currentTime;

      notes.forEach((freq, idx) => {
        const t = baseTime + idx * 0.085;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(0.09, t + 0.035);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 2.3);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 2.4);
      });
    } catch {
      // Ignore safely
    }
  }

  /**
   * Soft warm chime for Frost Reveal, Memory Ornaments, Envelopes & Sky Lantern release.
   */
  playSoftSparkle(baseFreq = 783.99, shimmerFreq = 1174.66) {
    if (this.isMuted || this.disposed) return;
    try {
      const ctx = this._ensureAudioContext();
      if (!ctx) return;
      const now = ctx.currentTime;
      [baseFreq, shimmerFreq].forEach((freq, i) => {
        const t = now + i * 0.06;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, t);
        gain.gain.setValueAtTime(0.0001, t);
        gain.gain.exponentialRampToValueAtTime(i === 0 ? 0.075 : 0.045, t + 0.025);
        gain.gain.exponentialRampToValueAtTime(0.0001, t + 1.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + 1.25);
      });
    } catch {
      // Ignore safely
    }
  }

  _emitState() {
    if (!this.disposed) {
      this.onStateChange(this.getState());
    }
  }

  _ensureAudio() {
    if (this.audio) {
      if (!this._listenersBound) {
        this._listenersBound = true;
        this.audio.loop = true;
        this.audio.preload = 'auto';
        this.audio.addEventListener('error', this._onAudioError);
        this.audio.addEventListener('play', this._onAudioPlay);
        this.audio.addEventListener('pause', this._onAudioPause);
        this.audio.addEventListener('volumechange', this._onAudioVolumeChange);
      }
      return this.audio;
    }

    const audio = new Audio();
    audio.loop = true;
    audio.preload = 'auto';
    audio.volume = 0;
    this.audio = audio;
    this._listenersBound = true;

    audio.addEventListener('error', this._onAudioError);
    audio.addEventListener('play', this._onAudioPlay);
    audio.addEventListener('pause', this._onAudioPause);
    audio.addEventListener('volumechange', this._onAudioVolumeChange);

    audio.src = this.primarySrc;
    audio.load();
    return audio;
  }

  _handleVisibilityChange() {
    if (this.disposed || this.exiting) return;
    if (this.audio && this.audio.__owner !== this) return;
    if (document.hidden) {
      if (this.audio && !this.audio.paused) {
        this.pausedByVisibility = true;
        if (this.fadeRaf !== null) {
          cancelAnimationFrame(this.fadeRaf);
          this.fadeRaf = null;
        }
        this.audio.pause();
      }
      if (this.audioCtx && this.audioCtx.state === 'running') {
        this.audioCtx.suspend().catch(() => {});
      }
      this._emitState();
    } else {
      if (this.audioCtx && !this.isMuted && this.audioCtx.state === 'suspended') {
        this.audioCtx.resume().catch(() => {});
      }
      if (this.pausedByVisibility && this.audio && !this.isMuted && this.isAvailable) {
        this.pausedByVisibility = false;
        this.audio.volume = 0;
        const p = this.audio.play();
        if (p && typeof p.then === 'function') {
          p.then(() => {
            if (!this.disposed && !this.exiting && !this.isMuted) {
              this._animateVolume(this.targetVolume, 600);
            }
            this._emitState();
          }).catch(() => this._emitState());
        }
      }
    }
  }

  _animateVolume(toVolume, durationMs = 2000, onDone = null) {
    if (this.fadeRaf !== null) {
      cancelAnimationFrame(this.fadeRaf);
      this.fadeRaf = null;
    }
    if (!this.audio) {
      if (onDone) onDone();
      return;
    }

    const fromVolume = this.audio.volume;
    const start = performance.now();

    const step = (now) => {
      if (!this.audio || this.disposed || this.audio.__owner !== this) return;
      const t = Math.min(1, (now - start) / Math.max(1, durationMs));
      const eased = t * (2 - t);
      this.audio.volume = Math.max(0, Math.min(1, fromVolume + (toVolume - fromVolume) * eased));

      if (t < 1) {
        this.fadeRaf = requestAnimationFrame(step);
      } else {
        this.fadeRaf = null;
        if (onDone) onDone();
      }
    };

    this.fadeRaf = requestAnimationFrame(step);
  }

  /**
   * Ensures playback is running without restarting from 0:00 if already playing.
   * If blocked or paused, starts playback synchronously inside click/tap gesture and fades in.
   */
  playWithFadeIn(durationMs = 2000) {
    if (this.disposed || this.exiting) return;
    this._ensureAudioContext();

    if (!this.isAvailable) {
      this._emitState();
      return;
    }

    const audio = this._ensureAudio();
    audio.__owner = this;

    // Already playing seamlessly from the New Year button click: preserve position & finish fade
    if (!audio.paused) {
      if (!this.isMuted && !audio.muted && audio.volume < this.targetVolume * 0.96) {
        this._animateVolume(this.targetVolume, Math.min(1200, durationMs));
      }
      this._emitState();
      return;
    }

    audio.muted = this.isMuted;
    audio.volume = 0;

    try {
      const playPromise = audio.play();
      if (!this.isMuted) {
        this._animateVolume(this.targetVolume, durationMs);
      }
      if (playPromise && typeof playPromise.then === 'function') {
        playPromise
          .then(() => {
            this._emitState();
          })
          .catch(() => {
            if (this.fadeRaf !== null) {
              cancelAnimationFrame(this.fadeRaf);
              this.fadeRaf = null;
            }
            audio.volume = 0;
            this._emitState();
          });
      }
    } catch {
      this._emitState();
    }
  }

  toggleMute() {
    if (this.disposed || this.exiting) return this.getState();
    const audio = this._ensureAudio();
    audio.__owner = this;

    if (!this.isAvailable) {
      this.isMuted = !this.isMuted;
      this._emitState();
      return this.getState();
    }

    const currentlyPlaying = !audio.paused && !audio.muted;

    if (!currentlyPlaying) {
      // Single click when paused OR muted starts/unmutes cleanly and flips to Music On
      this.isMuted = false;
      audio.muted = false;
      if (audio.paused) {
        audio.volume = 0;
        const p = audio.play();
        this._animateVolume(this.targetVolume, 450);
        if (p && typeof p.then === 'function') {
          p.then(() => this._emitState()).catch(() => this._emitState());
        }
      } else {
        this._animateVolume(this.targetVolume, 320);
      }
    } else {
      this.isMuted = true;
      audio.muted = true;
      this._animateVolume(0, 280);
    }

    if (this.isMuted && this.audioCtx && this.audioCtx.state === 'running') {
      this.audioCtx.suspend().catch(() => {});
    } else if (!this.isMuted && this.audioCtx && this.audioCtx.state === 'suspended') {
      this.audioCtx.resume().catch(() => {});
    }

    this._emitState();
    return this.getState();
  }

  fadeOutAndPause(durationMs = 450) {
    this.exiting = true;
    this.pausedByVisibility = false;
    if (!this.audio || this.audio.__owner !== this || this.audio.paused) return;
    this._animateVolume(0, durationMs, () => {
      if (this.audio && this.audio.__owner === this) {
        this.audio.pause();
        this.audio.currentTime = 0;
      }
      this._emitState();
    });
  }

  getState() {
    const isPlaying = Boolean(this.audio && !this.audio.paused && !this.audio.muted);
    const isMuted = Boolean(this.isMuted || (this.audio && this.audio.muted));
    return {
      isAvailable: this.isAvailable,
      isMuted,
      isPlaying,
    };
  }

  dispose() {
    this.disposed = true;
    document.removeEventListener('visibilitychange', this._onVisibilityChange);
    if (this.fadeRaf !== null) {
      cancelAnimationFrame(this.fadeRaf);
      this.fadeRaf = null;
    }
    if (this.audio) {
      this.audio.removeEventListener('error', this._onAudioError);
      this.audio.removeEventListener('play', this._onAudioPlay);
      this.audio.removeEventListener('pause', this._onAudioPause);
      this.audio.removeEventListener('volumechange', this._onAudioVolumeChange);
      if (this.audio.__owner === this) {
        this.audio.pause();
        if (this.ownsAudio) {
          this.audio.removeAttribute('src');
          this.audio.load();
        }
      }
      this.audio = null;
    }
    if (this.audioCtx) {
      this.audioCtx.close().catch(() => {});
      this.audioCtx = null;
    }
  }
}
