/**
 * Motor 100% ORAL de LucasLingo con audios MP3 reales (Gemini 3.8 Flash TTS · voz Charon):
 * 1) Reproductor HTML5 persistente desbloqueado para iOS Safari, Android Chrome y Linux Desktop
 * 2) Modo tortuga 🐢 real mediante playbackRate con preservesPitch (sin deformar el timbre humano)
 * 3) Precarga instantánea de los MP3 de cada misión para latencia cero en móvil
 * 4) Efectos musicales Web Audio API, reconocimiento fonético infantil y grabadora de propia voz
 */

import { AUDIO_MANIFEST } from './audio-manifest.js';

let audioCtx = null;
let soundEnabled = true;
let preferredVoiceURI = '';
let cachedVoices = [];
let activeSpeakStateListener = null;
let lastRecordedAudioUrl = null;
let mobileAudioUnlocked = false;

// Instancia persistente única de HTMLAudioElement para voz (mantiene bendición táctil en iOS Safari)
const sharedVoiceAudio = typeof Audio !== 'undefined' ? new Audio() : null;
if (sharedVoiceAudio) {
  sharedVoiceAudio.preload = 'auto';
  sharedVoiceAudio.playsInline = true;
}

// Instancia persistente de HTMLAudioElement para efectos musicales tipo Duolingo (suena en iOS incluso con pestaña de silencio)
const SFX_URLS = {
  correct: './assets/audio/sfx-correct.mp3',
  match: './assets/audio/sfx-match.mp3',
  encourage: './assets/audio/sfx-encourage.mp3',
  celebration: './assets/audio/sfx-celebration.mp3',
};

const sharedSfxAudio = typeof Audio !== 'undefined' ? new Audio() : null;
if (sharedSfxAudio) {
  sharedSfxAudio.preload = 'auto';
  sharedSfxAudio.playsInline = true;
}

const preloadedUrls = new Set();

function preloadSfxAssets() {
  for (const url of Object.values(SFX_URLS)) {
    if (!preloadedUrls.has(url)) {
      preloadedUrls.add(url);
      fetch(url).catch(() => {});
    }
  }
}
preloadSfxAssets();

function normalizeManifestLookupKey(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/-/g, ' ')
    .replace(/\s+/g, ' ');
}

export function getAudioUrlForText(text) {
  const key = normalizeManifestLookupKey(text);
  return AUDIO_MANIFEST[key] || null;
}

export function preloadAudioTexts(texts = []) {
  for (const t of texts) {
    const url = getAudioUrlForText(t);
    if (url && !preloadedUrls.has(url)) {
      preloadedUrls.add(url);
      fetch(url).catch(() => {});
    }
  }
}

