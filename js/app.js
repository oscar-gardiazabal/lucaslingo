/**
 * Controlador principal de Habla Inglés · Interfaz Minimalista, Ilustraciones vectoriales
 * con fondo transparente (independientes de mascota) y Mascota Guía Intercambiable.
 * - Desbloqueo secuencial estricto de misiones, unidades y niveles de dificultad (1 → 4).
 * - Audios a la izquierda y significados a la derecha en ejercicios de unir parejas.
 * - Paleta semántica limpia (blanco neutro = pendiente, azul = activo, verde ✓ = completado, gris 🔒 = bloqueado).
 */

import {
  UNITS,
  SHOP_ITEMS,
  LESSON_META,
  DIFFICULTY_LEVELS,
} from './curriculum.js';
import { CARD_IMAGES } from './card-manifest.js';
import { MASCOTS, getMascotMeta, renderMascotSVG } from './mascot.js';
import {
  setupMobileAudioUnlock,
  preloadAudioTexts,
  stopActiveSpeech,
  initVoices,
  getEnglishVoices,
  setSoundEnabled,
  setPreferredVoiceURI,
  onSpeakStateChange,
  speakEnglish,
  playTap,
  playMatch,
  playCorrect,
  playEncourage,
  playCelebration,
  isSpeechRecognitionSupported,
  listenForEnglishWord,
  isVoicePlaybackRecorderSupported,
  recordChildVoiceClip,
  playRecordedChildClip,
  getLastRecordedAudioUrl,
} from './audio.js';
import { buildLessonExercises, buildHeartPracticeExercises } from './exercises.js';

const STORAGE_KEY = 'leo_ingles_oral_primaria_v1';
const LEGACY_STORAGE_KEY = 'lucaslingo_oral_primaria_v1';
const PUBLIC_MOBILE_URL = 'https://oscar-gardiazabal.github.io/lucaslingo/';
let deferredInstallPrompt = null;

