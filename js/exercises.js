/**
 * Generador 100% ORAL de misiones para 1º de Primaria (cero lectura/escritura obligatoria).
 * Combina 6 dinámicas exclusivas de oído (Listening) y habla (Speaking):
 * 1) listen-pic:    Escucha a Leo y toca el dibujo (sin texto escrito)
 * 2) echo-speak:    Escucha a Leo y repite la palabra al micrófono (imitación guiada)
 * 3) pick-sound:    Mira 1 dibujo y elige cuál de los 3 altavoces lo dice bien (solo audio)
 * 4) pic-speak:     Mira el dibujo y dilo tú solo en inglés al micrófono (memoria oral activa)
 * 5) oral-dialogue: Leo te hace una pregunta hablada en inglés y tú le respondes hablando
 * 6) audio-pairs:   Une 4 botones de sonido puro con sus 4 dibujos (sin palabras escritas)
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
  const candidates = shuffle(pool.filter((w) => w.id !== targetId));
  return candidates.slice(0, count);
}

export function buildLessonExercises(unitId, lessonIndex = 0) {
  const unit = UNITS.find((u) => u.id === unitId) || UNITS[0];
  const words = unit.words;
  const dialogues = unit.dialogues || [];

  const sliceStart =
    lessonIndex === 0 ? 0 : lessonIndex === 1 ? Math.min(3, Math.max(0, words.length - 5)) : 0;
  const focusWords =
    lessonIndex === 2
      ? shuffle(words).slice(0, 6)
      : words.slice(sliceStart, sliceStart + 5);

  const w0 = focusWords[0] || words[0];
  const w1 = focusWords[1] || words[1 % words.length];
  const w2 = focusWords[2] || words[2 % words.length];
  const w3 = focusWords[3] || words[3 % words.length];
  const w4 = focusWords[4] || words[4 % words.length];

  const d0 = dialogues[lessonIndex % Math.max(1, dialogues.length)];
  const d1 = dialogues[(lessonIndex + 1) % Math.max(1, dialogues.length)];
  const pairPool = shuffle(focusWords.length >= 4 ? focusWords : words).slice(0, 4);

  // Paso 1: Escucha y Repite (Calentamiento auditivo + eco guiado con Leo)
  if (lessonIndex === 0) {
    return [
      makeListenPicExercise(w0, words),
      makeEchoSpeakExercise(w0),
      makePickSoundExercise(w1, words),
      makeListenPicExercise(w2, words),
      makeEchoSpeakExercise(w2),
      makeAudioPairsExercise(pairPool),
    ];
  }

  // Paso 2: Habla Tú Solo (Discriminación auditiva + nombrar dibujos de memoria + 1 diálogo)
  if (lessonIndex === 1) {
    const seq = [
      makeListenPicExercise(w0, words),
      makePicSpeakExercise(w1),
      makePickSoundExercise(w2, words),
      makePicSpeakExercise(w3),
    ];
    if (d0) seq.push(makeOralDialogueExercise(d0));
    else seq.push(makeEchoSpeakExercise(w4));
    seq.push(makeAudioPairsExercise(pairPool));
    return seq;
  }

  // Paso 3: Conversa con Leo (Diálogos hablados pregunta-respuesta + producción oral activa)
  const step3 = [makePickSoundExercise(w0, words)];
  if (d0) step3.push(makeOralDialogueExercise(d0));
  step3.push(makePicSpeakExercise(w1));
  if (d1 && d1.id !== d0?.id) step3.push(makeOralDialogueExercise(d1));
  else step3.push(makeEchoSpeakExercise(w2));
  step3.push(makeListenPicExercise(w3, words));
  step3.push(makeAudioPairsExercise(pairPool));
  return step3;
}

export function buildHeartPracticeExercises(learnedWordIds = []) {
  const all = getAllWords();
  const learnedPool = all.filter((w) => learnedWordIds.includes(w.id));
  const sourcePool =
    learnedPool.length >= 6 ? learnedPool : UNITS[0].words.concat(UNITS[1].words);
  const picked = shuffle(sourcePool).slice(0, 4);

  return [
    makeListenPicExercise(picked[0], sourcePool),
    makeEchoSpeakExercise(picked[1]),
    makePickSoundExercise(picked[2], sourcePool),
    makeAudioPairsExercise(picked.slice(0, 4)),
  ];
}

function makeListenPicExercise(target, pool) {
  const options = shuffle([target, ...pickDistractors(pool, target.id, 3)]);
  return {
    id: `lp-${target.id}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'listen-pic',
    kicker: '🎧 Súper Oído',
    promptTitle: 'Escucha a Leo y toca el dibujo',
    target,
    options,
  };
}

function makePickSoundExercise(target, pool) {
  const audioOptions = shuffle([target, ...pickDistractors(pool, target.id, 2)]).map(
    (item, idx) => ({
      ...item,
      speakerNumber: idx + 1,
      speakerColor: ['#0284C7', '#7C3AED', '#D97706'][idx % 3],
      speakerLip: ['#036093', '#5B21B6', '#A15603'][idx % 3],
    })
  );
  return {
    id: `ps-${target.id}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'pick-sound',
    kicker: '🔊 Tres Altavoces',
    promptTitle: 'Toca cada altavoz y elige cuál nombra este dibujo',
    target,
    audioOptions,
  };
}

function makeEchoSpeakExercise(target) {
  return {
    id: `ec-${target.id}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'echo-speak',
    kicker: '🎙️ Eco con Leo',
    promptTitle: 'Escucha a Leo y repítelo fuerte al micrófono',
    target,
    acceptedEn: [target.en],
  };
}

function makePicSpeakExercise(target) {
  return {
    id: `pk-${target.id}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'pic-speak',
    kicker: '🗣️ ¡Dilo Tú Solo!',
    promptTitle: '¿Cómo se dice en inglés? ¡Dilo al micrófono!',
    target,
    acceptedEn: [target.en, `A ${target.en}`, `The ${target.en}`],
  };
}

function makeOralDialogueExercise(dialogue) {
  return {
    id: `od-${dialogue.id}-${Math.random().toString(36).slice(2, 6)}`,
    type: 'oral-dialogue',
    kicker: '💬 Conversa con Leo',
    promptTitle: 'Escucha a Leo y respóndele hablando en inglés',
    dialogue,
    acceptedEn: dialogue.acceptedEn || [dialogue.answerEn],
  };
}

function makeAudioPairsExercise(wordsFour) {
  const soundColors = [
    { bg: '#EFF6FF', border: '#60A5FA', label: 'Sonido 1', icon: '🎵' },
    { bg: '#F5F3FF', border: '#A78BFA', label: 'Sonido 2', icon: '🎶' },
    { bg: '#FFFBEB', border: '#FBBF24', label: 'Sonido 3', icon: '🔔' },
    { bg: '#ECFDF5', border: '#34D399', label: 'Sonido 4', icon: '🎺' },
  ];

  const leftPictures = shuffle(
    wordsFour.map((w) => ({
      id: w.id,
      emoji: w.emoji,
      es: w.es,
      swatch: w.swatch || null,
      swatchBorder: w.swatchBorder || null,
      count: w.count,
    }))
  );

  const rightSounds = shuffle(wordsFour).map((w, idx) => ({
    id: w.id,
    en: w.en,
    phonetic: w.phonetic,
    ...soundColors[idx % soundColors.length],
  }));

  return {
    id: `ap-${Math.random().toString(36).slice(2, 6)}`,
    type: 'audio-pairs',
    kicker: '🎵 Sonido y Dibujo',
    promptTitle: 'Toca un sonido en inglés y únelo con su dibujo',
    pairsCount: wordsFour.length,
    words: wordsFour,
    leftPictures,
    rightSounds,
  };
}