function getAudioContext() {
  if (!soundEnabled) return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

export function setupMobileAudioUnlock() {
  if (mobileAudioUnlocked) return;
  const unlock = () => {
    if (mobileAudioUnlocked) return;
    mobileAudioUnlocked = true;
    try {
      const ctx = getAudioContext();
      if (ctx) {
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      }
      // Bendecir sharedSfxAudio en el primer gesto táctil para iOS/Android
      if (sharedSfxAudio && sharedSfxAudio.paused && !sharedSfxAudio.src) {
        sharedSfxAudio.muted = true;
        sharedSfxAudio.src = SFX_URLS.correct;
        const ps = sharedSfxAudio.play();
        if (ps && typeof ps.then === 'function') {
          ps.then(() => {
            sharedSfxAudio.pause();
            sharedSfxAudio.currentTime = 0;
            sharedSfxAudio.muted = false;
          }).catch(() => {
            sharedSfxAudio.muted = false;
          });
        } else {
          sharedSfxAudio.muted = false;
        }
      }
      // Bendecir sharedVoiceAudio en el primer gesto si aún no está reproduciendo nada
      if (sharedVoiceAudio && sharedVoiceAudio.paused && !sharedVoiceAudio.src) {
        const helloUrl = getAudioUrlForText('Hello');
        if (helloUrl) {
          sharedVoiceAudio.muted = true;
          sharedVoiceAudio.src = helloUrl;
          const p = sharedVoiceAudio.play();
          if (p && typeof p.then === 'function') {
            p.then(() => {
              sharedVoiceAudio.pause();
              sharedVoiceAudio.currentTime = 0;
              sharedVoiceAudio.muted = false;
            }).catch(() => {
              sharedVoiceAudio.muted = false;
            });
          } else {
            sharedVoiceAudio.muted = false;
          }
        }
      }
    } catch {}
    window.removeEventListener('pointerdown', unlock, true);
    window.removeEventListener('touchstart', unlock, true);
  };
  window.addEventListener('pointerdown', unlock, true);
  window.addEventListener('touchstart', unlock, true);
}

export function setSoundEnabled(enabled) {
  soundEnabled = Boolean(enabled);
}

export function setPreferredVoiceURI(uri) {
  preferredVoiceURI = uri || '';
}

export function onSpeakStateChange(listener) {
  activeSpeakStateListener = listener;
}

export function stopActiveSpeech() {
  if (sharedVoiceAudio && !sharedVoiceAudio.paused) {
    try {
      sharedVoiceAudio.pause();
      sharedVoiceAudio.currentTime = 0;
    } catch {}
  }
  if ('speechSynthesis' in window && window.speechSynthesis.speaking) {
    try {
      window.speechSynthesis.cancel();
    } catch {}
  }
  if (activeSpeakStateListener) activeSpeakStateListener(false);
}

function playMalletNoteWebAudio(freq, startOffset, decay = 0.18, peakGain = 0.24, withChord = false) {
  const ctx = getAudioContext();
  if (!ctx) return;
  const now = ctx.currentTime + startOffset;

  const partials = [
    { mult: 1.0, gain: 1.0, dec: decay, type: 'sine' },
    { mult: 2.0, gain: 0.32, dec: decay * 0.58, type: 'sine' },
  ];
  if (withChord) {
    partials.push({ mult: 1.1892, gain: 0.24, dec: decay * 0.82, type: 'sine' });
    partials.push({ mult: 3.0, gain: 0.11, dec: 0.05, type: 'sine' });
  }

  for (const p of partials) {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = p.type;
    osc.frequency.setValueAtTime(freq * p.mult, now);

    const amp = peakGain * p.gain;
    gain.gain.setValueAtTime(0.0008, now);
    gain.gain.linearRampToValueAtTime(amp, now + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0008, now + p.dec * 3.4);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + p.dec * 3.5);
  }
}

function playSfxClip(url, volume, webAudioFallback) {
  if (!soundEnabled) return;
  if (sharedSfxAudio) {
    try {
      sharedSfxAudio.pause();
      sharedSfxAudio.muted = false;
      sharedSfxAudio.volume = volume;
      if (!sharedSfxAudio.src || !sharedSfxAudio.src.endsWith(url.replace('./', '/'))) {
        sharedSfxAudio.src = url;
      }
      sharedSfxAudio.currentTime = 0;
      const p = sharedSfxAudio.play();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          if (webAudioFallback) webAudioFallback();
        });
      }
      return;
    } catch {}
  }
  if (webAudioFallback) webAudioFallback();
}

export function playTap() {
  playMalletNoteWebAudio(520, 0, 0.03, 0.09, false);
}

export function playMicStart() {
  playMalletNoteWebAudio(440, 0, 0.04, 0.11, false);
  playMalletNoteWebAudio(660, 0.06, 0.06, 0.12, false);
}

export function playMatch() {
  stopActiveSpeech();
  playSfxClip(SFX_URLS.match, 0.85, () => {
    playMalletNoteWebAudio(659.25, 0, 0.06, 0.2, false);
    playMalletNoteWebAudio(880.0, 0.06, 0.1, 0.24, false);
  });
}

/**
 * Sonido de acierto estilo Duolingo ("ba-DING!"): tercera mayor ascendente F#5 -> A#5 con brillo armónico.
 */
export function playCorrect() {
  stopActiveSpeech();
  playSfxClip(SFX_URLS.correct, 0.96, () => {
    playMalletNoteWebAudio(739.99, 0, 0.095, 0.26, false);
    playMalletNoteWebAudio(932.33, 0.105, 0.22, 0.34, true);
  });
}

