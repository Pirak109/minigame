/**
 * 3マッチパズルのピースデザイン定義（全7種：やさしい5色 / ふつう6色 / むずかしい7色）
 * 将来デザインを差し替えるときは、この配列の svg や色（または img タグ）を変更するだけでOKです。
 */

export const MATCH3_SHARED_DEFS = `
<svg style="position:absolute;width:0;height:0;overflow:hidden" aria-hidden="true" focusable="false">
  <defs>
    <radialGradient id="m3-p0" cx="35%" cy="28%" r="70%">
      <stop offset="0%" stop-color="#ff99ac"/>
      <stop offset="55%" stop-color="#ff4d6d"/>
      <stop offset="100%" stop-color="#c9184a"/>
    </radialGradient>
    <radialGradient id="m3-p1" cx="35%" cy="28%" r="70%">
      <stop offset="0%" stop-color="#fff3b0"/>
      <stop offset="55%" stop-color="#ffca3a"/>
      <stop offset="100%" stop-color="#e09f00"/>
    </radialGradient>
    <radialGradient id="m3-p2" cx="35%" cy="28%" r="70%">
      <stop offset="0%" stop-color="#a8e6ff"/>
      <stop offset="55%" stop-color="#38bdf8"/>
      <stop offset="100%" stop-color="#0284c7"/>
    </radialGradient>
    <radialGradient id="m3-p3" cx="35%" cy="28%" r="70%">
      <stop offset="0%" stop-color="#a7f3d0"/>
      <stop offset="55%" stop-color="#10b981"/>
      <stop offset="100%" stop-color="#047857"/>
    </radialGradient>
    <radialGradient id="m3-p4" cx="35%" cy="28%" r="70%">
      <stop offset="0%" stop-color="#e9d5ff"/>
      <stop offset="55%" stop-color="#a855f7"/>
      <stop offset="100%" stop-color="#6b21a8"/>
    </radialGradient>
    <radialGradient id="m3-p5" cx="35%" cy="28%" r="70%">
      <stop offset="0%" stop-color="#ffd8a8"/>
      <stop offset="55%" stop-color="#ff922b"/>
      <stop offset="100%" stop-color="#d9480f"/>
    </radialGradient>
    <radialGradient id="m3-p6" cx="35%" cy="28%" r="70%">
      <stop offset="0%" stop-color="#a5b4fc"/>
      <stop offset="55%" stop-color="#4338ca"/>
      <stop offset="100%" stop-color="#1e1b4b"/>
    </radialGradient>
  </defs>
</svg>
`;

export const MATCH3_PIECES = [
  {
    id: 0,
    name: 'Strawberry',
    color: '#ff4d6d',
    svg: `<svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 54 C14 42 8 30 8 21 C8 13 14 8 21 8 C26 8 30 11 32 15 C34 11 38 8 43 8 C50 8 56 13 56 21 C56 30 50 42 32 54 Z" fill="url(#m3-p0)" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>
      <ellipse cx="22" cy="19" rx="6" ry="3.5" transform="rotate(-25 22 19)" fill="#fff" opacity="0.55"/>
    </svg>`,
  },
  {
    id: 1,
    name: 'Lemon',
    color: '#ffbe0b',
    svg: `<svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 6 L39.5 22.5 L57.5 24.5 L44 37 L47.5 55 L32 46 L16.5 55 L20 37 L6.5 24.5 L24.5 22.5 Z" fill="url(#m3-p1)" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>
      <ellipse cx="29" cy="22" rx="5.5" ry="3" transform="rotate(-18 29 22)" fill="#fff" opacity="0.6"/>
    </svg>`,
  },
  {
    id: 2,
    name: 'Soda',
    color: '#3a86ff',
    svg: `<svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M32 6 L55 32 L32 58 L9 32 Z" fill="url(#m3-p2)" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>
      <ellipse cx="27" cy="24" rx="6" ry="3.2" transform="rotate(-35 27 24)" fill="#fff" opacity="0.6"/>
    </svg>`,
  },
  {
    id: 3,
    name: 'Muscat',
    color: '#2ec4b6',
    svg: `<svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="23" fill="url(#m3-p3)" stroke="#fff" stroke-width="2.5"/>
      <ellipse cx="24" cy="21" rx="7" ry="4" transform="rotate(-28 24 21)" fill="#fff" opacity="0.55"/>
    </svg>`,
  },
  {
    id: 4,
    name: 'Grape',
    color: '#9b5de5',
    svg: `<svg viewBox="0 0 64 64" aria-hidden="true">
      <polygon points="32,7 54,19.5 54,44.5 32,57 10,44.5 10,19.5" fill="url(#m3-p4)" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>
      <ellipse cx="25" cy="21" rx="6" ry="3.3" transform="rotate(-25 25 21)" fill="#fff" opacity="0.55"/>
    </svg>`,
  },
  {
    id: 5,
    name: 'Peach',
    color: '#ff922b',
    svg: `<svg viewBox="0 0 64 64" aria-hidden="true">
      <rect x="10" y="10" width="44" height="44" rx="14" fill="url(#m3-p5)" stroke="#fff" stroke-width="2.5"/>
      <ellipse cx="24" cy="21" rx="6.5" ry="3.4" transform="rotate(-20 24 21)" fill="#fff" opacity="0.55"/>
    </svg>`,
  },
  {
    id: 6,
    name: 'Blueberry',
    color: '#4338ca',
    svg: `<svg viewBox="0 0 64 64" aria-hidden="true">
      <path d="M40 9 C24 9 11 20 11 35 C11 49 23 57 38 57 C47 57 54 53 57 46 C49 48 41 44 37 36 C33 28 35 17 44 10 C43 9.3 41.5 9 40 9 Z" fill="url(#m3-p6)" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/>
      <ellipse cx="23" cy="28" rx="5.5" ry="3" transform="rotate(-40 23 28)" fill="#fff" opacity="0.55"/>
    </svg>`,
  },
];
