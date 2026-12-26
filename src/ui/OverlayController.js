import { LANGUAGES, SRIJITA_HEART_INDEX, SRIJITA_HEART_PHRASE } from '../data/languages.js';

export class OverlayController {
  constructor({ onReplay, onCycleHighlight, onExitFocus, onOpenNewYear } = {}) {
    this.onReplay = onReplay || (() => {});
    this.onCycleHighlight = onCycleHighlight || (() => {});
    this.onExitFocus = onExitFocus || (() => {});
    this.onOpenNewYear = onOpenNewYear || (() => {});

    this.introRevealEl = document.getElementById('intro-reveal');
    this.replayBtn = document.getElementById('replay-btn');
    this.newYearBtn = document.getElementById('newyear-btn');
    this.phrasePill = document.getElementById('phrase-pill');
    this.phraseSwapInner = document.getElementById('phrase-swap-inner');
    this.phraseLangEl = document.getElementById('phrase-lang-name');
    this.phraseNativeEl = document.getElementById('phrase-native');
    this.phraseDedicationEl = document.getElementById('phrase-dedication');

    this.focusOverlayEl = document.getElementById('focus-overlay');
    this.focusLangNameEl = document.getElementById('focus-lang-name');
    this.focusNativeNameEl = document.getElementById('focus-native-name');
    this.focusPhraseEl = document.getElementById('focus-phrase');
    this.focusTranslationEl = document.getElementById('focus-translation');
    this.focusBackBtn = document.getElementById('focus-back-btn');
    this.statusToastEl = document.getElementById('status-toast');

    this.activeIndices = LANGUAGES.map((_, i) => i);
    this.tickerCursor = 0;
    this.tickerElapsed = 0;
    this.manualPauseRemaining = 0;
    this.isFocusMode = false;
    this.currentLangIndex = 0;
    this.swapTimer = null;
    this.toastTimer = null;

    this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = Boolean(this.reducedMotionQuery.matches);

    this._bindEvents();
    this.showLanguage(0, false, true); // Start prominently on Bengali
  }

  _bindEvents() {
    this._onReplayClick = () => this.onReplay();
    this._onNewYearClick = () => this.onOpenNewYear();
    this._onPhraseClick = () => this.advanceTicker(true);
    this._onBackClick = () => this.onExitFocus();
    this._onMotionChange = (e) => {
      this.reducedMotion = Boolean(e.matches);
    };

    this.replayBtn.addEventListener('click', this._onReplayClick);
    this.newYearBtn?.addEventListener('click', this._onNewYearClick);
    this.phrasePill.addEventListener('click', this._onPhraseClick);
    this.focusBackBtn.addEventListener('click', this._onBackClick);
    if (this.reducedMotionQuery.addEventListener) {
      this.reducedMotionQuery.addEventListener('change', this._onMotionChange);
    }
  }

  handleStageChange(stage) {
    const showIntro = stage === 1 && !this.reducedMotion;
    this.introRevealEl.classList.toggle('is-visible', showIntro);
  }

  setActiveIndices(indices) {
    if (!indices || indices.length === 0) return;
    this.activeIndices = indices;

    if (indices.includes(this.currentLangIndex)) {
      this.tickerCursor = indices.indexOf(this.currentLangIndex);
      return;
    }

    this.tickerCursor = indices.includes(0) ? indices.indexOf(0) : 0;
    const langIdx = this.activeIndices[this.tickerCursor];
    this.showLanguage(langIdx);
    this.onCycleHighlight(langIdx);
  }

  _getLanguageInfo(index) {
    if (index === SRIJITA_HEART_INDEX) {
      return {
        label: 'HEART OF THE ROSE',
        name: 'Heart of the Rose',
        nativeName: 'For Srijita',
        phrase: SRIJITA_HEART_PHRASE,
        translation: '"I love you, Srijita"',
        dedication: 'For Srijita',
      };
    }

    const lang = LANGUAGES[index];
    if (!lang) return null;
    return {
      label: lang.name.toUpperCase(),
      name: lang.name,
      nativeName: lang.nativeName,
      phrase: lang.phrase,
      translation: '"I love you" · For Srijita',
      dedication: 'I love you, Srijita',
    };
  }

