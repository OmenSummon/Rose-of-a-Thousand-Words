import './styles/main.css';
import { IntroController } from './ui/IntroController.js';
import { hasCompletedInCurrentTab, submitIntroAnswer } from './utils/notifyAnswer.js';

let experienceStarted = false;

async function startRoseExperience() {
  if (experienceStarted) return;
  experienceStarted = true;

  // Wait briefly for web fonts so non-Latin scripts in the SDF atlas render crisply
  const fontWait =
    document.fonts && document.fonts.ready
      ? Promise.race([
          document.fonts.ready,
          new Promise((resolve) => setTimeout(resolve, 1800)),
        ])
      : Promise.resolve();

  // Lazy-load Three.js, GSAP, shaders, and UI controllers only after intro completes
  const [, { RoseExperience }, { LanguagePicker }, { OverlayController }] = await Promise.all([
    fontWait,
    import('./scene/RoseExperience.js'),
    import('./ui/LanguagePicker.js'),
    import('./ui/OverlayController.js'),
  ]);

  const container = document.getElementById('canvas-container');
  const appEl = document.getElementById('app');
  let experience = null;
  let picker = null;
  let newYearCtrl = null;
  let openingNewYear = false;
  let chapterAudio = null;

  const unlockChapterAudio = (fromUserGesture) => {
    if (!chapterAudio) {
      chapterAudio = new Audio('/background-music.mp3');
      chapterAudio.loop = true;
      chapterAudio.preload = 'auto';
    }
    chapterAudio.muted = false;
    chapterAudio.volume = 0;
    try {
      chapterAudio.currentTime = 0;
    } catch {
      // Ignore if metadata not loaded yet
    }

    let playPromise = null;
    if (fromUserGesture) {
      try {
        playPromise = chapterAudio.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {});
        }
      } catch {
        playPromise = null;
      }
    }
    return { existingAudio: chapterAudio, playPromise };
  };

  const openNewYearChapter = async (fromUserGesture = true) => {
    if (newYearCtrl || openingNewYear) return;
    openingNewYear = true;
    const audioSeed = unlockChapterAudio(fromUserGesture);
    try {
      picker?.setCollapsed(true);
      experience?.pause();
      appEl.classList.add('is-newyear-active');

      const { NewYearController } = await import('./ui/NewYearController.js');
      newYearCtrl = new NewYearController({
        sharedContext: experience?.getSharedContext() || null,
        preloadedAudio: audioSeed.existingAudio,
        autoPlayPromise: audioSeed.playPromise,
        onExit: () => {
          newYearCtrl = null;
          appEl.classList.remove('is-newyear-active');
          experience?.resume();
        },
      });
    } catch (err) {
      console.error('[NewYearChapter] Failed to open:', err);
      try {
        audioSeed.existingAudio?.pause();
      } catch {
        // Ignore
      }
      try {
        newYearCtrl?.dispose?.();
      } catch {
        // Ignore secondary cleanup error
      }
      newYearCtrl = null;
      appEl.classList.remove('is-newyear-active');
      experience?.resume();
      overlay?.showToast('Unable to open the New Year note right now.');
    } finally {
      openingNewYear = false;
    }
  };

  const overlay = new OverlayController({
    onReplay: () => {
      experience?.playBloom(false);
    },
    onCycleHighlight: (langIndex) => {
      experience?.setHighlightLanguage(langIndex);
      picker?.setFocusedLanguage(langIndex);
    },
    onExitFocus: () => {
      experience?.resetView();
    },
    onOpenNewYear: () => {
      openNewYearChapter(true);
    },
  });

  picker = new LanguagePicker({
    onSelectionChange: (activeIndices) => {
      experience?.setActiveLanguages(activeIndices);
      overlay.setActiveIndices(activeIndices);
    },
    onLanguageFocus: (langIndex) => {
      overlay.prepareFocus(langIndex);
      const focused = experience?.focusLanguage(langIndex);
      if (!focused) {
        overlay.showToast('Language is not visible on the rose yet.');
      }
    },
    onReenableNotice: (message) => {
      overlay.showToast(message);
    },
  });

  experience = new RoseExperience(container, {
    onStageChange: (stage) => {
      overlay.handleStageChange(stage);
    },
    onLanguageHover: (langIndex) => {
      overlay.showLanguage(langIndex, true);
      picker.setFocusedLanguage(langIndex);
    },
    onFocusStart: (langIndex) => {
      overlay.prepareFocus(langIndex);
      picker.setFocusedLanguage(langIndex);
    },
    onFocusArrive: (langIndex) => {
      overlay.showFocusOverlay(langIndex);
    },
    onFocusExit: () => {
      overlay.hideFocusOverlay();
    },
    onTick: (delta) => {
      overlay.tick(delta);
    },
    onReady: () => {
      experience?.setHighlightLanguage(0);
    },
  });

  const params = new URLSearchParams(window.location.search);
  if (params.get('chapter') === 'newyear' || window.location.hash === '#newyear') {
    openNewYearChapter();
  }
}

function bootstrap() {
  const intro = new IntroController({
    onComplete: (result) => {
      submitIntroAnswer(result);
      startRoseExperience();
    },
  });

  // Skip intro only on same-tab refresh after already completing it;
  // new tabs / fresh visits show the intro again while localStorage guards against duplicate emails.
  if (hasCompletedInCurrentTab()) {
    intro.skipImmediately();
    startRoseExperience();
  } else {
    intro.show();
  }
}

bootstrap();