export function playEncourage() {
  stopActiveSpeech();
  playSfxClip(SFX_URLS.encourage, 0.68, () => {
    playMalletNoteWebAudio(329.63, 0, 0.1, 0.16, false);
    playMalletNoteWebAudio(277.18, 0.115, 0.15, 0.15, false);
  });
}

export function playCelebration() {
  stopActiveSpeech();
  playSfxClip(SFX_URLS.celebration, 0.96, () => {
    const notes = [739.99, 932.33, 1108.73, 1479.98];
    notes.forEach((note, idx) => {
      playMalletNoteWebAudio(note, idx * 0.096, idx === 3 ? 0.32 : 0.14, 0.28, idx === 3);
    });
  });
}

export function initVoices(onReady) {
  if (!('speechSynthesis' in window)) return;
  const refresh = () => {
    cachedVoices = window.speechSynthesis
      .getVoices()
      .filter((v) => /^en(-|_|$)/i.test(v.lang));
    if (typeof onReady === 'function') {
      onReady(cachedVoices);
    }
  };
  refresh();
  if ('onvoiceschanged' in window.speechSynthesis) {
    window.speechSynthesis.addEventListener('voiceschanged', refresh);
  }
}

export function getEnglishVoices() {
  if (!('speechSynthesis' in window)) return [];
  const live = window.speechSynthesis
    .getVoices()
    .filter((v) => /^en(-|_|$)/i.test(v.lang));
  if (live.length > 0) {
    cachedVoices = live;
  }
  return cachedVoices;
}

function pickBestEnglishVoice() {
  const voices = getEnglishVoices();
  if (voices.length === 0) return null;

  if (preferredVoiceURI) {
    const chosen = voices.find((v) => v.voiceURI === preferredVoiceURI);
    if (chosen) return chosen;
  }

  const priorityMatchers = [
    (v) => /Google UK English Female/i.test(v.name),
    (v) => /Samantha|Daniel|Karen|Moira|Sonia|Libby|Maisie/i.test(v.name),
    (v) => /Google US English/i.test(v.name),
    (v) => /^en[-_]GB/i.test(v.lang),
    (v) => /^en[-_]US/i.test(v.lang),
  ];

  for (const matcher of priorityMatchers) {
    const match = voices.find(matcher);
    if (match) return match;
  }
  return voices[0];
}

function speakViaWebSpeechFallback(text, { slow = false, defaultSlow = false, onDone = null } = {}) {
  if (!text || !('speechSynthesis' in window)) {
    if (onDone) onDone();
    return false;
  }

  try {
    if (window.speechSynthesis.speaking || window.speechSynthesis.pending) {
      window.speechSynthesis.cancel();
    }
    const cleanText = String(text).replace(/-/g, ' ');
    const utterance = new SpeechSynthesisUtterance(cleanText);
    const voice = pickBestEnglishVoice();
    if (voice) {
      utterance.voice = voice;
      utterance.lang = String(voice.lang || 'en-GB').replace('_', '-');
    } else {
      utterance.lang = 'en-GB';
    }
    utterance.rate = slow ? 0.6 : defaultSlow ? 0.76 : 0.88;
    utterance.pitch = 1.05;

    utterance.onstart = () => {
      if (activeSpeakStateListener) activeSpeakStateListener(true);
    };
    utterance.onend = () => {
      if (activeSpeakStateListener) activeSpeakStateListener(false);
      if (onDone) onDone();
    };
    utterance.onerror = () => {
      if (activeSpeakStateListener) activeSpeakStateListener(false);
      if (onDone) onDone();
    };

    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    if (activeSpeakStateListener) activeSpeakStateListener(false);
    if (onDone) onDone();
    return false;
  }
}

/**
 * Reproduce la voz de estudio MP3 generada con Gemini 3.8 Flash TTS (voz Charon).
 * Si el usuario eligió explícitamente una voz local del sistema o un texto no está en el manifest,
 * utiliza Web Speech Synthesis como respaldo.
 */
