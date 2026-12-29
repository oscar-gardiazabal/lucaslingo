/**
 * Sistema vectorial de Mascotas Independientes (Búho, León, Panda, Zorro y Robot).
 * Todas las mascotas comparten la misma rejilla geométrica (200x200) para soportar
 * los 5 estados emocionales y los 8 accesorios equipables del armario.
 */

export const MASCOTS = [
  { id: 'owl', name: 'Búho', emoji: '🦉' },
  { id: 'lion', name: 'León', emoji: '🦁' },
  { id: 'panda', name: 'Panda', emoji: '🐼' },
  { id: 'fox', name: 'Zorro', emoji: '🦊' },
  { id: 'robot', name: 'Robot', emoji: '🤖' },
];

export function getMascotMeta(mascotId = 'owl') {
  return MASCOTS.find((m) => m.id === mascotId) || MASCOTS[0];
}

export function renderMascotSVG({
  mascot = 'owl',
  mood = 'happy',
  accessory = 'none',
  size = 88,
  decorative = true,
  label = '',
} = {}) {
  const meta = getMascotMeta(mascot);
  const finalLabel = label || meta.name;
  const a11yAttrs = decorative
    ? 'aria-hidden="true" focusable="false"'
    : `role="img" aria-label="${escapeAttr(finalLabel)}"`;

  const accessoryMarkup = getAccessoryMarkup(accessory);
  let bodyMarkup = '';

  if (meta.id === 'owl') {
    bodyMarkup = renderOwlBody(mood);
  } else if (meta.id === 'panda') {
    bodyMarkup = renderPandaBody(mood);
  } else if (meta.id === 'fox') {
    bodyMarkup = renderFoxBody(mood);
  } else if (meta.id === 'robot') {
    bodyMarkup = renderRobotBody(mood);
  } else {
    bodyMarkup = renderLionBody(mood);
  }

  return `
    <svg class="mascot-svg mascot-${meta.id} mascot-mood-${mood}" width="${size}" height="${size}" viewBox="0 0 200 200" ${a11yAttrs}>
      ${decorative ? '' : `<title>${escapeAttr(finalLabel)}</title>`}
      ${bodyMarkup}
      ${accessoryMarkup}
    </svg>
  `;
}

// Alias de compatibilidad
export function renderLeoSVG(opts = {}) {
  return renderMascotSVG({ mascot: 'lion', ...opts });
}

/* 1) Búho verde estilo Duolingo */
function renderOwlBody(mood) {
  const eyes = getEyesMarkup(mood, { pupilColor: '#1E293B', radius: 8 });
  const beakOpen =
    mood === 'excited' || mood === 'cheering'
      ? `<path d="M90 112 L110 112 L100 130 Z" fill="#D97706"/>
         <path d="M91 110 Q100 104 109 110 L100 121 Z" fill="#FFC800"/>`
      : `<path d="M90 111 Q100 105 110 111 L100 124 Z" fill="#FF9600"/>`;

  return `
    <!-- Penachos superiores y alas laterales -->
    <path d="M52 72 L42 46 L74 60 Z" fill="#46A302"/>
    <path d="M148 72 L158 46 L126 60 Z" fill="#46A302"/>
    <ellipse cx="44" cy="122" rx="14" ry="26" fill="#46A302" transform="rotate(14 44 122)"/>
    <ellipse cx="156" cy="122" rx="14" ry="26" fill="#46A302" transform="rotate(-14 156 122)"/>
    <!-- Cuerpo/cabeza redondeada -->
    <rect x="48" y="54" width="104" height="110" rx="50" fill="#58CC02"/>
    <!-- Pecho claro -->
    <ellipse cx="100" cy="142" rx="34" ry="20" fill="#89E219"/>
    <!-- Antifaz ocular claro -->
    <circle cx="80" cy="95" r="22" fill="#ECFCCB"/>
    <circle cx="120" cy="95" r="22" fill="#ECFCCB"/>
    <circle cx="80" cy="95" r="16" fill="#FFFFFF"/>
    <circle cx="120" cy="95" r="16" fill="#FFFFFF"/>
    ${eyes}
    <ellipse cx="62" cy="115" rx="6.5" ry="4" fill="#FB7185" opacity="0.45"/>
    <ellipse cx="138" cy="115" rx="6.5" ry="4" fill="#FB7185" opacity="0.45"/>
    ${beakOpen}
  `;
}

