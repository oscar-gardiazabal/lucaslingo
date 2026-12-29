/**
 * Generador 100% ORAL multinivel (Niveles 1 a 4) para LucasLingo Oral.
 * Todas las tarjetas visuales incluyen SIEMPRE su palabra escrita para evitar ambigüedad.
 *
 * Dinámicas orales disponibles según el nivel de dificultad:
 * 1) listen-pic:          Escucha a Leo y elige la tarjeta (4 opciones en N1; 6 opciones y sin pista escrita previa en N2-N4)
 * 2) pick-sound:          Mira dibujo + palabra y elige entre 3 altavoces (N1) o 4 altavoces (N2-N4)
 * 3) echo-speak:          Escucha a Leo y repite con tu voz (palabras en N1; frases combinadas en N2-N3)
 * 4) pic-speak:           Mira dibujo + palabra en español y dilo tú solo en inglés (palabras en N1-N2; frases completas en N3-N4)
 * 5) oral-dialogue:       Conversa con Leo respondiendo a su pregunta hablada
 * 6) audio-pairs:         Une sonidos en inglés con tarjetas ilustradas (4 parejas en N1; 5 en N2-N3; 6 en N4)
 * 7) audio-sequence:      (N3-N4) Escucha 3 palabras seguidas y toca las 3 tarjetas en el mismo orden exacto (1º, 2º, 3º)
 * 8) story-comprehension: (N3-N4) Escucha una mini-historia de 2 frases en inglés y responde a la pregunta de comprensión
 */

import { UNITS, getAllWords } from './curriculum.js';

