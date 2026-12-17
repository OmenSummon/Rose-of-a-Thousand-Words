import { LANGUAGES, LANGUAGE_COUNT, LANGUAGE_PRESETS } from '../data/languages.js';

export class LanguagePicker {
  constructor({ onSelectionChange, onLanguageFocus, onReenableNotice } = {}) {
    this.onSelectionChange = onSelectionChange || (() => {});
    this.onLanguageFocus = onLanguageFocus || (() => {});
    this.onReenableNotice = onReenableNotice || (() => {});

    this.panel = document.getElementById('language-picker-panel');
    this.toggleBtn = document.getElementById('picker-toggle-btn');
    this.closeBtn = document.getElementById('picker-close-btn');
    this.toggleCountPill = document.getElementById('toggle-count-pill');
    this.activeCountEl = document.getElementById('picker-active-count');
    this.searchInput = document.getElementById('language-search');
    this.presetRow = document.getElementById('preset-row');
    this.selectAllBtn = document.getElementById('select-all-btn');
    this.clearBtn = document.getElementById('clear-btn');
    this.minWarningEl = document.getElementById('min-warning');
    this.listEl = document.getElementById('language-list');

    this.selectedSet = new Set(LANGUAGES.map((_, idx) => idx));
    this.activePresetId = 'all';
    this.focusedIndex = 0;
    this.searchQuery = '';
    this.warningTimeout = null;
    this.itemNodes = [];
    this.emptyEl = null;

    // Collapsed by default on mobile/tablet; openable anytime via top toggle
    const isDesktop = window.innerWidth >= 1024;
    this.setCollapsed(!isDesktop);

    this._renderPresets();
    this._buildListOnce();
    this._syncListState();
    this._updateCounts();
    this._bindEvents();
  }

  setCollapsed(collapsed) {
    this.isCollapsed = collapsed;
    this.panel.classList.toggle('is-collapsed', collapsed);
    this.panel.setAttribute('aria-hidden', String(collapsed));
    this.toggleBtn.setAttribute('aria-expanded', String(!collapsed));
  }

  _bindEvents() {
    this.toggleBtn.addEventListener('click', () => {
      this.setCollapsed(!this.isCollapsed);
    });

    this.closeBtn.addEventListener('click', () => {
      this.setCollapsed(true);
    });

    this.searchInput.addEventListener('input', (e) => {
      this.searchQuery = e.target.value.trim().toLowerCase();
      this._syncListState();
    });

    this.selectAllBtn.addEventListener('click', () => {
      this.applyPreset('all');
    });

    this.clearBtn.addEventListener('click', () => {
      // Keep at least 1 language active (Bengali if currently selected, else first selected)
      const keeper = this.selectedSet.has(0) ? 0 : Array.from(this.selectedSet)[0] ?? 0;
      this.selectedSet = new Set([keeper]);
      this.activePresetId = '';
      this._syncPresetButtons();
      this._syncListState();
      this._commitChange();
      this._showMinWarning('At least 1 language stays active on the rose.');
    });
  }

  applyPreset(presetId) {
    const preset = LANGUAGE_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    this.selectedSet = new Set(preset.getIndices());
    this.activePresetId = presetId;
    this._syncPresetButtons();
    this._syncListState();
    this._commitChange();
  }

  _showMinWarning(message) {
    if (this.warningTimeout) clearTimeout(this.warningTimeout);
    this.minWarningEl.textContent = message;
    this.warningTimeout = setTimeout(() => {
      this.minWarningEl.textContent = '';
    }, 2600);
  }

  _renderPresets() {
    this.presetRow.replaceChildren();
    for (const preset of LANGUAGE_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-chip';
      btn.dataset.presetId = preset.id;
      btn.textContent = preset.label;
      if (preset.id === this.activePresetId) {
        btn.classList.add('is-active');
      }
      btn.addEventListener('click', () => this.applyPreset(preset.id));
      this.presetRow.appendChild(btn);
    }
  }