export function speakEnglish(text, { slow = false, defaultSlow = false, onDone = null } = {}) {
  if (!text) {
    if (onDone) onDone();
    return false;
  }

  stopActiveSpeech();

  const mp3Url = !preferredVoiceURI ? getAudioUrlForText(text) : null;

  if (mp3Url && sharedVoiceAudio) {
    try {
      sharedVoiceAudio.muted = false;
      sharedVoiceAudio.src = mp3Url;
      sharedVoiceAudio.currentTime = 0;

      if ('preservesPitch' in sharedVoiceAudio) sharedVoiceAudio.preservesPitch = true;
      if ('mozPreservesPitch' in sharedVoiceAudio) sharedVoiceAudio.mozPreservesPitch = true;
      if ('webkitPreservesPitch' in sharedVoiceAudio) sharedVoiceAudio.webkitPreservesPitch = true;

      sharedVoiceAudio.playbackRate = slow ? 0.68 : defaultSlow ? 0.84 : 1.0;

      sharedVoiceAudio.onplaying = () => {
        if (activeSpeakStateListener) activeSpeakStateListener(true);
      };
      sharedVoiceAudio.onended = () => {
        if (activeSpeakStateListener) activeSpeakStateListener(false);
        if (onDone) onDone();
      };
      sharedVoiceAudio.onerror = () => {
        if (activeSpeakStateListener) activeSpeakStateListener(false);
        speakViaWebSpeechFallback(text, { slow, defaultSlow, onDone });
      };

      const playPromise = sharedVoiceAudio.play();
      if (playPromise && typeof playPromise.catch === 'function') {
        playPromise.catch(() => {
          if (activeSpeakStateListener) activeSpeakStateListener(false);
          speakViaWebSpeechFallback(text, { slow, defaultSlow, onDone });
        });
      }
      return true;
    } catch {
      return speakViaWebSpeechFallback(text, { slow, defaultSlow, onDone });
    }
  }

  return speakViaWebSpeechFallback(text, { slow, defaultSlow, onDone });
}

export function isSpeechRecognitionSupported() {
  return Boolean(window.SpeechRecognition || window.webkitSpeechRecognition);
}

const CHILD_PHONETIC_ALIASES = {
  hello: ['hi', 'halo', 'jelo', 'helo', 'hellow'],
  'bye bye': ['bye', 'byebye', 'by bye', 'buy buy', 'goodbye', 'good bye'],
  'good morning': ['morning', 'gud morning'],
  'good night': ['night', 'goodnight', 'tonight'],
  'thank you': ['thanks', 'thank', 'sank you', 'tank you'],
  please: ['plis', 'pleas', 'police'],
  yes: ['yeah', 'yep', 'jes'],
  no: ['nope', 'know'],
  friend: ['fren', 'friends'],
  red: ['read', 'ret', 'bread', 'rat'],
  blue: ['blew', 'blu'],
  yellow: ['jello', 'yelo'],
  green: ['grin', 'cream'],
  orange: ['oranch', 'oranges'],
  purple: ['perpol', 'purpel'],
  pink: ['ping', 'pin'],
  black: ['blak', 'back'],
  white: ['wait', 'right', 'wide'],
  one: ['won', 'wan'],
  two: ['to', 'too', 'tu', 'chu'],
  three: ['tree', 'free', 'sri', 'zri'],
  four: ['for', 'fore', 'ford'],
  five: ['fife', 'fine', 'fight'],
  six: ['sick', 'siks', 'sex'],
  seven: ['seben'],
  eight: ['ate', 'aid', 'eit'],
  nine: ['night', 'nain', 'mine'],
  ten: ['then', 'tin'],
  dog: ['dock', 'doc', 'dogs'],
  cat: ['cut', 'kat', 'cats', 'hat'],
  bird: ['bert', 'bear', 'beard', 'birth'],
  fish: ['fis', 'dish'],
  rabbit: ['rabit', 'habit'],
  lion: ['line', 'lying'],
  monkey: ['monki', 'money'],
  elephant: ['elefant', 'telefon'],
  duck: ['dark', 'dak', 'back'],
  frog: ['frock', 'rock', 'fog'],
  mum: ['mom', 'mam', 'mummy', 'mommy', 'mother'],
  dad: ['that', 'daddy', 'father'],
  sister: ['sisters'],
  brother: ['brader', 'bother'],
  grandma: ['granma', 'grandmother', 'grammar'],
  grandpa: ['granpa', 'grandfather'],
  baby: ['babi'],
  head: ['hat', 'had', 'jed'],
  eyes: ['ice', 'eye', 'ais'],
  nose: ['knows', 'noes'],
  mouth: ['mouse', 'maus'],
  ears: ['ear', 'years', 'here', 'hear'],
  hands: ['hand', 'jans', 'cans'],
  feet: ['fit', 'feat', 'foot', 'feed'],
  legs: ['leg', 'lakes'],
  apple: ['apol', 'apples'],
  banana: ['bananas'],
  milk: ['mill', 'silk'],
  water: ['woter', 'quarter', 'butter'],
  bread: ['red', 'bed', 'bred'],
  pizza: ['pisa', 'pitsa'],
  cake: ['take', 'keik', 'wake'],
  egg: ['ek', 'eggs', 'leg'],
  cheese: ['chis', 'keys', 'she is'],
  'ice cream': ['icecream', 'scream', 'i scream'],
  book: ['buck', 'look', 'cook'],
  pencil: ['pensil'],
  bag: ['back', 'pack', 'bug'],
  ball: ['bowl', 'tall', 'wall', 'call'],
  bike: ['like', 'mike', 'baik'],
  car: ['card', 'cart', 'star'],
  teddy: ['tedi', 'ready', 'teddy bear'],
  doll: ['door', 'tall', 'ball'],
  chair: ['share', 'hair', 'cher'],
  happy: ['japi', 'papi'],
  sad: ['sat'],
  sleepy: ['slipi', 'sleeping'],
  hungry: ['angry', 'jangri'],
  sun: ['son', 'san', 'some'],
  rain: ['train', 'rein'],
  rainbow: ['rainbows', 'rain bow'],
  hot: ['hat', 'jot'],
  cold: ['gold', 'call', 'old', 'colt'],
};

