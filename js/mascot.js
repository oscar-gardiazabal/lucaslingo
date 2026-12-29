/**
 * Generador SVG vectorial de Leo el León, la mascota interactiva de LucasLingo.
 * Soporta expresiones emocionales y accesorios equipables de la tienda.
 */

export function renderLeoSVG({
  mood = 'happy',
  accessory = 'none',
  size = 88,
  decorative = true,
  label = 'Leo el León',
} = {}) {
  const a11yAttrs = decorative
    ? 'aria-hidden="true" focusable="false"'
    : `role="img" aria-label="${escapeAttr(label)}"`;

  const eyesMarkup = getEyesMarkup(mood);
  const mouthMarkup = getMouthMarkup(mood);
  const accessoryMarkup = getAccessoryMarkup(accessory);
  const cheeksMarkup =
    mood === 'excited' || mood === 'cheering'
      ? `<ellipse cx="69" cy="111" rx="8" ry="5" fill="#FB7185" opacity="0.55"/>
         <ellipse cx="131" cy="111" rx="8" ry="5" fill="#FB7185" opacity="0.55"/>`
      : `<ellipse cx="70" cy="112" rx="6.5" ry="4" fill="#F97316" opacity="0.35"/>
         <ellipse cx="130" cy="112" rx="6.5" ry="4" fill="#F97316" opacity="0.35"/>`;

  return `
    <svg class="leo-svg leo-mood-${mood}" width="${size}" height="${size}" viewBox="0 0 200 200" ${a11yAttrs}>
      ${decorative ? '' : `<title>${escapeAttr(label)}</title>`}
      <!-- Melena mullida -->
      <g class="leo-mane">
        <circle cx="100" cy="110" r="64" fill="#D97706"/>
        <circle cx="52" cy="76" r="22" fill="#B45309"/>
        <circle cx="148" cy="76" r="22" fill="#B45309"/>
        <circle cx="42" cy="112" r="21" fill="#D97706"/>
        <circle cx="158" cy="112" r="21" fill="#D97706"/>
        <circle cx="56" cy="148" r="21" fill="#B45309"/>
        <circle cx="144" cy="148" r="21" fill="#B45309"/>
        <circle cx="100" cy="54" r="24" fill="#EA580C"/>
        <circle cx="72" cy="58" r="20" fill="#D97706"/>
        <circle cx="128" cy="58" r="20" fill="#D97706"/>
        <circle cx="100" cy="162" r="22" fill="#B45309"/>
      </g>
      <!-- Orejas -->
      <g class="leo-ears">
        <circle cx="60" cy="66" r="17" fill="#F59E0B" stroke="#B45309" stroke-width="4"/>
        <circle cx="60" cy="66" r="9" fill="#FDE68A"/>
        <circle cx="140" cy="66" r="17" fill="#F59E0B" stroke="#B45309" stroke-width="4"/>
        <circle cx="140" cy="66" r="9" fill="#FDE68A"/>
      </g>
      <!-- Cara -->
      <circle cx="100" cy="108" r="46" fill="#FBBF24"/>
      <!-- Hocico claro -->
      <ellipse cx="100" cy="123" rx="24" ry="18" fill="#FEF3C7"/>
      ${cheeksMarkup}
      <!-- Ojos -->
      ${eyesMarkup}
      <!-- Nariz triangular -->
      <path d="M91 111 Q100 107 109 111 L100 121 Z" fill="#78350F"/>
      <!-- Bigotes -->
      <g stroke="#B45309" stroke-width="2.5" stroke-linecap="round" opacity="0.7">
        <line x1="60" y1="118" x2="75" y2="120"/>
        <line x1="58" y1="126" x2="74" y2="125"/>
        <line x1="140" y1="118" x2="125" y2="120"/>
        <line x1="142" y1="126" x2="126" y2="125"/>
      </g>
      <!-- Boca -->
      ${mouthMarkup}
      <!-- Accesorio equipado -->
      ${accessoryMarkup}
    </svg>
  `;
}

function getEyesMarkup(mood) {
  if (mood === 'cheering' || mood === 'excited') {
    return `
      <path d="M74 97 Q82 87 90 97" fill="none" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>
      <path d="M110 97 Q118 87 126 97" fill="none" stroke="#1E293B" stroke-width="5" stroke-linecap="round"/>
    `;
  }
  if (mood === 'encouraging') {
    return `
      <circle cx="82" cy="96" r="7.5" fill="#1E293B"/>
      <circle cx="80" cy="93.5" r="2.6" fill="#FFFFFF"/>
      <circle cx="118" cy="96" r="7.5" fill="#1E293B"/>
      <circle cx="116" cy="93.5" r="2.6" fill="#FFFFFF"/>
      <path d="M73 84 Q82 80 90 85" fill="none" stroke="#78350F" stroke-width="3.2" stroke-linecap="round"/>
      <path d="M127 84 Q118 80 110 85" fill="none" stroke="#78350F" stroke-width="3.2" stroke-linecap="round"/>
    `;
  }
  if (mood === 'thinking') {
    return `
      <circle cx="82" cy="94" r="7.5" fill="#1E293B"/>
      <circle cx="84" cy="91.5" r="2.6" fill="#FFFFFF"/>
      <circle cx="118" cy="94" r="7.5" fill="#1E293B"/>
      <circle cx="120" cy="91.5" r="2.6" fill="#FFFFFF"/>
    `;
  }
  return `
    <circle cx="82" cy="96" r="7.5" fill="#1E293B"/>
    <circle cx="79.5" cy="93" r="2.8" fill="#FFFFFF"/>
    <circle cx="118" cy="96" r="7.5" fill="#1E293B"/>
    <circle cx="115.5" cy="93" r="2.8" fill="#FFFFFF"/>
  `;
}

