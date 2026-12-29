/**
 * Controlador principal de LucasLingo Oral · Inglés 100% Oral Multinivel (Niveles 1 a 4).
 * Todas las ilustraciones van siempre acompañadas de su palabra escrita clara.
 */

import {
  UNITS,
  SHOP_ITEMS,
  LESSON_META,
  DIFFICULTY_LEVELS,
  getAllWords,
} from './curriculum.js';
import { renderLeoSVG } from './mascot.js';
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

const STORAGE_KEY = 'lucaslingo_oral_primaria_v1';
const DAILY_GOAL_XP = 30;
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
    learnerName: 'Lucas',
    difficultyLevel: 1, // 1: Explorador | 2: Aventurero | 3: Campeón | 4: Maestro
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

let state = loadState();
let currentTab = 'learn';
let wordsUnitFilter = 'all';
let activeSession = null;
let activeSpeechRecognizer = null;
let studioListeningWordId = null;
let studioFeedbackByWord = {};
let isLeoSpeaking = false;

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw);
    const base = createDefaultState();
    const merged = {
      ...base,
      ...parsed,
      difficultyLevel: Math.min(4, Math.max(1, Number(parsed.difficultyLevel) || 1)),
      settings: { ...base.settings, ...(parsed.settings || {}) },
    };
    if (merged.lastPlayDate && merged.lastPlayDate !== getTodayISO()) {
      merged.dailyXp = 0;
    }
    return merged;
  } catch {
    return createDefaultState();
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

function getLevelMeta(levelNum = state.difficultyLevel) {
  return DIFFICULTY_LEVELS.find((l) => l.id === Number(levelNum)) || DIFFICULTY_LEVELS[0];
}

function isLessonDone(unitId, lessonIdx, levelNum = state.difficultyLevel) {
  const lvKey = `${unitId}-${lessonIdx}-lv${levelNum}`;
  if (state.completedLessons[lvKey]) return true;
  // Compatibilidad con misiones completadas antes de activar multinivel (cuentan en Nivel 1)
  if (levelNum === 1 && state.completedLessons[`${unitId}-${lessonIdx}`]) return true;
  return false;
}

function markLessonDone(unitId, lessonIdx, levelNum) {
  state.completedLessons[`${unitId}-${lessonIdx}-lv${levelNum}`] = true;
}

function isChestOpenedForLevel(unitId, levelNum = state.difficultyLevel) {
  if (state.openedChests[`${unitId}-lv${levelNum}`]) return true;
  if (levelNum === 1 && state.openedChests[unitId]) return true;
  return false;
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

  const paceBtn = document.getElementById('quick-pace-btn');
  const paceIcon = document.getElementById('quick-pace-icon');
  const paceLabel = document.getElementById('quick-pace-label');
  if (paceBtn && paceIcon && paceLabel) {
    const isSlow = Boolean(state.settings.slowDefault);
    paceBtn.setAttribute('aria-pressed', String(isSlow));
    paceIcon.textContent = isSlow ? '🐢' : '🔊';
    paceLabel.textContent = isSlow ? 'Despacio' : 'Normal';
  }
}

function syncHeader() {
  const avatarEl = document.getElementById('header-leo-avatar');
  if (avatarEl) {
    avatarEl.innerHTML = renderLeoSVG({
      mood: 'happy',
      accessory: state.equippedAccessory,
      size: 40,
      decorative: true,
    });
  }
  const nameEl = document.getElementById('header-learner-name');
  if (nameEl) {
    nameEl.textContent = `Hola, ${state.learnerName}`;
  }

  document.getElementById('stat-streak-val').textContent = String(state.streak);
  document.getElementById('stat-xp-val').textContent = String(state.xp);
  document.getElementById('stat-gems-val').textContent = String(state.gems);
  document.getElementById('stat-hearts-val').textContent = String(state.hearts);

  const heartsBtn = document.getElementById('open-hearts-btn');
  if (heartsBtn) {
    heartsBtn.setAttribute(
      'aria-label',
      `Corazones de energía: ${state.hearts} de 5. Toca para recargar o practicar`
    );
  }

  document.querySelectorAll('.nav-tab').forEach((btn) => {
    const active = btn.dataset.tab === currentTab;
    btn.classList.toggle('is-active', active);
    if (active) {
      btn.setAttribute('aria-current', 'page');
    } else {
      btn.removeAttribute('aria-current');
    }
  });
}

function navigateWithTransition(pageTitle, renderCallback) {
  document.title = `${pageTitle} | LucasLingo Oral`;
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
   Vista 1: Camino Oral con Selector de 4 Niveles de Dificultad
   ========================================================================== */

function findNextRecommendedStep(levelNum) {
  for (const unit of UNITS) {
    for (let i = 0; i < LESSON_META.length; i++) {
      if (!isLessonDone(unit.id, i, levelNum)) {
        return { unitId: unit.id, lessonIndex: i };
      }
    }
    if (!isChestOpenedForLevel(unit.id, levelNum)) {
      return { unitId: unit.id, chest: true };
    }
  }
  return { unitId: UNITS[0].id, lessonIndex: 0 };
}

function renderLearnView() {
  document.body.classList.remove('in-lesson');
  syncHeader();

  const main = document.getElementById('main-content');
  const lv = state.difficultyLevel;
  const lvMeta = getLevelMeta(lv);
  const nextRec = findNextRecommendedStep(lv);

  let completedInLevel = 0;
  for (const u of UNITS) {
    for (let i = 0; i < LESSON_META.length; i++) {
      if (isLessonDone(u.id, i, lv)) completedInLevel++;
    }
  }
  const totalInLevel = UNITS.length * LESSON_META.length;
  const dailyPct = Math.min(DAILY_GOAL_XP, state.dailyXp);

  const difficultyButtonsHTML = DIFFICULTY_LEVELS.map((d) => {
    const active = d.id === lv;
    return `
      <button
        type="button"
        class="difficulty-btn ${active ? 'is-active' : ''}"
        style="--lv-color:${d.color}; --lv-lip:${d.lip}; --lv-soft:${d.soft};"
        data-select-difficulty="${d.id}"
        aria-pressed="${active}"
      >
        <span class="diff-top-line">
          <span aria-hidden="true">${d.icon}</span>
          <span>${escapeHTML(d.shortLabel)}</span>
        </span>
        <span class="diff-name">${escapeHTML(d.name)}</span>
        <span class="diff-tagline">${escapeHTML(d.tagline)}</span>
      </button>
    `;
  }).join('');

  const offsets = ['', 'offset-right', '', 'offset-left'];

  const unitsHTML = UNITS.map((unit) => {
    const unitDoneLessons = LESSON_META.filter((m) =>
      isLessonDone(unit.id, m.index, lv)
    ).length;
    const chestReady = unitDoneLessons === LESSON_META.length;
    const chestOpened = isChestOpenedForLevel(unit.id, lv);

    const lessonsNodesHTML = LESSON_META.map((meta, idx) => {
      const isDone = isLessonDone(unit.id, idx, lv);
      const isNext =
        !nextRec.chest && nextRec.unitId === unit.id && nextRec.lessonIndex === idx;

      return `
        <div class="path-step-wrap ${offsets[idx % offsets.length]}">
          ${isNext ? `<div class="next-badge-callout" aria-hidden="true">¡JUGAR ${escapeHTML(lvMeta.shortLabel.toUpperCase())}! 🎙️👇</div>` : ''}
          <button
            type="button"
            class="path-node-btn ${isDone ? 'is-completed' : ''}"
            style="--node-bg: ${unit.theme.primary}; --node-lip: ${unit.theme.lip};"
            data-start-unit="${unit.id}"
            data-start-lesson="${idx}"
            aria-label="Unidad ${unit.number} ${escapeHTML(unit.title)} (${escapeHTML(
        lvMeta.shortLabel
      )} ${escapeHTML(lvMeta.name)}), ${meta.badge}: ${escapeHTML(meta.title)}${
        isDone ? ' (Completada)' : ''
      }"
          >
            <span class="node-icon-halo" aria-hidden="true">${isDone ? '⭐' : meta.icon}</span>
            <span class="node-crown-badge" aria-hidden="true">${idx + 1}/${LESSON_META.length}</span>
          </button>
          <span class="path-node-caption">${escapeHTML(meta.title)}</span>
        </div>
      `;
    }).join('');

    const chestCallout =
      nextRec.chest && nextRec.unitId === unit.id
        ? `<div class="next-badge-callout" aria-hidden="true">¡ABRE TU COFRE! 🎁</div>`
        : '';

    const chestStateClass = chestOpened
      ? 'is-completed'
      : chestReady
      ? ''
      : 'is-chest-locked';

    const chestNodeHTML = `
      <div class="path-step-wrap">
        ${chestCallout}
        <button
          type="button"
          class="path-node-btn is-chest ${chestStateClass}"
          style="--node-bg: #D97706; --node-lip: #92400E;"
          data-chest-unit="${unit.id}"
          aria-label="Cofre de ${escapeHTML(unit.title)} en ${escapeHTML(lvMeta.shortLabel)}: ${
            chestOpened
              ? 'Ya abierto'
              : chestReady
              ? 'Listo para abrir'
              : `Completa los ${LESSON_META.length} pasos para abrirlo`
          }"
        >
          <span aria-hidden="true">${chestOpened ? '🏅' : chestReady ? '🎁' : '🔒'}</span>
        </button>
        <span class="path-node-caption">${
          chestOpened
            ? `Premio ${escapeHTML(lvMeta.shortLabel)}: ${escapeHTML(unit.sticker.name)}`
            : `Cofre ${escapeHTML(lvMeta.shortLabel)}`
        }</span>
      </div>
    `;

    return `
      <section class="unit-section">
        <div class="unit-banner" style="background: ${unit.theme.banner};">
          <div class="unit-banner-info">
            <span class="unit-big-emoji" aria-hidden="true">${unit.icon}</span>
            <div>
              <div class="unit-kicker">Unidad ${unit.number} · ${lvMeta.icon} ${escapeHTML(
      lvMeta.shortLabel
    )} ${escapeHTML(lvMeta.name)}</div>
              <h2 class="unit-heading">${escapeHTML(unit.title)}</h2>
              <p class="unit-sub">${escapeHTML(unit.subtitle)} · ${unitDoneLessons}/${
      LESSON_META.length
    } misiones</p>
            </div>
          </div>
          <button
            type="button"
            class="unit-guide-btn"
            data-jump-words="${unit.id}"
          >
            🎙️ Palabras y frases (${unit.words.length + (unit.phrases?.length || 0)})
          </button>
        </div>
        <div class="winding-path">
          ${lessonsNodesHTML}
          ${chestNodeHTML}
        </div>
      </section>
    `;
  }).join('');

  main.innerHTML = `
    <div class="hero-welcome-card">
      <div class="hero-welcome-left">
        <div class="hero-mascot-box" aria-hidden="true">
          ${renderLeoSVG({ mood: 'excited', accessory: state.equippedAccessory, size: 76 })}
        </div>
        <div>
          <h1 id="main-heading" class="hero-title" tabindex="-1">
            ¡Escucha y habla en inglés, ${escapeHTML(state.learnerName)}!
          </h1>
          <p class="hero-subtitle">
            Estás en <strong>${lvMeta.icon} ${escapeHTML(lvMeta.shortLabel)}: ${escapeHTML(
    lvMeta.name
  )}</strong> · ${completedInLevel} de ${totalInLevel} misiones completadas en este nivel
          </p>
        </div>
      </div>

      <div class="daily-goal-box">
        <div class="daily-goal-label">
          <span>🎯 Meta oral de hoy</span>
          <span>${dailyPct} / ${DAILY_GOAL_XP} ⭐</span>
        </div>
        <progress
          class="duo-progress"
          value="${dailyPct}"
          max="${DAILY_GOAL_XP}"
          aria-label="Progreso de estrellas de hoy"
        ></progress>
      </div>
    </div>

    <section class="difficulty-panel" aria-labelledby="diff-panel-heading">
      <div class="difficulty-panel-head">
        <h2 id="diff-panel-heading" class="difficulty-panel-title">
          🎚️ Elige tu Nivel de Dificultad Oral
        </h2>
        <span class="difficulty-reward-pill">
          Premio por misión: ⭐ +${lvMeta.xpReward} · 💎 +${lvMeta.gemsReward}
        </span>
      </div>
      <div class="difficulty-grid" role="group" aria-label="Niveles de dificultad">
        ${difficultyButtonsHTML}
      </div>
    </section>

    <div class="units-stack">
      ${unitsHTML}
    </div>
  `;
}

/* ==========================================================================
   Vista 2: Estudio de Voz (Palabras + Frases de Nivel Avanzado) y Pegatinas
   ========================================================================== */

function getAllWordsAndPhrases() {
  return UNITS.flatMap((unit) => [
    ...unit.words.map((w) => ({
      ...w,
      isPhrase: false,
      unitId: unit.id,
      unitNumber: unit.number,
    })),
    ...(unit.phrases || []).map((p) => ({
      ...p,
      isPhrase: true,
      unitId: unit.id,
      unitNumber: unit.number,
    })),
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
        <span class="sticker-emoji" aria-hidden="true">${unit.sticker.emoji}</span>
        <span class="sticker-name">${escapeHTML(unit.sticker.name)}</span>
        <span class="sticker-sub">Unidad ${unit.number}</span>
      </div>
    `;
  }).join('');

  const filterButtonsHTML = [
    { id: 'all', label: `Todas (${allItems.length})` },
    ...UNITS.map((u) => ({ id: u.id, label: `${u.icon} U${u.number}: ${u.title}` })),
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
      const swatchHTML = word.swatch
        ? `<span class="color-dot" style="background:${word.swatch};${
            word.swatchBorder ? `border-color:${word.swatchBorder};` : ''
          }" aria-hidden="true"></span>`
        : '';

      return `
        <article class="vocab-card ${spoken ? 'is-spoken' : ''}">
          ${
            spoken
              ? `<span class="spoken-star-badge">🌟 ¡Dicho!</span>`
              : word.isPhrase
              ? `<span class="spoken-star-badge" style="background:#E0F2FE;border-color:#38BDF8;color:#0369A1;">⭐ Frase N2+</span>`
              : ''
          }
          <div class="vocab-visual" aria-hidden="true">
            <span>${word.emoji}</span>
            ${swatchHTML}
          </div>
          <div class="word-en-title" lang="en">${escapeHTML(word.en)}</div>
          <div class="word-phonetic">Suena: /${escapeHTML(word.phonetic)}/</div>
          <div class="word-es">${escapeHTML(word.es)}</div>
          <div class="vocab-audio-btns">
            <button
              type="button"
              class="mini-audio-btn"
              data-speak-word="${escapeHTML(word.en)}"
              data-speak-slow="false"
              aria-label="Escuchar ${escapeHTML(word.en)} en inglés"
            >
              🔊 Oír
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
                    aria-label="Practicar pronunciación de ${escapeHTML(word.en)}"
                  >
                    ${isListeningThis ? '🎙️ Te escucho...' : '🎙️ Decirlo'}
                  </button>
                `
                : ''
            }
          </div>
          ${
            feedbackMsg
              ? `<div class="word-en-sub" style="color: var(--green-700);">${escapeHTML(
                  feedbackMsg
                )}</div>`
              : ''
          }
        </article>
      `;
    })
    .join('');

  main.innerHTML = `
    <div class="section-header-block">
      <h1 id="main-heading" class="section-main-title" tabindex="-1">
        Estudio de Voz y Álbum de Pegatinas
      </h1>
      <p class="section-lead">
        Practica palabras y frases combinadas: escucha a Leo (🔊 / 🐢) y pulsa 🎙️ para pronunciarlas tú.
      </p>
    </div>

    <section class="stickers-showcase" aria-labelledby="stickers-heading">
      <h2 id="stickers-heading" class="stickers-title">
        🏅 Mi Álbum de Pegatinas (${state.unlockedStickers.length} de ${UNITS.length})
      </h2>
      <div class="stickers-grid">
        ${stickersHTML}
      </div>
    </section>

    <section aria-labelledby="dict-heading">
      <h2 id="dict-heading" class="stickers-title">
        🎙️ Tarjetas Sonoras: Palabras y Frases (${state.spokenWords.length} pronunciadas)
      </h2>
      <div class="filter-pills" role="group" aria-label="Filtrar tarjetas sonoras por unidad">
        ${filterButtonsHTML}
      </div>
      <div class="vocab-grid">
        ${cardsHTML}
      </div>
    </section>
  `;
}

/* ==========================================================================
   Vista 3: Armario / Tienda de Leo
   ========================================================================== */

function renderShopView() {
  document.body.classList.remove('in-lesson');
  syncHeader();

  const main = document.getElementById('main-content');
  const equippedItem =
    SHOP_ITEMS.find((i) => i.id === state.equippedAccessory) || SHOP_ITEMS[0];

  const itemsHTML = SHOP_ITEMS.map((item) => {
    const owned = state.ownedAccessories.includes(item.id);
    const equipped = state.equippedAccessory === item.id;
    const canAfford = state.gems >= item.cost;

    let actionBtnHTML = '';
    if (equipped) {
      actionBtnHTML = `
        <button type="button" class="btn-3d btn-primary btn-sm" disabled>
          ✅ Puesto ahora
        </button>
      `;
    } else if (owned) {
      actionBtnHTML = `
        <button type="button" class="btn-3d btn-secondary btn-sm" data-equip-item="${item.id}">
          Ponérselo a Leo
        </button>
      `;
    } else {
      actionBtnHTML = `
        <button
          type="button"
          class="btn-3d btn-gold btn-sm"
          data-buy-item="${item.id}"
          ${canAfford ? '' : 'disabled'}
        >
          💎 ${item.cost} gemas
        </button>
      `;
    }

    return `
      <article class="shop-card ${equipped ? 'is-equipped' : ''}">
        <div class="shop-item-preview" aria-hidden="true">
          ${renderLeoSVG({ mood: 'happy', accessory: item.id, size: 82 })}
        </div>
        <h2 class="shop-item-title">${item.emoji} ${escapeHTML(item.name)}</h2>
        <p class="shop-item-desc">${escapeHTML(item.desc)}</p>
        ${actionBtnHTML}
      </article>
    `;
  }).join('');

  main.innerHTML = `
    <div class="section-header-block">
      <h1 id="main-heading" class="section-main-title" tabindex="-1">
        El Armario Mágico de Leo
      </h1>
      <p class="section-lead">
        Supera misiones en niveles más altos para ganar hasta +30 gemas (💎) por partida.
      </p>
    </div>

    <div class="shop-stage">
      <div class="shop-leo-preview">
        <div aria-hidden="true">
          ${renderLeoSVG({ mood: 'cheering', accessory: state.equippedAccessory, size: 112 })}
        </div>
        <div>
          <div class="exercise-kicker">Leo lleva puesto</div>
          <p class="hero-title" style="margin-block: 6px 4px;">${escapeHTML(equippedItem.name)}</p>
          <p class="hero-subtitle">${escapeHTML(equippedItem.desc)}</p>
        </div>
      </div>
      <div class="stat-pill stat-gems" style="font-size: 1.2rem; padding: 10px 18px;">
        <span aria-hidden="true">💎</span>
        <span>Tienes ${state.gems} gemas</span>
      </div>
    </div>

    <div class="shop-items-grid">
      ${itemsHTML}
    </div>
  `;
}

/* ==========================================================================
   Vista 4: Motor de Misiones Orales Multinivel (8 Dinámicas Orales)
   ========================================================================== */

function startLesson(unitId, lessonIndex, isHeartPractice = false) {
  const unit = UNITS.find((u) => u.id === unitId) || UNITS[0];
  const lv = state.difficultyLevel;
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
    for (const snd of ex.rightSounds || []) textsToPreload.push(snd.en);
  }
  preloadAudioTexts(textsToPreload);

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

  const lvMeta = getLevelMeta(lv);
  const title = isHeartPractice
    ? 'Repaso Oral Rápido'
    : `${lvMeta.shortLabel} · ${unit.title}`;

  navigateWithTransition(title, () => {
    renderActiveExercise();
  });
}

function createEmptyStepState(exercise) {
  return {
    status: 'answering',
    selectedOptionId: null,
    sequencePickedIds: [],
    matchedIds: [],
    selectedLeftId: null,
    selectedRightId: null,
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

function renderIllustrationExtras(item) {
  const swatchHTML = item.swatch
    ? `<span class="color-dot" style="background:${item.swatch};${
        item.swatchBorder ? `border-color:${item.swatchBorder};` : ''
      }" aria-hidden="true"></span>`
    : '';

  const pipsHTML =
    typeof item.count === 'number'
      ? `<span class="number-pips" aria-hidden="true">${'<span class="number-pip"></span>'.repeat(
          item.count
        )}</span>`
      : '';

  return `${swatchHTML}${pipsHTML}`;
}

function renderSoundWaves(active = false) {
  return `
    <span class="sound-waves ${active ? 'is-active' : ''}" aria-hidden="true">
      <span></span><span></span><span></span><span></span><span></span>
    </span>
  `;
}

function renderAudioPairButtons(englishText, mainLabel = 'Escuchar') {
  return `
    <div class="audio-controls-pair">
      <button
        type="button"
        class="speaker-big-btn"
        data-speak-word="${escapeHTML(englishText)}"
        data-speak-slow="false"
        aria-label="${escapeHTML(mainLabel)}"
      >
        🔊 <span>${escapeHTML(mainLabel)}</span>
      </button>
      <button
        type="button"
        class="turtle-btn"
        data-speak-word="${escapeHTML(englishText)}"
        data-speak-slow="true"
        aria-label="Escuchar despacio como tortuga"
      >
        🐢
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
  const lvMeta = getLevelMeta(activeSession.difficultyLevel);
  const main = document.getElementById('main-content');

  let bodyHTML = '';

  if (ex.type === 'listen-pic') {
    bodyHTML = renderListenPicBody(ex, st);
  } else if (ex.type === 'pick-sound') {
    bodyHTML = renderPickSoundBody(ex, st);
  } else if (ex.type === 'echo-speak') {
    bodyHTML = renderEchoSpeakBody(ex, st);
  } else if (ex.type === 'pic-speak') {
    bodyHTML = renderPicSpeakBody(ex, st);
  } else if (ex.type === 'oral-dialogue') {
    bodyHTML = renderOralDialogueBody(ex, st);
  } else if (ex.type === 'audio-pairs') {
    bodyHTML = renderAudioPairsBody(ex, st);
  } else if (ex.type === 'audio-sequence') {
    bodyHTML = renderAudioSequenceBody(ex, st);
  } else if (ex.type === 'story-comprehension') {
    bodyHTML = renderStoryComprehensionBody(ex, st);
  }

  const canSubmit = isCurrentStepReadyToSubmit(ex, st);
  const dockHTML = renderBottomDock(ex, st, canSubmit);

  main.innerHTML = `
    <div class="lesson-topbar">
      <button
        type="button"
        class="lesson-quit-btn"
        id="lesson-quit-trigger"
        aria-label="Salir de la misión oral"
      >
        ✕
      </button>
      <div class="lesson-progress-wrap">
        <progress
          class="duo-progress lesson-progress"
          value="${completedSteps}"
          max="${totalSteps}"
          aria-label="Progreso de la misión: reto ${completedSteps + 1} de ${totalSteps}"
        ></progress>
      </div>
      <span class="lesson-level-pill" style="background:${lvMeta.soft};color:${lvMeta.lip};border-color:${lvMeta.color};">
        ${lvMeta.icon} ${escapeHTML(lvMeta.shortLabel)}
      </span>
      <div class="lesson-hearts-badge" aria-label="${state.hearts} corazones">
        <span aria-hidden="true">❤️</span>
        <span>${state.hearts}</span>
      </div>
    </div>

    <section class="exercise-card">
      <div class="exercise-kicker">
        ${ex.isRetry ? '✨ Repaso Oral · ' : ''}${escapeHTML(ex.kicker)}
      </div>
      <h1 id="main-heading" class="exercise-heading" tabindex="-1">
        ${escapeHTML(ex.promptTitle)}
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

/* 1) Súper Oído (4 cartas en N1; 6 cartas y sin pista escrita en inglés previa en N2-N4; tarjetas SIEMPRE con palabra escrita en español) */
function renderListenPicBody(ex, st) {
  const leoMood =
    st.status === 'correct' ? 'cheering' : st.status === 'encourage' ? 'encouraging' : 'happy';
  const hasSix = ex.options.length >= 6;
  const showEnglishNow = ex.showPromptEn || st.status !== 'answering';
  const showPhoneticNow = ex.showPhonetics || st.status !== 'answering';

  const optionsHTML = ex.options
    .map((opt) => {
      const selected = st.selectedOptionId === opt.id;
      let statusClass = selected ? 'is-selected' : '';
      if (st.status !== 'answering') {
        if (opt.id === ex.target.id) statusClass = 'is-correct';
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
            <span>${opt.emoji}</span>
            ${renderIllustrationExtras(opt)}
          </span>
          <span class="option-written-label">${escapeHTML(opt.es)}</span>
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
    <div class="mascot-prompt-row">
      <div aria-hidden="true">
        ${renderLeoSVG({ mood: leoMood, accessory: state.equippedAccessory, size: 80 })}
      </div>
      <div class="speech-bubble">
        <div style="display:flex; align-items:center; gap:12px; flex-wrap:wrap;">
          ${renderSoundWaves(isLeoSpeaking)}
          ${
            showEnglishNow
              ? `<span class="bubble-written-en" lang="en">${escapeHTML(ex.target.en)}</span>`
              : `<span class="bubble-written-en">¿Qué dice Leo?</span>`
          }
          ${
            showPhoneticNow && ex.target.phonetic
              ? `<span class="word-phonetic">/${escapeHTML(ex.target.phonetic)}/</span>`
              : ''
          }
        </div>
        ${renderAudioPairButtons(ex.target.en, 'Escuchar')}
      </div>
    </div>

    <div class="options-grid-pictures ${hasSix ? 'has-six' : ''}" role="group" aria-label="Elige el significado de lo que dice Leo">
      ${optionsHTML}
    </div>
  `;
}

/* 2) Tres / Cuatro Altavoces */
function renderPickSoundBody(ex, st) {
  const hasFour = ex.audioOptions.length >= 4;
  const speakersHTML = ex.audioOptions
    .map((opt) => {
      const selected = st.selectedOptionId === opt.id;
      let statusClass = selected ? 'is-selected' : '';
      if (st.status !== 'answering' && opt.id === ex.target.id) {
        statusClass = 'is-correct';
      }

      return `
        <button
          type="button"
          class="speaker-choice-card ${statusClass}"
          style="--spk-bg: ${opt.speakerColor}; --spk-lip: ${opt.speakerLip};"
          data-pick-speaker="${opt.id}"
          data-speaker-en="${escapeHTML(opt.en)}"
          ${st.status !== 'answering' ? 'disabled' : ''}
          aria-pressed="${selected}"
        >
          <span class="speaker-disc" aria-hidden="true">🔊</span>
          <span>Altavoz ${opt.speakerNumber}</span>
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
        <span>${ex.target.emoji}</span>
        ${renderIllustrationExtras(ex.target)}
      </div>
      <p class="scene-situation-es" style="font-size:1.3rem;">${escapeHTML(ex.target.es)}</p>
    </div>

    <div class="three-speakers-grid ${hasFour ? 'has-four' : ''}" role="group" aria-label="Opciones de sonido">
      ${speakersHTML}
    </div>
  `;
}

function renderMicControlsHTML(st, helperBtnHTML = '') {
  const micSupported = isSpeechRecognitionSupported();
  const recSupported = isVoicePlaybackRecorderSupported();

  return `
    <div class="oral-mic-studio">
      ${
        micSupported
          ? `
            <button
              type="button"
              class="btn-3d btn-purple mic-hero-btn ${st.isListeningMic ? 'is-listening' : ''}"
              id="start-mic-btn"
              ${st.status !== 'answering' ? 'disabled' : ''}
            >
              ${
                st.isListeningMic
                  ? '🎙️ ¡Te escucho! Habla ahora...'
                  : '🎙️ Toca y dilo en inglés'
              }
            </button>
          `
          : ''
      }

      ${st.isListeningMic ? renderSoundWaves(true) : ''}

      ${
        st.micFeedback
          ? `<p class="mic-live-status">${escapeHTML(st.micFeedback)}</p>`
          : ''
      }

      <div class="oral-helper-row">
        ${helperBtnHTML}
        ${
          recSupported
            ? `
              <button
                type="button"
                class="btn-3d btn-secondary btn-sm"
                id="record-self-btn"
                ${st.isRecordingSelf || st.status !== 'answering' ? 'disabled' : ''}
              >
                ${st.isRecordingSelf ? '⏺️ Grabando tu voz...' : '🎤 Grabar mi voz (2 s)'}
              </button>
            `
            : ''
        }
        ${
          st.hasSelfRecording || getLastRecordedAudioUrl()
            ? `
              <button
                type="button"
                class="btn-3d btn-secondary btn-sm"
                id="play-self-btn"
              >
                🔁 Oír mi grabación
              </button>
            `
            : ''
        }
        <button
          type="button"
          class="btn-3d btn-secondary btn-sm"
          id="manual-spoken-btn"
          ${st.status !== 'answering' ? 'disabled' : ''}
        >
          🙌 ¡Ya lo he dicho fuerte!
        </button>
      </div>
    </div>
  `;
}

/* 3) Eco con Leo (Palabras o Frases combinadas) */
function renderEchoSpeakBody(ex, st) {
  return `
    <div class="mascot-prompt-row">
      <div aria-hidden="true">
        ${renderLeoSVG({ mood: 'excited', accessory: state.equippedAccessory, size: 80 })}
      </div>
      <div class="speech-bubble">
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          <span class="bubble-written-en" lang="en">${escapeHTML(ex.target.en)}</span>
          ${
            ex.showPhonetics && ex.target.phonetic
              ? `<span class="word-phonetic">/${escapeHTML(ex.target.phonetic)}/</span>`
              : ''
          }
        </div>
        ${renderAudioPairButtons(ex.target.en, 'Oír a Leo')}
      </div>
    </div>

    <div class="oral-scene-stage">
      <div class="scene-giant-emoji" aria-hidden="true">
        <span>${ex.target.emoji}</span>
        ${renderIllustrationExtras(ex.target)}
      </div>
      <p class="scene-written-en" lang="en">${escapeHTML(ex.target.en)}</p>
      <p class="scene-situation-es">${escapeHTML(ex.target.es)}</p>
    </div>

    ${renderMicControlsHTML(st)}
  `;
}

/* 4) Habla Tú Solo (Palabras o Frases enteras sin escucharlas antes) */
function renderPicSpeakBody(ex, st) {
  const hintButtonHTML = `
    <button
      type="button"
      class="btn-3d btn-gold btn-sm"
      data-speak-word="${escapeHTML(ex.target.en)}"
      data-speak-slow="true"
      data-reveal-hint="true"
    >
      👂 Pista de Leo
    </button>
  `;

  return `
    <div class="oral-scene-stage">
      <div class="scene-giant-emoji" aria-hidden="true">
        <span>${ex.target.emoji}</span>
        ${renderIllustrationExtras(ex.target)}
      </div>
      <p class="scene-situation-es" style="font-size:1.34rem;">${escapeHTML(ex.target.es)}</p>
      ${
        st.hintRevealed || st.status !== 'answering'
          ? `<p class="scene-written-en" lang="en">${escapeHTML(ex.target.en)} ${
              ex.target.phonetic
                ? `<span class="word-phonetic">/${escapeHTML(ex.target.phonetic)}/</span>`
                : ''
            }</p>`
          : ''
      }
    </div>

    ${renderMicControlsHTML(st, hintButtonHTML)}
  `;
}

/* 5) Conversa con Leo */
function renderOralDialogueBody(ex, st) {
  const d = ex.dialogue;
  const showPromptText = ex.showPromptEn || st.status !== 'answering';
  const modelAnswerBtnHTML = `
    <button
      type="button"
      class="btn-3d btn-gold btn-sm"
      data-speak-word="${escapeHTML(d.answerEn)}"
      data-speak-slow="true"
      data-reveal-hint="true"
    >
      👂 ${
        ex.expertMode && !st.hintRevealed
          ? 'Oír ejemplo de respuesta'
          : `Ejemplo: "${escapeHTML(d.answerEn)}"`
      }
    </button>
  `;

  return `
    <div class="mascot-prompt-row">
      <div aria-hidden="true">
        ${renderLeoSVG({ mood: 'happy', accessory: state.equippedAccessory, size: 82 })}
      </div>
      <div class="speech-bubble">
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          ${renderSoundWaves(isLeoSpeaking)}
          <span class="bubble-written-en" ${showPromptText ? 'lang="en"' : ''}>
            ${showPromptText ? escapeHTML(d.leoPromptEn) : 'Escucha la pregunta de Leo'}
          </span>
        </div>
        ${renderAudioPairButtons(d.leoPromptEn, 'Oír pregunta')}
      </div>
    </div>

    <div class="oral-scene-stage">
      <div class="scene-giant-emoji" aria-hidden="true">
        <span>${d.emoji}</span>
        ${renderIllustrationExtras(d)}
      </div>
      <p class="scene-situation-es">${escapeHTML(d.situationEs)}</p>
      ${
        st.hintRevealed || st.status !== 'answering'
          ? `<p class="scene-written-en" lang="en">${escapeHTML(d.answerEn)}</p>`
          : ''
      }
    </div>

    ${renderMicControlsHTML(st, modelAnswerBtnHTML)}
  `;
}

/* 6) Parejas de Sonido y Significado (4, 5 o 6 parejas según nivel) */
function renderAudioPairsBody(ex, st) {
  const matchedSet = new Set(st.matchedIds);

  const leftHTML = ex.leftPictures
    .map((pic) => {
      const matched = matchedSet.has(pic.id);
      const active = st.selectedLeftId === pic.id;
      const mismatch = st.mismatchPair && st.mismatchPair.left === pic.id;
      return `
        <button
          type="button"
          class="pair-btn ${matched ? 'is-matched' : ''} ${active ? 'is-active' : ''} ${
        mismatch ? 'is-mismatch' : ''
      }"
          data-pair-left="${pic.id}"
          ${matched ? 'disabled' : ''}
          aria-pressed="${active}"
        >
          <span class="pair-pic-emoji" aria-hidden="true">${pic.emoji}</span>
          ${renderIllustrationExtras(pic)}
          <span class="pair-written-label">${escapeHTML(pic.es)}</span>
        </button>
      `;
    })
    .join('');

  const rightHTML = ex.rightSounds
    .map((snd) => {
      const matched = matchedSet.has(snd.id);
      const active = st.selectedRightId === snd.id;
      const mismatch = st.mismatchPair && st.mismatchPair.right === snd.id;
      return `
        <button
          type="button"
          class="pair-btn ${matched ? 'is-matched' : ''} ${active ? 'is-active' : ''} ${
        mismatch ? 'is-mismatch' : ''
      }"
          style="${
            !matched && !active && !mismatch
              ? `background:${snd.bg}; border-color:${snd.border};`
              : ''
          }"
          data-pair-right="${snd.id}"
          data-pair-en="${escapeHTML(snd.en)}"
          ${matched ? 'disabled' : ''}
          aria-pressed="${active}"
        >
          <span aria-hidden="true">🔊 ${snd.icon}</span>
          <span class="pair-written-label" ${matched ? 'lang="en"' : ''}>${escapeHTML(
        matched ? snd.en : snd.label
      )}</span>
        </button>
      `;
    })
    .join('');

  return `
    <div class="pairs-columns">
      <div class="pairs-col" role="group" aria-label="Columna de tarjetas con dibujo y palabra">
        ${leftHTML}
      </div>
      <div class="pairs-col" role="group" aria-label="Columna de sonidos en inglés">
        ${rightHTML}
      </div>
    </div>
  `;
}

/* 7) NUEVO (Niveles 3 y 4): Cadena de 3 Sonidos en Orden (audio-sequence) */
function renderAudioSequenceBody(ex, st) {
  const slotsHTML = [0, 1, 2]
    .map((slotIdx) => {
      const pickedId = st.sequencePickedIds[slotIdx];
      const item = pickedId ? ex.cardPool.find((c) => c.id === pickedId) : null;
      if (!item) {
        return `
          <div class="sequence-slot">
            <span class="sequence-slot-num">${slotIdx + 1}º sonido</span>
            <span style="color:var(--ink-500);font-weight:700;font-size:0.85rem;">Vacío</span>
          </div>
        `;
      }
      return `
        <button
          type="button"
          class="sequence-slot is-filled"
          data-seq-remove="${slotIdx}"
          ${st.status !== 'answering' ? 'disabled' : ''}
          aria-label="Quitar ${escapeHTML(item.es)} de la posición ${slotIdx + 1}"
        >
          <span class="sequence-slot-num">${slotIdx + 1}º sonido ✕</span>
          <span class="sequence-slot-emoji" aria-hidden="true">${item.emoji}</span>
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
            <span>${card.emoji}</span>
            ${renderIllustrationExtras(card)}
          </span>
          <span class="option-written-label">${escapeHTML(card.es)}</span>
          ${
            isUsed
              ? `<span class="option-en-sub">${usedIdx + 1}º elegido</span>`
              : ''
          }
        </button>
      `;
    })
    .join('');

  return `
    <div class="mascot-prompt-row">
      <div aria-hidden="true">
        ${renderLeoSVG({ mood: 'excited', accessory: state.equippedAccessory, size: 80 })}
      </div>
      <div class="speech-bubble">
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          ${renderSoundWaves(isLeoSpeaking)}
          <span class="bubble-written-en" ${st.status !== 'answering' ? 'lang="en"' : ''}>
            ${
              st.status !== 'answering'
                ? escapeHTML(ex.sequenceEn)
                : 'Escucha los 3 sonidos en orden'
            }
          </span>
        </div>
        ${renderAudioPairButtons(ex.sequenceEn, 'Oír los 3')}
      </div>
    </div>

    <div class="sequence-slots-row" role="group" aria-label="Orden de los 3 sonidos">
      ${slotsHTML}
    </div>

    <div class="options-grid-pictures has-six" role="group" aria-label="Tarjetas disponibles">
      ${poolHTML}
    </div>
  `;
}

/* 8) NUEVO (Niveles 3 y 4): Detective de Historias (story-comprehension) */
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
          <span class="option-illustration" aria-hidden="true" style="font-size:2.6rem;">
            ${opt.emoji}
          </span>
          <span class="option-written-label">${escapeHTML(opt.es)}</span>
        </button>
      `;
    })
    .join('');

  return `
    <div class="mascot-prompt-row">
      <div aria-hidden="true">
        ${renderLeoSVG({ mood: 'thinking', accessory: state.equippedAccessory, size: 80 })}
      </div>
      <div class="speech-bubble">
        <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap;">
          ${renderSoundWaves(isLeoSpeaking)}
          <span class="bubble-written-en">Mini-historia de Leo</span>
          ${
            ex.allowTranscriptHint && !showTranscript
              ? `
                <button type="button" class="mini-audio-btn" id="toggle-story-text-btn">
                  👀 Ver texto
                </button>
              `
              : ''
          }
        </div>
        ${renderAudioPairButtons(ex.storyEn, 'Oír historia')}
      </div>
    </div>

    ${
      showTranscript
        ? `<p class="story-transcript-box" lang="en">📖 "${escapeHTML(ex.storyEn)}"</p>`
        : ''
    }

    <div class="options-grid-pictures" role="group" aria-label="Respuestas a la historia">
      ${optionsHTML}
    </div>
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
      const helperCopy =
        ex.type === 'audio-pairs'
          ? `Parejas de sonido unidas: ${st.matchedIds.length} de ${ex.pairsCount}`
          : '🎙️ Habla al micrófono de Leo para superar este reto oral';
      return `
        <div class="lesson-bottom-dock">
          <div class="dock-inner">
            <span class="dock-feedback-detail">${escapeHTML(helperCopy)}</span>
          </div>
        </div>
      `;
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
            ¡COMPROBAR!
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
          <span class="dock-feedback-icon" aria-hidden="true">${isCorrect ? '🌟' : '👂'}</span>
          <div>
            <p class="dock-feedback-title">${escapeHTML(st.feedbackTitle)}</p>
            <p class="dock-feedback-detail">${st.feedbackDetail}</p>
          </div>
        </div>
        <button
          type="button"
          class="btn-3d ${isCorrect ? 'btn-primary' : 'btn-gold'} dock-cta"
          id="next-step-btn"
        >
          CONTINUAR →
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
    detailHTML = `${escapeHTML(ex.target.emoji)} ${escapeHTML(
      ex.target.es
    )} → <strong lang="en">${escapeHTML(ex.target.en)}</strong>${
      ex.target.phonetic ? ` (/${escapeHTML(ex.target.phonetic)}/)` : ''
    }`;
    activeSession.practicedWordIds.add(ex.target.id);
  } else if (ex.type === 'echo-speak' || ex.type === 'pic-speak') {
    correct = true;
    spokenEn = ex.target.en;
    detailHTML = `${escapeHTML(ex.target.emoji)} ${escapeHTML(
      ex.target.es
    )} → <strong lang="en">${escapeHTML(ex.target.en)}</strong>`;
    activeSession.practicedWordIds.add(ex.target.id);
    activeSession.spokenWordIds.add(ex.target.id);
  } else if (ex.type === 'oral-dialogue') {
    correct = true;
    spokenEn = ex.dialogue.answerEn;
    detailHTML = `${escapeHTML(ex.dialogue.emoji)} Respuesta: <strong lang="en">${escapeHTML(
      ex.dialogue.answerEn
    )}</strong>`;
  } else if (ex.type === 'audio-sequence') {
    correct = st.sequencePickedIds.join(',') === ex.expectedIds.join(',');
    spokenEn = ex.sequenceEn;
    const orderEs = ex.targetWords.map((w) => `${w.emoji} ${w.es}`).join(' → ');
    detailHTML = `${escapeHTML(orderEs)} (<strong lang="en">${escapeHTML(ex.sequenceEn)}</strong>)`;
  } else if (ex.type === 'story-comprehension') {
    correct = st.selectedOptionId === ex.correctOption.id;
    spokenEn = ex.storyEn;
    detailHTML = `${escapeHTML(ex.correctOption.emoji)} ${escapeHTML(ex.correctOption.es)}`;
  }

  const praises = [
    `¡Qué nivelazo de inglés, ${state.learnerName}!`,
    '¡Súper oído y súper voz!',
    '¡Bravo! ¡Como un auténtico campeón!',
    '¡Fantástico! Very good!',
  ];

  if (correct) {
    st.status = 'correct';
    st.feedbackTitle = praises[activeSession.currentIndex % praises.length];
    st.feedbackDetail = detailHTML;
    if (!st.isRetry) {
      activeSession.firstTryCorrect += 1;
    }
    playCorrect();
    if (ex.type !== 'story-comprehension') {
      speakWord(spokenEn, false);
    }
    announce(st.feedbackTitle);
  } else {
    st.status = 'encourage';
    st.feedbackTitle = '¡Escucha con atención el orden o significado!';
    st.feedbackDetail = detailHTML;
    activeSession.mistakesCount += 1;
    if (state.hearts > 1) {
      state.hearts -= 1;
      saveState();
    }
    activeSession.queue.push({
      ...ex,
      isRetry: true,
    });
    playEncourage();
    speakWord(spokenEn, true);
    announce('Escucha cómo suena y lo volveremos a intentar al final.');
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
    if (!state.learnedWords.includes(wordId)) {
      state.learnedWords.push(wordId);
    }
  }
  for (const wordId of sess.spokenWordIds) {
    if (!state.spokenWords.includes(wordId)) {
      state.spokenWords.push(wordId);
    }
  }

  const allStepsDone = LESSON_META.every((m) =>
    isLessonDone(sess.unit.id, m.index, sess.difficultyLevel)
  );

  saveState();
  playCelebration();

  const accuracy = Math.max(
    75,
    Math.round((sess.firstTryCorrect / Math.max(1, sess.totalInitial)) * 100)
  );

  navigateWithTransition('¡Misión Oral Completada!', () => {
    document.body.classList.add('in-lesson');
    const main = document.getElementById('main-content');
    main.innerHTML = `
      <section class="victory-card">
        <div aria-hidden="true">
          ${renderLeoSVG({ mood: 'cheering', accessory: state.equippedAccessory, size: 128 })}
        </div>
        <div class="exercise-kicker">${lvMeta.icon} ¡Victoria en ${escapeHTML(
      lvMeta.shortLabel
    )}: ${escapeHTML(lvMeta.name)}!</div>
        <h1 id="main-heading" class="hero-title" tabindex="-1">
          ${
            sess.isHeartPractice
              ? `¡Energía al máximo, ${escapeHTML(state.learnerName)}!`
              : `¡Has superado el reto, ${escapeHTML(state.learnerName)}!`
          }
        </h1>
        <p class="hero-subtitle">
          ${
            allStepsDone && !isChestOpenedForLevel(sess.unit.id, sess.difficultyLevel)
              ? `¡Completaste los ${LESSON_META.length} pasos de "${escapeHTML(
                  sess.unit.title
                )}" en ${escapeHTML(lvMeta.shortLabel)}! ¡Abre tu Cofre Sorpresa en el mapa! 🎁`
              : 'Tu oído y tu pronunciación en inglés suben de nivel cada día.'
          }
        </p>

        <div class="victory-stats-grid">
          <div class="victory-stat-box">
            <span class="victory-stat-num">⭐ +${earnedXp}</span>
            <span class="victory-stat-lbl">Estrellas</span>
          </div>
          <div class="victory-stat-box">
            <span class="victory-stat-num">💎 +${earnedGems}</span>
            <span class="victory-stat-lbl">Gemas</span>
          </div>
          <div class="victory-stat-box">
            <span class="victory-stat-num">🎙️ ${accuracy}%</span>
            <span class="victory-stat-lbl">Precisión</span>
          </div>
        </div>

        <button type="button" class="btn-3d btn-primary" id="victory-return-btn" style="min-inline-size: 260px;">
          Volver al Mapa 🗺️
        </button>
      </section>
    `;
  });

  activeSession = null;
}

/* ==========================================================================
   Cofres por Nivel, Diálogos Nativos y Ajustes Familia
   ========================================================================== */

function handleChestTap(unitId) {
  const unit = UNITS.find((u) => u.id === unitId);
  if (!unit) return;

  const lv = state.difficultyLevel;
  const lvMeta = getLevelMeta(lv);
  const doneCount = LESSON_META.filter((m) => isLessonDone(unit.id, m.index, lv)).length;

  const dialog = document.getElementById('chest-dialog');
  const iconEl = document.getElementById('chest-dialog-icon');
  const titleEl = document.getElementById('chest-dialog-title');
  const descEl = document.getElementById('chest-dialog-desc');
  const badgesEl = document.getElementById('chest-dialog-badges');
  const chestGemBonus = 15 + lv * 10;

  if (doneCount < LESSON_META.length) {
    playTap();
    iconEl.textContent = '🔒';
    titleEl.textContent = `Cofre ${lvMeta.shortLabel}`;
    descEl.textContent = `Completa las ${LESSON_META.length} misiones de "${unit.title}" en ${lvMeta.shortLabel} (llevas ${doneCount} de ${LESSON_META.length}) para abrir este cofre.`;
    badgesEl.innerHTML = `
      <span class="reward-pill">${unit.sticker.emoji} Pegatina ${escapeHTML(unit.sticker.name)}</span>
      <span class="reward-pill">💎 +${chestGemBonus} gemas</span>
    `;
    dialog.showModal();
    return;
  }

  const chestKey = `${unit.id}-lv${lv}`;
  const firstOpen = !isChestOpenedForLevel(unit.id, lv);
  if (firstOpen) {
    state.openedChests[chestKey] = true;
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
  iconEl.textContent = unit.sticker.emoji;
  titleEl.textContent = firstOpen ? '¡Cofre del Tesoro Abierto!' : '¡Tu Pegatina Brillante!';
  descEl.textContent = `Premio de ${lvMeta.shortLabel} (${lvMeta.name}): "${unit.sticker.name}".`;
  badgesEl.innerHTML = `
    <span class="reward-pill">${unit.sticker.emoji} ${escapeHTML(unit.sticker.name)}</span>
    ${firstOpen ? `<span class="reward-pill">💎 +${chestGemBonus} gemas</span>` : ''}
  `;
  dialog.showModal();
}

function openHeartsDialog() {
  const dlg = document.getElementById('hearts-dialog');
  document.getElementById('hearts-dialog-mascot').innerHTML = renderLeoSVG({
    mood: 'happy',
    accessory: state.equippedAccessory,
    size: 84,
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
    '<option value="">✨ Voz natural de estudio Leo (Recomendada)</option>' +
    voices
      .map(
        (v) =>
          `<option value="${escapeHTML(v.voiceURI)}" ${
            v.voiceURI === current ? 'selected' : ''
          }>Voz del dispositivo: ${escapeHTML(v.name)} (${escapeHTML(v.lang)})</option>`
      )
      .join('');
}

function openSettingsDialog() {
  const dlg = document.getElementById('settings-dialog');
  populateVoiceSelect();

  document.getElementById('learner-name-input').value = state.learnerName;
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
      if (pressedOutside && e.target === dialog && isOutside(e, dialog)) {
        dialog.close();
      }
      pressedOutside = false;
    });
  }
}

/* ==========================================================================
   Eventos Globales
   ========================================================================== */

function bindEvents() {
  onSpeakStateChange((speaking) => {
    isLeoSpeaking = speaking;
    document.querySelectorAll('.sound-waves').forEach((el) => {
      if (!activeSession?.stepState?.isListeningMic) {
        el.classList.toggle('is-active', speaking);
      }
    });
  });

  document.getElementById('main-nav').addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-tab]');
    if (!tabBtn) return;
    const nextTab = tabBtn.dataset.tab;
    if (nextTab === currentTab) return;
    playTap();
    currentTab = nextTab;

    if (currentTab === 'learn') {
      navigateWithTransition('Camino Oral', renderLearnView);
    } else if (currentTab === 'words') {
      navigateWithTransition('Estudio de Voz', renderWordsView);
    } else if (currentTab === 'shop') {
      navigateWithTransition('Armario de Leo', renderShopView);
    }
  });

  document.getElementById('quick-pace-btn').addEventListener('click', () => {
    playTap();
    state.settings.slowDefault = !state.settings.slowDefault;
    saveState();
    applyGlobalSettingsToDOM();
    announce(
      state.settings.slowDefault
        ? 'Modo tortuga activado: Leo hablará más despacio'
        : 'Velocidad de voz normal activada'
    );
  });

  document.getElementById('open-settings-btn').addEventListener('click', () => {
    playTap();
    openSettingsDialog();
  });
  document.getElementById('open-profile-btn').addEventListener('click', () => {
    playTap();
    openSettingsDialog();
  });
  document.getElementById('open-hearts-btn').addEventListener('click', () => {
    playTap();
    openHeartsDialog();
  });

  document.getElementById('open-mobile-btn').addEventListener('click', () => {
    playTap();
    const urlEl = document.getElementById('public-mobile-url');
    if (urlEl) urlEl.textContent = PUBLIC_MOBILE_URL;
    const installBtn = document.getElementById('install-pwa-btn');
    if (installBtn) installBtn.hidden = !deferredInstallPrompt;
    document.getElementById('mobile-dialog').showModal();
  });

  document.getElementById('copy-mobile-url-btn').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    try {
      await navigator.clipboard.writeText(PUBLIC_MOBILE_URL);
      playCorrect();
      btn.textContent = '✅ ¡Enlace copiado!';
      announce('Enlace copiado al portapapeles.');
      window.setTimeout(() => {
        btn.textContent = '📋 Copiar enlace para enviar al móvil';
      }, 2200);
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
      const dlg = document.getElementById(btn.dataset.closeDialog);
      if (dlg) dlg.close();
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
      navigateWithTransition('Camino Oral', renderLearnView);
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
    announce('Corazones recargados al máximo: 5 de 5.');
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
    const nameVal = document.getElementById('learner-name-input').value.trim() || 'Lucas';
    state.learnerName = nameVal;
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
    announce('Ajustes guardados.');
  });

  document.getElementById('reset-progress-btn').addEventListener('click', () => {
    document.getElementById('reset-confirm-zone').hidden = false;
  });
  document.getElementById('cancel-reset-btn').addEventListener('click', () => {
    document.getElementById('reset-confirm-zone').hidden = true;
  });
  document.getElementById('confirm-reset-btn').addEventListener('click', () => {
    const keepName = state.learnerName;
    state = createDefaultState();
    state.learnerName = keepName;
    saveState();
    applyGlobalSettingsToDOM();
    syncHeader();
    document.getElementById('settings-dialog').close();
    currentTab = 'learn';
    renderLearnView();
    announce('Progreso reiniciado desde el principio.');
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
  // 0. Selector de Nivel de Dificultad en Camino
  const diffBtn = e.target.closest('[data-select-difficulty]');
  if (diffBtn) {
    const nextLv = Number(diffBtn.dataset.selectDifficulty);
    if (nextLv >= 1 && nextLv <= 4 && nextLv !== state.difficultyLevel) {
      playTap();
      state.difficultyLevel = nextLv;
      saveState();
      const lvMeta = getLevelMeta(nextLv);
      renderLearnView();
      announce(`Nivel cambiado a ${lvMeta.shortLabel}: ${lvMeta.name}`);
    }
    return;
  }

  // 1. Escuchar voz de Leo
  const speakBtn = e.target.closest('[data-speak-word]');
  if (speakBtn) {
    const word = speakBtn.dataset.speakWord;
    const slow = speakBtn.dataset.speakSlow === 'true';
    if (speakBtn.dataset.revealHint === 'true' && activeSession?.stepState) {
      activeSession.stepState.hintRevealed = true;
      renderActiveExercise();
    }
    speakWord(word, slow);
    return;
  }

  // 2. Práctica de micrófono en Estudio de Voz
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
    studioFeedbackByWord[wordId] = '🎙️ Dilo en voz alta...';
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
          studioFeedbackByWord[wordId] = '🌟 ¡Súper pronunciación!';
          playCorrect();
        } else {
          studioFeedbackByWord[wordId] = '👂 Escucha a Leo y prueba otra vez';
          playEncourage();
          speakWord(targetEn, true);
        }
        renderWordsView();
      },
      onError: () => {
        studioListeningWordId = null;
        studioFeedbackByWord[wordId] = 'Activa el permiso de micrófono para probarte';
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

  // 3. Empezar misión desde el camino
  const startNode = e.target.closest('[data-start-unit]');
  if (startNode) {
    playTap();
    startLesson(
      startNode.dataset.startUnit,
      Number(startNode.dataset.startLesson || 0),
      false
    );
    return;
  }

  // 4. Cofre del tesoro
  const chestNode = e.target.closest('[data-chest-unit]');
  if (chestNode) {
    handleChestTap(chestNode.dataset.chestUnit);
    return;
  }

  // 5. Saltar al Estudio de Voz de una unidad
  const jumpWordsBtn = e.target.closest('[data-jump-words]');
  if (jumpWordsBtn) {
    playTap();
    wordsUnitFilter = jumpWordsBtn.dataset.jumpWords;
    currentTab = 'words';
    navigateWithTransition('Estudio de Voz', renderWordsView);
    return;
  }

  // 6. Filtrar tarjetas en Estudio de Voz
  const filterBtn = e.target.closest('[data-filter-unit]');
  if (filterBtn) {
    playTap();
    wordsUnitFilter = filterBtn.dataset.filterUnit;
    renderWordsView();
    return;
  }

  // 7. Armario de Leo
  const buyBtn = e.target.closest('[data-buy-item]');
  if (buyBtn) {
    const item = SHOP_ITEMS.find((i) => i.id === buyBtn.dataset.buyItem);
    if (!item || state.gems < item.cost) return;
    state.gems -= item.cost;
    if (!state.ownedAccessories.includes(item.id)) {
      state.ownedAccessories.push(item.id);
    }
    state.equippedAccessory = item.id;
    saveState();
    playCelebration();
    renderShopView();
    announce(`¡Leo ahora lleva puesto ${item.name}!`);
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

  // 8. Volver al mapa tras victoria
  if (e.target.closest('#victory-return-btn')) {
    playTap();
    currentTab = 'learn';
    navigateWithTransition('Camino Oral', renderLearnView);
    return;
  }

  // 9. Interacciones dentro de una misión oral activa
  if (!activeSession) return;
  const ex = activeSession.queue[activeSession.currentIndex];
  const st = activeSession.stepState;

  if (e.target.closest('#lesson-quit-trigger')) {
    playTap();
    document.getElementById('quit-dialog-mascot').innerHTML = renderLeoSVG({
      mood: 'encouraging',
      accessory: state.equippedAccessory,
      size: 80,
    });
    document.getElementById('quit-dialog').showModal();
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

  if (e.target.closest('#toggle-story-text-btn')) {
    playTap();
    st.storyTranscriptShown = true;
    renderActiveExercise();
    return;
  }

  // Cadena de 3 Sonidos: añadir o quitar tarjeta en orden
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
    const slotIdx = Number(seqRemoveBtn.dataset.seqRemove);
    st.sequencePickedIds.splice(slotIdx, 1);
    renderActiveExercise();
    return;
  }

  // Seleccionar tarjeta en listen-pic o story-comprehension
  const picOpt = e.target.closest('[data-pick-option]');
  if (picOpt) {
    playTap();
    st.selectedOptionId = picOpt.dataset.pickOption;
    renderActiveExercise();
    return;
  }

  // Seleccionar y escuchar altavoz en pick-sound
  const speakerOpt = e.target.closest('[data-pick-speaker]');
  if (speakerOpt) {
    st.selectedOptionId = speakerOpt.dataset.pickSpeaker;
    speakWord(speakerOpt.dataset.speakerEn, false);
    renderActiveExercise();
    return;
  }

  // Parejas de Sonido y Dibujo
  const leftPairBtn = e.target.closest('[data-pair-left]');
  if (leftPairBtn) {
    playTap();
    st.selectedLeftId = leftPairBtn.dataset.pairLeft;
    st.mismatchPair = null;
    checkMatchAttempt(ex, st);
    return;
  }

  const rightPairBtn = e.target.closest('[data-pair-right]');
  if (rightPairBtn) {
    st.selectedRightId = rightPairBtn.dataset.pairRight;
    st.mismatchPair = null;
    speakWord(rightPairBtn.dataset.pairEn, false);
    checkMatchAttempt(ex, st);
    return;
  }

  // Grabadora propia voz
  if (e.target.closest('#record-self-btn')) {
    if (st.isRecordingSelf) return;
    recordChildVoiceClip({
      onStart: () => {
        st.isRecordingSelf = true;
        st.micFeedback = '🎤 ¡Habla ahora para grabar tu voz!';
        renderActiveExercise();
      },
      onDone: () => {
        st.isRecordingSelf = false;
        st.hasSelfRecording = true;
        st.micFeedback = '¡Grabado! Pulsa "🔁 Oír mi grabación" para escucharte.';
        renderActiveExercise();
      },
      onError: () => {
        st.isRecordingSelf = false;
        st.micFeedback = 'No se pudo acceder al micrófono para grabar.';
        renderActiveExercise();
      },
    });
    return;
  }

  if (e.target.closest('#play-self-btn')) {
    playRecordedChildClip();
    return;
  }

  if (e.target.closest('#manual-spoken-btn')) {
    st.spokenSuccess = true;
    evaluateCurrentStep();
    return;
  }

  if (e.target.closest('#start-mic-btn')) {
    if (st.isListeningMic) return;
    st.isListeningMic = true;
    st.micFeedback = '🎙️ ¡Dilo alto y claro en inglés!';
    renderActiveExercise();

    const expectedList =
      ex.acceptedEn ||
      (ex.target ? [ex.target.en] : [ex.dialogue?.answerEn || '']);
    const modelEn = ex.target ? ex.target.en : ex.dialogue?.answerEn || '';

    activeSpeechRecognizer = listenForEnglishWord(expectedList, {
      onInterim: (partial) => {
        st.micFeedback = `👂 Leo está oyendo: "${partial}..."`;
        const statusEl = document.querySelector('.mic-live-status');
        if (statusEl) statusEl.textContent = st.micFeedback;
      },
      onResult: ({ matched, heard }) => {
        st.isListeningMic = false;
        if (matched) {
          st.spokenSuccess = true;
          st.micFeedback = '🌟 ¡Leo te ha entendido perfecto!';
          evaluateCurrentStep();
        } else {
          st.micFeedback = heard
            ? '¡Casi! Escucha a Leo despacio y vuelve a probar al micro (o pulsa "Ya lo he dicho fuerte").'
            : 'No se oyó bien. ¡Acércate un poquito y dilo fuerte!';
          speakWord(modelEn, true);
          renderActiveExercise();
        }
      },
      onError: () => {
        st.isListeningMic = false;
        st.micFeedback =
          'Micrófono sin conexión o sin permiso. ¡Dilo fuerte con tu voz y pulsa "🙌 ¡Ya lo he dicho fuerte!"!';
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
  if (!st.selectedLeftId || !st.selectedRightId) {
    renderActiveExercise();
    return;
  }

  const leftId = st.selectedLeftId;
  const rightId = st.selectedRightId;

  if (leftId === rightId) {
    playMatch();
    st.matchedIds.push(leftId);
    activeSession.practicedWordIds.add(leftId);
    st.selectedLeftId = null;
    st.selectedRightId = null;

    if (st.matchedIds.length === ex.pairsCount) {
      st.status = 'correct';
      st.feedbackTitle = `¡Los ${ex.pairsCount} sonidos unidos!`;
      st.feedbackDetail = '¡Tienes un oído para el inglés increíble!';
      activeSession.firstTryCorrect += 1;
      playCelebration();
      announce('¡Todas las parejas de sonido completadas!');
    }
    renderActiveExercise();
    if (st.status === 'correct') {
      document.getElementById('next-step-btn')?.focus();
    }
  } else {
    playEncourage();
    st.mismatchPair = { left: leftId, right: rightId };
    st.selectedLeftId = null;
    st.selectedRightId = null;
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
