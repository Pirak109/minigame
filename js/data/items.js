/**
 * ショップ・お庭家具・鳥のおしゃれアイテム定義
 */

export const FOOD_ITEMS = [
  {
    id: 'millet',
    name: 'あわ穂ごはん',
    icon: '🌾',
    cost: 40,
    amount: 3,
    description: 'みんな大好き定番のあわ穂（3回分）。お庭の鳥みんなのなかよし度がアップ！',
  },
  {
    id: 'berry-mix',
    name: '木の実ミックス',
    icon: '🫐',
    cost: 100,
    amount: 8,
    description: 'たっぷり8回分のおトクな木の実セット。',
  },
];

export const FURNITURE_ITEMS = [
  {
    id: 'perch',
    name: '木の止まり木',
    icon: '🪵',
    cost: 120,
    slot: 'left',
    description: 'お庭の左側に置く、温かみのある止まり木。',
  },
  {
    id: 'flowerbed',
    name: 'ひだまり花壇',
    icon: '🌷',
    cost: 160,
    slot: 'front-left',
    description: '色とりどりのチューリップが咲く小さな花壇。',
  },
  {
    id: 'birdbath',
    name: 'すずめ水浴び場',
    icon: '⛲',
    cost: 220,
    slot: 'right',
    description: 'お庭に置いておくと、たまに鳥がパタパタ水浴びをしに来ます。',
  },
  {
    id: 'birdhouse',
    name: '小さな巣箱',
    icon: '🏡',
    cost: 280,
    slot: 'back-center',
    description: '赤い屋根の可愛い巣箱。お庭が一気におうちらしくなります。',
  },
  {
    id: 'lantern',
    name: 'ほっこりランプ',
    icon: '🏮',
    cost: 240,
    slot: 'front-right',
    description: 'やわらかな光を灯すガーデンランプ。',
  },
];

export const ACCESSORY_ITEMS = [
  {
    id: 'ribbon',
    name: '赤いリボン',
    icon: '🎀',
    cost: 120,
    description: 'ちょこんと可愛くおめかしできる真っ赤なリボン。',
    svg: `<g transform="translate(50, 17)">
      <ellipse cx="-8" cy="0" rx="8" ry="5" transform="rotate(-14 -8 0)" fill="#ff4d6d" stroke="#fff" stroke-width="1.5"/>
      <ellipse cx="8" cy="0" rx="8" ry="5" transform="rotate(14 8 0)" fill="#ff4d6d" stroke="#fff" stroke-width="1.5"/>
      <circle cx="0" cy="0" r="4" fill="#ff758f" stroke="#fff" stroke-width="1.5"/>
    </g>`,
  },
  {
    id: 'straw-hat',
    name: '麦わら帽子',
    icon: '👒',
    cost: 180,
    description: 'ひだまりのお庭にぴったりな小さな麦わら帽子。',
    svg: `<g transform="translate(50, 15)">
      <ellipse cx="0" cy="4" rx="22" ry="6" fill="#f4c95d" stroke="#b07d2b" stroke-width="1.8"/>
      <path d="M-13 4 C-13 -9 13 -9 13 4 Z" fill="#f7d57c" stroke="#b07d2b" stroke-width="1.8"/>
      <path d="M-13 2 Q0 5 13 2" fill="none" stroke="#ff5c8a" stroke-width="3.2"/>
    </g>`,
  },
  {
    id: 'flower-crown',
    name: 'お花のかんむり',
    icon: '🌼',
    cost: 200,
    description: '小さなお花を編んだ春らしい花かんむり。',
    svg: `<g transform="translate(50, 17)">
      <path d="M-16 3 Q0 -3 16 3" fill="none" stroke="#52b788" stroke-width="3.5" stroke-linecap="round"/>
      <circle cx="-11" cy="1" r="4.5" fill="#ff8fab" stroke="#fff" stroke-width="1"/>
      <circle cx="0" cy="-1" r="5" fill="#ffd166" stroke="#fff" stroke-width="1"/>
      <circle cx="11" cy="1" r="4.5" fill="#72efdd" stroke="#fff" stroke-width="1"/>
      <circle cx="0" cy="-1" r="1.8" fill="#ff9f1c"/>
    </g>`,
  },
  {
    id: 'glasses',
    name: 'まるメガネ',
    icon: '👓',
    cost: 220,
    description: 'ちょっと賢そうに見えるおしゃれな丸メガネ。',
    svg: `<g transform="translate(50, 39)">
      <circle cx="-9" cy="0" r="7" fill="rgba(255,255,255,0.28)" stroke="#3d3448" stroke-width="2.2"/>
      <circle cx="9" cy="0" r="7" fill="rgba(255,255,255,0.28)" stroke="#3d3448" stroke-width="2.2"/>
      <line x1="-2" y1="0" x2="2" y2="0" stroke="#3d3448" stroke-width="2.2"/>
    </g>`,
  },
  {
    id: 'crown',
    name: 'ちいさな王冠',
    icon: '👑',
    cost: 320,
    description: 'お庭の王様・お姫様になれるきらきら王冠。',
    svg: `<g transform="translate(50, 14)">
      <path d="M-12 6 L-14 -6 L-5 0 L0 -9 L5 0 L14 -6 L12 6 Z" fill="#ffd166" stroke="#d97706" stroke-width="1.8" stroke-linejoin="round"/>
      <circle cx="0" cy="2" r="2.2" fill="#ff4d6d"/>
    </g>`,
  },
];

export function getFurnitureById(id) {
  return FURNITURE_ITEMS.find((f) => f.id === id) || null;
}

export function getAccessoryById(id) {
  return ACCESSORY_ITEMS.find((a) => a.id === id) || null;
}
