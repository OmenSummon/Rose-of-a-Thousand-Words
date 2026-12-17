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
  let experience = null;
  let picker = null;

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