/* 2) León dorado */
function renderLionBody(mood) {
  const eyes = getEyesMarkup(mood);
  const mouth = getMouthMarkup(mood, '#78350F');
  const cheeks =
    mood === 'excited' || mood === 'cheering'
      ? `<ellipse cx="69" cy="111" rx="8" ry="5" fill="#FB7185" opacity="0.55"/>
         <ellipse cx="131" cy="111" rx="8" ry="5" fill="#FB7185" opacity="0.55"/>`
      : `<ellipse cx="70" cy="112" rx="6.5" ry="4" fill="#F97316" opacity="0.35"/>
         <ellipse cx="130" cy="112" rx="6.5" ry="4" fill="#F97316" opacity="0.35"/>`;

  return `
    <g>
      <circle cx="100" cy="110" r="62" fill="#D97706"/>
      <circle cx="52" cy="76" r="21" fill="#B45309"/>
      <circle cx="148" cy="76" r="21" fill="#B45309"/>
      <circle cx="43" cy="112" r="20" fill="#D97706"/>
      <circle cx="157" cy="112" r="20" fill="#D97706"/>
      <circle cx="56" cy="148" r="20" fill="#B45309"/>
      <circle cx="144" cy="148" r="20" fill="#B45309"/>
      <circle cx="100" cy="54" r="23" fill="#EA580C"/>
      <circle cx="72" cy="58" r="19" fill="#D97706"/>
      <circle cx="128" cy="58" r="19" fill="#D97706"/>
      <circle cx="100" cy="160" r="21" fill="#B45309"/>
    </g>
    <circle cx="60" cy="66" r="16" fill="#F59E0B" stroke="#B45309" stroke-width="4"/>
    <circle cx="60" cy="66" r="8.5" fill="#FDE68A"/>
    <circle cx="140" cy="66" r="16" fill="#F59E0B" stroke="#B45309" stroke-width="4"/>
    <circle cx="140" cy="66" r="8.5" fill="#FDE68A"/>
    <circle cx="100" cy="108" r="46" fill="#FBBF24"/>
    <ellipse cx="100" cy="123" rx="24" ry="18" fill="#FEF3C7"/>
    ${cheeks}
    ${eyes}
    <path d="M91 111 Q100 107 109 111 L100 121 Z" fill="#78350F"/>
    ${mouth}
  `;
}

/* 3) Panda geométrico */
function renderPandaBody(mood) {
  const eyes = getEyesMarkup(mood, { pupilColor: '#FFFFFF', highlightColor: '#38BDF8', darkBg: true });
  const mouth = getMouthMarkup(mood, '#1E293B');
  return `
    <!-- Orejas redondas negras -->
    <circle cx="56" cy="62" r="20" fill="#1E293B"/>
    <circle cx="56" cy="62" r="9" fill="#475569"/>
    <circle cx="144" cy="62" r="20" fill="#1E293B"/>
    <circle cx="144" cy="62" r="9" fill="#475569"/>
    <!-- Cabeza blanca con borde suave -->
    <rect x="46" y="56" width="108" height="102" rx="50" fill="#FFFFFF" stroke="#CBD5E1" stroke-width="4"/>
    <!-- Parches oculares -->
    <ellipse cx="78" cy="96" rx="16" ry="19" fill="#1E293B" transform="rotate(-12 78 96)"/>
    <ellipse cx="122" cy="96" rx="16" ry="19" fill="#1E293B" transform="rotate(12 122 96)"/>
    ${eyes}
    <!-- Mejillas -->
    <ellipse cx="64" cy="118" rx="8" ry="5" fill="#FB7185" opacity="0.55"/>
    <ellipse cx="136" cy="118" rx="8" ry="5" fill="#FB7185" opacity="0.55"/>
    <!-- Nariz -->
    <ellipse cx="100" cy="113" rx="9" ry="6.5" fill="#1E293B"/>
    ${mouth}
  `;
}

/* 4) Zorro naranja */
function renderFoxBody(mood) {
  const eyes = getEyesMarkup(mood);
  const mouth = getMouthMarkup(mood, '#7C2D12');
  return `
    <!-- Orejas puntiagudas -->
    <polygon points="48,86 42,36 84,60" fill="#EA580C"/>
    <polygon points="54,78 49,47 76,62" fill="#FEF3C7"/>
    <polygon points="152,86 158,36 116,60" fill="#EA580C"/>
    <polygon points="146,78 151,47 124,62" fill="#FEF3C7"/>
    <!-- Cara naranja -->
    <ellipse cx="100" cy="108" rx="54" ry="48" fill="#FF7A00"/>
    <!-- Mejillas blancas de zorro -->
    <path d="M47 112 Q74 102 100 120 Q126 102 153 112 Q144 156 100 156 Q56 156 47 112 Z" fill="#FFFBEB"/>
    <ellipse cx="68" cy="118" rx="7" ry="4.5" fill="#FB7185" opacity="0.5"/>
    <ellipse cx="132" cy="118" rx="7" ry="4.5" fill="#FB7185" opacity="0.5"/>
    ${eyes}
    <circle cx="100" cy="115" r="7.5" fill="#1E293B"/>
    ${mouth}
  `;
}