function getTodayISO() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
    d.getDate()
  ).padStart(2, '0')}`;
}

function createDefaultState() {
  return {
    mascotId: 'panda',
    difficultyLevel: 1,
    xp: 0,
    dailyXp: 0,
    lastPlayDate: '',
    streak: 1,
    gems: 25,
    hearts: 5,
    equippedAccessory: 'none',
    ownedAccessories: ['none'],
    completedLessons: {},
    openedChests: {},
    unlockedStickers: [],
    learnedWords: [],
    spokenWords: [],
    settings: {
      uppercase: false,
      slowDefault: false,
      soundFx: true,
      voiceURI: '',
    },
  };
}

let state = createDefaultState();
let currentTab = 'learn'; // 'learn' | 'words' | 'shop'
let wordsUnitFilter = 'all';
let activeSession = null;
let activeSpeechRecognizer = null;
let studioListeningWordId = null;
let studioFeedbackByWord = {};
let isMascotSpeaking = false;

/* ==========================================================================
   Ilustraciones vectoriales planas en WebP transparente (100% independientes de mascota)
   ========================================================================== */

function getCardImageUrl(item) {
  if (!item) return null;
  if (typeof item === 'string') return CARD_IMAGES[item] || null;
  const key = item.imageId || item.id;
  return (key && CARD_IMAGES[key]) || null;
}

function renderCardVisual(item, sizeClass = 'spot-img-md', { lazy = false } = {}) {
  if (!item) return '';
  const lazyAttr = lazy ? ' loading="lazy"' : '';

  if (Array.isArray(item.imageIds) && item.imageIds.length > 0) {
    const validUrls = item.imageIds.map((id) => CARD_IMAGES[id]).filter(Boolean);
    if (validUrls.length > 1) {
      return `
        <span class="spot-img-pair-wrap" aria-hidden="true">
          ${validUrls
            .map(
              (src) =>
                `<img src="${src}" alt="" width="192" height="192" class="card-spot-img spot-img-pair" decoding="async"${lazyAttr}>`
            )
            .join('')}
        </span>
      `;
    }
    if (validUrls.length === 1) {
      return `<img src="${validUrls[0]}" alt="" width="192" height="192" class="card-spot-img ${sizeClass}" decoding="async"${lazyAttr} aria-hidden="true">`;
    }
  }

  const url = getCardImageUrl(item);
  if (url) {
    return `<img src="${url}" alt="" width="192" height="192" class="card-spot-img ${sizeClass}" decoding="async"${lazyAttr} aria-hidden="true">`;
  }
  return `<span aria-hidden="true">${escapeHTML(item.emoji || item.icon || '')}</span>`;
}

function preloadLessonCardImages(exercises) {
  const urls = new Set();
  const addFromItem = (item) => {
    if (!item) return;
    if (Array.isArray(item.imageIds)) {
      for (const id of item.imageIds) {
        if (CARD_IMAGES[id]) urls.add(CARD_IMAGES[id]);
      }
    }
    const single = getCardImageUrl(item);
    if (single) urls.add(single);
  };

  for (const ex of exercises) {
    addFromItem(ex.target);
    addFromItem(ex.dialogue);
    addFromItem(ex.correctOption);
    for (const opt of ex.options || []) addFromItem(opt);
    for (const pic of ex.rightPictures || []) addFromItem(pic);
    for (const card of ex.cardPool || []) addFromItem(card);
  }

  for (const url of urls) {
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
  }
}

/* ==========================================================================
   Progresión Secuencial Estricta (Misiones, Unidades y Niveles 1 → 4)
   ========================================================================== */

const ORDERED_MISSIONS = UNITS.flatMap((unit) =>
  LESSON_META.map((meta) => ({
    unitId: unit.id,
    lessonIndex: meta.index,
  }))
);

function getMissionGlobalIndex(unitId, lessonIndex) {
  return ORDERED_MISSIONS.findIndex(
    (m) => m.unitId === unitId && m.lessonIndex === Number(lessonIndex)
  );
}

function isRawLessonDone(completedMap, unitId, lessonIdx, levelNum) {
  if (completedMap[`${unitId}-${lessonIdx}-lv${levelNum}`]) return true;
  if (levelNum === 1 && completedMap[`${unitId}-${lessonIdx}`]) return true;
  return false;
}

function markLessonDone(unitId, lessonIdx, levelNum) {
  state.completedLessons[`${unitId}-${lessonIdx}-lv${levelNum}`] = true;
}

function getLevelProgress(levelNum, completedMap = state.completedLessons) {
  let doneInOrder = 0;
  for (const m of ORDERED_MISSIONS) {
    if (isRawLessonDone(completedMap, m.unitId, m.lessonIndex, levelNum)) {
      doneInOrder += 1;
    } else {
      break;
    }
  }
  return {
    doneCount: doneInOrder,
    totalCount: ORDERED_MISSIONS.length,
    isComplete: doneInOrder === ORDERED_MISSIONS.length,
  };
}

function isDifficultyLevelUnlocked(levelNum, completedMap = state.completedLessons) {
  const lv = Number(levelNum);
  if (lv <= 1) return true;
  for (let prev = 1; prev < lv; prev++) {
    if (!getLevelProgress(prev, completedMap).isComplete) {
      return false;
    }
  }
  return true;
}

function getMaxUnlockedDifficultyLevel(completedMap = state.completedLessons) {
  let maxLv = 1;
  for (const d of DIFFICULTY_LEVELS) {
    if (isDifficultyLevelUnlocked(d.id, completedMap)) {
      maxLv = d.id;
    }
  }
  return maxLv;
}

function isLessonUnlocked(unitId, lessonIndex, levelNum = state.difficultyLevel) {
  if (!isDifficultyLevelUnlocked(levelNum)) return false;
  const globalIdx = getMissionGlobalIndex(unitId, lessonIndex);
  if (globalIdx < 0) return false;
  const { doneCount } = getLevelProgress(levelNum);
  return globalIdx <= doneCount;
}

function isChestOpenedForLevel(unitId, levelNum = state.difficultyLevel) {
  if (state.openedChests[`${unitId}-lv${levelNum}`]) return true;
  if (levelNum === 1 && state.openedChests[unitId]) return true;
  return false;
}

function loadState() {
  try {
    const raw =
      localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const base = createDefaultState();
    const completedLessons = parsed.completedLessons || {};
    const maxUnlocked = getMaxUnlockedDifficultyLevel(completedLessons);
    const requestedLv = Math.min(4, Math.max(1, Number(parsed.difficultyLevel) || 1));

    const merged = {
      ...base,
      ...parsed,
      completedLessons,
      difficultyLevel: Math.min(requestedLv, maxUnlocked),
      settings: { ...base.settings, ...(parsed.settings || {}) },
    };
    delete merged.learnerName;

    if (!MASCOTS.some((m) => m.id === merged.mascotId)) {
      merged.mascotId = 'panda';
    }

    if (merged.lastPlayDate && merged.lastPlayDate !== getTodayISO()) {
      merged.dailyXp = 0;
    }
    return merged;
  } catch {
    return createDefaultState();
  }
}

state = loadState();

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

function getLevelMeta(levelNum = state.difficultyLevel) {
  return DIFFICULTY_LEVELS.find((l) => l.id === Number(levelNum)) || DIFFICULTY_LEVELS[0];
}

function announce(message) {
  const region = document.getElementById('a11y-announcer');
  if (!region) return;
  region.textContent = '';
  window.setTimeout(() => {
    region.textContent = message;
  }, 40);
}

function escapeHTML(str) {
  return String(str ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function speakWord(text, forceSlow = false) {
  speakEnglish(text, {
    slow: forceSlow,
    defaultSlow: state.settings.slowDefault,
  });
}

function applyGlobalSettingsToDOM() {
  document.body.classList.toggle('uppercase-mode', Boolean(state.settings.uppercase));
  setSoundEnabled(state.settings.soundFx);
  setPreferredVoiceURI(state.settings.voiceURI);
}

function renderActiveMascot({ mood = 'happy', accessory = state.equippedAccessory, size = 76 } = {}) {
  return renderMascotSVG({
    mascot: state.mascotId,
    mood,
    accessory,
    size,
    decorative: true,
  });
}

function renderMascotPickerButtons(svgSize = 38) {
  return MASCOTS.map((m) => {
    const active = m.id === state.mascotId;
    return `
      <button
        type="button"
        class="menu-mascot-btn ${active ? 'is-active' : ''}"
        data-pick-mascot="${m.id}"
        aria-pressed="${active}"
      >
        <span aria-hidden="true">
          ${renderMascotSVG({
            mascot: m.id,
            mood: active ? 'cheering' : 'happy',
            accessory: state.equippedAccessory,
            size: svgSize,
            decorative: true,
          })}
        </span>
        <span>${escapeHTML(m.name)}</span>
      </button>
    `;
  }).join('');
}

function syncHeader() {
  const avatarEl = document.getElementById('header-mascot-avatar');
  if (avatarEl) {
    avatarEl.innerHTML = renderActiveMascot({
      mood: 'happy',
      accessory: state.equippedAccessory,
      size: 36,
    });
  }
  const xpEl = document.getElementById('stat-xp-val');
  if (xpEl) xpEl.textContent = String(state.xp);
}

function navigateWithTransition(pageTitle, renderCallback) {
  document.title = `${pageTitle} | Habla Inglés`;
  const focusMainHeading = () => {
    const heading = document.getElementById('main-heading');
    if (heading) heading.focus({ preventScroll: false });
  };

  if (!document.startViewTransition) {
    renderCallback();
    focusMainHeading();
    return;
  }

  const transition = document.startViewTransition(() => {
    renderCallback();
  });
  transition.finished.finally(() => {
    focusMainHeading();
  });
}

/* ==========================================================================
   Menú Principal Unificado (☰) y Opciones de Ejercicio (⋯)
   ========================================================================== */

function syncMenuMascotPicker() {
  const meta = getMascotMeta(state.mascotId);
  const nameEl = document.getElementById('menu-mascot-name');
  if (nameEl) nameEl.textContent = `${meta.emoji} ${meta.name}`;
  const rowEl = document.getElementById('menu-mascots-row');
  if (rowEl) rowEl.innerHTML = renderMascotPickerButtons(38);
}

function openUnifiedMenu() {
  const dlg = document.getElementById('menu-dialog');
  document.getElementById('menu-streak-val').textContent = String(state.streak);
  document.getElementById('menu-xp-val').textContent = String(state.xp);
  document.getElementById('menu-gems-val').textContent = String(state.gems);
  document.getElementById('menu-hearts-val').textContent = String(state.hearts);

  syncMenuMascotPicker();

  const isSlow = Boolean(state.settings.slowDefault);
  const paceBtn = document.getElementById('menu-pace-btn');
  paceBtn.setAttribute('aria-pressed', String(isSlow));
  document.getElementById('menu-pace-icon').textContent = isSlow ? '🐢' : '🔊';
  document.getElementById('menu-pace-label').textContent = isSlow
    ? 'Voz: Despacio'
    : 'Voz: Normal';

  const activeProg = getLevelProgress(state.difficultyLevel);
  const progTextEl = document.getElementById('menu-level-progress-text');
  if (progTextEl) {
    progTextEl.textContent = `${activeProg.doneCount}/${activeProg.totalCount} misiones`;
  }

  const lvGrid = document.getElementById('menu-levels-grid');
  lvGrid.innerHTML = DIFFICULTY_LEVELS.map((d) => {
    const unlocked = isDifficultyLevelUnlocked(d.id);
    const prog = getLevelProgress(d.id);
    const completed = unlocked && prog.isComplete;
    const active = d.id === state.difficultyLevel;

    let stateClass = '';
    if (!unlocked) stateClass = 'is-locked';
    else if (active) stateClass = 'is-active';
    else if (completed) stateClass = 'is-completed';

    const icon = !unlocked ? '🔒' : completed ? '✓' : d.icon;
    const subText = !unlocked
      ? `Completa Nivel ${d.id - 1}`
      : completed
      ? `${d.name} · Completado`
      : `${d.name}${active ? ' · Activo' : ''}`;

    return `
      <button
        type="button"
        class="menu-level-btn ${stateClass}"
        data-menu-level="${d.id}"
        aria-pressed="${active}"
        ${unlocked ? '' : 'disabled'}
      >
        <span class="menu-lv-icon" aria-hidden="true">${icon}</span>
        <span class="menu-lv-text">
          <span class="menu-lv-num">${escapeHTML(d.shortLabel)}</span>
          <span class="menu-lv-name">${escapeHTML(subText)}</span>
        </span>
      </button>
    `;
  }).join('');

  document.querySelectorAll('[data-menu-nav]').forEach((btn) => {
    btn.classList.toggle('is-current', btn.dataset.menuNav === currentTab);
  });

  dlg.showModal();
}

function openLessonToolsDialog() {
  if (!activeSession) return;
  const ex = activeSession.queue[activeSession.currentIndex];
  const st = activeSession.stepState;
  const lvMeta = getLevelMeta(activeSession.difficultyLevel);

  const audioText =
    ex.target?.en || ex.sequenceEn || ex.storyEn || ex.dialogue?.leoPromptEn || '';
  const hintAnswer = ex.target?.en || ex.dialogue?.answerEn || '';
  const isSpeakingEx =
    ex.type === 'echo-speak' || ex.type === 'pic-speak' || ex.type === 'oral-dialogue';
  const canRecordSelf = isVoicePlaybackRecorderSupported() && isSpeakingEx;

  const actions = [];

  if (audioText) {
    actions.push(`
      <button type="button" class="btn-3d btn-blue btn-sm" data-tool-slow="${escapeHTML(audioText)}">
        🐢 Escuchar muy despacio
      </button>
    `);
  }

  if (
    hintAnswer &&
    (ex.type === 'pic-speak' || ex.type === 'oral-dialogue') &&
    st.status === 'answering'
  ) {
    actions.push(`
      <button type="button" class="btn-3d btn-secondary btn-sm" data-tool-hint="${escapeHTML(hintAnswer)}">
        👂 Ver y oír pista
      </button>
    `);
  }

  if (
    ex.type === 'story-comprehension' &&
    ex.allowTranscriptHint !== false &&
    !st.storyTranscriptShown
  ) {
    actions.push(`
      <button type="button" class="btn-3d btn-secondary btn-sm" id="tool-show-story-btn">
        📖 Mostrar texto de la historia
      </button>
    `);
  }

  if (canRecordSelf && st.status === 'answering') {
    actions.push(`
      <button type="button" class="btn-3d btn-secondary btn-sm" id="tool-record-self-btn">
        🎤 Grabar mi voz (2 s)
      </button>
    `);
  }

  if (st.hasSelfRecording || getLastRecordedAudioUrl()) {
    actions.push(`
      <button type="button" class="btn-3d btn-secondary btn-sm" id="tool-play-self-btn">
        🔁 Oír mi grabación
      </button>
    `);
  }

  if (isSpeakingEx && st.status === 'answering') {
    actions.push(`
      <button type="button" class="btn-3d btn-secondary btn-sm" id="tool-cant-speak-btn">
        🤫 No puedo hablar ahora
      </button>
    `);
  }

  actions.push(`
    <div class="menu-stats-bar" style="margin:4px 0 0;">
      <span>${lvMeta.icon} ${escapeHTML(lvMeta.shortLabel)} (${escapeHTML(lvMeta.name)})</span>
      <span>❤️ ${state.hearts}/5</span>
    </div>
  `);

  document.getElementById('lesson-tools-body').innerHTML = actions.join('');
  document.getElementById('lesson-tools-dialog').showModal();
}

/* ==========================================================================
   Vista 1: Mapa con Desbloqueo en Orden y Colores Semánticos Claros
   ========================================================================== */

function renderLearnView() {
  document.body.classList.remove('in-lesson');
  syncHeader();

  const main = document.getElementById('main-content');
  const lv = state.difficultyLevel;
  const lvMeta = getLevelMeta(lv);
  const { doneCount } = getLevelProgress(lv);
  const offsets = ['', 'offset-right', '', 'offset-left'];
  const shortStepNames = ['Escucha', 'Habla', 'Conversa', 'Jefe'];

  const unitsHTML = UNITS.map((unit, uIdx) => {
    const unitStartGlobal = uIdx * LESSON_META.length;
    const unitEndGlobal = unitStartGlobal + LESSON_META.length - 1;
    const unitUnlocked = doneCount >= unitStartGlobal;
    const unitCompleted = doneCount > unitEndGlobal;
    const unitDoneLessons = Math.max(
      0,
      Math.min(LESSON_META.length, doneCount - unitStartGlobal)
    );

    const chestReady = unitCompleted;
    const chestOpened = isChestOpenedForLevel(unit.id, lv);

    const bannerStateClass = unitCompleted
      ? 'is-completed-unit'
      : unitUnlocked
      ? 'is-current-unit'
      : 'is-locked-unit';

    const progressPillHTML = !unitUnlocked
      ? `🔒 0/${LESSON_META.length}`
      : unitCompleted
      ? `✓ ${LESSON_META.length}/${LESSON_META.length}`
      : `${unitDoneLessons}/${LESSON_META.length} ⭐`;

    const lessonsNodesHTML = LESSON_META.map((meta, idx) => {
      const globalIdx = unitStartGlobal + idx;
      const isDone = globalIdx < doneCount;
      const isCurrent = globalIdx === doneCount;
      const isLocked = globalIdx > doneCount;

      const stateClass = isDone
        ? 'is-completed'
        : isCurrent
        ? 'is-current'
        : 'is-locked';

      const nodeIcon = isDone ? '✓' : isLocked ? '🔒' : meta.icon;
      const statusLabel = isDone
        ? ' (Completada)'
        : isLocked
        ? ' (Bloqueada: completa el paso anterior)'
        : ' (Disponible)';

      return `
        <div class="path-step-wrap ${offsets[idx % offsets.length]}">
          ${isCurrent ? `<div class="next-badge-callout" aria-hidden="true">¡JUGAR! 👇</div>` : ''}
          <button
            type="button"
            class="path-node-btn ${stateClass}"
            data-start-unit="${unit.id}"
            data-start-lesson="${idx}"
            ${isLocked ? 'disabled' : ''}
            aria-label="${escapeHTML(unit.title)}, ${escapeHTML(meta.title)}${statusLabel}"
          >
            <span class="node-icon-halo" aria-hidden="true">${nodeIcon}</span>
          </button>
          <span class="path-node-caption ${isLocked ? 'is-locked-caption' : ''}">
            ${shortStepNames[idx] || escapeHTML(meta.title)}
          </span>
        </div>
      `;
    }).join('');

    const showChestCallout = chestReady && !chestOpened;
    const chestStateClass = chestOpened
      ? 'is-completed'
      : chestReady
      ? 'is-chest-ready'
      : 'is-locked';

    const chestIcon = chestOpened ? '✓' : chestReady ? '🎁' : '🔒';

    const chestNodeHTML = `
      <div class="path-step-wrap">
        ${showChestCallout ? `<div class="next-badge-callout" aria-hidden="true">¡PREMIO! 🎁</div>` : ''}
        <button
          type="button"
          class="path-node-btn is-chest ${chestStateClass}"
          data-chest-unit="${unit.id}"
          ${chestReady ? '' : 'disabled'}
          aria-label="Cofre de ${escapeHTML(unit.title)}${
      chestOpened ? ' (Abierto)' : chestReady ? ' (Listo para abrir)' : ' (Bloqueado)'
    }"
        >
          <span class="node-icon-halo" aria-hidden="true">${chestIcon}</span>
        </button>
        <span class="path-node-caption ${chestReady ? '' : 'is-locked-caption'}">Cofre</span>
      </div>
    `;

    return `
      <section class="unit-section ${!unitUnlocked ? 'is-unit-locked' : ''}">
        <div class="unit-banner ${bannerStateClass}">
          <div class="unit-banner-info">
            <span class="unit-big-emoji" aria-hidden="true">${renderCardVisual(unit, 'spot-img-unit')}</span>
            <h2 class="unit-heading">${unit.number}. ${escapeHTML(unit.title)}</h2>
          </div>
          <span class="unit-progress-pill">${progressPillHTML}</span>
        </div>
        <div class="winding-path">
          ${lessonsNodesHTML}
          ${chestNodeHTML}
        </div>
      </section>
    `;
  }).join('');

  main.innerHTML = `
    <h1 id="main-heading" class="visually-hidden" tabindex="-1">
      Mapa de misiones (${escapeHTML(lvMeta.shortLabel)} ${escapeHTML(lvMeta.name)})
    </h1>
    <div class="units-stack">
      ${unitsHTML}
    </div>
  `;
}

/* ==========================================================================
   Vista 2: Tarjetas de Voz y Pegatinas (desde ☰ Menú)
   ========================================================================== */

function getAllWordsAndPhrases() {
  return UNITS.flatMap((unit) => [
    ...unit.words.map((w) => ({ ...w, unitId: unit.id })),
    ...(unit.phrases || []).map((p) => ({ ...p, unitId: unit.id })),
  ]);
}

function renderWordsView() {
  document.body.classList.remove('in-lesson');
  syncHeader();

  const main = document.getElementById('main-content');
  const allItems = getAllWordsAndPhrases();
  const visibleItems =
    wordsUnitFilter === 'all'
      ? allItems
      : allItems.filter((w) => w.unitId === wordsUnitFilter);

  const stickersHTML = UNITS.map((unit) => {
    const unlocked = state.unlockedStickers.includes(unit.sticker.id);
    return `
      <div class="sticker-slot ${unlocked ? 'is-unlocked' : ''}">
        <span class="sticker-emoji" aria-hidden="true">${renderCardVisual(unit, 'spot-img-xs', { lazy: true })}</span>
        <span class="sticker-name">${escapeHTML(unit.sticker.name)}</span>
      </div>
    `;
  }).join('');

  const filterButtonsHTML = [
    { id: 'all', label: 'Todas' },
    ...UNITS.map((u) => ({ id: u.id, label: `${u.number}. ${u.title}` })),
  ]
    .map(
      (f) => `
        <button
          type="button"
          class="filter-pill ${wordsUnitFilter === f.id ? 'is-selected' : ''}"
          data-filter-unit="${f.id}"
          aria-pressed="${wordsUnitFilter === f.id}"
        >
          ${escapeHTML(f.label)}
        </button>
      `
    )
    .join('');

  const micAvailable = isSpeechRecognitionSupported();

  const cardsHTML = visibleItems
    .map((word) => {
      const spoken = state.spokenWords.includes(word.id);
      const isListeningThis = studioListeningWordId === word.id;
      const feedbackMsg = studioFeedbackByWord[word.id] || '';

      return `
        <article class="vocab-card ${spoken ? 'is-spoken' : ''}">
          ${spoken ? `<span class="spoken-star-badge" aria-label="Pronunciada">✓</span>` : ''}
          <div class="vocab-visual" aria-hidden="true">
            ${renderCardVisual(word, 'spot-img-sm', { lazy: true })}
          </div>
          <div class="word-en-title" lang="en">${escapeHTML(word.en)}</div>
          <div class="word-phonetic">/${escapeHTML(word.phonetic)}/</div>
          <div class="word-es">${escapeHTML(word.es)}</div>
          <div class="vocab-audio-btns">
            <button
              type="button"
              class="mini-audio-btn"
              data-speak-word="${escapeHTML(word.en)}"
              data-speak-slow="false"
              aria-label="Escuchar ${escapeHTML(word.en)}"
            >
              🔊
            </button>
            <button
              type="button"
              class="mini-audio-btn"
              data-speak-word="${escapeHTML(word.en)}"
              data-speak-slow="true"
              aria-label="Escuchar ${escapeHTML(word.en)} despacio"
            >
              🐢
            </button>
            ${
              micAvailable
                ? `
                  <button
                    type="button"
                    class="mini-audio-btn mini-mic-btn ${isListeningThis ? 'is-listening' : ''}"
                    data-studio-mic="${word.id}"
                    data-studio-en="${escapeHTML(word.en)}"
                    aria-label="Decir ${escapeHTML(word.en)}"
                  >
                    ${isListeningThis ? '🎙️...' : '🎙️'}
                  </button>
                `
                : ''
            }
          </div>
          ${
            feedbackMsg
              ? `<div class="vocab-card-feedback">${escapeHTML(feedbackMsg)}</div>`
              : ''
          }
        </article>
      `;
    })
    .join('');

  main.innerHTML = `
    <div class="subview-topbar">
      <h1 id="main-heading" class="subview-title" tabindex="-1">🎙️ Tarjetas y Pegatinas</h1>
      <button type="button" class="btn-3d btn-secondary btn-sm" data-back-map="true">
        ← Mapa
      </button>
    </div>

    <section class="stickers-showcase" aria-labelledby="stickers-heading">
      <h2 id="stickers-heading" class="stickers-title">
        🏅 Pegatinas (${state.unlockedStickers.length}/${UNITS.length})
      </h2>
      <div class="stickers-grid">${stickersHTML}</div>
    </section>

    <div class="filter-pills" role="group" aria-label="Filtrar por unidad">
      ${filterButtonsHTML}
    </div>
    <div class="vocab-grid">${cardsHTML}</div>
  `;
}

/* ==========================================================================
   Vista 3: Mascota Independiente y Armario (desde ☰ Menú)
   ========================================================================== */

function renderShopView() {
  document.body.classList.remove('in-lesson');
  syncHeader();

  const main = document.getElementById('main-content');
  const mascotMeta = getMascotMeta(state.mascotId);
  const equippedItem =
    SHOP_ITEMS.find((i) => i.id === state.equippedAccessory) || SHOP_ITEMS[0];

  const itemsHTML = SHOP_ITEMS.map((item) => {
    const owned = state.ownedAccessories.includes(item.id);
    const equipped = state.equippedAccessory === item.id;
    const canAfford = state.gems >= item.cost;

    let actionBtnHTML = '';
    if (equipped) {
      actionBtnHTML = `<button type="button" class="btn-3d btn-primary btn-sm" disabled>✓ Puesto</button>`;
    } else if (owned) {
      actionBtnHTML = `<button type="button" class="btn-3d btn-secondary btn-sm" data-equip-item="${item.id}">Poner</button>`;
    } else {
      actionBtnHTML = `
        <button type="button" class="btn-3d btn-blue btn-sm" data-buy-item="${item.id}" ${
        canAfford ? '' : 'disabled'
      }>
          💎 ${item.cost}
        </button>
      `;
    }

    return `
      <article class="shop-card ${equipped ? 'is-equipped' : ''}">
        <div aria-hidden="true">
          ${renderActiveMascot({ mood: 'happy', accessory: item.id, size: 74 })}
        </div>
        <h2 class="shop-item-title">${item.emoji} ${escapeHTML(item.name)}</h2>
        ${actionBtnHTML}
      </article>
    `;
  }).join('');

  main.innerHTML = `
    <div class="subview-topbar">
      <h1 id="main-heading" class="subview-title" tabindex="-1">🎭 Mascota y Armario</h1>
      <button type="button" class="btn-3d btn-secondary btn-sm" data-back-map="true">
        ← Mapa
      </button>
    </div>

    <section class="shop-mascots-card" aria-labelledby="pick-mascot-heading">
      <h2 id="pick-mascot-heading" class="shop-mascots-title">
        Elige tu mascota guía (${escapeHTML(mascotMeta.name)})
      </h2>
      <div class="shop-mascots-grid" role="group" aria-label="Elegir mascota guía">
        ${renderMascotPickerButtons(46)}
      </div>
    </section>

    <div class="shop-stage">
      <div class="shop-leo-preview">
        <div aria-hidden="true">
          ${renderActiveMascot({ mood: 'cheering', accessory: state.equippedAccessory, size: 84 })}
        </div>
        <div>
          <strong>${escapeHTML(mascotMeta.name)}</strong>
          <div style="font-size:0.9rem;color:var(--ink-700);font-weight:800;">
            ${escapeHTML(equippedItem.name)}
          </div>
        </div>
      </div>
      <span class="reward-pill">💎 ${state.gems}</span>
    </div>

    <div class="shop-items-grid">${itemsHTML}</div>
  `;
}

/* ==========================================================================
   Vista 4: Pantallas de Ejercicio Minimalistas con Ilustraciones Transparentes
   ========================================================================== */

function startLesson(unitId, lessonIndex, isHeartPractice = false) {
  const lv = state.difficultyLevel;
  if (!isHeartPractice && !isLessonUnlocked(unitId, lessonIndex, lv)) {
    return;
  }

  const unit = UNITS.find((u) => u.id === unitId) || UNITS[0];
  const exercises = isHeartPractice
    ? buildHeartPracticeExercises(state.learnedWords, lv)
    : buildLessonExercises(unit.id, lessonIndex, lv);

  const textsToPreload = [];
  for (const ex of exercises) {
    if (ex.target?.en) textsToPreload.push(ex.target.en);
    if (ex.sequenceEn) textsToPreload.push(ex.sequenceEn);
    if (ex.storyEn) textsToPreload.push(ex.storyEn);
    if (ex.dialogue?.leoPromptEn) textsToPreload.push(ex.dialogue.leoPromptEn);
    if (ex.dialogue?.answerEn) textsToPreload.push(ex.dialogue.answerEn);
    for (const opt of ex.audioOptions || []) textsToPreload.push(opt.en);
    for (const snd of ex.leftAudios || []) textsToPreload.push(snd.en);
  }
  preloadAudioTexts(textsToPreload);
  preloadLessonCardImages(exercises);

  activeSession = {
    unit,
    lessonIndex,
    difficultyLevel: lv,
    isHeartPractice,
    queue: exercises,
    totalInitial: exercises.length,
    currentIndex: 0,
    firstTryCorrect: 0,
    mistakesCount: 0,
    practicedWordIds: new Set(),
    spokenWordIds: new Set(),
    stepState: createEmptyStepState(exercises[0]),
  };

  navigateWithTransition(unit.title, () => {
    renderActiveExercise();
  });
}

function createEmptyStepState(exercise) {
  return {
    status: 'answering',
    selectedOptionId: null,
    sequencePickedIds: [],
    matchedIds: [],
    selectedAudioId: null,
    selectedMeaningId: null,
    mismatchPair: null,
    spokenSuccess: false,
    hintRevealed: false,
    storyTranscriptShown: false,
    isListeningMic: false,
    isRecordingSelf: false,
    hasSelfRecording: false,
    micFeedback: '',
    feedbackTitle: '',
    feedbackDetail: '',
    autoSpokenOnce: false,
    isRetry: Boolean(exercise && exercise.isRetry),
  };
}

function renderSoundWaves(active = false) {
  return `
    <span class="sound-waves ${active ? 'is-active' : ''}" aria-hidden="true">
      <span></span><span></span><span></span><span></span>
    </span>
  `;
}

function getShortHeadingForExercise(ex) {
  switch (ex.type) {
    case 'listen-pic':
      return 'Escucha y elige';
    case 'pick-sound':
      return '¿Cuál suena así?';
    case 'echo-speak':
      return 'Escucha y repítelo';
    case 'pic-speak':
      return 'Dilo en inglés';
    case 'oral-dialogue':
      return 'Escucha y responde';
    case 'audio-pairs':
      return 'Escucha y une';
    case 'audio-sequence':
      return 'Ponlos en orden';
    case 'story-comprehension':
      return ex.promptTitle;
    default:
      return ex.promptTitle;
  }
}

function renderMascotSpeakerRow(englishText, labelText = '', mood = 'happy') {
  return `
    <div class="leo-audio-bar">
      <div aria-hidden="true">
        ${renderActiveMascot({ mood, accessory: state.equippedAccessory, size: 66 })}
      </div>
      <button
        type="button"
        class="speaker-pill-btn"
        data-speak-word="${escapeHTML(englishText)}"
        data-speak-slow="false"
        aria-label="Escuchar audio en inglés"
      >
        <span aria-hidden="true">🔊</span>
        ${renderSoundWaves(isMascotSpeaking)}
        ${labelText ? `<span class="bubble-written-en" lang="en">${escapeHTML(labelText)}</span>` : '<span>Escuchar</span>'}
      </button>
    </div>
  `;
}

function renderActiveExercise() {
  if (!activeSession) return;
  document.body.classList.add('in-lesson');

  const ex = activeSession.queue[activeSession.currentIndex];
  const st = activeSession.stepState;
  const completedSteps = activeSession.currentIndex;
  const totalSteps = activeSession.queue.length;
  const main = document.getElementById('main-content');

  let bodyHTML = '';
  if (ex.type === 'listen-pic') bodyHTML = renderListenPicBody(ex, st);
  else if (ex.type === 'pick-sound') bodyHTML = renderPickSoundBody(ex, st);
  else if (ex.type === 'echo-speak') bodyHTML = renderEchoSpeakBody(ex, st);
  else if (ex.type === 'pic-speak') bodyHTML = renderPicSpeakBody(ex, st);
  else if (ex.type === 'oral-dialogue') bodyHTML = renderOralDialogueBody(ex, st);
  else if (ex.type === 'audio-pairs') bodyHTML = renderAudioPairsBody(ex, st);
  else if (ex.type === 'audio-sequence') bodyHTML = renderAudioSequenceBody(ex, st);
  else if (ex.type === 'story-comprehension') bodyHTML = renderStoryComprehensionBody(ex, st);

  const canSubmit = isCurrentStepReadyToSubmit(ex, st);
  const dockHTML = renderBottomDock(ex, st, canSubmit);

  main.innerHTML = `
    <div class="lesson-topbar">
      <button
        type="button"
        class="lesson-icon-btn"
        id="lesson-quit-trigger"
        aria-label="Salir al mapa"
      >
        ✕
      </button>
      <div class="lesson-progress-wrap">
        <progress
          class="lesson-progress-bar"
          value="${completedSteps}"
          max="${totalSteps}"
          aria-label="Progreso: ${completedSteps + 1} de ${totalSteps}"
        ></progress>
      </div>
      <button
        type="button"
        class="lesson-icon-btn"
        id="lesson-tools-trigger"
        aria-label="Ayuda y opciones de audio"
      >
        ⋯
      </button>
    </div>

    <section class="exercise-card">
      <h1 id="main-heading" class="exercise-heading" tabindex="-1">
        ${escapeHTML(getShortHeadingForExercise(ex))}
      </h1>
      ${bodyHTML}
    </section>

    ${dockHTML}
  `;

  if (st.status === 'answering' && !st.autoSpokenOnce) {
    st.autoSpokenOnce = true;
    if (ex.type === 'listen-pic' || ex.type === 'echo-speak') {
      speakWord(ex.target.en, false);
    } else if (ex.type === 'oral-dialogue') {
      speakWord(ex.dialogue.leoPromptEn, false);
    } else if (ex.type === 'audio-sequence') {
      speakWord(ex.sequenceEn, false);
    } else if (ex.type === 'story-comprehension') {
      speakWord(ex.storyEn, false);
    }
  }
}

/* 1) Escucha y elige (siempre con ilustración + palabra escrita) */
function renderListenPicBody(ex, st) {
  const mascotMood =
    st.status === 'correct' ? 'cheering' : st.status === 'encourage' ? 'encouraging' : 'happy';
  const hasSix = ex.options.length >= 6;
  const showEnglishNow = ex.showPromptEn || st.status !== 'answering';

  const optionsHTML = ex.options
    .map((opt) => {
      const selected = st.selectedOptionId === opt.id;
      let statusClass = selected ? 'is-selected' : '';
      let isCorrectOpt = false;
      if (st.status !== 'answering') {
        if (opt.id === ex.target.id) {
          statusClass = 'is-correct';
          isCorrectOpt = true;
        } else if (selected) {
          statusClass = 'is-wrong';
        }
      }

      return `
        <button
          type="button"
          class="picture-option-btn ${statusClass}"
          data-pick-option="${opt.id}"
          ${st.status !== 'answering' ? 'disabled' : ''}
          aria-pressed="${selected}"
        >
          <span class="option-illustration" aria-hidden="true">
            ${renderCardVisual(opt, 'spot-img-md')}
          </span>
          <span class="option-written-label">${escapeHTML(opt.es)}</span>
          ${
            st.status !== 'answering'
              ? `<span class="option-en-sub" lang="en">${isCorrectOpt ? '✓ ' : ''}${escapeHTML(opt.en)}</span>`
              : ''
          }
        </button>
      `;
    })
    .join('');

  return `
    ${renderMascotSpeakerRow(ex.target.en, showEnglishNow ? ex.target.en : '', mascotMood)}
    <div class="options-grid-pictures ${hasSix ? 'has-six' : ''}" role="group" aria-label="Opciones">
      ${optionsHTML}
    </div>
  `;
}

/* 2) ¿Cuál suena así? (Todos los audios con color inicial neutro; azul = elegido, verde ✓ = correcto) */
function renderPickSoundBody(ex, st) {
  const hasFour = ex.audioOptions.length >= 4;
  const speakersHTML = ex.audioOptions
    .map((opt) => {
      const selected = st.selectedOptionId === opt.id;
      let statusClass = selected ? 'is-selected' : '';
      let isCorrectOpt = false;
      if (st.status !== 'answering') {
        if (opt.id === ex.target.id) {
          statusClass = 'is-correct';
          isCorrectOpt = true;
        } else if (selected) {
          statusClass = 'is-wrong';
        }
      }

      return `
        <button
          type="button"
          class="speaker-choice-card ${statusClass}"
          data-pick-speaker="${opt.id}"
          data-speaker-en="${escapeHTML(opt.en)}"
          ${st.status !== 'answering' ? 'disabled' : ''}
          aria-label="Audio ${opt.speakerNumber}"
          aria-pressed="${selected}"
        >
          <span class="speaker-disc" aria-hidden="true">${isCorrectOpt ? '✓' : '🔊'}</span>
          <span>Audio ${opt.speakerNumber}</span>
          ${
            st.status !== 'answering'
              ? `<span class="option-en-sub" lang="en">${escapeHTML(opt.en)}</span>`
              : ''
          }
        </button>
      `;
    })
    .join('');

  return `
    <div class="oral-scene-stage">
      <div class="scene-giant-emoji" aria-hidden="true">
        ${renderCardVisual(ex.target, 'spot-img-lg')}
      </div>
      <p class="scene-situation-es">${escapeHTML(ex.target.es)}</p>
    </div>

    <div class="three-speakers-grid ${hasFour ? 'has-four' : ''}" role="group" aria-label="Audios">
      ${speakersHTML}
    </div>
  `;
}

/* Control de Micrófono Limpio: únicamente el botón Hablar (respaldo solo si el navegador no soporta voz) */
function renderMicControlsHTML(st) {
  const micSupported = isSpeechRecognitionSupported();

  return `
    <div class="oral-mic-studio">
      ${
        micSupported
          ? `
            <button
              type="button"
              class="btn-3d btn-blue mic-hero-btn ${st.isListeningMic ? 'is-listening' : ''}"
              id="start-mic-btn"
              ${st.status !== 'answering' ? 'disabled' : ''}
            >
              ${st.isListeningMic ? '🎙️ Escuchando...' : '🎙️ Hablar'}
            </button>
          `
          : `
            <p class="mic-live-status">Tu navegador no incluye reconocimiento de voz</p>
            <button
              type="button"
              class="btn-3d btn-secondary mic-hero-btn"
              id="cant-speak-fallback-btn"
              ${st.status !== 'answering' ? 'disabled' : ''}
            >
              🤫 No puedo hablar ahora
            </button>
          `
      }
      ${st.micFeedback ? `<p class="mic-live-status">${escapeHTML(st.micFeedback)}</p>` : ''}
    </div>
  `;
}

/* 3) Escucha y repítelo */
function renderEchoSpeakBody(ex, st) {
  return `
    ${renderMascotSpeakerRow(ex.target.en, '', 'excited')}
    <div class="oral-scene-stage">
      <div class="scene-giant-emoji" aria-hidden="true">
        ${renderCardVisual(ex.target, 'spot-img-lg')}
      </div>
      <p class="scene-written-en" lang="en">${escapeHTML(ex.target.en)}</p>
      <p class="scene-situation-es">${escapeHTML(ex.target.es)}</p>
    </div>
    ${renderMicControlsHTML(st)}
  `;
}

/* 4) Dilo en inglés */
function renderPicSpeakBody(ex, st) {
  return `
    <div class="oral-scene-stage">
      <div class="scene-giant-emoji" aria-hidden="true">
        ${renderCardVisual(ex.target, 'spot-img-lg')}
      </div>
      <p class="scene-situation-es">${escapeHTML(ex.target.es)}</p>
      ${
        st.hintRevealed || st.status !== 'answering'
          ? `<p class="scene-written-en" lang="en">${escapeHTML(ex.target.en)}</p>`
          : ''
      }
    </div>
    ${renderMicControlsHTML(st)}
  `;
}

/* 5) Escucha y responde */
function renderOralDialogueBody(ex, st) {
  const d = ex.dialogue;
  const showPromptText = ex.showPromptEn || st.status !== 'answering';

  return `
    ${renderMascotSpeakerRow(d.leoPromptEn, showPromptText ? d.leoPromptEn : '', 'happy')}
    <div class="oral-scene-stage">
      <div class="scene-giant-emoji" aria-hidden="true">
        ${renderCardVisual(d, 'spot-img-lg')}
      </div>
      <p class="scene-situation-es">${escapeHTML(d.situationEs)}</p>
      ${
        st.hintRevealed || st.status !== 'answering'
          ? `<p class="scene-written-en" lang="en">${escapeHTML(d.answerEn)}</p>`
          : ''
      }
    </div>
    ${renderMicControlsHTML(st)}
  `;
}

/* 6) Escucha y une: AUDIOS A LA IZQUIERDA (primero escuchar) y SIGNIFICADOS A LA DERECHA.
      Todos empiezan en blanco neutro; seleccionado = azul; completado = verde con ✓. */
function renderAudioPairsBody(ex, st) {
  const matchedSet = new Set(st.matchedIds);

  const leftAudiosHTML = ex.leftAudios
    .map((snd, idx) => {
      const matched = matchedSet.has(snd.id);
      const active = st.selectedAudioId === snd.id;
      const mismatch = st.mismatchPair && st.mismatchPair.audio === snd.id;
      const num = snd.audioNumber || idx + 1;

      return `
        <button
          type="button"
          class="pair-btn ${matched ? 'is-matched' : ''} ${active ? 'is-active' : ''} ${
        mismatch ? 'is-mismatch' : ''
      }"
          data-pair-audio="${snd.id}"
          data-pair-en="${escapeHTML(snd.en)}"
          ${matched ? 'disabled' : ''}
          aria-pressed="${active}"
        >
          <span class="pair-audio-disc" aria-hidden="true">${matched ? '✓' : '🔊'}</span>
          <span class="pair-written-label" ${matched ? 'lang="en"' : ''}>
            ${escapeHTML(matched ? snd.en : `Audio ${num}`)}
          </span>
        </button>
      `;
    })
    .join('');

  const rightMeaningsHTML = ex.rightPictures
    .map((pic) => {
      const matched = matchedSet.has(pic.id);
      const active = st.selectedMeaningId === pic.id;
      const mismatch = st.mismatchPair && st.mismatchPair.meaning === pic.id;

      return `
        <button
          type="button"
          class="pair-btn ${matched ? 'is-matched' : ''} ${active ? 'is-active' : ''} ${
        mismatch ? 'is-mismatch' : ''
      }"
          data-pair-meaning="${pic.id}"
          ${matched ? 'disabled' : ''}
          aria-pressed="${active}"
        >
          ${matched ? `<span class="pair-check-mark" aria-hidden="true">✓</span>` : ''}
          <span class="pair-pic-emoji" aria-hidden="true">${renderCardVisual(pic, 'spot-img-xs')}</span>
          <span class="pair-written-label">${escapeHTML(pic.es)}</span>
        </button>
      `;
    })
    .join('');

  return `
    <div class="pairs-columns">
      <div class="pairs-col" role="group" aria-label="Audios para escuchar">${leftAudiosHTML}</div>
      <div class="pairs-col" role="group" aria-label="Significados">${rightMeaningsHTML}</div>
    </div>
  `;
}

/* 7) Ponlos en orden (Cadena de 3 sonidos) */
function renderAudioSequenceBody(ex, st) {
  const slotsHTML = [0, 1, 2]
    .map((slotIdx) => {
      const pickedId = st.sequencePickedIds[slotIdx];
      const item = pickedId ? ex.cardPool.find((c) => c.id === pickedId) : null;
      if (!item) {
        return `
          <div class="sequence-slot">
            <span class="sequence-slot-num">${slotIdx + 1}º</span>
          </div>
        `;
      }
      return `
        <button
          type="button"
          class="sequence-slot is-filled"
          data-seq-remove="${slotIdx}"
          ${st.status !== 'answering' ? 'disabled' : ''}
          aria-label="Quitar ${escapeHTML(item.es)}"
        >
          <span class="sequence-slot-emoji" aria-hidden="true">${renderCardVisual(item, 'spot-img-slot')}</span>
          <span class="sequence-slot-label">${escapeHTML(item.es)}</span>
        </button>
      `;
    })
    .join('');

  const poolHTML = ex.cardPool
    .map((card) => {
      const usedIdx = st.sequencePickedIds.indexOf(card.id);
      const isUsed = usedIdx !== -1;
      const isFull = st.sequencePickedIds.length >= 3;
      return `
        <button
          type="button"
          class="picture-option-btn ${isUsed ? 'is-selected' : ''}"
          data-seq-add="${card.id}"
          ${isUsed || isFull || st.status !== 'answering' ? 'disabled' : ''}
        >
          <span class="option-illustration" aria-hidden="true">
            ${renderCardVisual(card, 'spot-img-md')}
          </span>
          <span class="option-written-label">${escapeHTML(card.es)}</span>
        </button>
      `;
    })
    .join('');

  return `
    ${renderMascotSpeakerRow(ex.sequenceEn, st.status !== 'answering' ? ex.sequenceEn : '', 'excited')}
    <div class="sequence-slots-row" role="group" aria-label="Orden">${slotsHTML}</div>
    <div class="options-grid-pictures has-six" role="group" aria-label="Tarjetas">${poolHTML}</div>
  `;
}

/* 8) Detective de Historias */
function renderStoryComprehensionBody(ex, st) {
  const showTranscript = st.storyTranscriptShown || st.status !== 'answering';

  const optionsHTML = ex.options
    .map((opt) => {
      const selected = st.selectedOptionId === opt.id;
      let statusClass = selected ? 'is-selected' : '';
      if (st.status !== 'answering') {
        if (opt.correct) statusClass = 'is-correct';
        else if (selected) statusClass = 'is-wrong';
      }

      return `
        <button
          type="button"
          class="picture-option-btn ${statusClass}"
          data-pick-option="${opt.id}"
          ${st.status !== 'answering' ? 'disabled' : ''}
          aria-pressed="${selected}"
        >
          <span class="option-illustration" aria-hidden="true">
            ${renderCardVisual(opt, 'spot-img-md')}
          </span>
          <span class="option-written-label">${escapeHTML(opt.es)}</span>
        </button>
      `;
    })
    .join('');

  return `
    ${renderMascotSpeakerRow(ex.storyEn, 'Historia', 'thinking')}
    ${
      showTranscript
        ? `<p class="story-transcript-box" lang="en">"${escapeHTML(ex.storyEn)}"</p>`
        : ''
    }
    <div class="options-grid-pictures" role="group" aria-label="Respuestas">${optionsHTML}</div>
  `;
}

function isCurrentStepReadyToSubmit(ex, st) {
  if (st.status !== 'answering') return true;
  if (
    ex.type === 'listen-pic' ||
    ex.type === 'pick-sound' ||
    ex.type === 'story-comprehension'
  ) {
    return Boolean(st.selectedOptionId);
  }
  if (ex.type === 'audio-sequence') {
    return st.sequencePickedIds.length === 3;
  }
  if (ex.type === 'echo-speak' || ex.type === 'pic-speak' || ex.type === 'oral-dialogue') {
    return st.spokenSuccess;
  }
  if (ex.type === 'audio-pairs') {
    return st.matchedIds.length === ex.pairsCount;
  }
  return false;
}

function renderBottomDock(ex, st, canSubmit) {
  if (st.status === 'answering') {
    if (
      ex.type === 'audio-pairs' ||
      ex.type === 'echo-speak' ||
      ex.type === 'pic-speak' ||
      ex.type === 'oral-dialogue'
    ) {
      return '';
    }

    return `
      <div class="lesson-bottom-dock">
        <div class="dock-inner">
          <button
            type="button"
            class="btn-3d btn-primary dock-cta"
            id="check-answer-btn"
            ${canSubmit ? '' : 'disabled'}
          >
            Comprobar
          </button>
        </div>
      </div>
    `;
  }

  const isCorrect = st.status === 'correct';
  return `
    <div class="lesson-bottom-dock ${isCorrect ? 'is-correct-state' : 'is-encourage-state'}">
      <div class="dock-inner">
        <div class="dock-feedback">
          <span class="dock-feedback-icon" aria-hidden="true">${isCorrect ? '✓' : '👂'}</span>
          <div>
            <p class="dock-feedback-title">${escapeHTML(st.feedbackTitle)}</p>
            <p class="dock-feedback-detail">${st.feedbackDetail}</p>
          </div>
        </div>
        <button
          type="button"
          class="btn-3d ${isCorrect ? 'btn-primary' : 'btn-blue'} dock-cta"
          id="next-step-btn"
        >
          Continuar →
        </button>
      </div>
    </div>
  `;
}

function evaluateCurrentStep() {
  if (!activeSession) return;
  const ex = activeSession.queue[activeSession.currentIndex];
  const st = activeSession.stepState;
  if (st.status !== 'answering') return;

  let correct = false;
  let spokenEn = '';
  let detailHTML = '';

  if (ex.type === 'listen-pic' || ex.type === 'pick-sound') {
    correct = st.selectedOptionId === ex.target.id;
    spokenEn = ex.target.en;
    detailHTML = `${renderCardVisual(ex.target, 'spot-img-inline')} ${escapeHTML(
      ex.target.es
    )} = <strong lang="en">${escapeHTML(ex.target.en)}</strong>`;
    activeSession.practicedWordIds.add(ex.target.id);
  } else if (ex.type === 'echo-speak' || ex.type === 'pic-speak') {
    correct = true;
    spokenEn = ex.target.en;
    detailHTML = `<strong lang="en">${escapeHTML(ex.target.en)}</strong>`;
    activeSession.practicedWordIds.add(ex.target.id);
    activeSession.spokenWordIds.add(ex.target.id);
  } else if (ex.type === 'oral-dialogue') {
    correct = true;
    spokenEn = ex.dialogue.answerEn;
    detailHTML = `<strong lang="en">${escapeHTML(ex.dialogue.answerEn)}</strong>`;
  } else if (ex.type === 'audio-sequence') {
    correct = st.sequencePickedIds.join(',') === ex.expectedIds.join(',');
    spokenEn = ex.sequenceEn;
    detailHTML = `<strong lang="en">${escapeHTML(ex.sequenceEn)}</strong>`;
  } else if (ex.type === 'story-comprehension') {
    correct = st.selectedOptionId === ex.correctOption.id;
    spokenEn = ex.storyEn;
    detailHTML = `${renderCardVisual(ex.correctOption, 'spot-img-inline')} ${escapeHTML(
      ex.correctOption.es
    )}`;
  }

  if (correct) {
    st.status = 'correct';
    st.feedbackTitle = '¡Muy bien!';
    st.feedbackDetail = detailHTML;
    if (!st.isRetry) activeSession.firstTryCorrect += 1;
    playCorrect();
    announce('¡Muy bien!');
  } else {
    st.status = 'encourage';
    st.feedbackTitle = '¡Casi! Escucha:';
    st.feedbackDetail = detailHTML;
    activeSession.mistakesCount += 1;
    if (state.hearts > 1) {
      state.hearts -= 1;
      saveState();
    }
    activeSession.queue.push({ ...ex, isRetry: true });
    playEncourage();
    window.setTimeout(() => {
      if (activeSession && activeSession.stepState === st) {
        speakWord(spokenEn, true);
      }
    }, 420);
    announce('Escucha cómo suena.');
  }

  renderActiveExercise();
  document.getElementById('next-step-btn')?.focus();
}

function advanceLessonStep() {
  if (!activeSession) return;
  if (activeSpeechRecognizer) {
    try {
      activeSpeechRecognizer.abort();
    } catch {}
    activeSpeechRecognizer = null;
  }

  activeSession.currentIndex += 1;
  if (activeSession.currentIndex >= activeSession.queue.length) {
    completeLessonVictory();
    return;
  }

  const nextEx = activeSession.queue[activeSession.currentIndex];
  activeSession.stepState = createEmptyStepState(nextEx);
  renderActiveExercise();
  document.getElementById('main-heading')?.focus();
}

function completeLessonVictory() {
  const sess = activeSession;
  const lvMeta = getLevelMeta(sess.difficultyLevel);
  const earnedXp = sess.isHeartPractice ? 10 : lvMeta.xpReward;
  const earnedGems = sess.isHeartPractice ? 8 : lvMeta.gemsReward;

  const nextLv = sess.difficultyLevel + 1;
  const nextWasUnlockedBefore =
    nextLv <= 4 && isDifficultyLevelUnlocked(nextLv);

  const today = getTodayISO();
  if (state.lastPlayDate && state.lastPlayDate !== today) {
    const prev = new Date(state.lastPlayDate);
    const curr = new Date(today);
    const diffDays = Math.round((curr - prev) / 86400000);
    if (diffDays === 1) state.streak += 1;
    else if (diffDays > 1) state.streak = 1;
    state.dailyXp = 0;
  }
  state.lastPlayDate = today;

  state.xp += earnedXp;
  state.dailyXp += earnedXp;
  state.gems += earnedGems;

  if (sess.isHeartPractice) {
    state.hearts = 5;
  } else {
    markLessonDone(sess.unit.id, sess.lessonIndex, sess.difficultyLevel);
    state.hearts = Math.min(5, state.hearts + 1);
  }

  for (const wordId of sess.practicedWordIds) {
    if (!state.learnedWords.includes(wordId)) state.learnedWords.push(wordId);
  }
  for (const wordId of sess.spokenWordIds) {
    if (!state.spokenWords.includes(wordId)) state.spokenWords.push(wordId);
  }

  const justUnlockedNextLevel =
    nextLv <= 4 && !nextWasUnlockedBefore && isDifficultyLevelUnlocked(nextLv);

  saveState();
  playCelebration();

  navigateWithTransition('¡Completado!', () => {
    document.body.classList.add('in-lesson');
    const main = document.getElementById('main-content');
    main.innerHTML = `
      <section class="victory-card">
        <div aria-hidden="true">
          ${renderActiveMascot({ mood: 'cheering', accessory: state.equippedAccessory, size: 118 })}
        </div>
        <h1 id="main-heading" class="subview-title" tabindex="-1">
          ¡Misión completada!
        </h1>
        ${
          justUnlockedNextLevel
            ? `<div class="reward-pill">🔓 ¡Nivel ${nextLv} desbloqueado en el Menú!</div>`
            : ''
        }
        <div class="victory-stats-grid">
          <div class="victory-stat-box">
            <span class="victory-stat-num">⭐ +${earnedXp}</span>
            <span class="victory-stat-lbl">Estrellas</span>
          </div>
          <div class="victory-stat-box">
            <span class="victory-stat-num">💎 +${earnedGems}</span>
            <span class="victory-stat-lbl">Gemas</span>
          </div>
        </div>
        <button type="button" class="btn-3d btn-primary" id="victory-return-btn" style="min-inline-size: 220px;">
          Continuar
        </button>
      </section>
    `;
  });

  activeSession = null;
}

/* ==========================================================================
   Cofres y Diálogos Auxiliares
   ========================================================================== */

function handleChestTap(unitId) {
  const unitIdx = UNITS.findIndex((u) => u.id === unitId);
  if (unitIdx < 0) return;
  const unit = UNITS[unitIdx];

  const lv = state.difficultyLevel;
  const { doneCount } = getLevelProgress(lv);
  const unitEndGlobal = (unitIdx + 1) * LESSON_META.length - 1;
  const unitCompleted = doneCount > unitEndGlobal;
  if (!unitCompleted) return;

  const dialog = document.getElementById('chest-dialog');
  const iconEl = document.getElementById('chest-dialog-icon');
  const titleEl = document.getElementById('chest-dialog-title');
  const descEl = document.getElementById('chest-dialog-desc');
  const badgesEl = document.getElementById('chest-dialog-badges');
  const chestGemBonus = 15 + lv * 10;

  const firstOpen = !isChestOpenedForLevel(unit.id, lv);
  if (firstOpen) {
    state.openedChests[`${unit.id}-lv${lv}`] = true;
    state.gems += chestGemBonus;
    if (!state.unlockedStickers.includes(unit.sticker.id)) {
      state.unlockedStickers.push(unit.sticker.id);
    }
    saveState();
    syncHeader();
    renderLearnView();
  }

  playCelebration();
  speakWord(unit.sticker.en, false);
  iconEl.innerHTML = `<span style="display:inline-flex;justify-content:center;">${renderCardVisual(
    unit,
    'spot-img-md'
  )}</span>`;
  titleEl.textContent = '¡Cofre Abierto!';
  descEl.textContent = unit.sticker.name;
  badgesEl.innerHTML = `
    <span class="reward-pill">${renderCardVisual(unit, 'spot-img-inline')} ${escapeHTML(
    unit.sticker.name
  )}</span>
    ${firstOpen ? `<span class="reward-pill">💎 +${chestGemBonus}</span>` : ''}
  `;
  dialog.showModal();
}

function openHeartsDialog() {
  const dlg = document.getElementById('hearts-dialog');
  document.getElementById('hearts-dialog-mascot').innerHTML = renderActiveMascot({
    mood: 'happy',
    accessory: state.equippedAccessory,
    size: 76,
  });
  document.getElementById('hearts-dialog-row').textContent =
    '❤️'.repeat(state.hearts) + '🤍'.repeat(Math.max(0, 5 - state.hearts));
  dlg.showModal();
}

function populateVoiceSelect() {
  const select = document.getElementById('voice-select');
  if (!select) return;
  const voices = getEnglishVoices();
  const current = state.settings.voiceURI;

  select.innerHTML =
    '<option value="">✨ Voz natural de estudio</option>' +
    voices
      .map(
        (v) =>
          `<option value="${escapeHTML(v.voiceURI)}" ${
            v.voiceURI === current ? 'selected' : ''
          }>${escapeHTML(v.name)} (${escapeHTML(v.lang)})</option>`
      )
      .join('');
}

function openSettingsDialog() {
  const dlg = document.getElementById('settings-dialog');
  populateVoiceSelect();
  document.getElementById('uppercase-checkbox').checked = Boolean(state.settings.uppercase);
  document.getElementById('slow-voice-checkbox').checked = Boolean(state.settings.slowDefault);
  document.getElementById('sound-fx-checkbox').checked = Boolean(state.settings.soundFx);
  document.getElementById('reset-confirm-zone').hidden = true;
  dlg.showModal();
}

function setupDialogLightDismissFallback() {
  if ('closedBy' in HTMLDialogElement.prototype) return;
  const isOutside = (event, dialog) => {
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };
  for (const dialog of document.querySelectorAll('dialog[closedby="any"]')) {
    let pressedOutside = false;
    dialog.addEventListener('pointerdown', (e) => {
      pressedOutside = e.target === dialog && isOutside(e, dialog);
    });
    dialog.addEventListener('pointerup', (e) => {
      if (pressedOutside && e.target === dialog && isOutside(e, dialog)) dialog.close();
      pressedOutside = false;
    });
  }
}

function handleMascotSelection(nextMascotId) {
  if (!MASCOTS.some((m) => m.id === nextMascotId)) return;
  if (state.mascotId === nextMascotId) return;
  playTap();
  state.mascotId = nextMascotId;
  saveState();
  syncHeader();
  syncMenuMascotPicker();
  if (activeSession) {
    renderActiveExercise();
  } else if (currentTab === 'shop') {
    renderShopView();
  }
}

/* ==========================================================================
   Eventos
   ========================================================================== */

function bindEvents() {
  onSpeakStateChange((speaking) => {
    isMascotSpeaking = speaking;
    document.querySelectorAll('.sound-waves').forEach((el) => {
      if (!activeSession?.stepState?.isListeningMic) {
        el.classList.toggle('is-active', speaking);
      }
    });
  });

  // Cabecera minimalista: marca + único botón Menú
  document.getElementById('home-brand-btn').addEventListener('click', () => {
    if (currentTab !== 'learn') {
      playTap();
      currentTab = 'learn';
      navigateWithTransition('Mapa', renderLearnView);
    }
  });

  document.getElementById('open-menu-btn').addEventListener('click', () => {
    playTap();
    openUnifiedMenu();
  });

  // Interacciones dentro del Menú Unificado (☰)
  document.getElementById('menu-dialog').addEventListener('click', (e) => {
    const mascotBtn = e.target.closest('[data-pick-mascot]');
    if (mascotBtn) {
      handleMascotSelection(mascotBtn.dataset.pickMascot);
      return;
    }

    const lvBtn = e.target.closest('[data-menu-level]');
    if (lvBtn) {
      const nextLv = Number(lvBtn.dataset.menuLevel);
      if (nextLv >= 1 && nextLv <= 4 && isDifficultyLevelUnlocked(nextLv)) {
        playTap();
        state.difficultyLevel = nextLv;
        saveState();
        currentTab = 'learn';
        document.getElementById('menu-dialog').close();
        navigateWithTransition('Mapa', renderLearnView);
      }
      return;
    }

    const navBtn = e.target.closest('[data-menu-nav]');
    if (navBtn) {
      playTap();
      currentTab = navBtn.dataset.menuNav;
      document.getElementById('menu-dialog').close();
      if (currentTab === 'learn') navigateWithTransition('Mapa', renderLearnView);
      else if (currentTab === 'words') navigateWithTransition('Tarjetas', renderWordsView);
      else if (currentTab === 'shop') navigateWithTransition('Mascota y Armario', renderShopView);
      return;
    }
  });

  document.getElementById('menu-pace-btn').addEventListener('click', () => {
    playTap();
    state.settings.slowDefault = !state.settings.slowDefault;
    saveState();
    applyGlobalSettingsToDOM();
    const isSlow = state.settings.slowDefault;
    document.getElementById('menu-pace-btn').setAttribute('aria-pressed', String(isSlow));
    document.getElementById('menu-pace-icon').textContent = isSlow ? '🐢' : '🔊';
    document.getElementById('menu-pace-label').textContent = isSlow
      ? 'Voz: Despacio'
      : 'Voz: Normal';
  });

  document.getElementById('menu-hearts-btn').addEventListener('click', () => {
    document.getElementById('menu-dialog').close();
    playTap();
    openHeartsDialog();
  });

  document.getElementById('menu-mobile-btn').addEventListener('click', () => {
    document.getElementById('menu-dialog').close();
    playTap();
    document.getElementById('public-mobile-url').textContent = PUBLIC_MOBILE_URL;
    const installBtn = document.getElementById('install-pwa-btn');
    if (installBtn) installBtn.hidden = !deferredInstallPrompt;
    document.getElementById('mobile-dialog').showModal();
  });

  document.getElementById('menu-settings-btn').addEventListener('click', () => {
    document.getElementById('menu-dialog').close();
    playTap();
    openSettingsDialog();
  });

  // Herramientas extra dentro de un ejercicio (diálogo ⋯)
  document.getElementById('lesson-tools-dialog').addEventListener('click', (e) => {
    if (!activeSession) return;
    const st = activeSession.stepState;
    const dlg = document.getElementById('lesson-tools-dialog');

    const slowBtn = e.target.closest('[data-tool-slow]');
    if (slowBtn) {
      dlg.close();
      speakWord(slowBtn.dataset.toolSlow, true);
      return;
    }

    const hintBtn = e.target.closest('[data-tool-hint]');
    if (hintBtn) {
      st.hintRevealed = true;
      dlg.close();
      renderActiveExercise();
      speakWord(hintBtn.dataset.toolHint, true);
      return;
    }

    if (e.target.closest('#tool-show-story-btn')) {
      st.storyTranscriptShown = true;
      dlg.close();
      renderActiveExercise();
      return;
    }

    if (e.target.closest('#tool-record-self-btn')) {
      dlg.close();
      if (st.isRecordingSelf) return;
      recordChildVoiceClip({
        onStart: () => {
          st.isRecordingSelf = true;
          st.micFeedback = '🎤 Grabando tu voz...';
          renderActiveExercise();
        },
        onDone: () => {
          st.isRecordingSelf = false;
          st.hasSelfRecording = true;
          st.micFeedback = '¡Grabado! Toca ⋯ para escucharte.';
          renderActiveExercise();
        },
        onError: () => {
          st.isRecordingSelf = false;
          st.micFeedback = 'Micrófono no disponible.';
          renderActiveExercise();
        },
      });
      return;
    }

    if (e.target.closest('#tool-play-self-btn')) {
      dlg.close();
      playRecordedChildClip();
      return;
    }

    if (e.target.closest('#tool-cant-speak-btn')) {
      dlg.close();
      stopActiveSpeech();
      playTap();
      advanceLessonStep();
    }
  });

  document.getElementById('copy-mobile-url-btn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(PUBLIC_MOBILE_URL);
      playCorrect();
      btn.textContent = '✓ Copiado';
      window.setTimeout(() => {
        btn.textContent = '📋 Copiar enlace';
      }, 2000);
    } catch {
      btn.textContent = PUBLIC_MOBILE_URL;
    }
  });

  document.getElementById('install-pwa-btn').addEventListener('click', async () => {
    if (!deferredInstallPrompt) return;
    deferredInstallPrompt.prompt();
    try {
      await deferredInstallPrompt.userChoice;
    } catch {}
    deferredInstallPrompt = null;
    document.getElementById('install-pwa-btn').hidden = true;
    document.getElementById('mobile-dialog').close();
  });

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredInstallPrompt = e;
    const installBtn = document.getElementById('install-pwa-btn');
    if (installBtn) installBtn.hidden = false;
  });

  document.querySelectorAll('[data-close-dialog]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.getElementById(btn.dataset.closeDialog)?.close();
    });
  });

  const quitDialog = document.getElementById('quit-dialog');
  quitDialog.addEventListener('close', () => {
    const choice = quitDialog.returnValue;
    quitDialog.returnValue = '';
    if (choice === 'quit') {
      stopActiveSpeech();
      if (activeSpeechRecognizer) {
        try {
          activeSpeechRecognizer.abort();
        } catch {}
        activeSpeechRecognizer = null;
      }
      activeSession = null;
      currentTab = 'learn';
      navigateWithTransition('Mapa', renderLearnView);
    }
  });

  const chestDialog = document.getElementById('chest-dialog');
  chestDialog.addEventListener('close', () => {
    chestDialog.returnValue = '';
  });

  document.getElementById('instant-hearts-btn').addEventListener('click', () => {
    state.hearts = 5;
    saveState();
    playCelebration();
    syncHeader();
    document.getElementById('hearts-dialog').close();
  });

  document.getElementById('practice-hearts-btn').addEventListener('click', () => {
    document.getElementById('hearts-dialog').close();
    playTap();
    startLesson(UNITS[0].id, 0, true);
  });

  document.getElementById('test-voice-btn').addEventListener('click', () => {
    const selectedURI = document.getElementById('voice-select').value;
    const slow = document.getElementById('slow-voice-checkbox').checked;
    setPreferredVoiceURI(selectedURI);
    speakEnglish('Hello! Let us listen and speak English together!', {
      slow: false,
      defaultSlow: slow,
    });
  });

  document.getElementById('settings-form').addEventListener('submit', (e) => {
    e.preventDefault();
    state.settings.uppercase = document.getElementById('uppercase-checkbox').checked;
    state.settings.slowDefault = document.getElementById('slow-voice-checkbox').checked;
    state.settings.soundFx = document.getElementById('sound-fx-checkbox').checked;
    state.settings.voiceURI = document.getElementById('voice-select').value;

    saveState();
    applyGlobalSettingsToDOM();
    syncHeader();
    document.getElementById('settings-dialog').close();

    if (currentTab === 'learn') renderLearnView();
    else if (currentTab === 'words') renderWordsView();
    else if (currentTab === 'shop') renderShopView();
  });

  document.getElementById('reset-progress-btn').addEventListener('click', () => {
    document.getElementById('reset-confirm-zone').hidden = false;
  });
  document.getElementById('cancel-reset-btn').addEventListener('click', () => {
    document.getElementById('reset-confirm-zone').hidden = true;
  });
  document.getElementById('confirm-reset-btn').addEventListener('click', () => {
    state = createDefaultState();
    saveState();
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {}
    applyGlobalSettingsToDOM();
    syncHeader();
    document.getElementById('settings-dialog').close();
    currentTab = 'learn';
    renderLearnView();
  });

  document.getElementById('main-content').addEventListener('click', handleMainClick);

  document.addEventListener('keydown', (e) => {
    if (!activeSession || e.key !== 'Enter') return;
    if (document.querySelector('dialog[open]')) return;
    if (e.target && e.target.tagName === 'BUTTON') return;

    const st = activeSession.stepState;
    const ex = activeSession.queue[activeSession.currentIndex];
    if (
      st.status === 'answering' &&
      isCurrentStepReadyToSubmit(ex, st) &&
      (ex.type === 'listen-pic' ||
        ex.type === 'pick-sound' ||
        ex.type === 'audio-sequence' ||
        ex.type === 'story-comprehension')
    ) {
      e.preventDefault();
      evaluateCurrentStep();
    } else if (st.status !== 'answering') {
      e.preventDefault();
      advanceLessonStep();
    }
  });
}

function handleMainClick(e) {
  const mascotBtn = e.target.closest('[data-pick-mascot]');
  if (mascotBtn) {
    handleMascotSelection(mascotBtn.dataset.pickMascot);
    return;
  }

  if (e.target.closest('[data-back-map]')) {
    playTap();
    currentTab = 'learn';
    navigateWithTransition('Mapa', renderLearnView);
    return;
  }

  const speakBtn = e.target.closest('[data-speak-word]');
  if (speakBtn) {
    speakWord(speakBtn.dataset.speakWord, speakBtn.dataset.speakSlow === 'true');
    return;
  }

  const studioMicBtn = e.target.closest('[data-studio-mic]');
  if (studioMicBtn) {
    const wordId = studioMicBtn.dataset.studioMic;
    const targetEn = studioMicBtn.dataset.studioEn;
    if (studioListeningWordId === wordId) return;

    if (activeSpeechRecognizer) {
      try {
        activeSpeechRecognizer.abort();
      } catch {}
    }

    studioListeningWordId = wordId;
    studioFeedbackByWord[wordId] = '🎙️ Habla...';
    renderWordsView();

    activeSpeechRecognizer = listenForEnglishWord([targetEn], {
      onResult: ({ matched }) => {
        studioListeningWordId = null;
        if (matched) {
          if (!state.spokenWords.includes(wordId)) {
            state.spokenWords.push(wordId);
            state.xp += 2;
            saveState();
            syncHeader();
          }
          studioFeedbackByWord[wordId] = '✓ ¡Bien!';
          playCorrect();
        } else {
          studioFeedbackByWord[wordId] = '👂 Prueba otra vez';
          playEncourage();
          speakWord(targetEn, true);
        }
        renderWordsView();
      },
      onError: () => {
        studioListeningWordId = null;
        studioFeedbackByWord[wordId] = 'Activa el micrófono';
        renderWordsView();
      },
      onEnd: () => {
        if (studioListeningWordId === wordId) {
          studioListeningWordId = null;
          renderWordsView();
        }
      },
    });
    return;
  }

  const startNode = e.target.closest('[data-start-unit]');
  if (startNode) {
    const unitId = startNode.dataset.startUnit;
    const lessonIdx = Number(startNode.dataset.startLesson || 0);
    if (!isLessonUnlocked(unitId, lessonIdx, state.difficultyLevel)) return;
    playTap();
    startLesson(unitId, lessonIdx, false);
    return;
  }

  const chestNode = e.target.closest('[data-chest-unit]');
  if (chestNode) {
    handleChestTap(chestNode.dataset.chestUnit);
    return;
  }

  const filterBtn = e.target.closest('[data-filter-unit]');
  if (filterBtn) {
    playTap();
    wordsUnitFilter = filterBtn.dataset.filterUnit;
    renderWordsView();
    return;
  }

  const buyBtn = e.target.closest('[data-buy-item]');
  if (buyBtn) {
    const item = SHOP_ITEMS.find((i) => i.id === buyBtn.dataset.buyItem);
    if (!item || state.gems < item.cost) return;
    state.gems -= item.cost;
    if (!state.ownedAccessories.includes(item.id)) state.ownedAccessories.push(item.id);
    state.equippedAccessory = item.id;
    saveState();
    playCelebration();
    renderShopView();
    return;
  }

  const equipBtn = e.target.closest('[data-equip-item]');
  if (equipBtn) {
    const itemId = equipBtn.dataset.equipItem;
    if (!state.ownedAccessories.includes(itemId)) return;
    state.equippedAccessory = itemId;
    saveState();
    playCorrect();
    renderShopView();
    return;
  }

  if (e.target.closest('#victory-return-btn')) {
    playTap();
    currentTab = 'learn';
    navigateWithTransition('Mapa', renderLearnView);
    return;
  }

  if (!activeSession) return;
  const ex = activeSession.queue[activeSession.currentIndex];
  const st = activeSession.stepState;

  if (e.target.closest('#lesson-quit-trigger')) {
    playTap();
    document.getElementById('quit-dialog-mascot').innerHTML = renderActiveMascot({
      mood: 'encouraging',
      accessory: state.equippedAccessory,
      size: 72,
    });
    document.getElementById('quit-dialog').showModal();
    return;
  }

  if (e.target.closest('#lesson-tools-trigger')) {
    playTap();
    openLessonToolsDialog();
    return;
  }

  if (e.target.closest('#check-answer-btn')) {
    evaluateCurrentStep();
    return;
  }

  if (e.target.closest('#next-step-btn')) {
    playTap();
    advanceLessonStep();
    return;
  }

  if (st.status !== 'answering') return;

  const seqAddBtn = e.target.closest('[data-seq-add]');
  if (seqAddBtn) {
    const cardId = seqAddBtn.dataset.seqAdd;
    if (st.sequencePickedIds.length < 3 && !st.sequencePickedIds.includes(cardId)) {
      playTap();
      st.sequencePickedIds.push(cardId);
      renderActiveExercise();
    }
    return;
  }

  const seqRemoveBtn = e.target.closest('[data-seq-remove]');
  if (seqRemoveBtn) {
    playTap();
    st.sequencePickedIds.splice(Number(seqRemoveBtn.dataset.seqRemove), 1);
    renderActiveExercise();
    return;
  }

  const picOpt = e.target.closest('[data-pick-option]');
  if (picOpt) {
    playTap();
    st.selectedOptionId = picOpt.dataset.pickOption;
    renderActiveExercise();
    return;
  }

  const speakerOpt = e.target.closest('[data-pick-speaker]');
  if (speakerOpt) {
    st.selectedOptionId = speakerOpt.dataset.pickSpeaker;
    speakWord(speakerOpt.dataset.speakerEn, false);
    renderActiveExercise();
    return;
  }

  const audioPairBtn = e.target.closest('[data-pair-audio]');
  if (audioPairBtn) {
    st.selectedAudioId = audioPairBtn.dataset.pairAudio;
    st.mismatchPair = null;
    speakWord(audioPairBtn.dataset.pairEn, false);
    checkMatchAttempt(ex, st);
    return;
  }

  const meaningPairBtn = e.target.closest('[data-pair-meaning]');
  if (meaningPairBtn) {
    playTap();
    st.selectedMeaningId = meaningPairBtn.dataset.pairMeaning;
    st.mismatchPair = null;
    checkMatchAttempt(ex, st);
    return;
  }

  if (e.target.closest('#cant-speak-fallback-btn')) {
    stopActiveSpeech();
    playTap();
    advanceLessonStep();
    return;
  }

  if (e.target.closest('#start-mic-btn')) {
    if (st.isListeningMic) return;
    st.isListeningMic = true;
    st.micFeedback = '';
    renderActiveExercise();

    const expectedList =
      ex.acceptedEn || (ex.target ? [ex.target.en] : [ex.dialogue?.answerEn || '']);
    const modelEn = ex.target ? ex.target.en : ex.dialogue?.answerEn || '';

    activeSpeechRecognizer = listenForEnglishWord(expectedList, {
      onInterim: (partial) => {
        st.micFeedback = `"${partial}..."`;
        const statusEl = document.querySelector('.mic-live-status');
        if (statusEl) statusEl.textContent = st.micFeedback;
      },
      onResult: ({ matched }) => {
        st.isListeningMic = false;
        if (matched) {
          st.spokenSuccess = true;
          st.micFeedback = '';
          evaluateCurrentStep();
        } else {
          st.micFeedback = 'Escucha y repite';
          speakWord(modelEn, true);
          renderActiveExercise();
        }
      },
      onError: () => {
        st.isListeningMic = false;
        st.micFeedback = 'No se pudo activar el micrófono · abre ⋯ arriba si no puedes hablar';
        renderActiveExercise();
      },
      onEnd: () => {
        if (st.isListeningMic) {
          st.isListeningMic = false;
          renderActiveExercise();
        }
      },
    });
  }
}

function checkMatchAttempt(ex, st) {
  if (!st.selectedAudioId || !st.selectedMeaningId) {
    renderActiveExercise();
    return;
  }

  const audioId = st.selectedAudioId;
  const meaningId = st.selectedMeaningId;

  if (audioId === meaningId) {
    st.matchedIds.push(audioId);
    activeSession.practicedWordIds.add(audioId);
    st.selectedAudioId = null;
    st.selectedMeaningId = null;

    if (st.matchedIds.length === ex.pairsCount) {
      st.status = 'correct';
      st.feedbackTitle = '¡Perfecto!';
      st.feedbackDetail = 'Todos los audios unidos con su significado';
      activeSession.firstTryCorrect += 1;
      playCorrect();
      announce('¡Todos los audios unidos!');
    } else {
      playMatch();
    }
    renderActiveExercise();
    if (st.status === 'correct') {
      document.getElementById('next-step-btn')?.focus();
    }
  } else {
    playEncourage();
    st.mismatchPair = { audio: audioId, meaning: meaningId };
    st.selectedAudioId = null;
    st.selectedMeaningId = null;
    renderActiveExercise();
    window.setTimeout(() => {
      if (activeSession && activeSession.stepState === st) {
        st.mismatchPair = null;
        renderActiveExercise();
      }
    }, 520);
  }
}

function init() {
  setupMobileAudioUnlock();
  applyGlobalSettingsToDOM();
  setupDialogLightDismissFallback();
  initVoices(() => {
    if (document.getElementById('settings-dialog')?.open) {
      populateVoiceSelect();
    }
  });
  bindEvents();
  renderLearnView();

  if ('serviceWorker' in navigator && window.location.protocol === 'https:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}

init();