  showLanguage(index, pauseAutoCycle = false, immediate = false) {
    if (pauseAutoCycle) {
      this.manualPauseRemaining = 6.0;
    }

    const info = this._getLanguageInfo(index);
    if (!info) return;

    const changed = index !== this.currentLangIndex;
    this.currentLangIndex = index;

    if (this.swapTimer) {
      clearTimeout(this.swapTimer);
      this.swapTimer = null;
    }

    const applyText = () => {
      this.phraseLangEl.textContent = info.label;
      this.phraseNativeEl.textContent = info.phrase;
      this.phraseDedicationEl.textContent = info.dedication;
    };

    if (immediate || !changed || this.reducedMotion) {
      this.phraseSwapInner.classList.remove('is-swapping');
      applyText();
      return;
    }

    this.phraseSwapInner.classList.add('is-swapping');
    this.swapTimer = setTimeout(() => {
      applyText();
      this.phraseSwapInner.classList.remove('is-swapping');
      this.swapTimer = null;
    }, 130);
  }

  /**
   * Called as soon as the camera begins flying to a tapped or selected word.
   */
  prepareFocus(index) {
    this.isFocusMode = true;
    this.manualPauseRemaining = 6.0;
    this.showLanguage(index, true);

    const info = this._getLanguageInfo(index);
    if (!info) return;

    this.focusLangNameEl.textContent = info.name;
    const showNativeTag =
      info.nativeName && info.nativeName.toLowerCase() !== info.name.toLowerCase();
    this.focusNativeNameEl.textContent = showNativeTag ? info.nativeName : '';
    this.focusNativeNameEl.hidden = !showNativeTag;
    this.focusPhraseEl.textContent = info.phrase;
    this.focusTranslationEl.textContent = info.translation;
  }

  /**
   * Called as the camera arrives at the focused petal/word.
   */
  showFocusOverlay(index) {
    if (!this.isFocusMode) return;
    if (index !== undefined && index !== null) {
      this.prepareFocus(index);
    }
    this.focusOverlayEl.classList.add('is-visible');
    this.focusOverlayEl.setAttribute('aria-hidden', 'false');
    document.body.classList.add('is-focus-mode');
  }

  /**
   * Hides the close-up overlay when returning to the overview.
   */
  hideFocusOverlay() {
    this.isFocusMode = false;
    this.manualPauseRemaining = 4.0;
    this.focusOverlayEl.classList.remove('is-visible');
    this.focusOverlayEl.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('is-focus-mode');
  }

  showToast(message) {
    if (!this.statusToastEl) return;
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.statusToastEl.textContent = message;
    this.statusToastEl.classList.add('is-visible');
    this.toastTimer = setTimeout(() => {
      this.statusToastEl.classList.remove('is-visible');
      this.toastTimer = null;
    }, 2600);
  }

  advanceTicker(isManual = false) {
    if (!this.activeIndices.length) return;
    this.tickerCursor = (this.tickerCursor + 1) % this.activeIndices.length;
    const langIdx = this.activeIndices[this.tickerCursor];
    this.showLanguage(langIdx, isManual);
    this.onCycleHighlight(langIdx);
  }

  /**
   * Driven from the single requestAnimationFrame loop (zero setInterval).
   */
  tick(delta) {
    if (this.manualPauseRemaining > 0) {
      this.manualPauseRemaining = Math.max(0, this.manualPauseRemaining - delta);
    }
    if (this.isFocusMode || this.manualPauseRemaining > 0) return;

    this.tickerElapsed += delta;
    if (this.tickerElapsed >= 3.8) {
      this.tickerElapsed = 0;
      if (this.activeIndices.length > 1) {
        this.advanceTicker(false);
      }
    }
  }

  dispose() {
    if (this.swapTimer) clearTimeout(this.swapTimer);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.replayBtn.removeEventListener('click', this._onReplayClick);
    this.newYearBtn?.removeEventListener('click', this._onNewYearClick);
    this.phrasePill.removeEventListener('click', this._onPhraseClick);
    this.focusBackBtn.removeEventListener('click', this._onBackClick);
    if (this.reducedMotionQuery.removeEventListener) {
      this.reducedMotionQuery.removeEventListener('change', this._onMotionChange);
    }
  }
}