/* 5) Robot azul */
function renderRobotBody(mood) {
  const eyes = getEyesMarkup(mood, { pupilColor: '#0284C7', highlightColor: '#FFFFFF' });
  const mouth =
    mood === 'excited' || mood === 'cheering'
      ? `<rect x="82" y="124" width="36" height="14" rx="7" fill="#16A34A"/>`
      : `<path d="M84 127 Q100 137 116 127" fill="none" stroke="#0284C7" stroke-width="5" stroke-linecap="round"/>`;
  return `
    <!-- Antena y auriculares laterales -->
    <line x1="100" y1="32" x2="100" y2="56" stroke="#036093" stroke-width="6" stroke-linecap="round"/>
    <circle cx="100" cy="28" r="8" fill="#FFC800"/>
    <rect x="34" y="90" width="14" height="32" rx="6" fill="#036093"/>
    <rect x="152" y="90" width="14" height="32" rx="6" fill="#036093"/>
    <!-- Cabeza metálica azul -->
    <rect x="46" y="56" width="108" height="100" rx="30" fill="#1CB0F6" stroke="#0284C7" stroke-width="4"/>
    <!-- Pantalla facial -->
    <rect x="58" y="72" width="84" height="70" rx="20" fill="#F0F9FF"/>
    ${eyes}
    <ellipse cx="68" cy="116" rx="6" ry="3.8" fill="#38BDF8" opacity="0.5"/>
    <ellipse cx="132" cy="116" rx="6" ry="3.8" fill="#38BDF8" opacity="0.5"/>
    ${mouth}
  `;
}

function getEyesMarkup(
  mood,
  { pupilColor = '#1E293B', highlightColor = '#FFFFFF', radius = 7.5, darkBg = false } = {}
) {
  const arcColor = darkBg ? '#FFFFFF' : pupilColor;
  if (mood === 'cheering' || mood === 'excited') {
    return `
      <path d="M72 97 Q80 87 88 97" fill="none" stroke="${arcColor}" stroke-width="4.8" stroke-linecap="round"/>
      <path d="M112 97 Q120 87 128 97" fill="none" stroke="${arcColor}" stroke-width="4.8" stroke-linecap="round"/>
    `;
  }
  if (mood === 'thinking') {
    return `
      <circle cx="80" cy="94" r="${radius}" fill="${pupilColor}"/>
      <circle cx="82.5" cy="91.5" r="2.6" fill="${highlightColor}"/>
      <circle cx="120" cy="94" r="${radius}" fill="${pupilColor}"/>
      <circle cx="122.5" cy="91.5" r="2.6" fill="${highlightColor}"/>
    `;
  }
  return `
    <circle cx="80" cy="96" r="${radius}" fill="${pupilColor}"/>
    <circle cx="77.5" cy="93" r="2.8" fill="${highlightColor}"/>
    <circle cx="120" cy="96" r="${radius}" fill="${pupilColor}"/>
    <circle cx="117.5" cy="93" r="2.8" fill="${highlightColor}"/>
  `;
}

function getMouthMarkup(mood, strokeColor = '#78350F') {
  if (mood === 'excited' || mood === 'cheering') {
    return `
      <path d="M88 125 Q100 142 112 125 Z" fill="#991B1B"/>
      <ellipse cx="100" cy="133" rx="7" ry="4" fill="#FB7185"/>
    `;
  }
  if (mood === 'encouraging') {
    return `
      <path d="M91 128 Q100 134 109 128" fill="none" stroke="${strokeColor}" stroke-width="4" stroke-linecap="round"/>
    `;
  }
  if (mood === 'thinking') {
    return `<circle cx="104" cy="129" r="4.5" fill="${strokeColor}"/>`;
  }
  return `
    <path d="M89 125 Q100 135 111 125" fill="none" stroke="${strokeColor}" stroke-width="4" stroke-linecap="round"/>
  `;
}

