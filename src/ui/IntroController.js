export class IntroController {
  constructor({ onComplete } = {}) {
    this.onComplete = onComplete || (() => {});

    this.appEl = document.getElementById('app');
    this.screenEl = document.getElementById('intro-screen');
    this.step1El = document.getElementById('intro-step-1');
    this.step2El = document.getElementById('intro-step-2');
    this.yesBtn = document.getElementById('intro-yes-btn');
    this.noBtn = document.getElementById('intro-no-btn');
    this.noNoteEl = document.getElementById('intro-no-note');
    this.optionBtns = Array.from(this.step2El.querySelectorAll('[data-how-much]'));

    this.noAttempts = 0;
    this.finished = false;
    this.reducedMotionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    this.reducedMotion = Boolean(this.reducedMotionQuery.matches);

    this._bindEvents();
  }

  show() {
    this.screenEl.hidden = false;
    this.appEl.classList.add('is-intro-active');
    requestAnimationFrame(() => {
      this.screenEl.classList.add('is-visible');
      this.yesBtn.focus({ preventScroll: true });
    });
  }

  skipImmediately() {
    this.finished = true;
    this.screenEl.hidden = true;
    this.screenEl.classList.remove('is-visible');
    this.appEl.classList.remove('is-intro-active');
  }

  _bindEvents() {
    this._onYesClick = () => this._goToStep2();
    this._onNoPointerEnter = (e) => {
      if (e.pointerType !== 'mouse' || this.finished) return;
      if (this.noAttempts === 0) {
        this._teaseNoButton(true);
      }
    };
    this._onNoClick = () => {
      if (this.finished) return;
      if (this.noAttempts === 0) {
        this._teaseNoButton(false);
        return;
      }
      this._finish({ answer: 'no', howMuch: null });
    };

    this._onOptionClick = (e) => {
      if (this.finished) return;
      const btn = e.currentTarget;
      const howMuch = btn.dataset.howMuch;
      if (!howMuch) return;
      this._finish({ answer: 'yes', howMuch });
    };

    this._onMotionChange = (e) => {
      this.reducedMotion = Boolean(e.matches);
      if (this.reducedMotion) {
        this.noBtn.style.transform = '';
      }
    };

    this.yesBtn.addEventListener('click', this._onYesClick);
    this.noBtn.addEventListener('pointerenter', this._onNoPointerEnter);
    this.noBtn.addEventListener('click', this._onNoClick);
    for (const btn of this.optionBtns) {
      btn.addEventListener('click', this._onOptionClick);
    }
    if (this.reducedMotionQuery.addEventListener) {
      this.reducedMotionQuery.addEventListener('change', this._onMotionChange);
    }
  }

  _teaseNoButton(isHover) {
    this.noAttempts = 1;
    this.noNoteEl.textContent = 'Are you sure? 🥺';
    this.noBtn.textContent = 'Still No';

    if (!this.reducedMotion) {
      const offsetX = isHover ? 22 : 12;
      const offsetY = isHover ? -8 : 4;
      this.noBtn.style.transform = `translate3d(${offsetX}px, ${offsetY}px, 0) scale(0.9)`;
    }
  }

  _goToStep2() {
    if (this.finished) return;
    this.step1El.classList.remove('is-active');
    const delay = this.reducedMotion ? 40 : 240;

    setTimeout(() => {
      if (this.finished) return;
      this.step1El.hidden = true;
      this.step1El.setAttribute('aria-hidden', 'true');

      this.step2El.hidden = false;
      this.step2El.setAttribute('aria-hidden', 'false');
      this.screenEl.setAttribute('aria-labelledby', 'intro-q2-heading');

      requestAnimationFrame(() => {
        this.step2El.classList.add('is-active');
        if (this.optionBtns[0]) {
          this.optionBtns[0].focus({ preventScroll: true });
        }
      });
    }, delay);
  }

  _finish(result) {
    if (this.finished) return;
    this.finished = true;

    this.yesBtn.disabled = true;
    this.noBtn.disabled = true;
    for (const btn of this.optionBtns) {
      btn.disabled = true;
    }

    this.appEl.classList.remove('is-intro-active');
    this.screenEl.classList.add('is-leaving');
    this.screenEl.classList.remove('is-visible');

    // Start lazy-loading & blooming the 3D rose immediately as the overlay fades out
    this.onComplete(result);

    const hideDelay = this.reducedMotion ? 60 : 680;
    setTimeout(() => {
      this.screenEl.hidden = true;
      this.dispose();
    }, hideDelay);
  }

  dispose() {
    this.yesBtn.removeEventListener('click', this._onYesClick);
    this.noBtn.removeEventListener('pointerenter', this._onNoPointerEnter);
    this.noBtn.removeEventListener('click', this._onNoClick);
    for (const btn of this.optionBtns) {
      btn.removeEventListener('click', this._onOptionClick);
    }
    if (this.reducedMotionQuery.removeEventListener) {
      this.reducedMotionQuery.removeEventListener('change', this._onMotionChange);
    }
  }
}