  _syncPresetButtons() {
    const buttons = this.presetRow.querySelectorAll('.preset-chip');
    buttons.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.presetId === this.activePresetId);
    });
  }

  /**
   * Builds all 117 list DOM nodes once to prevent DOM thrashing on toggle or search.
   */
  _buildListOnce() {
    const fragment = document.createDocumentFragment();
    this.itemNodes = [];

    for (let i = 0; i < LANGUAGES.length; i++) {
      const lang = LANGUAGES[i];

      const item = document.createElement('div');
      item.className = 'lang-item is-selected';
      item.setAttribute('role', 'option');
      item.setAttribute('tabindex', '0');
      item.setAttribute('aria-selected', 'true');
      item.title = `Click to inspect "${lang.phrase}" on the rose`;

      const left = document.createElement('div');
      left.className = 'lang-item-left';

      const checkboxBtn = document.createElement('button');
      checkboxBtn.type = 'button';
      checkboxBtn.className = 'lang-checkbox';
      checkboxBtn.setAttribute('aria-label', `Toggle ${lang.name} on rose`);
      checkboxBtn.setAttribute('aria-pressed', 'true');
      checkboxBtn.textContent = '✓';
      checkboxBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        this._toggleLanguage(i);
      });

      const names = document.createElement('div');
      names.className = 'lang-names';

      const eng = document.createElement('span');
      eng.className = 'lang-eng';
      eng.textContent = lang.name;

      const phrase = document.createElement('span');
      phrase.className = 'lang-phrase';
      phrase.textContent = lang.phrase;

      names.appendChild(eng);
      names.appendChild(phrase);
      left.appendChild(checkboxBtn);
      left.appendChild(names);

      const nativeTag = document.createElement('span');
      nativeTag.className = 'lang-native-tag';
      nativeTag.textContent = lang.nativeName;

      item.appendChild(left);
      item.appendChild(nativeTag);

      item.addEventListener('click', () => this._focusLanguage(i));
      item.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this._focusLanguage(i);
        }
      });

      fragment.appendChild(item);
      this.itemNodes.push({
        index: i,
        el: item,
        checkbox: checkboxBtn,
        searchText: `${lang.name}\n${lang.nativeName}\n${lang.phrase}`.toLowerCase(),
      });
    }

    this.emptyEl = document.createElement('p');
    this.emptyEl.className = 'empty-search';
    this.emptyEl.textContent = 'No languages match your search.';
    this.emptyEl.hidden = true;
    fragment.appendChild(this.emptyEl);

    this.listEl.replaceChildren(fragment);
  }

  _syncListState() {
    const query = this.searchQuery;
    let matchCount = 0;

    for (let i = 0; i < this.itemNodes.length; i++) {
      const node = this.itemNodes[i];
      const matches = !query || node.searchText.includes(query);
      node.el.hidden = !matches;
      if (matches) matchCount++;

      const selected = this.selectedSet.has(node.index);
      const focused = node.index === this.focusedIndex;

      node.el.classList.toggle('is-selected', selected);
      node.el.classList.toggle('is-focused', focused);
      node.el.setAttribute('aria-selected', String(selected));
      node.checkbox.textContent = selected ? '✓' : '';
      node.checkbox.setAttribute('aria-pressed', String(selected));
    }

    if (this.emptyEl) {
      this.emptyEl.hidden = matchCount > 0;
    }
  }

  _focusLanguage(index) {
    const lang = LANGUAGES[index];
    if (!lang) return;

    let reenabled = false;
    if (!this.selectedSet.has(index)) {
      this.selectedSet.add(index);
      this.activePresetId = '';
      this._syncPresetButtons();
      this._commitChange();
      reenabled = true;
    }

    this.focusedIndex = index;
    this._syncListState();

    // Automatically collapse panel on mobile/tablet so the close-up is unobstructed
    if (window.innerWidth < 900) {
      this.setCollapsed(true);
    }

    if (reenabled) {
      this._showMinWarning(`${lang.name} re-enabled on the rose.`);
      this.onReenableNotice(`${lang.name} re-enabled on the rose`);
    }

    this.onLanguageFocus(index);
  }

  setFocusedLanguage(index) {
    if (index === this.focusedIndex) return;
    this.focusedIndex = index;
    this._syncListState();
  }

  _toggleLanguage(index) {
    if (this.selectedSet.has(index)) {
      if (this.selectedSet.size <= 1) {
        this._showMinWarning('At least 1 language must remain selected.');
        return;
      }
      this.selectedSet.delete(index);
    } else {
      this.selectedSet.add(index);
    }

    this.activePresetId = '';
    this._syncPresetButtons();
    this._syncListState();
    this._commitChange();
  }

  _updateCounts() {
    const count = this.selectedSet.size;
    this.toggleCountPill.textContent = String(count);
    this.activeCountEl.textContent = `${count} / ${LANGUAGE_COUNT} active`;
  }

  _commitChange() {
    this._updateCounts();
    const sortedIndices = Array.from(this.selectedSet).sort((a, b) => a - b);
    this.onSelectionChange(sortedIndices);
  }

  getActiveIndices() {
    return Array.from(this.selectedSet).sort((a, b) => a - b);
  }
}