function getMouthMarkup(mood) {
  if (mood === 'excited' || mood === 'cheering') {
    return `
      <path d="M88 125 Q100 142 112 125 Z" fill="#991B1B"/>
      <ellipse cx="100" cy="133" rx="7" ry="4" fill="#FB7185"/>
    `;
  }
  if (mood === 'encouraging') {
    return `
      <path d="M91 128 Q100 134 109 128" fill="none" stroke="#78350F" stroke-width="4" stroke-linecap="round"/>
    `;
  }
  if (mood === 'thinking') {
    return `
      <circle cx="104" cy="129" r="4.5" fill="#78350F"/>
    `;
  }
  return `
    <path d="M89 125 Q95 133 100 125 Q105 133 111 125" fill="none" stroke="#78350F" stroke-width="4" stroke-linecap="round"/>
  `;
}

function getAccessoryMarkup(accessory) {
  switch (accessory) {
    case 'crown':
      return `
        <g class="leo-acc-crown">
          <path d="M68 62 L76 28 L100 46 L124 28 L132 62 Z" fill="#FACC15" stroke="#B45309" stroke-width="4" stroke-linejoin="round"/>
          <rect x="68" y="56" width="64" height="10" rx="4" fill="#EAB308" stroke="#B45309" stroke-width="3"/>
          <circle cx="100" cy="48" r="4.5" fill="#EF4444"/>
          <circle cx="82" cy="51" r="3.5" fill="#3B82F6"/>
          <circle cx="118" cy="51" r="3.5" fill="#10B981"/>
        </g>
      `;
    case 'sunglasses':
      return `
        <g class="leo-acc-shades">
          <rect x="64" y="84" width="33" height="23" rx="8" fill="#0F172A" stroke="#FACC15" stroke-width="3.5"/>
          <rect x="103" y="84" width="33" height="23" rx="8" fill="#0F172A" stroke="#FACC15" stroke-width="3.5"/>
          <line x1="97" y1="93" x2="103" y2="93" stroke="#FACC15" stroke-width="4"/>
          <line x1="56" y1="91" x2="64" y2="93" stroke="#FACC15" stroke-width="3.5"/>
          <line x1="136" y1="93" x2="144" y2="91" stroke="#FACC15" stroke-width="3.5"/>
          <line x1="70" y1="89" x2="78" y2="101" stroke="#38BDF8" stroke-width="2.5" stroke-linecap="round"/>
          <line x1="109" y1="89" x2="117" y2="101" stroke="#38BDF8" stroke-width="2.5" stroke-linecap="round"/>
        </g>
      `;
    case 'party':
      return `
        <g class="leo-acc-party">
          <polygon points="100,14 73,66 127,66" fill="#EC4899" stroke="#9D174D" stroke-width="3.5" stroke-linejoin="round"/>
          <line x1="83" y1="48" x2="118" y2="48" stroke="#FACC15" stroke-width="5" stroke-linecap="round"/>
          <line x1="90" y1="33" x2="110" y2="33" stroke="#38BDF8" stroke-width="5" stroke-linecap="round"/>
          <circle cx="100" cy="14" r="8" fill="#FACC15" stroke="#CA8A04" stroke-width="2.5"/>
        </g>
      `;
    case 'headphones':
      return `
        <g class="leo-acc-headphones">
          <path d="M47 104 A53 53 0 0 1 153 104" fill="none" stroke="#16A34A" stroke-width="10" stroke-linecap="round"/>
          <rect x="37" y="90" width="18" height="34" rx="9" fill="#22C55E" stroke="#14532D" stroke-width="3.5"/>
          <rect x="145" y="90" width="18" height="34" rx="9" fill="#22C55E" stroke="#14532D" stroke-width="3.5"/>
        </g>
      `;
    case 'wizard':
      return `
        <g class="leo-acc-wizard">
          <ellipse cx="100" cy="64" rx="46" ry="10" fill="#5B21B6" stroke="#3B0764" stroke-width="3.5"/>
          <path d="M68 62 L104 10 L132 62 Z" fill="#7C3AED" stroke="#3B0764" stroke-width="3.5" stroke-linejoin="round"/>
          <rect x="70" y="53" width="60" height="8" rx="3" fill="#FACC15"/>
          <circle cx="100" cy="36" r="4" fill="#FDE047"/>
          <circle cx="90" cy="46" r="2.5" fill="#FDE047"/>
          <circle cx="112" cy="45" r="3" fill="#FDE047"/>
        </g>
      `;
    case 'pirate':
      return `
        <g class="leo-acc-pirate">
          <path d="M50 64 Q100 18 150 64 L138 68 Q100 58 62 68 Z" fill="#1E293B" stroke="#FACC15" stroke-width="3.5" stroke-linejoin="round"/>
          <polygon points="100,36 103,44 112,44 105,49 107,57 100,52 93,57 95,49 88,44 97,44" fill="#FACC15"/>
        </g>
      `;
    case 'astronaut':
      return `
        <g class="leo-acc-astro">
          <line x1="100" y1="14" x2="100" y2="30" stroke="#64748B" stroke-width="5" stroke-linecap="round"/>
          <circle cx="100" cy="12" r="6" fill="#EF4444"/>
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
