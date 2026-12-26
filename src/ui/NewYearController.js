import '../styles/newYear.css';
import { NewYearExperience } from '../scene/NewYearExperience.js';
import { AudioController } from '../utils/audioController.js';
import { TREE_MEMORIES, PROMISES_2027 } from '../data/newYearContent.js';

function getOrCreateWishSessionId() {
  try {
    const existing = window.sessionStorage.getItem('srijita_ny_session');
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const created = `ny_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem('srijita_ny_session', created);
    return created;
  } catch {
    return `ny_${Date.now().toString(36)}`;
  }
}

export class NewYearController {
  constructor({ sharedContext, preloadedAudio = null, autoPlayPromise = null, onExit } = {}) {
    this.sharedContext = sharedContext || null;
    this.onExit = onExit || (() => {});

    this.rootEl = document.getElementById('newyear-root');
    this.canvasHost = document.getElementById('canvas-container');
    this.audio = new AudioController('/background-music.mp3', {
      existingAudio: preloadedAudio,
      playPromise: autoPlayPromise,
    });
    this.experience = null;
    this.disposed = false;
    this.finaleNoteTimer = null;

    this.sessionId = getOrCreateWishSessionId();
    this.reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Exploration tracker state
    this.stats = {
      flowersDone: 0,
      flowersTotal: 7,
      memoriesDone: 0,
      memoriesTotal: TREE_MEMORIES.length,
      cabinVisited: false,
      lanternsCount: 0,
    };
    this.openedPromises = new Set();
    this.activePromiseIdx = null;
    this.activeMemoryIdx = 0;

    // Scene 2 frost-wipe state
    this.frostCleared = false;
    this.frostDrawing = false;
    this.frostLastPos = null;
    this.frostLastCheck = 0;

    this._renderOverlay();
    this._bindEvents();

    try {
      this.experience = new NewYearExperience(this.canvasHost, {
        sharedContext: this.sharedContext,
        onPortraitReady: () => this._showScene1Continue(),
        onFlowerProgress: (done, total, bloomIdx) => this._updateBudProgress(done, total, bloomIdx),
        onFinaleComplete: () => this._showFinaleBanner(),
        onOrnamentSelect: (idx, openedCount, total) => this._openMemoryModal(idx, openedCount, total),
        onCabinSelect: () => this._openCabinModal(),
        onWishLanternSelect: () => this._openWishModal(),
        onLanternReleased: (count) => this._handleLanternReleased(count),
      });
    } catch (err) {
      console.error('[NewYearController] Failed to initialize 3D scene:', err);
      this.dispose();
      throw err;
    }
  }

  _renderOverlay() {
    const envelopesHtml = PROMISES_2027.map(
      (item, idx) => `
        <button
          class="ny-envelope"
          type="button"
          data-month-idx="${idx}"
          aria-label="Open ${item.month} 2027 promise envelope"
        >
          <span class="ny-env-flap" aria-hidden="true"></span>
          <span class="ny-env-seal" aria-hidden="true">✦</span>
          <span class="ny-env-month">${item.shortLabel}</span>
          <span class="ny-env-status">Sealed</span>
        </button>
      `
    ).join('');

    this.rootEl.innerHTML = `
      <div class="ny-chapter" role="region" aria-label="Christmas and New Year Chapter">
        <!-- Blur scrim for Scene 2 centered apology over dimmed portrait -->
        <div id="ny-blur-scrim" class="ny-blur-scrim" aria-hidden="true"></div>

        <div class="ny-top-bar">
          <button id="ny-back-top-btn" class="ny-pill-btn" type="button" aria-label="Return to 3D Rose">
            ← Back to Rose
          </button>

          <div class="ny-top-right">
            <button id="ny-toggle-note-btn" class="ny-pill-btn" type="button" hidden>
              ✨ Show Note
            </button>
            <button id="ny-audio-btn" class="ny-pill-btn" type="button" aria-label="Toggle music">
              🔇 Play Music
            </button>
          </div>
        </div>

        <!-- Entry Screen -->
        <div id="ny-entry-screen" class="ny-entry is-visible">
          <p class="ny-eyebrow">A Winter Note for Srijita</p>
          <h2 class="ny-entry-title">Before this year turns…</h2>
          <button id="ny-begin-btn" class="ny-primary-btn" type="button">Begin</button>
        </div>

        <!-- Scene 1: Subtle bottom Continue after admiring the portrait alone -->
        <div id="ny-scene1-footer" class="ny-scene1-footer" aria-hidden="true" hidden>
          <button id="ny-scene1-continue" class="ny-continue-pill" type="button">
            Continue →
          </button>
        </div>

        <!-- Scene 2: Centered Christmas Apology Modal with Interactive Frost-Wipe Canvas -->
        <div id="ny-modal-apology" class="ny-center-modal" aria-hidden="true" hidden>
          <div class="ny-card ny-card-apology" role="dialog" aria-modal="false" aria-labelledby="ny-apology-text">
            <p class="ny-card-kicker">Christmas Reflection</p>

            <div id="ny-frost-stage" class="ny-frost-stage">
              <p id="ny-apology-text" class="ny-card-text">
                I'm sorry for not showing up when you really needed me, not communicating or expressing enough to you, and making your Christmas not so special.
              </p>
              <canvas
                id="ny-frost-canvas"
                class="ny-frost-canvas"
                aria-label="Drag across the frosted glass to reveal the Christmas message"
              ></canvas>
              <div id="ny-frost-prompt" class="ny-frost-prompt" aria-hidden="true">
                Wipe the frost away ❄️
              </div>
            </div>

            <div class="ny-card-actions">
              <button id="ny-frost-reveal-btn" class="ny-ghost-btn" type="button">
                Reveal
              </button>
              <button id="ny-scene2-continue" class="ny-primary-btn" type="button" disabled aria-disabled="true">
                Continue
              </button>
            </div>
          </div>
        </div>

        <!-- Scene 3: Interactive Mini-Game Prompt & Glowing Golden Progress Bar -->
        <div id="ny-bud-hint" class="ny-bud-hud" aria-live="polite" hidden>
          <div class="ny-bud-top-row">
            <span class="ny-bud-label">Touch the frozen buds to ignite the New Year 🪄</span>
            <span id="ny-bud-count" class="ny-bud-count">0 / 7 Blooms</span>
          </div>
          <div class="ny-bud-track" aria-hidden="true">
            <div id="ny-bud-fill" class="ny-bud-fill" style="width: 0%;"></div>
          </div>
        </div>

        <!-- Scene 3: Exploration Tracker Pill & Sky Lantern Action -->
        <div id="ny-explore-dock" class="ny-explore-dock" hidden>
          <div id="ny-explore-pill" class="ny-explore-pill" aria-live="polite">
            <span id="ny-stat-flowers" class="ny-stat-item">Flowers 0/7</span>
            <span class="ny-stat-sep" aria-hidden="true">•</span>
            <span id="ny-stat-memories" class="ny-stat-item">Memories 0/${TREE_MEMORIES.length}</span>
            <span class="ny-stat-sep" aria-hidden="true">•</span>
            <span id="ny-stat-cabin" class="ny-stat-item">Cabin</span>
            <span class="ny-stat-sep" aria-hidden="true">•</span>
            <span id="ny-stat-lantern" class="ny-stat-item">Lantern</span>
          </div>
          <button id="ny-open-wish-btn" class="ny-wish-pill-btn" type="button">
            🏮 Release a Wish
          </button>
        </div>

        <!-- Scene 3 Grand Finale: Confetti Ribbons + Ornate Calligraphy Banner -->
        <div id="ny-confetti-layer" class="ny-confetti-layer" aria-hidden="true" hidden>
          <span class="ny-confetti-piece" style="--x: 12%; --d: 4.8s; --dl: 0.1s;">✦</span>
          <span class="ny-confetti-piece" style="--x: 24%; --d: 5.4s; --dl: 0.9s;">✧</span>
          <span class="ny-confetti-piece" style="--x: 37%; --d: 4.6s; --dl: 0.4s;">✦</span>
          <span class="ny-confetti-piece" style="--x: 49%; --d: 5.8s; --dl: 1.3s;">✶</span>
          <span class="ny-confetti-piece" style="--x: 62%; --d: 5.1s; --dl: 0.3s;">✦</span>
          <span class="ny-confetti-piece" style="--x: 76%; --d: 5.6s; --dl: 1.1s;">✧</span>
          <span class="ny-confetti-piece" style="--x: 88%; --d: 4.9s; --dl: 0.7s;">✦</span>
        </div>

        <div id="ny-finale-banner" class="ny-finale-banner" aria-hidden="true" hidden>
          <div class="ny-banner-dividers" aria-hidden="true">
            <span class="ny-banner-line"></span>
            <span class="ny-banner-star">✦</span>
            <span class="ny-banner-line"></span>
          </div>
          <h2 class="ny-banner-title">Happy New Year</h2>
          <p class="ny-banner-sub">May every moment ahead shine as bright as you</p>
          <p id="ny-sky-hint" class="ny-sky-hint" hidden>Tap the night sky to launch fireworks ✨</p>
        </div>

        <!-- Scene 3: Final Promise Card revealed after Finale Banner -->
        <div id="ny-modal-finale" class="ny-bottom-modal" aria-hidden="true" hidden>
          <div class="ny-card ny-card-finale" role="dialog" aria-modal="false" aria-labelledby="ny-finale-text">
            <p class="ny-card-kicker ny-kicker-cyan">New Year Promise</p>
            <p id="ny-finale-text" class="ny-card-text">
              But I really do want to make your New Year come to life.
            </p>
            <div class="ny-card-actions">
              <button id="ny-back-rose-btn" class="ny-primary-btn ny-btn-cyan" type="button">Back to Rose</button>
              <button id="ny-hide-note-btn" class="ny-ghost-btn" type="button">Hide Note</button>
            </div>
          </div>
        </div>

        <!-- Activity A: Tree Ornament Memory Card Modal -->
        <div id="ny-memory-modal" class="ny-center-modal ny-activity-modal" aria-hidden="true" hidden>
          <div class="ny-card ny-card-memory" role="dialog" aria-modal="true" aria-labelledby="ny-memory-title">
            <p id="ny-memory-kicker" class="ny-card-kicker">Memory Ornament</p>
            <h3 id="ny-memory-title" class="ny-modal-heading"></h3>
            <p id="ny-memory-note" class="ny-card-text ny-card-note-body"></p>
            <div class="ny-card-actions">
              <button id="ny-memory-close-btn" class="ny-primary-btn" type="button">Return to Clearing</button>
            </div>
          </div>
        </div>

        <!-- Activity B: Fireside Cabin "12 Promises for 2027" Overlay -->
        <div id="ny-cabin-modal" class="ny-center-modal ny-activity-modal" aria-hidden="true" hidden>
          <div class="ny-card ny-card-fireside" role="dialog" aria-modal="true" aria-labelledby="ny-cabin-title">
            <p class="ny-card-kicker">Inside the Warm Cabin 🔥</p>
            <h3 id="ny-cabin-title" class="ny-modal-heading">12 Promises for 2027</h3>
            <p class="ny-fireside-sub">Break the wax seal on any month to read your promise.</p>

            <div id="ny-envelopes-grid" class="ny-envelopes-grid">
              ${envelopesHtml}
            </div>

            <div id="ny-promise-reader" class="ny-promise-reader" hidden>
              <p id="ny-promise-month" class="ny-promise-month"></p>
              <h4 id="ny-promise-heading" class="ny-promise-heading"></h4>
              <p id="ny-promise-body" class="ny-promise-body"></p>
            </div>

            <div class="ny-card-actions">
              <button id="ny-cabin-close-btn" class="ny-primary-btn" type="button">Step Back Outside</button>
            </div>
          </div>
        </div>

        <!-- Activity C: Floating "Release a Sky Lantern" Wish Modal -->
        <div id="ny-wish-modal" class="ny-center-modal ny-activity-modal" aria-hidden="true" hidden>
          <div class="ny-card ny-card-wish" role="dialog" aria-modal="true" aria-labelledby="ny-wish-title">
            <p class="ny-card-kicker">Sky Lantern for 2027 🏮</p>
            <h3 id="ny-wish-title" class="ny-modal-heading">Write a wish for 2027…</h3>
            <form id="ny-wish-form" class="ny-wish-form">
              <textarea
                id="ny-wish-input"
                class="ny-wish-input"
                rows="3"
                maxlength="240"
                placeholder="Write anything your heart hopes for this year…"
                aria-label="Write a wish for 2027"
                required
              ></textarea>
              <div class="ny-card-actions">
                <button id="ny-wish-cancel-btn" class="ny-ghost-btn" type="button">Cancel</button>
                <button id="ny-wish-submit-btn" class="ny-primary-btn" type="submit">Release to the Sky 🏮</button>
              </div>
            </form>
          </div>
        </div>
      </div>
    `;

    this.rootEl.hidden = false;
    this.scrimEl = document.getElementById('ny-blur-scrim');
    this.entryEl = document.getElementById('ny-entry-screen');
    this.beginBtn = document.getElementById('ny-begin-btn');
    this.scene1Footer = document.getElementById('ny-scene1-footer');
    this.scene1ContinueBtn = document.getElementById('ny-scene1-continue');

    this.modalApology = document.getElementById('ny-modal-apology');
    this.frostStage = document.getElementById('ny-frost-stage');
    this.frostCanvas = document.getElementById('ny-frost-canvas');
    this.frostPrompt = document.getElementById('ny-frost-prompt');
    this.frostRevealBtn = document.getElementById('ny-frost-reveal-btn');
    this.scene2ContinueBtn = document.getElementById('ny-scene2-continue');

    this.budHintEl = document.getElementById('ny-bud-hint');
    this.budCountEl = document.getElementById('ny-bud-count');
    this.budFillEl = document.getElementById('ny-bud-fill');

    this.exploreDockEl = document.getElementById('ny-explore-dock');
    this.statFlowersEl = document.getElementById('ny-stat-flowers');
    this.statMemoriesEl = document.getElementById('ny-stat-memories');
    this.statCabinEl = document.getElementById('ny-stat-cabin');
    this.statLanternEl = document.getElementById('ny-stat-lantern');
    this.openWishBtn = document.getElementById('ny-open-wish-btn');

    this.confettiLayerEl = document.getElementById('ny-confetti-layer');
    this.finaleBannerEl = document.getElementById('ny-finale-banner');
    this.skyHintEl = document.getElementById('ny-sky-hint');
    this.modalFinale = document.getElementById('ny-modal-finale');
    this.backRoseBtn = document.getElementById('ny-back-rose-btn');
    this.hideNoteBtn = document.getElementById('ny-hide-note-btn');
    this.toggleNoteBtn = document.getElementById('ny-toggle-note-btn');
    this.backTopBtn = document.getElementById('ny-back-top-btn');
    this.audioBtn = document.getElementById('ny-audio-btn');

    this.memoryModal = document.getElementById('ny-memory-modal');
    this.memoryKickerEl = document.getElementById('ny-memory-kicker');
    this.memoryTitleEl = document.getElementById('ny-memory-title');
    this.memoryNoteEl = document.getElementById('ny-memory-note');
    this.memoryCloseBtn = document.getElementById('ny-memory-close-btn');

    this.cabinModal = document.getElementById('ny-cabin-modal');
    this.envelopesGrid = document.getElementById('ny-envelopes-grid');
    this.promiseReader = document.getElementById('ny-promise-reader');
    this.promiseMonthEl = document.getElementById('ny-promise-month');
    this.promiseHeadingEl = document.getElementById('ny-promise-heading');
    this.promiseBodyEl = document.getElementById('ny-promise-body');
    this.cabinCloseBtn = document.getElementById('ny-cabin-close-btn');

    this.wishModal = document.getElementById('ny-wish-modal');
    this.wishForm = document.getElementById('ny-wish-form');
    this.wishInput = document.getElementById('ny-wish-input');
    this.wishCancelBtn = document.getElementById('ny-wish-cancel-btn');
  }

  _bindEvents() {
    this._onBegin = () => {
      // Unlock HTML5 Audio + Web Audio synchronously inside click/tap gesture for mobile/iOS Safari
      this.audio.playWithFadeIn(2000);
      this.audioBtn.hidden = false;

      this.entryEl.classList.remove('is-visible');
      setTimeout(() => {
        if (!this.disposed) this.entryEl.hidden = true;
      }, 380);

      this.experience?.startScene1Portrait();
    };

    this._onScene1Continue = () => {
      this.scene1Footer.classList.remove('is-visible');
      this.scene1Footer.setAttribute('aria-hidden', 'true');
      setTimeout(() => {
        if (!this.disposed) this.scene1Footer.hidden = true;
      }, 280);

      this.experience?.enterScene2Apology();
      this.scrimEl.classList.add('is-visible');

      this.modalApology.hidden = false;
      this.modalApology.setAttribute('aria-hidden', 'false');
      requestAnimationFrame(() => {
        this.modalApology.classList.add('is-visible');
        this._initFrostCanvas();
      });
    };

    this._onFrostReveal = () => {
      this._completeFrostReveal();
    };

    this._onFrostPointerDown = (e) => {
      if (this.frostCleared || !this.frostCanvas) return;
      e.preventDefault();
      this.frostCanvas.setPointerCapture?.(e.pointerId);
      this.frostDrawing = true;
      const pos = this._getFrostLocalCoords(e);
      this.frostLastPos = pos;
      this._wipeFrostStroke(pos, pos, e.pointerType === 'touch');
    };

    this._onFrostPointerMove = (e) => {
      if (!this.frostDrawing || this.frostCleared) return;
      const pos = this._getFrostLocalCoords(e);
      this._wipeFrostStroke(this.frostLastPos || pos, pos, e.pointerType === 'touch');
      this.frostLastPos = pos;
    };

    this._onFrostPointerUp = (e) => {
      if (!this.frostDrawing) return;
      this.frostDrawing = false;
      this.frostLastPos = null;
      this.frostCanvas?.releasePointerCapture?.(e.pointerId);
      this._checkFrostProgress(true);
    };

    this._onScene2Continue = () => {
      if (!this.frostCleared) return;
      this.scrimEl.classList.remove('is-visible');
      this.modalApology.classList.remove('is-visible');
      this.modalApology.setAttribute('aria-hidden', 'true');
      setTimeout(() => {
        if (!this.disposed) this.modalApology.hidden = true;
      }, 340);

      this.experience?.enterScene3Wonderland();

      if (this.budHintEl) {
        this.budHintEl.hidden = false;
        requestAnimationFrame(() => {
          this.budHintEl?.classList.add('is-visible');
        });
      }
      if (this.exploreDockEl) {
        this.exploreDockEl.hidden = false;
        requestAnimationFrame(() => {
          this.exploreDockEl?.classList.add('is-visible');
        });
      }
      this._renderExploreStats();
    };

    this._onHideNote = () => {
      this.modalFinale.classList.remove('is-visible');
      this.modalFinale.setAttribute('aria-hidden', 'true');
      setTimeout(() => {
        if (!this.disposed) this.modalFinale.hidden = true;
      }, 300);
      this.toggleNoteBtn.textContent = '✨ Show Note';
      this.toggleNoteBtn.hidden = false;
    };

    this._onToggleNote = () => {
      this.toggleNoteBtn.hidden = true;
      this.modalFinale.hidden = false;
      this.modalFinale.setAttribute('aria-hidden', 'false');
      requestAnimationFrame(() => {
        this.modalFinale.classList.add('is-visible');
      });
    };

    this._onMemoryClose = () => {
      this._closeModal(this.memoryModal);
      this.experience?.returnFromFocus();
    };

    this._onCabinClose = () => {
      this._closeModal(this.cabinModal);
      this.experience?.returnFromFocus();
    };

    this._onEnvelopeClick = (e) => {
      const btn = e.target.closest('.ny-envelope');
      if (!btn) return;
      const idx = Number(btn.dataset.monthIdx);
      if (!Number.isInteger(idx) || idx < 0 || idx >= PROMISES_2027.length) return;
      this._openPromiseEnvelope(idx, btn);
    };

    this._onOpenWish = () => this._openWishModal();
    this._onWishCancel = () => this._closeModal(this.wishModal);

    this._onWishSubmit = (e) => {
      e.preventDefault();
      const raw = (this.wishInput?.value || '').trim();
      if (!raw) return;
      this._closeModal(this.wishModal);
      this.wishInput.value = '';
      this.experience?.releaseWishLantern();
      this.audio.playSoftSparkle(659.25, 987.77);
      this._sendWishSilently(raw);
    };

    this._onAudioToggle = () => this.audio.toggleMute();
    this._onExitClick = () => this.exit();

    this._syncAudioButton = ({ isMuted, isPlaying }) => {
      if (!this.audioBtn) return;
      if (isPlaying) {
        this.audioBtn.textContent = '🔊 Music On';
        this.audioBtn.setAttribute('aria-pressed', 'false');
      } else if (isMuted) {
        this.audioBtn.textContent = '🔇 Muted';
        this.audioBtn.setAttribute('aria-pressed', 'true');
      } else {
        this.audioBtn.textContent = '🔇 Play Music';
        this.audioBtn.setAttribute('aria-pressed', 'false');
      }
    };

    this.audio.onStateChange = (state) => this._syncAudioButton(state);
    this._syncAudioButton(this.audio.getState());

    this.beginBtn.addEventListener('click', this._onBegin);
    this.scene1ContinueBtn.addEventListener('click', this._onScene1Continue);
    this.frostRevealBtn.addEventListener('click', this._onFrostReveal);
    this.frostCanvas.addEventListener('pointerdown', this._onFrostPointerDown);
    this.frostCanvas.addEventListener('pointermove', this._onFrostPointerMove);
    this.frostCanvas.addEventListener('pointerup', this._onFrostPointerUp);
    this.frostCanvas.addEventListener('pointercancel', this._onFrostPointerUp);
    this.scene2ContinueBtn.addEventListener('click', this._onScene2Continue);

    this.hideNoteBtn.addEventListener('click', this._onHideNote);
    this.toggleNoteBtn.addEventListener('click', this._onToggleNote);
    this.memoryCloseBtn.addEventListener('click', this._onMemoryClose);
    this.cabinCloseBtn.addEventListener('click', this._onCabinClose);
    this.envelopesGrid.addEventListener('click', this._onEnvelopeClick);
    this.openWishBtn.addEventListener('click', this._onOpenWish);
    this.wishCancelBtn.addEventListener('click', this._onWishCancel);
    this.wishForm.addEventListener('submit', this._onWishSubmit);
    this.audioBtn.addEventListener('click', this._onAudioToggle);
    this.backRoseBtn.addEventListener('click', this._onExitClick);
    this.backTopBtn.addEventListener('click', this._onExitClick);

    requestAnimationFrame(() => {
      this.beginBtn.focus({ preventScroll: true });
    });
  }

  // --- Scene 2: Frost-Wipe Helpers ---
  _initFrostCanvas() {
    if (!this.frostCanvas || !this.frostStage) return;
    if (this.reducedMotion) {
      this._completeFrostReveal();
      return;
    }

    const rect = this.frostStage.getBoundingClientRect();
    const w = Math.max(240, Math.round(rect.width));
    const h = Math.max(120, Math.round(rect.height));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    this.frostCanvas.width = Math.round(w * dpr);
    this.frostCanvas.height = Math.round(h * dpr);

    const ctx = this.frostCanvas.getContext('2d', { willReadFrequently: true });
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.globalCompositeOperation = 'source-over';

    // Icy translucent frosted glass base
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, 'rgba(198, 224, 250, 0.94)');
    grad.addColorStop(0.5, 'rgba(176, 208, 244, 0.92)');
    grad.addColorStop(1, 'rgba(208, 232, 255, 0.94)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    // Soft crystalline frost grain & delicate edge snowflakes
    for (let i = 0; i < 160; i++) {
      const fx = Math.random() * w;
      const fy = Math.random() * h;
      const fr = 1 + Math.random() * 14;
      const g = ctx.createRadialGradient(fx, fy, 0, fx, fy, fr);
      g.addColorStop(0, 'rgba(255, 255, 255, 0.42)');
      g.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(fx, fy, fr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  _getFrostLocalCoords(e) {
    const rect = this.frostCanvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  }

  _wipeFrostStroke(from, to, isTouch) {
    const ctx = this.frostCanvas.getContext('2d', { willReadFrequently: true });
    const radius = isTouch ? 36 : 28;
    const dist = Math.hypot(to.x - from.x, to.y - from.y);
    const steps = Math.max(1, Math.ceil(dist / (radius * 0.35)));

    ctx.save();
    ctx.globalCompositeOperation = 'destination-out';
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const x = from.x + (to.x - from.x) * t;
      const y = from.y + (to.y - from.y) * t;
      const g = ctx.createRadialGradient(x, y, radius * 0.25, x, y, radius);
      g.addColorStop(0, 'rgba(0, 0, 0, 1)');
      g.addColorStop(0.65, 'rgba(0, 0, 0, 0.85)');
      g.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    this._checkFrostProgress(false);
  }

  _checkFrostProgress(force = false) {
    if (this.frostCleared || !this.frostCanvas) return;
    const now = performance.now();
    if (!force && now - this.frostLastCheck < 110) return;
    this.frostLastCheck = now;

    const ctx = this.frostCanvas.getContext('2d', { willReadFrequently: true });
    const cw = this.frostCanvas.width;
    const ch = this.frostCanvas.height;
    if (!cw || !ch) return;

    const cols = 16;
    const rows = 10;
    const data = ctx.getImageData(0, 0, cw, ch).data;
    let cleared = 0;
    const total = cols * rows;

    for (let r = 0; r < rows; r++) {
      const py = Math.floor(((r + 0.5) / rows) * ch);
      for (let c = 0; c < cols; c++) {
        const px = Math.floor(((c + 0.5) / cols) * cw);
        const alpha = data[(py * cw + px) * 4 + 3];
        if (alpha < 128) cleared++;
      }
    }

    if (cleared / total >= 0.55) {
      this._completeFrostReveal();
    }
  }

  _completeFrostReveal() {
    if (this.frostCleared) return;
    this.frostCleared = true;
    this.frostDrawing = false;

    this.frostCanvas?.classList.add('is-cleared');
    this.frostPrompt?.classList.add('is-hidden');
    if (this.frostRevealBtn) this.frostRevealBtn.hidden = true;
    if (this.scene2ContinueBtn) {
      this.scene2ContinueBtn.disabled = false;
      this.scene2ContinueBtn.removeAttribute('aria-disabled');
      this.scene2ContinueBtn.focus({ preventScroll: true });
    }
    this.audio.playSoftSparkle(880, 1318.51);
  }

  // --- Scene 3 Activity Handlers ---
  _renderExploreStats() {
    if (this.statFlowersEl) {
      this.statFlowersEl.textContent = `Flowers ${this.stats.flowersDone}/${this.stats.flowersTotal}`;
      this.statFlowersEl.classList.toggle('is-complete', this.stats.flowersDone >= this.stats.flowersTotal);
    }
    if (this.statMemoriesEl) {
      this.statMemoriesEl.textContent = `Memories ${this.stats.memoriesDone}/${this.stats.memoriesTotal}`;
      this.statMemoriesEl.classList.toggle('is-complete', this.stats.memoriesDone >= this.stats.memoriesTotal);
    }
    if (this.statCabinEl) {
      this.statCabinEl.textContent = this.stats.cabinVisited ? 'Cabin ✓' : 'Cabin';
      this.statCabinEl.classList.toggle('is-complete', this.stats.cabinVisited);
    }
    if (this.statLanternEl) {
      this.statLanternEl.textContent =
        this.stats.lanternsCount > 0 ? `Lantern (${this.stats.lanternsCount})` : 'Lantern';
      this.statLanternEl.classList.toggle('is-complete', this.stats.lanternsCount > 0);
    }
  }

  _openModal(modalEl, focusTarget = null) {
    if (!modalEl || this.disposed) return;
    modalEl.hidden = false;
    modalEl.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => {
      modalEl.classList.add('is-visible');
      focusTarget?.focus?.({ preventScroll: true });
    });
  }

  _closeModal(modalEl) {
    if (!modalEl) return;
    modalEl.classList.remove('is-visible');
    modalEl.setAttribute('aria-hidden', 'true');
    setTimeout(() => {
      if (!this.disposed) modalEl.hidden = true;
    }, 300);
  }

  _openMemoryModal(idx, openedCount, total) {
    if (this.disposed) return;
    const item = TREE_MEMORIES[idx % TREE_MEMORIES.length];
    this.activeMemoryIdx = idx;
    this.stats.memoriesDone = openedCount;
    this.stats.memoriesTotal = total || TREE_MEMORIES.length;
    this._renderExploreStats();

    this.audio.playSoftSparkle(783.99, 1174.66);

    if (this.memoryKickerEl) {
      this.memoryKickerEl.textContent = `Memory ${idx + 1} of ${TREE_MEMORIES.length} • ${item.dateLabel}`;
    }
    if (this.memoryTitleEl) this.memoryTitleEl.textContent = item.title;
    if (this.memoryNoteEl) this.memoryNoteEl.textContent = item.note;

    this._closeModal(this.cabinModal);
    this._closeModal(this.wishModal);
    this._openModal(this.memoryModal, this.memoryCloseBtn);
  }

  _openCabinModal() {
    if (this.disposed) return;
    this.stats.cabinVisited = true;
    this._renderExploreStats();
    this.audio.playSoftSparkle(587.33, 880);

    this._closeModal(this.memoryModal);
    this._closeModal(this.wishModal);
    this._openModal(this.cabinModal, this.cabinCloseBtn);
  }

  _openPromiseEnvelope(idx, btnEl) {
    const item = PROMISES_2027[idx];
    if (!item) return;

    this.openedPromises.add(idx);
    this.activePromiseIdx = idx;

    this.envelopesGrid.querySelectorAll('.ny-envelope').forEach((el) => {
      el.classList.remove('is-selected');
    });
    btnEl.classList.add('is-breaking');
    setTimeout(() => {
      if (this.disposed) return;
      btnEl.classList.remove('is-breaking');
      btnEl.classList.add('is-opened', 'is-selected');
      const statusEl = btnEl.querySelector('.ny-env-status');
      if (statusEl) statusEl.textContent = 'Opened';
    }, this.reducedMotion ? 20 : 220);

    this.audio.playSoftSparkle(659.25 + idx * 35, 1046.5);

    if (this.promiseReader) {
      this.promiseReader.hidden = false;
      this.promiseMonthEl.textContent = `${item.month} 2027`;
      this.promiseHeadingEl.textContent = item.title;
      this.promiseBodyEl.textContent = item.promise;
    }
  }

  _openWishModal() {
    if (this.disposed) return;
    this._closeModal(this.memoryModal);
    this._closeModal(this.cabinModal);
    this._openModal(this.wishModal, this.wishInput);
  }

  _handleLanternReleased(count) {
    if (this.disposed) return;
    this.stats.lanternsCount = count;
    this._renderExploreStats();
  }

  async _sendWishSilently(wishText) {
    try {
      await fetch('/api/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'wish',
          wishText,
          sessionId: this.sessionId,
        }),
      });
    } catch {
      // Never surface network errors to Srijita
    }
  }

  _showScene1Continue() {
    if (this.disposed) return;
    this.scene1Footer.hidden = false;
    this.scene1Footer.setAttribute('aria-hidden', 'false');
    requestAnimationFrame(() => {
      this.scene1Footer.classList.add('is-visible');
    });
  }

  _updateBudProgress(done, total, bloomIdx = -1) {
    if (this.disposed) return;
    this.stats.flowersDone = done;
    this.stats.flowersTotal = total;
    this._renderExploreStats();

    if (this.budCountEl) {
      this.budCountEl.textContent = `${done} / ${total} Blooms`;
    }
    if (this.budFillEl) {
      const pct = Math.min(100, Math.round((done / Math.max(1, total)) * 100));
      this.budFillEl.style.width = `${pct}%`;
    }
    if (bloomIdx >= 0) {
      this.audio.playBloomChime(bloomIdx);
    }
  }

  _showFinaleBanner() {
    if (this.disposed) return;
    this.audio.playFinaleChord();

    if (this.budHintEl) {
      this.budHintEl.classList.remove('is-visible');
      setTimeout(() => {
        if (!this.disposed && this.budHintEl) {
          this.budHintEl.hidden = true;
        }
      }, 420);
    }

    if (this.exploreDockEl) {
      this.exploreDockEl.classList.add('is-highlighted');
    }

    if (this.confettiLayerEl) {
      this.confettiLayerEl.hidden = false;
      requestAnimationFrame(() => {
        this.confettiLayerEl?.classList.add('is-visible');
      });
    }

    if (this.finaleBannerEl) {
      this.finaleBannerEl.hidden = false;
      this.finaleBannerEl.setAttribute('aria-hidden', 'false');
      if (this.skyHintEl) this.skyHintEl.hidden = false;
      requestAnimationFrame(() => {
        this.finaleBannerEl?.classList.add('is-visible');
      });
    }

    const reduce = this.reducedMotion;
    if (this.finaleNoteTimer) clearTimeout(this.finaleNoteTimer);
    this.finaleNoteTimer = setTimeout(() => {
      this.finaleNoteTimer = null;
      if (this.disposed || !this.modalFinale) return;
      this.modalFinale.hidden = false;
      this.modalFinale.setAttribute('aria-hidden', 'false');
      requestAnimationFrame(() => {
        this.modalFinale?.classList.add('is-visible');
      });
    }, reduce ? 150 : 2300);
  }

  exit() {
    if (this.disposed) return;
    this.audio.fadeOutAndPause(450);
    this.dispose();
    this.onExit();
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    if (this.finaleNoteTimer) {
      clearTimeout(this.finaleNoteTimer);
      this.finaleNoteTimer = null;
    }

    this.beginBtn?.removeEventListener('click', this._onBegin);
    this.scene1ContinueBtn?.removeEventListener('click', this._onScene1Continue);
    this.frostRevealBtn?.removeEventListener('click', this._onFrostReveal);
    this.frostCanvas?.removeEventListener('pointerdown', this._onFrostPointerDown);
    this.frostCanvas?.removeEventListener('pointermove', this._onFrostPointerMove);
    this.frostCanvas?.removeEventListener('pointerup', this._onFrostPointerUp);
    this.frostCanvas?.removeEventListener('pointercancel', this._onFrostPointerUp);
    this.scene2ContinueBtn?.removeEventListener('click', this._onScene2Continue);

    this.hideNoteBtn?.removeEventListener('click', this._onHideNote);
    this.toggleNoteBtn?.removeEventListener('click', this._onToggleNote);
    this.memoryCloseBtn?.removeEventListener('click', this._onMemoryClose);
    this.cabinCloseBtn?.removeEventListener('click', this._onCabinClose);
    this.envelopesGrid?.removeEventListener('click', this._onEnvelopeClick);
    this.openWishBtn?.removeEventListener('click', this._onOpenWish);
    this.wishCancelBtn?.removeEventListener('click', this._onWishCancel);
    this.wishForm?.removeEventListener('submit', this._onWishSubmit);
    this.audioBtn?.removeEventListener('click', this._onAudioToggle);
    this.backRoseBtn?.removeEventListener('click', this._onExitClick);
    this.backTopBtn?.removeEventListener('click', this._onExitClick);

    this.experience?.dispose();
    this.experience = null;

    setTimeout(() => {
      this.audio.dispose();
    }, 500);

    this.rootEl.hidden = true;
    this.rootEl.replaceChildren();
  }
}