function normalizeSpeech(str) {
  const numberMap = {
    '1': 'one',
    '2': 'two',
    '3': 'three',
    '4': 'four',
    '5': 'five',
    '6': 'six',
    '7': 'seven',
    '8': 'eight',
    '9': 'nine',
    '10': 'ten',
  };
  return String(str || '')
    .toLowerCase()
    .replace(/\b(10|[1-9])\b/g, (m) => numberMap[m] || m)
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function phoneticSkeleton(word) {
  return word
    .replace(/th/g, 'z')
    .replace(/sh|ch/g, 's')
    .replace(/ph/g, 'f')
    .replace(/ck|k|q/g, 'c')
    .replace(/v/g, 'b')
    .replace(/w/g, 'u')
    .replace(/y/g, 'i')
    .replace(/ee|ea/g, 'i')
    .replace(/oo/g, 'u')
    .replace(/(.)\1+/g, '$1');
}

function levenshtein(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  const dp = Array.from({ length: a.length + 1 }, (_, i) => [i]);
  for (let j = 1; j <= b.length; j++) dp[0][j] = j;
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(
        dp[i - 1][j] + 1,
        dp[i][j - 1] + 1,
        dp[i - 1][j - 1] + cost
      );
    }
  }
  return dp[a.length][b.length];
}

export function isChildSpeechMatch(transcript, expectedTargets) {
  const targets = Array.isArray(expectedTargets) ? expectedTargets : [expectedTargets];
  const heard = normalizeSpeech(transcript);
  if (!heard) return false;

  for (const rawTarget of targets) {
    const target = normalizeSpeech(rawTarget);
    if (!target) continue;

    if (heard === target || heard.includes(target)) return true;

    const aliases = CHILD_PHONETIC_ALIASES[target] || [];
    if (aliases.some((al) => heard === al || heard.split(' ').includes(al))) {
      return true;
    }

    const skelTarget = phoneticSkeleton(target);
    const heardWords = heard.split(' ');
    for (const candidate of [heard, ...heardWords]) {
      const skelHeard = phoneticSkeleton(candidate);
      if (skelHeard === skelTarget) return true;
      const maxLen = Math.max(skelHeard.length, skelTarget.length);
      if (maxLen >= 3) {
        const dist = levenshtein(skelHeard, skelTarget);
        if (dist <= 1 && maxLen >= 4) return true;
        if (1 - dist / maxLen >= 0.72) return true;
      }
    }
  }

  return false;
}