function getAccessoryMarkup(accessory) {
  switch (accessory) {
    case 'crown':
      return `
        <g class="mascot-acc-crown">
          <path d="M68 60 L76 26 L100 44 L124 26 L132 60 Z" fill="#FACC15" stroke="#B45309" stroke-width="4" stroke-linejoin="round"/>
          <rect x="68" y="54" width="64" height="10" rx="4" fill="#EAB308" stroke="#B45309" stroke-width="3"/>
          <circle cx="100" cy="46" r="4.5" fill="#EF4444"/>
          <circle cx="82" cy="49" r="3.5" fill="#3B82F6"/>
          <circle cx="118" cy="49" r="3.5" fill="#10B981"/>
        </g>
      `;
    case 'sunglasses':
      return `
        <g class="mascot-acc-shades">
          <rect x="62" y="84" width="34" height="23" rx="8" fill="#0F172A" stroke="#FACC15" stroke-width="3.5"/>
          <rect x="104" y="84" width="34" height="23" rx="8" fill="#0F172A" stroke="#FACC15" stroke-width="3.5"/>
          <line x1="96" y1="93" x2="104" y2="93" stroke="#FACC15" stroke-width="4"/>
          <line x1="54" y1="91" x2="62" y2="93" stroke="#FACC15" stroke-width="3.5"/>
          <line x1="138" y1="93" x2="146" y2="91" stroke="#FACC15" stroke-width="3.5"/>
          <line x1="69" y1="89" x2="77" y2="101" stroke="#38BDF8" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="111" y1="89" x2="119" y2="101" stroke="#38BDF8" stroke-width="2.5" stroke-linecap="round"/>
        </g>
      `;
    case 'party':
      return `
        <g class="mascot-acc-party">
          <polygon points="100,12 73,62 127,62" fill="#EC4899" stroke="#9D174D" stroke-width="3.5" stroke-linejoin="round"/>
          <line x1="83" y1="45" x2="118" y2="45" stroke="#FACC15" stroke-width="5" stroke-linecap="round"/>
          <line x1="90" y1="31" x2="110" y2="31" stroke="#38BDF8" stroke-width="5" stroke-linecap="round"/>
          <circle cx="100" cy="12" r="8" fill="#FACC15" stroke="#CA8A04" stroke-width="2.5"/>
        </g>
      `;
    case 'headphones':
      return `
        <g class="mascot-acc-headphones">
          <path d="M46 104 A54 54 0 0 1 154 104" fill="none" stroke="#16A34A" stroke-width="10" stroke-linecap="round"/>
          <rect x="35" y="90" width="18" height="34" rx="9" fill="#22C55E" stroke="#14532D" stroke-width="3.5"/>
          <rect x="147" y="90" width="18" height="34" rx="9" fill="#22C55E" stroke="#14532D" stroke-width="3.5"/>
        </g>
      `;
    case 'wizard':
      return `
        <g class="mascot-acc-wizard">
          <ellipse cx="100" cy="60" rx="46" ry="10" fill="#5B21B6" stroke="#3B0764" stroke-width="3.5"/>
          <path d="M68 58 L104 8 L132 58 Z" fill="#7C3AED" stroke="#3B0764" stroke-width="3.5" stroke-linejoin="round"/>
          <rect x="70" y="49" width="60" height="8" rx="3" fill="#FACC15"/>
          <circle cx="100" cy="33" r="4" fill="#FDE047"/>
          <circle cx="90" cy="43" r="2.5" fill="#FDE047"/>
          <circle cx="112" cy="42" r="3" fill="#FDE047"/>
        </g>
      `;
    case 'pirate':
      return `
        <g class="mascot-acc-pirate">
          <path d="M50 60 Q100 16 150 60 L138 64 Q100 54 62 64 Z" fill="#1E293B" stroke="#FACC15" stroke-width="3.5" stroke-linejoin="round"/>
          <polygon points="100,33 103,41 112,41 105,46 107,54 100,49 93,54 95,46 88,41 97,41" fill="#FACC15"/>
        </g>
      `;
    case 'astronaut':
      return `
        <g class="mascot-acc-astro">
          <line x1="100" y1="12" x2="100" y2="28" stroke="#64748B" stroke-width="5" stroke-linecap="round"/>
          <circle cx="100" cy="10" r="6" fill="#EF4444"/>
          <circle cx="100" cy="106" r="72" fill="#E0F2FE" fill-opacity="0.24" stroke="#38BDF8" stroke-width="6"/>
          <path d="M56 64 A60 60 0 0 1 92 42" fill="none" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" opacity="0.8"/>
          <rect x="56" y="164" width="88" height="14" rx="7" fill="#94A3B8" stroke="#475569" stroke-width="3"/>
        </g>
      `;
    default:
      return '';
  }
}

function escapeAttr(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}