function shuffle(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function pickDistractors(pool, targetId, count = 3) {
  const seenEs = new Set();
  const targetItem = pool.find((w) => w.id === targetId);
  if (targetItem) seenEs.add(targetItem.es);

  const uniqueCandidates = [];
  for (const item of shuffle(pool)) {
    if (item.id === targetId) continue;
    if (seenEs.has(item.es)) continue;
    seenEs.add(item.es);
    uniqueCandidates.push(item);
    if (uniqueCandidates.length >= count) break;
  }
  return uniqueCandidates;
}

export function buildLessonExercises(unitId, lessonIndex = 0, difficultyLevel = 1) {
  const unit = UNITS.find((u) => u.id === unitId) || UNITS[0];
  const lv = Math.min(4, Math.max(1, Number(difficultyLevel) || 1));

  const words = unit.words;
  const phrases = unit.phrases || [];
  const dialogues = unit.dialogues || [];
  const sequences = unit.sequences || [];
  const stories = unit.stories || [];

  // En Nivel 4 mezclamos también vocabulario de otras unidades como distractores expertos
  const globalWords = lv === 4 ? getAllWords() : words;
  const combinedUnitItems = [...words, ...phrases];
  const distractorPool = lv === 4 ? [...combinedUnitItems, ...globalWords] : lv >= 2 ? combinedUnitItems : words;

  const rotWords = rotateArray(words, (lessonIndex * 2) % words.length);
  const w = (idx) => rotWords[idx % rotWords.length];
  const ph = (idx) => (phrases.length ? phrases[(lessonIndex + idx) % phrases.length] : w(idx));
  const dlg = (idx) => (dialogues.length ? dialogues[(lessonIndex + idx) % dialogues.length] : null);
  const seq = (idx) => (sequences.length ? sequences[(lessonIndex + idx) % sequences.length] : null);
  const sty = (idx) => (stories.length ? stories[(lessonIndex + idx) % stories.length] : null);

  // =========================================================================
  // NIVEL 1 · EXPLORADOR (6-7 retos · Palabras clave + pistas visibles)
  // =========================================================================
  if (lv === 1) {
    const pairPool = shuffle(rotWords.slice(0, 6)).slice(0, 4);
    if (lessonIndex === 0) {
      return [
        makeListenPicExercise(w(0), words, { optionCount: 4, showPromptEn: true, showPhonetics: true }),
        makeEchoSpeakExercise(w(0), { showPhonetics: true }),
        makePickSoundExercise(w(1), words, { speakerCount: 3 }),
        makeListenPicExercise(w(2), words, { optionCount: 4, showPromptEn: true, showPhonetics: true }),
        makeEchoSpeakExercise(w(2), { showPhonetics: true }),
        makeAudioPairsExercise(pairPool),
      ];
    }
    if (lessonIndex === 1) {
      const list = [
        makeListenPicExercise(w(0), words, { optionCount: 4, showPromptEn: true, showPhonetics: true }),
        makePicSpeakExercise(w(1), { showPhonetics: true }),
        makePickSoundExercise(w(2), words, { speakerCount: 3 }),
        makePicSpeakExercise(w(3), { showPhonetics: true }),
      ];
      if (dlg(0)) list.push(makeOralDialogueExercise(dlg(0), { showPromptEn: true, showPhonetics: true }));
      list.push(makeAudioPairsExercise(pairPool));
      return list;
    }
    if (lessonIndex === 2) {
      const list = [makePickSoundExercise(w(0), words, { speakerCount: 3 })];
      if (dlg(0)) list.push(makeOralDialogueExercise(dlg(0), { showPromptEn: true, showPhonetics: true }));
      list.push(makePicSpeakExercise(w(1), { showPhonetics: true }));
      if (dlg(1)) list.push(makeOralDialogueExercise(dlg(1), { showPromptEn: true, showPhonetics: true }));
      list.push(makeListenPicExercise(w(2), words, { optionCount: 4, showPromptEn: true, showPhonetics: true }));
      list.push(makeAudioPairsExercise(pairPool));
      return list;
    }
    // Paso 4: Gran Jefe Oral Nivel 1 (7 retos)
    const boss1 = [
      makeListenPicExercise(w(0), words, { optionCount: 4, showPromptEn: true, showPhonetics: true }),
      makePickSoundExercise(w(1), words, { speakerCount: 3 }),
      makePicSpeakExercise(w(2), { showPhonetics: true }),
    ];
    if (dlg(0)) boss1.push(makeOralDialogueExercise(dlg(0), { showPromptEn: true, showPhonetics: true }));
    boss1.push(makePicSpeakExercise(w(4), { showPhonetics: true }));
    if (dlg(2)) boss1.push(makeOralDialogueExercise(dlg(2), { showPromptEn: true, showPhonetics: true }));
    boss1.push(makeAudioPairsExercise(shuffle(words).slice(0, 4)));
    return boss1;
  }

  // =========================================================================
  // NIVEL 2 · AVENTURERO (8 retos · Frases cortas, 6 opciones, sin texto inglés previo en escucha)
  // =========================================================================
  if (lv === 2) {
    const pairPool = shuffle(combinedUnitItems).slice(0, 5);
    const list = [
      makeListenPicExercise(w(0), distractorPool, { optionCount: 6, showPromptEn: false, showPhonetics: true }),
      makeEchoSpeakExercise(ph(0), { showPhonetics: true, isPhrase: true }),
      makePickSoundExercise(w(1), distractorPool, { speakerCount: 4 }),
      makeListenPicExercise(ph(1), distractorPool, { optionCount: 6, showPromptEn: false, showPhonetics: true }),
      makePicSpeakExercise(lessonIndex >= 1 ? ph(0) : w(2), { showPhonetics: true }),
    ];
    if (dlg(0)) list.push(makeOralDialogueExercise(dlg(0), { showPromptEn: false, showPhonetics: true }));
    if (lessonIndex >= 2) {
      list.push(makePicSpeakExercise(ph(2), { showPhonetics: true }));
    } else {
      list.push(makePickSoundExercise(ph(2), distractorPool, { speakerCount: 4 }));
    }
    list.push(makeAudioPairsExercise(pairPool));
    return list;
  }

  // =========================================================================
  // NIVEL 3 · CAMPEÓN (9 retos · Mini-historias, Cadenas de 3 sonidos, 5 parejas, sin muleta fonética)
  // =========================================================================
  if (lv === 3) {
    const pairPool = shuffle(combinedUnitItems).slice(0, 5);
    const list = [
      makeListenPicExercise(ph(0), distractorPool, { optionCount: 6, showPromptEn: false, showPhonetics: false }),
    ];
    if (seq(0)) list.push(makeAudioSequenceExercise(seq(0), words));
    if (sty(0)) list.push(makeStoryComprehensionExercise(sty(0), { allowTranscriptHint: true }));
    list.push(makePicSpeakExercise(ph(1), { showPhonetics: false }));
    list.push(makePickSoundExercise(ph(2), distractorPool, { speakerCount: 4 }));
    if (dlg(0)) list.push(makeOralDialogueExercise(dlg(0), { showPromptEn: false, showPhonetics: false }));
    if (lessonIndex >= 2 && sty(1)) {
      list.push(makeStoryComprehensionExercise(sty(1), { allowTranscriptHint: true }));
    } else if (seq(1)) {
      list.push(makeAudioSequenceExercise(seq(1), words));
    }
    list.push(makePicSpeakExercise(w(3), { showPhonetics: false }));
    list.push(makeAudioPairsExercise(pairPool));
    return list;
  }

  // =========================================================================
  // NIVEL 4 · MAESTRO (10 retos expertos · Sin pistas, Historias puras, Frases habladas y 6 parejas)
  // =========================================================================
  const pairPool4 = shuffle(combinedUnitItems).slice(0, 6);
  const list4 = [];
  if (sty(0)) list4.push(makeStoryComprehensionExercise(sty(0), { allowTranscriptHint: false }));
  if (seq(0)) list4.push(makeAudioSequenceExercise(seq(0), words));
  list4.push(makePicSpeakExercise(ph(0), { showPhonetics: false, expertMode: true }));
  list4.push(makeListenPicExercise(ph(1), distractorPool, { optionCount: 6, showPromptEn: false, showPhonetics: false }));
  if (dlg(0)) list4.push(makeOralDialogueExercise(dlg(0), { showPromptEn: false, showPhonetics: false, expertMode: true }));
  list4.push(makePickSoundExercise(ph(2), distractorPool, { speakerCount: 4 }));
  if (sty(1)) list4.push(makeStoryComprehensionExercise(sty(1), { allowTranscriptHint: false }));
  if (seq(1)) list4.push(makeAudioSequenceExercise(seq(1), words));
  list4.push(makePicSpeakExercise(ph(2), { showPhonetics: false, expertMode: true }));
  list4.push(makeAudioPairsExercise(pairPool4));
  return list4;
}

export function buildHeartPracticeExercises(learnedWordIds = [], difficultyLevel = 1) {
  const all = getAllWords();
  const learnedPool = all.filter((w) => learnedWordIds.includes(w.id));
  const sourcePool =
    learnedPool.length >= 6 ? learnedPool : UNITS[0].words.concat(UNITS[1].words);
  const picked = shuffle(sourcePool).slice(0, 5);
  const lv = Number(difficultyLevel) || 1;

  return [
    makeListenPicExercise(picked[0], sourcePool, {
      optionCount: lv >= 2 ? 6 : 4,
      showPromptEn: lv === 1,
      showPhonetics: lv <= 2,
    }),
    makeEchoSpeakExercise(picked[1], { showPhonetics: lv <= 2 }),
    makePickSoundExercise(picked[2], sourcePool, { speakerCount: lv >= 2 ? 4 : 3 }),
    makeAudioPairsExercise(picked.slice(0, lv >= 2 ? 5 : 4)),
  ];
}

function rotateArray(arr, offset) {
  if (!arr.length) return [];
  const k = offset % arr.length;
  return [...arr.slice(k), ...arr.slice(0, k)];
}

function makeListenPicExercise(target, pool, { optionCount = 4, showPromptEn = true, showPhonetics = true } = {}) {
  const distractors = pickDistractors(pool, target.id, optionCount - 1);
  const options = shuffle([target, ...distractors]);
  return {
    id: `lp-${target.id}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'listen-pic',
    kicker: optionCount >= 6 ? '🎧 Súper Oído Avanzado' : '🎧 Súper Oído',
    promptTitle: 'Escucha a Leo y toca la tarjeta correcta',
    target,
    options,
    showPromptEn,
    showPhonetics,
  };
}

function makePickSoundExercise(target, pool, { speakerCount = 3 } = {}) {
  const colors = ['#0284C7', '#7C3AED', '#D97706', '#0D9488'];
  const lips = ['#036093', '#5B21B6', '#A15603', '#0F6A62'];
  const distractors = pickDistractors(pool, target.id, speakerCount - 1);
  const audioOptions = shuffle([target, ...distractors]).map((item, idx) => ({
    ...item,
    speakerNumber: idx + 1,
    speakerColor: colors[idx % colors.length],
    speakerLip: lips[idx % lips.length],
  }));
  return {
    id: `ps-${target.id}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'pick-sound',
    kicker: speakerCount >= 4 ? '🔊 Cuatro Altavoces' : '🔊 Tres Altavoces',
    promptTitle: 'Toca cada altavoz y elige cuál dice esta tarjeta en inglés',
    target,
    audioOptions,
  };
}

function makeEchoSpeakExercise(target, { showPhonetics = true, isPhrase = false } = {}) {
  return {
    id: `ec-${target.id}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'echo-speak',
    kicker: isPhrase ? '🎙️ Repite la Frase' : '🎙️ Eco con Leo',
    promptTitle: isPhrase
      ? 'Escucha la frase de Leo y repítela entera al micrófono'
      : 'Escucha a Leo y repítelo fuerte al micrófono',
    target,
    showPhonetics,
    acceptedEn: [target.en],
  };
}

function makePicSpeakExercise(target, { showPhonetics = true, expertMode = false } = {}) {
  return {
    id: `pk-${target.id}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'pic-speak',
    kicker: expertMode ? '👑 Reto Maestro de Voz' : '🗣️ ¡Dilo Tú Solo!',
    promptTitle: '¿Cómo se dice esto en inglés? ¡Dilo al micrófono!',
    target,
    showPhonetics,
    expertMode,
    acceptedEn: [target.en, `A ${target.en}`, `The ${target.en}`],
  };
}

function makeOralDialogueExercise(
  dialogue,
  { showPromptEn = true, showPhonetics = true, expertMode = false } = {}
) {
  return {
    id: `od-${dialogue.id}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'oral-dialogue',
    kicker: '💬 Conversa con Leo',
    promptTitle: 'Escucha a Leo y respóndele hablando en inglés',
    dialogue,
    showPromptEn,
    showPhonetics,
    expertMode,
    acceptedEn: dialogue.acceptedEn || [dialogue.answerEn],
  };
}

function makeAudioPairsExercise(itemsList) {
  const soundColors = [
    { bg: '#EFF6FF', border: '#60A5FA', label: 'Sonido 1', icon: '🎵' },
    { bg: '#F5F3FF', border: '#A78BFA', label: 'Sonido 2', icon: '🎶' },
    { bg: '#FFFBEB', border: '#FBBF24', label: 'Sonido 3', icon: '🔔' },
    { bg: '#ECFDF5', border: '#34D399', label: 'Sonido 4', icon: '🎺' },
    { bg: '#FDF2F8', border: '#F472B6', label: 'Sonido 5', icon: '🎸' },
    { bg: '#ECFEFF', border: '#22D3EE', label: 'Sonido 6', icon: '🥁' },
  ];

  const leftPictures = shuffle(
    itemsList.map((w) => ({
      id: w.id,
      emoji: w.emoji,
      es: w.es,
      swatch: w.swatch || null,
      swatchBorder: w.swatchBorder || null,
      count: w.count,
    }))
  );

  const rightSounds = shuffle(itemsList).map((w, idx) => ({
    id: w.id,
    en: w.en,
    phonetic: w.phonetic,
    ...soundColors[idx % soundColors.length],
  }));

  return {
    id: `ap-${Math.random().toString(36).slice(2, 6)}`,
    type: 'audio-pairs',
    kicker: '🎵 Sonido y Significado',
    promptTitle: `Une cada uno de los ${itemsList.length} sonidos con su tarjeta`,
    pairsCount: itemsList.length,
    words: itemsList,
    leftPictures,
    rightSounds,
  };
}

function makeAudioSequenceExercise(sequenceObj, unitWords) {
  const targetWords = sequenceObj.wordIds
    .map((id) => unitWords.find((w) => w.id === id))
    .filter(Boolean);
  const distractors = pickDistractors(unitWords, '', 6)
    .filter((w) => !sequenceObj.wordIds.includes(w.id))
    .slice(0, 3);
  const cardPool = shuffle([...targetWords, ...distractors]);

  return {
    id: `sq-${sequenceObj.id}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'audio-sequence',
    kicker: '⚡ Cadena de 3 Sonidos',
    promptTitle: 'Escucha a Leo y toca las 3 tarjetas en el mismo orden',
    sequenceEn: sequenceObj.en,
    expectedIds: targetWords.map((w) => w.id),
    targetWords,
    cardPool,
  };
}

function makeStoryComprehensionExercise(storyObj, { allowTranscriptHint = true } = {}) {
  return {
    id: `st-${storyObj.id}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'story-comprehension',
    kicker: '🕵️ Detective de Historias',
    promptTitle: storyObj.questionEs,
    storyEn: storyObj.storyEn,
    allowTranscriptHint,
    options: shuffle(storyObj.options),
    correctOption: storyObj.options.find((o) => o.correct) || storyObj.options[0],
  };
}
