(() => {
  'use strict';

  const STORAGE_KEY = 'ls_state_v1';
  const VALID_SCRIPTS = new Set(['dev', 'iast', 'tam', 'tel']);
  const VALID_MODES = new Set(['all', 'dhyanam', 'namas', 'saved']);
  const VALID_VIEWS = new Set(['study', 'chant']);
  const VALID_THEMES = new Set(['sandstone', 'sandhya']);
  const SCRIPT_LANG = { dev: 'sa', iast: 'sa-Latn', tam: 'ta', tel: 'te' };
  const SCRIPT_LABELS = { dev: 'Devanagari', iast: 'IAST', tam: 'Tamil', tel: 'Telugu' };
  const DESKTOP_MQ = window.matchMedia('(min-width: 1100px)');
  const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)');

  const SafeStorage = (() => {
    const memory = new Map();
    let persistent = true;

    function getRaw(key) {
      if (persistent) {
        try {
          return window.localStorage.getItem(key);
        } catch {
          persistent = false;
        }
      }
      return memory.has(key) ? memory.get(key) : null;
    }

    function setRaw(key, value) {
      memory.set(key, String(value));
      if (!persistent) return false;
      try {
        window.localStorage.setItem(key, String(value));
        return true;
      } catch {
        persistent = false;
        return false;
      }
    }

    function isPersistent() {
      try {
        const probe = '__ls_probe__';
        window.localStorage.setItem(probe, '1');
        window.localStorage.removeItem(probe);
        persistent = true;
      } catch {
        persistent = false;
      }
      return persistent;
    }

    return { getRaw, setRaw, isPersistent };
  })();

  const NativeBridge = (() => {
    function getCap() {
      return typeof window.Capacitor === 'object' && window.Capacitor !== null ? window.Capacitor : null;
    }

    function isNative() {
      const cap = getCap();
      if (!cap) return false;
      if (typeof cap.isNativePlatform === 'function') return Boolean(cap.isNativePlatform());
      return Boolean(cap.isNative);
    }

    async function hapticBead(isCycleComplete) {
      const haptics = getCap()?.Plugins?.Haptics;
      if (haptics) {
        try {
          if (isCycleComplete && typeof haptics.notification === 'function') {
            await haptics.notification({ type: 'SUCCESS' });
            return;
          }
          if (typeof haptics.impact === 'function') {
            await haptics.impact({ style: isCycleComplete ? 'MEDIUM' : 'LIGHT' });
            return;
          }
        } catch {
          // Fall through to Web Vibration API
        }
      }
      if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
        try {
          navigator.vibrate(isCycleComplete ? [25, 45, 35] : 15);
        } catch {
          // Ignore unsupported browser vibration
        }
      }
    }

    async function syncStatusBar(theme) {
      const isDark = theme === 'sandhya';
      const metaTheme = document.querySelector('meta[name="theme-color"]');
      if (metaTheme) metaTheme.setAttribute('content', isDark ? '#0D0B0A' : '#A93224');

      const statusBar = getCap()?.Plugins?.StatusBar;
      if (!statusBar) return;

      const nativeBg = isDark ? '#0D0B0A' : '#F7F3EC';
      try {
        if (typeof statusBar.setOverlaysWebView === 'function') {
          await statusBar.setOverlaysWebView({ overlay: false });
        }
        if (typeof statusBar.setBackgroundColor === 'function') {
          await statusBar.setBackgroundColor({ color: nativeBg });
        }
        if (typeof statusBar.setStyle === 'function') {
          await statusBar.setStyle({ style: isDark ? 'DARK' : 'LIGHT' });
        }
      } catch {
        // Ignore on unsupported platforms
      }
    }

    return { isNative, hapticBead, syncStatusBar };
  })();

  function sanitizeState(raw) {
    const src = raw && typeof raw === 'object' ? raw : {};
    const beadsNum = Number.parseInt(src.beads, 10);
    const cyclesNum = Number.parseInt(src.cycles, 10);
    const scaleNum = Number.parseFloat(src.fontScale);
    const rawBookmarks = Array.isArray(src.bookmarks) ? src.bookmarks : [];
    const bookmarks = Array.from(new Set(rawBookmarks.filter((id) => typeof id === 'string' && id.trim())));

    return {
      script: VALID_SCRIPTS.has(src.script) ? src.script : 'dev',
      mode: VALID_MODES.has(src.mode) ? src.mode : 'all',
      view: VALID_VIEWS.has(src.view) ? src.view : 'study',
      sandhi: typeof src.sandhi === 'boolean' ? src.sandhi : true,
      dualScript: typeof src.dualScript === 'boolean' ? src.dualScript : false,
      theme: VALID_THEMES.has(src.theme) ? src.theme : 'sandstone',
      beads: Number.isFinite(beadsNum) && beadsNum >= 0 ? beadsNum % 108 : 0,
      cycles: Number.isFinite(cyclesNum) && cyclesNum >= 0 ? cyclesNum : 0,
      activeVerseId: typeof src.activeVerseId === 'string' && src.activeVerseId ? src.activeVerseId : 'D1',
      fontScale: Number.isFinite(scaleNum) ? Math.min(1.35, Math.max(0.85, Math.round(scaleNum * 100) / 100)) : 1,
      bookmarks
    };
  }

  function loadInitialState() {
    const stored = SafeStorage.getRaw(STORAGE_KEY);
    if (stored) {
      try {
        return sanitizeState(JSON.parse(stored));
      } catch {
        // Fall through to legacy migration
      }
    }
    return sanitizeState({
      script: SafeStorage.getRaw('ls_script'),
      theme: SafeStorage.getRaw('ls_theme'),
      beads: SafeStorage.getRaw('ls_beads'),
      cycles: SafeStorage.getRaw('ls_cycles')
    });
  }

  let state = loadInitialState();
  let verses = [];
  let filteredVerses = [];
  let verseById = new Map();
  let verseIndexById = new Map();
  let namaToVerseId = new Map();
  let searchIndex = new Map();
  let namaEntries = [];
  let cmdMatches = [];
  let cmdActiveIdx = 0;
  let lastTriggerEl = null;
  let undoSnapshot = null;
  let undoTimer = null;

  function persistState() {
    const ok = SafeStorage.setRaw(STORAGE_KEY, JSON.stringify(state));
    if (!ok) {
      document.getElementById('storageBanner').hidden = false;
    }
  }

  function announce(msg) {
    const el = document.getElementById('srAnnouncer');
    el.textContent = '';
    window.setTimeout(() => {
      el.textContent = msg;
    }, 20);
  }

  function fold(text) {
    return (text || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
  }

  function isBookmarked(verseId) {
    return state.bookmarks.includes(verseId);
  }

  function toggleBookmark(verseId) {
    if (isBookmarked(verseId)) {
      state.bookmarks = state.bookmarks.filter((id) => id !== verseId);
      announce('Removed from saved verses.');
    } else {
      state.bookmarks = [...state.bookmarks, verseId];
      announce('Saved verse to bookmarks.');
    }
    persistState();
    updateTelemetry();
    renderVerses();
    renderActiveInspector();
    if (state.view === 'chant') renderChantStage();
  }

  function buildIndices(list) {
    verses = list;
    verseById = new Map();
    verseIndexById = new Map();
    namaToVerseId = new Map();
    searchIndex = new Map();
    namaEntries = [];

    verses.forEach((v, idx) => {
      verseById.set(v.id, v);
      verseIndexById.set(v.id, idx);

      const tokens = [
        v.id,
        v.label,
        v.sloka,
        v.meaning,
        v.scripts.dev,
        v.scripts.iast,
        v.scripts.tam,
        v.scripts.tel,
        v.sandhiDisplay.dev,
        v.sandhiDisplay.iast
      ];

      for (const nm of v.namas || []) {
        if (Number.isInteger(nm.n)) {
          namaToVerseId.set(nm.n, v.id);
          tokens.push(String(nm.n), `#${nm.n}`, `n${nm.n}`);
        }
        tokens.push(nm.gloss, nm.meaning, nm.scripts.dev, nm.scripts.iast);

        const nmFold = fold([
          nm.n ? `${nm.n} #${nm.n}` : 'dhyanam',
          v.label,
          nm.scripts.dev,
          nm.scripts.iast,
          nm.scripts.tam,
          nm.scripts.tel,
          nm.gloss,
          nm.meaning
        ].join(' '));

        namaEntries.push({
          verseId: v.id,
          verseLabel: v.label,
          n: nm.n,
          scripts: nm.scripts,
          gloss: nm.gloss,
          folded: nmFold
        });
      }

      searchIndex.set(v.id, fold(tokens.join(' ')));
    });
  }

  function applyTheme() {
    document.documentElement.setAttribute('data-theme', state.theme);
    const isSandhya = state.theme === 'sandhya';
    document.getElementById('themeIconSun').hidden = !isSandhya;
    document.getElementById('themeIconMoon').hidden = isSandhya;
    document.getElementById('themeSandstoneBtn').classList.toggle('active', !isSandhya);
    document.getElementById('themeSandhyaBtn').classList.toggle('active', isSandhya);
    NativeBridge.syncStatusBar(state.theme);
  }

  function applyTypographySettings() {
    document.documentElement.style.setProperty('--reader-scale', String(state.fontScale));
    document.getElementById('scaleReadout').textContent = `${Math.round(state.fontScale * 100)}%`;
    document.getElementById('fontDownBtn').disabled = state.fontScale <= 0.85;
    document.getElementById('fontUpBtn').disabled = state.fontScale >= 1.35;

    document.body.classList.toggle('show-sandhi', state.sandhi);
    document.body.classList.toggle('show-dual', state.dualScript && state.script !== 'iast');

    document.getElementById('sandhiSwitch').setAttribute('aria-checked', String(state.sandhi));
    document.getElementById('dualSwitch').setAttribute('aria-checked', String(state.dualScript));

    const chantSandhiBtn = document.getElementById('chantSandhiBtn');
    chantSandhiBtn.classList.toggle('active', state.sandhi);
    chantSandhiBtn.setAttribute('aria-pressed', String(state.sandhi));
  }

  function syncSwitchers() {
    ['scriptSwitcherDesktop', 'scriptSwitcherMobile'].forEach((id) => {
      document.querySelectorAll(`#${id} [role="radio"]`).forEach((btn) => {
        const active = btn.dataset.script === state.script;
        btn.classList.toggle('active', active);
        btn.setAttribute('aria-checked', String(active));
        btn.tabIndex = active ? 0 : -1;
      });
    });

    document.querySelectorAll('#modeSwitcher [role="tab"]').forEach((btn) => {
      const active = btn.dataset.mode === state.mode;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
    });

    document.querySelectorAll('#viewSwitcher [role="tab"]').forEach((btn) => {
      const active = btn.dataset.view === state.view;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-selected', String(active));
      btn.tabIndex = active ? 0 : -1;
    });
  }

  function buildChantBeadTicks() {
    const group = document.getElementById('malaBeadTicks');
    if (!group || group.childElementCount > 0) return;
    const ns = 'http://www.w3.org/2000/svg';
    const cx = 80;
    const cy = 80;
    const r = 70;
    for (let i = 0; i < 108; i++) {
      const angle = ((i / 108) * 360 - 90) * (Math.PI / 180);
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      const dot = document.createElementNS(ns, 'circle');
      dot.setAttribute('cx', x.toFixed(2));
      dot.setAttribute('cy', y.toFixed(2));
      const isQuarter = i > 0 && i % 27 === 0;
      dot.setAttribute('r', isQuarter ? '1.7' : '1.05');
      dot.setAttribute('data-bead-idx', String(i));
      dot.setAttribute('fill', 'var(--border-strong)');
      group.appendChild(dot);
    }
  }

  function updateMalaUI() {
    document.getElementById('beadCount').textContent = String(state.beads);
    document.getElementById('malaCycles').textContent = String(state.cycles);
    document.getElementById('chantBeadCount').textContent = String(state.beads);
    document.getElementById('chantCyclesCount').textContent = String(state.cycles);
    document.getElementById('telemetryMala').textContent = `Mālā: ${state.beads} / 108 (${state.cycles})`;

    const miniCircumference = 100.53;
    const miniOffset = miniCircumference * (1 - state.beads / 108);
    document.getElementById('miniRingFill').setAttribute('stroke-dashoffset', miniOffset.toFixed(2));

    const chantCircumference = 402.12;
    const chantOffset = chantCircumference * (1 - state.beads / 108);
    document.getElementById('chantRingArc').setAttribute('stroke-dashoffset', chantOffset.toFixed(2));

    const ticks = document.querySelectorAll('#malaBeadTicks circle');
    ticks.forEach((dot, idx) => {
      if (idx < state.beads) {
        dot.setAttribute('fill', idx % 27 === 0 && idx > 0 ? 'var(--accent-gold-bright)' : 'var(--accent-kumkum)');
      } else {
        dot.setAttribute('fill', idx % 27 === 0 && idx > 0 ? 'var(--accent-gold)' : 'var(--border-strong)');
      }
    });

    persistState();
  }

  function updateTelemetry() {
    const active = verseById.get(state.activeVerseId) || verses[0];
    if (active) {
      document.getElementById('resumeVerseLabel').textContent = active.category === 'dhyanam' ? 'Dhyānam 1' : `Śloka ${active.sloka}`;
    }
    document.getElementById('telemetrySaved').textContent = `Saved: ${state.bookmarks.length}`;
  }

  function clearUndo() {
    undoSnapshot = null;
    if (undoTimer) {
      window.clearTimeout(undoTimer);
      undoTimer = null;
    }
    document.getElementById('undoResetBtn').hidden = true;
    document.getElementById('chantUndoBtn').hidden = true;
  }

  function tapBead() {
    clearUndo();
    state.beads += 1;
    let completed = false;
    if (state.beads >= 108) {
      state.beads = 0;
      state.cycles += 1;
      completed = true;
    }
    NativeBridge.hapticBead(completed);
    updateMalaUI();

    if (completed) {
      announce(`108 beads completed. Total Mālās: ${state.cycles}.`);
    } else if (state.beads === 27 || state.beads === 54 || state.beads === 81) {
      announce(`${state.beads} of 108 beads.`);
    }
  }

  function resetBeads() {
    if (state.beads === 0) return;
    undoSnapshot = state.beads;
    state.beads = 0;
    updateMalaUI();

    document.getElementById('undoResetBtn').hidden = false;
    document.getElementById('chantUndoBtn').hidden = false;
    if (undoTimer) window.clearTimeout(undoTimer);
    undoTimer = window.setTimeout(clearUndo, 5000);
    announce(`Bead count reset from ${undoSnapshot} to 0. Undo available for 5 seconds.`);
  }

  function undoReset() {
    if (undoSnapshot === null) return;
    state.beads = undoSnapshot;
    clearUndo();
    updateMalaUI();
    announce(`Bead count restored to ${state.beads}.`);
  }

  function getFilteredVerses() {
    const query = fold(document.getElementById('searchInput').value.trim());
    return verses.filter((v) => {
      if (state.mode === 'saved' && !isBookmarked(v.id)) return false;
      if ((state.mode === 'dhyanam' || state.mode === 'namas') && v.category !== state.mode) return false;
      if (!query) return true;
      return (searchIndex.get(v.id) || '').includes(query);
    });
  }

  function renderVerses() {
    const list = document.getElementById('verseList');
    const meta = document.getElementById('resultsMeta');
    list.setAttribute('aria-busy', 'false');
    list.replaceChildren();

    filteredVerses = getFilteredVerses();
    const namaCount = filteredVerses.reduce((sum, v) => sum + (v.category === 'namas' ? v.namas.length : 0), 0);

    if (verses.length === 0) {
      meta.textContent = 'Dataset unavailable.';
      return;
    }

    meta.textContent = `Showing ${filteredVerses.length} of ${verses.length} verses • ${namaCount.toLocaleString()} Nāmas`;

    if (filteredVerses.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      const p = document.createElement('p');
      p.textContent = state.mode === 'saved'
        ? 'No saved verses yet. Tap Save on any Śloka to bookmark it here.'
        : 'No matching verses or Nāmas found for your current filter.';
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn-ghost';
      btn.textContent = 'Show All Verses';
      btn.addEventListener('click', () => {
        document.getElementById('searchInput').value = '';
        document.getElementById('clearSearchBtn').hidden = true;
        state.mode = 'all';
        syncSwitchers();
        persistState();
        renderVerses();
      });
      empty.append(p, btn);
      list.appendChild(empty);
      return;
    }

    const fragment = document.createDocumentFragment();
    const lang = SCRIPT_LANG[state.script];

    for (const v of filteredVerses) {
      const card = document.createElement('article');
      card.className = 'verse-card' + (v.id === state.activeVerseId ? ' selected' : '');
      card.id = `verse-${v.id}`;
      card.tabIndex = 0;
      card.setAttribute('role', 'button');
      card.setAttribute('aria-label', `${v.label}. Inspect word-by-word Sandhi and meanings.`);

      const head = document.createElement('div');
      head.className = 'verse-head';

      const badge = document.createElement('span');
      badge.className = 'badge';
      badge.textContent = v.label;

      const actions = document.createElement('div');
      actions.className = 'verse-actions';

      const saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      const saved = isBookmarked(v.id);
      saveBtn.className = 'card-action-btn' + (saved ? ' bookmarked' : '');
      saveBtn.setAttribute('aria-pressed', String(saved));
      saveBtn.textContent = saved ? '★ Saved' : '☆ Save';
      saveBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        toggleBookmark(v.id);
      });

      const chantBtn = document.createElement('button');
      chantBtn.type = 'button';
      chantBtn.className = 'card-action-btn';
      chantBtn.textContent = 'Chant';
      chantBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        selectVerse(v.id, false);
        setView('chant');
      });

      actions.append(saveBtn, chantBtn);
      head.append(badge, actions);

      const scriptEl = document.createElement('div');
      scriptEl.className = `script-text script-${state.script}`;
      scriptEl.lang = lang;
      scriptEl.textContent = v.scripts[state.script];

      const dualEl = document.createElement('div');
      dualEl.className = 'dual-iast';
      dualEl.lang = 'sa-Latn';
      dualEl.textContent = v.scripts.iast;

      const sandhiEl = document.createElement('div');
      sandhiEl.className = `sandhi-line script-${state.script}`;
      sandhiEl.lang = lang;
      sandhiEl.textContent = v.sandhiDisplay[state.script];

      const meaningEl = document.createElement('div');
      meaningEl.className = 'meaning-preview';
      meaningEl.textContent = v.meaning;

      card.append(head, scriptEl, dualEl, sandhiEl, meaningEl);

      const onActivate = () => {
        selectVerse(v.id, !DESKTOP_MQ.matches, card);
      };

      card.addEventListener('click', onActivate);
      card.addEventListener('keydown', (e) => {
        if (e.target !== card) return;
        if (e.key === 'Enter' || e.code === 'Space') {
          e.preventDefault();
          onActivate();
        }
      });

      fragment.appendChild(card);
    }

    list.appendChild(fragment);
  }

  function renderInspectorInto(container, verse, { isMobileSheet }) {
    container.replaceChildren();
    if (!verse) return;

    const lang = SCRIPT_LANG[state.script];
    const listToStep = filteredVerses.length > 0 ? filteredVerses : verses;
    const pos = listToStep.findIndex((x) => x.id === verse.id);

    const top = document.createElement('div');
    top.className = 'inspector-top';

    const badge = document.createElement('span');
    badge.className = 'badge';
    badge.textContent = verse.label;

    const nav = document.createElement('div');
    nav.className = 'inspector-nav';

    const prevBtn = document.createElement('button');
    prevBtn.type = 'button';
    prevBtn.className = 'btn-ghost compact';
    prevBtn.textContent = '← Prev';
    prevBtn.disabled = pos <= 0;
    prevBtn.addEventListener('click', () => {
      if (pos > 0) selectVerse(listToStep[pos - 1].id, isMobileSheet);
    });

    const nextBtn = document.createElement('button');
    nextBtn.type = 'button';
    nextBtn.className = 'btn-ghost compact';
    nextBtn.textContent = 'Next →';
    nextBtn.disabled = pos < 0 || pos >= listToStep.length - 1;
    nextBtn.addEventListener('click', () => {
      if (pos >= 0 && pos < listToStep.length - 1) selectVerse(listToStep[pos + 1].id, isMobileSheet);
    });

    nav.append(prevBtn, nextBtn);

    if (isMobileSheet) {
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'btn-ghost compact';
      closeBtn.id = 'mobileSheetCloseBtn';
      closeBtn.textContent = 'Close';
      closeBtn.addEventListener('click', closeMobileSheet);
      nav.appendChild(closeBtn);
    }

    top.append(badge, nav);

    const titleEl = document.createElement('h2');
    titleEl.className = `inspector-verse script-${state.script}`;
    titleEl.lang = lang;
    titleEl.textContent = verse.scripts[state.script];

    const sandhiEl = document.createElement('div');
    sandhiEl.className = `inspector-sandhi script-${state.script}`;
    sandhiEl.lang = lang;
    sandhiEl.textContent = `Sandhi Split: ${verse.sandhiDisplay[state.script]}`;

    const meaningEl = document.createElement('p');
    meaningEl.className = 'inspector-meaning';
    meaningEl.textContent = verse.meaning;

    const ctaRow = document.createElement('div');
    ctaRow.className = 'inspector-cta-row';

    const chantBtn = document.createElement('button');
    chantBtn.type = 'button';
    chantBtn.className = 'btn-primary';
    chantBtn.textContent = 'Chant This Śloka';
    chantBtn.addEventListener('click', () => {
      if (isMobileSheet) closeMobileSheet();
      setView('chant');
    });

    const saveBtn = document.createElement('button');
    saveBtn.type = 'button';
    const saved = isBookmarked(verse.id);
    saveBtn.className = 'btn-ghost' + (saved ? ' active' : '');
    saveBtn.textContent = saved ? '★ Saved' : '☆ Save Śloka';
    saveBtn.addEventListener('click', () => toggleBookmark(verse.id));

    ctaRow.append(chantBtn, saveBtn);

    const compare = document.createElement('details');
    compare.className = 'compare-details';
    const summary = document.createElement('summary');
    summary.innerHTML = '<span>Compare All 4 Scripts</span><span style="color:var(--text-muted)">▾</span>';
    compare.appendChild(summary);

    const compareGrid = document.createElement('div');
    compareGrid.className = 'compare-grid';
    for (const sc of ['dev', 'iast', 'tam', 'tel']) {
      const item = document.createElement('div');
      const lbl = document.createElement('div');
      lbl.className = 'compare-item-label';
      lbl.textContent = SCRIPT_LABELS[sc];
      const txt = document.createElement('div');
      txt.className = `compare-item-text script-${sc}`;
      txt.lang = SCRIPT_LANG[sc];
      txt.textContent = verse.scripts[sc];
      item.append(lbl, txt);
      compareGrid.appendChild(item);
    }
    compare.appendChild(compareGrid);

    const namasWrap = document.createElement('div');
    namasWrap.className = 'inspector-namas';

    for (const nm of verse.namas || []) {
      const card = document.createElement('section');
      card.className = 'nama-card';

      const nHead = document.createElement('div');
      nHead.className = 'nama-card-head';

      const nTitle = document.createElement('div');
      nTitle.className = `nama-card-title script-${state.script}`;
      nTitle.lang = lang;
      nTitle.textContent = nm.scripts[state.script];
      nHead.appendChild(nTitle);

      if (Number.isInteger(nm.n)) {
        const nNum = document.createElement('span');
        nNum.className = 'nama-num';
        nNum.textContent = `Nāma #${nm.n}`;
        nHead.appendChild(nNum);
      }
      card.appendChild(nHead);

      if (state.script !== 'iast') {
        const iastSub = document.createElement('div');
        iastSub.className = 'nama-iast-sub';
        iastSub.lang = 'sa-Latn';
        iastSub.textContent = nm.scripts.iast;
        card.appendChild(iastSub);
      }

      const wordChips = [];
      const chipsRow = document.createElement('div');
      chipsRow.className = 'sandhi-chips';

      const segs = nm.sandhi[state.script] || [];
      const iastSegs = nm.sandhi.iast || [];

      segs.forEach((seg, segIdx) => {
        const segBtn = document.createElement('button');
        segBtn.type = 'button';
        segBtn.className = `sandhi-chip script-${state.script}`;
        segBtn.lang = lang;
        segBtn.textContent = seg;
        segBtn.title = 'Click to highlight matching word gloss';
        segBtn.addEventListener('click', () => {
          const wasActive = segBtn.classList.contains('active');
          chipsRow.querySelectorAll('.sandhi-chip').forEach((b) => b.classList.remove('active'));
          wordChips.forEach((wc) => wc.el.classList.remove('highlighted'));
          if (wasActive) return;
          segBtn.classList.add('active');
          const segFold = fold(iastSegs[segIdx] || seg);
          wordChips.forEach((wc) => {
            if (wc.folded.includes(segFold) || segFold.includes(wc.folded)) {
              wc.el.classList.add('highlighted');
            }
          });
        });
        chipsRow.appendChild(segBtn);
      });
      card.appendChild(chipsRow);

      const nMeaning = document.createElement('p');
      nMeaning.className = 'nama-meaning';
      nMeaning.textContent = nm.meaning;
      card.appendChild(nMeaning);

      const wordGrid = document.createElement('div');
      wordGrid.className = 'word-grid';
      for (const w of nm.words || []) {
        const chip = document.createElement('div');
        chip.className = 'word-chip';
        const strong = document.createElement('strong');
        strong.className = `script-${state.script}`;
        strong.lang = lang;
        strong.textContent = w[state.script] || w.dev;
        const gloss = document.createElement('span');
        gloss.textContent = w.gloss;
        chip.append(strong, gloss);
        wordGrid.appendChild(chip);
        wordChips.push({ el: chip, folded: fold(w.iast || w.dev) });
      }
      card.appendChild(wordGrid);
      namasWrap.appendChild(card);
    }

    container.append(top, titleEl, sandhiEl, meaningEl, ctaRow, compare, namasWrap);
  }

  function renderActiveInspector() {
    const active = verseById.get(state.activeVerseId) || verses[0];
    if (!active) return;

    renderInspectorInto(document.getElementById('desktopInspector'), active, { isMobileSheet: false });
    if (!document.getElementById('mobileSheetBackdrop').hidden) {
      renderInspectorInto(document.getElementById('mobileInspectorBody'), active, { isMobileSheet: true });
    }
  }

  function openMobileSheet() {
    const active = verseById.get(state.activeVerseId) || verses[0];
    if (!active) return;
    renderInspectorInto(document.getElementById('mobileInspectorBody'), active, { isMobileSheet: true });
    const backdrop = document.getElementById('mobileSheetBackdrop');
    backdrop.hidden = false;
    document.getElementById('mobileSheetPanel').scrollTop = 0;
    const closeBtn = document.getElementById('mobileSheetCloseBtn');
    if (closeBtn) closeBtn.focus();
  }

  function closeMobileSheet() {
    const backdrop = document.getElementById('mobileSheetBackdrop');
    if (backdrop.hidden) return;
    backdrop.hidden = true;
    const target = lastTriggerEl && document.contains(lastTriggerEl)
      ? lastTriggerEl
      : document.getElementById(`verse-${state.activeVerseId}`);
    if (target && typeof target.focus === 'function') target.focus();
  }

  function selectVerse(verseId, openSheetIfMobile, triggerEl) {
    if (!verseById.has(verseId)) return;
    lastTriggerEl = triggerEl || document.getElementById(`verse-${verseId}`) || lastTriggerEl;
    state.activeVerseId = verseId;
    persistState();
    updateTelemetry();
    renderVerses();
    renderActiveInspector();
    if (state.view === 'chant') renderChantStage();
    if (openSheetIfMobile && !DESKTOP_MQ.matches) {
      openMobileSheet();
    }
  }

  function renderChantStage() {
    const active = verseById.get(state.activeVerseId) || verses[0];
    if (!active) return;

    const idx = verseIndexById.get(active.id) ?? 0;
    const total = verses.length || 1;
    const pct = ((idx + 1) / total) * 100;
    document.getElementById('chantProgressFill').style.width = `${pct.toFixed(2)}%`;
    document.getElementById('chantBadge').textContent = active.label;
    document.getElementById('chantStepText').textContent = `${idx + 1} / ${total}`;

    const saved = isBookmarked(active.id);
    const bmBtn = document.getElementById('chantBookmarkBtn');
    bmBtn.textContent = saved ? '★ Saved' : '☆ Save';
    bmBtn.classList.toggle('active', saved);

    const verseEl = document.getElementById('chantVerseText');
    verseEl.className = `chant-verse-text script-${state.script}`;
    verseEl.lang = SCRIPT_LANG[state.script];
    verseEl.textContent = active.scripts[state.script];

    document.getElementById('chantDualIast').textContent = active.scripts.iast;

    const sandhiEl = document.getElementById('chantSandhiText');
    sandhiEl.hidden = !state.sandhi;
    sandhiEl.className = `chant-sandhi script-${state.script}`;
    sandhiEl.lang = SCRIPT_LANG[state.script];
    sandhiEl.textContent = active.sandhiDisplay[state.script];

    document.getElementById('chantMeaningText').textContent = active.meaning;

    document.getElementById('chantPrevBtn').disabled = idx <= 0;
    document.getElementById('chantNextBtn').disabled = idx >= total - 1;
  }

  function setView(view) {
    if (!VALID_VIEWS.has(view)) return;
    state.view = view;
    persistState();
    syncSwitchers();

    const isChant = view === 'chant';
    document.body.classList.toggle('chant-open', isChant);
    document.getElementById('chantStage').hidden = !isChant;
    document.getElementById('mala').hidden = isChant;

    if (isChant) {
      closeMobileSheet();
      closeDisplayPopover();
      renderChantStage();
      document.getElementById('chantBeadRingBtn').focus();
    }
  }

  function stepChant(delta) {
    const idx = verseIndexById.get(state.activeVerseId) ?? 0;
    const target = verses[idx + delta];
    if (!target) return;
    selectVerse(target.id, false);
  }

  function openDisplayPopover() {
    const pop = document.getElementById('displayPopover');
    const btn = document.getElementById('displayBtn');
    pop.hidden = false;
    btn.setAttribute('aria-expanded', 'true');
  }

  function closeDisplayPopover() {
    const pop = document.getElementById('displayPopover');
    if (pop.hidden) return;
    pop.hidden = true;
    document.getElementById('displayBtn').setAttribute('aria-expanded', 'false');
  }

  function renderCmdResults(queryRaw) {
    const box = document.getElementById('cmdResults');
    const status = document.getElementById('cmdStatus');
    box.replaceChildren();

    const q = fold(queryRaw.trim());
    if (!q) {
      cmdMatches = namaEntries.slice(0, 14);
      status.textContent = `Showing first ${cmdMatches.length} of ${namaEntries.length.toLocaleString()} entries`;
    } else {
      const exactNum = /^#?(\d{1,4})$/.exec(q);
      if (exactNum) {
        const targetN = Number.parseInt(exactNum[1], 10);
        cmdMatches = namaEntries.filter((e) => e.n === targetN || (e.n !== null && String(e.n).startsWith(String(targetN)))).slice(0, 30);
      } else {
        cmdMatches = namaEntries.filter((e) => e.folded.includes(q)).slice(0, 35);
      }
      status.textContent = `${cmdMatches.length} match${cmdMatches.length === 1 ? '' : 'es'}${cmdMatches.length >= 35 ? ' (top 35)' : ''}`;
    }

    cmdActiveIdx = 0;

    if (cmdMatches.length === 0) {
      const empty = document.createElement('div');
      empty.style.padding = '20px';
      empty.style.textAlign = 'center';
      empty.style.color = 'var(--text-muted)';
      empty.textContent = 'No Nāmas match that query.';
      box.appendChild(empty);
      return;
    }

    cmdMatches.forEach((entry, idx) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.className = 'cmd-item' + (idx === 0 ? ' active' : '');
      item.setAttribute('role', 'option');
      item.setAttribute('aria-selected', String(idx === 0));

      const main = document.createElement('div');
      main.className = 'cmd-item-main';

      const title = document.createElement('div');
      title.className = `cmd-item-title script-${state.script}`;
      title.textContent = entry.scripts[state.script];

      const sub = document.createElement('div');
      sub.className = 'cmd-item-sub';
      sub.textContent = `${entry.scripts.iast} — ${entry.gloss}`;

      main.append(title, sub);

      const tag = document.createElement('span');
      tag.className = 'cmd-item-tag';
      tag.textContent = Number.isInteger(entry.n) ? `#${entry.n}` : entry.verseLabel;

      item.append(main, tag);
      item.addEventListener('click', () => jumpFromCmd(entry));
      box.appendChild(item);
    });
  }

  function openCmdPalette() {
    closeDisplayPopover();
    const backdrop = document.getElementById('cmdBackdrop');
    backdrop.hidden = false;
    const input = document.getElementById('cmdInput');
    input.value = '';
    renderCmdResults('');
    input.focus();
  }

  function closeCmdPalette() {
    const backdrop = document.getElementById('cmdBackdrop');
    if (backdrop.hidden) return;
    backdrop.hidden = true;
    document.getElementById('cmdOpenBtn').focus();
  }

  function moveCmdSelection(delta) {
    const items = Array.from(document.querySelectorAll('#cmdResults .cmd-item'));
    if (items.length === 0) return;
    cmdActiveIdx = (cmdActiveIdx + delta + items.length) % items.length;
    items.forEach((el, idx) => {
      const active = idx === cmdActiveIdx;
      el.classList.toggle('active', active);
      el.setAttribute('aria-selected', String(active));
    });
    items[cmdActiveIdx].scrollIntoView({ block: 'nearest' });
  }

  function jumpFromCmd(entry) {
    closeCmdPalette();
    if (state.mode !== 'all') {
      state.mode = 'all';
      syncSwitchers();
    }
    selectVerse(entry.verseId, !DESKTOP_MQ.matches && state.view === 'study');
    const card = document.getElementById(`verse-${entry.verseId}`);
    if (card && state.view === 'study') {
      card.scrollIntoView({
        behavior: REDUCED_MOTION.matches ? 'auto' : 'smooth',
        block: 'center'
      });
    }
  }

  function setupRovingGroup(containerId, selector, onSelect) {
    const container = document.getElementById(containerId);
    if (!container) return;
    const items = Array.from(container.querySelectorAll(selector));
    items.forEach((btn, idx) => {
      btn.addEventListener('click', () => onSelect(btn));
      btn.addEventListener('keydown', (e) => {
        let next = null;
        if (e.key === 'ArrowRight' || e.key === 'ArrowDown') next = (idx + 1) % items.length;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') next = (idx - 1 + items.length) % items.length;
        else if (e.key === 'Home') next = 0;
        else if (e.key === 'End') next = items.length - 1;
        if (next !== null) {
          e.preventDefault();
          onSelect(items[next]);
          items[next].focus();
        }
      });
    });
  }

  function isInteractive(el) {
    if (!el || el === document.body || el === document.documentElement || el.id === 'mainContent') return false;
    if (el.isContentEditable) return true;
    if (['INPUT', 'TEXTAREA', 'SELECT', 'BUTTON', 'A', 'SUMMARY'].includes(el.tagName)) return true;
    return el.hasAttribute('role') && ['button', 'tab', 'radio', 'switch', 'option', 'link'].includes(el.getAttribute('role'));
  }

  function handleHashNavigation() {
    const raw = (window.location.hash || '').replace(/^#/, '').trim();
    if (!raw) return;

    if (raw === 'mala') {
      document.getElementById('tapBeadBtn').focus();
      return;
    }

    if (raw === 'chant') {
      setView('chant');
      return;
    }

    if (raw === 'dhyanam' || raw === 'namas' || raw === 'saved') {
      state.mode = raw;
      syncSwitchers();
      persistState();
      renderVerses();
      return;
    }

    let target = verseById.get(raw) || verseById.get(raw.toUpperCase());
    if (!target) {
      const m = /^n(\d{1,4})$/i.exec(raw);
      if (m) {
        const vid = namaToVerseId.get(Number.parseInt(m[1], 10));
        if (vid) target = verseById.get(vid);
      }
    }

    if (target) {
      if (state.mode !== 'all' && target.category !== state.mode) {
        state.mode = 'all';
        syncSwitchers();
      }
      selectVerse(target.id, !DESKTOP_MQ.matches && state.view === 'study');
      const card = document.getElementById(`verse-${target.id}`);
      if (card) {
        card.scrollIntoView({ behavior: REDUCED_MOTION.matches ? 'auto' : 'smooth', block: 'center' });
      }
    }
  }

  function bindEvents() {
    const onScriptSelect = (btn) => {
      state.script = btn.dataset.script;
      syncSwitchers();
      applyTypographySettings();
      persistState();
      renderVerses();
      renderActiveInspector();
      if (state.view === 'chant') renderChantStage();
    };

    setupRovingGroup('scriptSwitcherDesktop', '[role="radio"]', onScriptSelect);
    setupRovingGroup('scriptSwitcherMobile', '[role="radio"]', onScriptSelect);

    setupRovingGroup('modeSwitcher', '[role="tab"]', (btn) => {
      state.mode = btn.dataset.mode;
      syncSwitchers();
      persistState();
      renderVerses();
    });

    setupRovingGroup('viewSwitcher', '[role="tab"]', (btn) => {
      setView(btn.dataset.view);
    });

    document.getElementById('displayBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      const pop = document.getElementById('displayPopover');
      if (pop.hidden) openDisplayPopover();
      else closeDisplayPopover();
    });

    document.addEventListener('click', (e) => {
      const pop = document.getElementById('displayPopover');
      const btn = document.getElementById('displayBtn');
      if (!pop.hidden && !pop.contains(e.target) && !btn.contains(e.target)) {
        closeDisplayPopover();
      }
    });

    document.getElementById('fontDownBtn').addEventListener('click', () => {
      state.fontScale = Math.max(0.85, Math.round((state.fontScale - 0.1) * 100) / 100);
      applyTypographySettings();
      persistState();
    });

    document.getElementById('fontUpBtn').addEventListener('click', () => {
      state.fontScale = Math.min(1.35, Math.round((state.fontScale + 0.1) * 100) / 100);
      applyTypographySettings();
      persistState();
    });

    document.getElementById('sandhiSwitch').addEventListener('click', () => {
      state.sandhi = !state.sandhi;
      applyTypographySettings();
      persistState();
      if (state.view === 'chant') renderChantStage();
    });

    document.getElementById('dualSwitch').addEventListener('click', () => {
      state.dualScript = !state.dualScript;
      applyTypographySettings();
      persistState();
    });

    const setTheme = (theme) => {
      state.theme = theme;
      applyTheme();
      persistState();
    };
    document.getElementById('themeSandstoneBtn').addEventListener('click', () => setTheme('sandstone'));
    document.getElementById('themeSandhyaBtn').addEventListener('click', () => setTheme('sandhya'));
    document.getElementById('themeQuickBtn').addEventListener('click', () => {
      setTheme(state.theme === 'sandstone' ? 'sandhya' : 'sandstone');
    });

    const searchInput = document.getElementById('searchInput');
    const clearSearchBtn = document.getElementById('clearSearchBtn');
    searchInput.addEventListener('input', () => {
      clearSearchBtn.hidden = searchInput.value.length === 0;
      renderVerses();
    });
    clearSearchBtn.addEventListener('click', () => {
      searchInput.value = '';
      clearSearchBtn.hidden = true;
      renderVerses();
      searchInput.focus();
    });

    document.getElementById('resumeActiveBtn').addEventListener('click', () => {
      const active = verseById.get(state.activeVerseId) || verses[0];
      if (!active) return;
      const card = document.getElementById(`verse-${active.id}`);
      if (card) {
        card.scrollIntoView({ behavior: REDUCED_MOTION.matches ? 'auto' : 'smooth', block: 'center' });
      }
      selectVerse(active.id, !DESKTOP_MQ.matches, card);
    });

    document.getElementById('tapBeadBtn').addEventListener('click', tapBead);
    document.getElementById('resetMalaBtn').addEventListener('click', resetBeads);
    document.getElementById('undoResetBtn').addEventListener('click', undoReset);
    document.getElementById('dockChantBtn').addEventListener('click', () => setView('chant'));

    document.getElementById('chantBeadRingBtn').addEventListener('click', tapBead);
    document.getElementById('chantResetBtn').addEventListener('click', resetBeads);
    document.getElementById('chantUndoBtn').addEventListener('click', undoReset);
    document.getElementById('chantPrevBtn').addEventListener('click', () => stepChant(-1));
    document.getElementById('chantNextBtn').addEventListener('click', () => stepChant(1));
    document.getElementById('chantExitBtn').addEventListener('click', () => setView('study'));
    document.getElementById('chantBookmarkBtn').addEventListener('click', () => toggleBookmark(state.activeVerseId));
    document.getElementById('chantSandhiBtn').addEventListener('click', () => {
      state.sandhi = !state.sandhi;
      applyTypographySettings();
      persistState();
      renderChantStage();
    });

    document.getElementById('mobileSheetBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'mobileSheetBackdrop') closeMobileSheet();
    });

    document.getElementById('cmdOpenBtn').addEventListener('click', openCmdPalette);
    document.getElementById('cmdCloseBtn').addEventListener('click', closeCmdPalette);
    document.getElementById('cmdBackdrop').addEventListener('click', (e) => {
      if (e.target.id === 'cmdBackdrop') closeCmdPalette();
    });
    document.getElementById('cmdInput').addEventListener('input', (e) => {
      renderCmdResults(e.target.value);
    });

    document.getElementById('dismissStorageBanner').addEventListener('click', () => {
      document.getElementById('storageBanner').hidden = true;
    });

    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        if (document.getElementById('cmdBackdrop').hidden) openCmdPalette();
        else closeCmdPalette();
        return;
      }

      if (!document.getElementById('cmdBackdrop').hidden) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeCmdPalette();
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          moveCmdSelection(1);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          moveCmdSelection(-1);
        } else if (e.key === 'Enter' && cmdMatches[cmdActiveIdx]) {
          e.preventDefault();
          jumpFromCmd(cmdMatches[cmdActiveIdx]);
        }
        return;
      }

      if (!document.getElementById('displayPopover').hidden && e.key === 'Escape') {
        e.preventDefault();
        closeDisplayPopover();
        document.getElementById('displayBtn').focus();
        return;
      }

      if (!document.getElementById('mobileSheetBackdrop').hidden) {
        if (e.key === 'Escape') {
          e.preventDefault();
          closeMobileSheet();
          return;
        }
        if (e.key === 'Tab') {
          const panel = document.getElementById('mobileSheetPanel');
          const focusables = Array.from(panel.querySelectorAll('button:not(:disabled), [href], summary, [tabindex]:not([tabindex="-1"])'));
          if (focusables.length > 0) {
            const first = focusables[0];
            const last = focusables[focusables.length - 1];
            if (e.shiftKey && document.activeElement === first) {
              e.preventDefault();
              last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
              e.preventDefault();
              first.focus();
            }
          }
        }
        return;
      }

      if (state.view === 'chant') {
        if (e.key === 'Escape') {
          e.preventDefault();
          setView('study');
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          stepChant(-1);
          return;
        }
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          stepChant(1);
          return;
        }
      }

      const activeEl = document.activeElement;
      const typing = activeEl && (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA' || activeEl.isContentEditable);

      if (e.code === 'KeyJ' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        tapBead();
        return;
      }

      if (e.code === 'Space' && !isInteractive(activeEl) && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        tapBead();
      }
    });

    window.addEventListener('storage', (e) => {
      if (e.key !== STORAGE_KEY || !e.newValue) return;
      try {
        state = sanitizeState(JSON.parse(e.newValue));
        applyTheme();
        applyTypographySettings();
        syncSwitchers();
        updateMalaUI();
        updateTelemetry();
        renderVerses();
        renderActiveInspector();
        if (state.view === 'chant') renderChantStage();
      } catch {
        // Ignore malformed external updates
      }
    });

    window.addEventListener('hashchange', handleHashNavigation);
  }

  async function loadDataset() {
    const list = document.getElementById('verseList');
    const meta = document.getElementById('resultsMeta');
    list.setAttribute('aria-busy', 'true');
    meta.textContent = 'Loading Śrī Lalitā Sahasranāmam…';

    try {
      const response = await fetch('./data/verses.json', { cache: 'default' });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const data = await response.json();
      if (!data || !Array.isArray(data.verses) || data.verses.length === 0) {
        throw new Error('Invalid verses dataset');
      }

      buildIndices(data.verses);
      if (!verseById.has(state.activeVerseId)) {
        state.activeVerseId = verses[0].id;
      }
      updateTelemetry();
      renderVerses();
      renderActiveInspector();
      if (state.view === 'chant') setView('chant');
      handleHashNavigation();
    } catch (err) {
      list.setAttribute('aria-busy', 'false');
      list.replaceChildren();
      meta.textContent = 'Unable to load verses.';
      const box = document.createElement('div');
      box.className = 'empty-state';
      const p = document.createElement('p');
      p.textContent = `Could not load ./data/verses.json (${err && err.message ? err.message : 'offline'}).`;
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'btn-ghost';
      retry.textContent = 'Retry';
      retry.addEventListener('click', loadDataset);
      box.append(p, retry);
      list.appendChild(box);
    }
  }

  function registerServiceWorker() {
    if ('serviceWorker' in navigator && !NativeBridge.isNative()) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }
  }

  function init() {
    if (!SafeStorage.isPersistent()) {
      document.getElementById('storageBanner').hidden = false;
    }
    buildChantBeadTicks();
    applyTheme();
    applyTypographySettings();
    syncSwitchers();
    updateMalaUI();
    bindEvents();
    registerServiceWorker();
    loadDataset();
  }

  init();
})();