export function listenForEnglishWord(
  expectedTargets,
  { onInterim, onResult, onError, onEnd } = {}
) {
  const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRec) {
    if (onError) onError('unsupported');
    return null;
  }

  stopActiveSpeech();
  playMicStart();

  const rec = new SpeechRec();
  rec.lang = 'en-GB';
  rec.interimResults = true;
  try {
    rec.maxAlternatives = 6;
  } catch {}

  let settled = false;
  let lastHeard = '';

  const safetyTimer = window.setTimeout(() => {
    if (!settled) {
      try {
        rec.stop();
      } catch {}
    }
  }, 6500);

  rec.onresult = (event) => {
    const transcripts = [];
    let isFinal = false;

    for (let i = 0; i < event.results.length; i++) {
      if (event.results[i].isFinal) isFinal = true;
      for (let j = 0; j < event.results[i].length; j++) {
        transcripts.push(event.results[i][j].transcript);
      }
    }

    if (transcripts[0]) lastHeard = transcripts[0];

    if (!isFinal && onInterim && transcripts[0]) {
      onInterim(transcripts[0]);
    }

    const matched = transcripts.some((t) => isChildSpeechMatch(t, expectedTargets));
    if (matched && !settled) {
      settled = true;
      window.clearTimeout(safetyTimer);
      try {
        rec.stop();
      } catch {}
      if (onResult) onResult({ matched: true, heard: transcripts[0] || '' });
      return;
    }

    if (isFinal && !settled) {
      settled = true;
      window.clearTimeout(safetyTimer);
      if (onResult) onResult({ matched: false, heard: transcripts[0] || '' });
    }
  };

  rec.onerror = (event) => {
    window.clearTimeout(safetyTimer);
    if (!settled) {
      settled = true;
      if (onError) onError(event.error || 'error');
    }
  };

  rec.onend = () => {
    window.clearTimeout(safetyTimer);
    if (!settled) {
      settled = true;
      if (onResult) onResult({ matched: false, heard: lastHeard });
    }
    if (onEnd) onEnd();
  };

  try {
    rec.start();
    return rec;
  } catch {
    window.clearTimeout(safetyTimer);
    if (onError) onError('start-failed');
    return null;
  }
}

export function isVoicePlaybackRecorderSupported() {
  return Boolean(
    navigator.mediaDevices &&
      typeof navigator.mediaDevices.getUserMedia === 'function' &&
      typeof window.MediaRecorder !== 'undefined'
  );
}

export function getLastRecordedAudioUrl() {
  return lastRecordedAudioUrl;
}

function getPreferredRecorderMimeType() {
  if (typeof MediaRecorder === 'undefined' || !MediaRecorder.isTypeSupported) return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/aac'];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || '';
}

export async function recordChildVoiceClip({ durationMs = 2400, onStart, onDone, onError } = {}) {
  if (!isVoicePlaybackRecorderSupported()) {
    if (onError) onError('unsupported');
    return;
  }

  stopActiveSpeech();

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    playMicStart();
    if (onStart) onStart();

    const chunks = [];
    const mimeType = getPreferredRecorderMimeType();
    const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      if (lastRecordedAudioUrl) {
        URL.revokeObjectURL(lastRecordedAudioUrl);
      }
      const finalMime = recorder.mimeType || mimeType || 'audio/mp4';
      const blob = new Blob(chunks, { type: finalMime });
      lastRecordedAudioUrl = URL.createObjectURL(blob);
      if (onDone) onDone(lastRecordedAudioUrl);
    };

    recorder.start();
    window.setTimeout(() => {
      if (recorder.state === 'recording') {
        recorder.stop();
      }
    }, durationMs);
  } catch (err) {
    if (onError) onError(err?.name || 'mic-denied');
  }
}

export function playRecordedChildClip(onEnded) {
  if (!lastRecordedAudioUrl) return false;
  const audio = new Audio(lastRecordedAudioUrl);
  audio.playsInline = true;
  audio.onended = () => {
    if (onEnded) onEnded();
  };
  audio.play().catch(() => {
    if (onEnded) onEnded();
  });
  return true;
}
