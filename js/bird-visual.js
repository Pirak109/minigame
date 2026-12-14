import { getVariant } from './data/birds.js';
import { getAccessoryById } from './data/items.js';

/**
 * 3x3 スプライトシートのポーズ定義
 * 1行目: 正面普通 / 正面羽広げ / 正面もち
 * 2行目: スサー / 片羽つつき / 後ろ姿
 * 3行目: 横向き普通(右) / 横向き羽広げ(右) / 横向き下つつき(右)
 */
export const BIRD_POSES = {
  'front-idle':    { row: 0, col: 0, label: '正面' },
  'front-flap':    { row: 0, col: 1, label: 'パタパタ' },
  'front-mochi':   { row: 0, col: 2, label: 'もち文鳥' },
  'front-stretch': { row: 1, col: 0, label: 'スサー' },
  'front-preen':   { row: 1, col: 1, label: '羽繕い' },
  'back-idle':     { row: 1, col: 2, label: 'うしろ姿' },
  'side-idle':     { row: 2, col: 0, label: '横向き' },
  'side-flap':     { row: 2, col: 1, label: '羽ばたき' },
  'side-eat':      { row: 2, col: 2, label: 'もぐもぐ' },
};

export const BIRD_POSE_KEYS = Object.keys(BIRD_POSES);

export function getPoseBackgroundPosition(poseKey = 'front-idle') {
  const pose = BIRD_POSES[poseKey] || BIRD_POSES['front-idle'];
  return `${pose.col * 50}% ${pose.row * 50}%`;
}

/**
 * DOM要素を作り直さずにポーズだけ瞬時に切り替える（パタパタアニメ用）
 */
export function setBirdVisualPose(containerEl, poseKey) {
  if (!containerEl) return;
  const visual = containerEl.querySelector('.bird-visual');
  if (!visual) return;
  visual.dataset.pose = poseKey;
  const sprite = visual.querySelector('.bird-visual__sprite');
  if (sprite) {
    sprite.style.backgroundPosition = getPoseBackgroundPosition(poseKey);
  }
}

/**
 * 鳥のビジュアルHTMLを生成
 * 1) variant.spriteSheet があれば 3x3 スプライトシートで描画
 * 2) variant.image があれば単体画像で描画
 * 3) どちらも未設定なら仮のSVGイラストで描画
 */
export function renderBirdVisual(bird, options = {}) {
  const {
    variantId = null,
    accessoryId = null,
    locked = false,
    size = 80,
    pose = 'front-idle',
  } = options;

  const variant = getVariant(bird, variantId);
  const accessory = accessoryId ? getAccessoryById(accessoryId) : null;

  // 1) 3x3 スプライトシート対応
  if (variant && variant.spriteSheet) {
    const bgPos = getPoseBackgroundPosition(pose);
    return `
      <div class="bird-visual bird-visual--sprite" data-pose="${pose}" style="width:${size}px;height:${size}px;">
        <div
          class="bird-visual__sprite${locked ? ' bird-visual__sprite--locked' : ''}"
          style="background-image:url('${variant.spriteSheet}');background-position:${bgPos};"
          role="img"
          aria-label="${bird.name}"
        ></div>
        ${
          !locked && accessory
            ? `<svg class="bird-visual__acc" viewBox="0 0 100 100" aria-hidden="true">${accessory.svg}</svg>`
            : ''
        }
      </div>
    `;
  }

  // 2) 単体画像対応
  if (!locked && variant && variant.image) {
    return `
      <div class="bird-visual" data-pose="${pose}" style="width:${size}px;height:${size}px;">
        <img class="bird-visual__img" src="${variant.image}" alt="${bird.name}" draggable="false" />
        ${
          accessory
            ? `<svg class="bird-visual__acc" viewBox="0 0 100 100" aria-hidden="true">${accessory.svg}</svg>`
            : ''
        }
      </div>
    `;
  }

  // 3) 仮SVGイラスト（未差し替えの鳥用）
  const p = variant?.palette || {
    body: '#cbd5e1',
    belly: '#e2e8f0',
    head: '#94a3b8',
    cheek: '#ffffff',
    wing: '#94a3b8',
    beak: '#f59e0b',
    pattern: 'none',
  };

  const isShima = p.pattern === 'shimaenaga';
  const isParakeet = bird.silhouette === 'parakeet';

  let patternSvg = '';
  if (!locked) {
    if (p.pattern === 'zebra') {
      patternSvg = `
        <path d="M38 61 Q50 58 62 61 M40 66 Q50 63 60 66 M42 71 Q50 68 58 71" stroke="#3a3d4a" stroke-width="1.8" fill="none" stroke-linecap="round" opacity="0.55"/>
        <circle cx="34" cy="44" r="5.5" fill="${p.cheek}" opacity="0.92"/>
        <circle cx="66" cy="44" r="5.5" fill="${p.cheek}" opacity="0.92"/>
      `;
    } else if (p.pattern === 'gouldian') {
      patternSvg = `
        <path d="M31 51 Q50 61 69 51 L66 64 Q50 70 34 64 Z" fill="${p.chest || '#8338ec'}"/>
        <path d="M35 63 Q50 69 65 63 Q64 78 50 80 Q36 78 35 63 Z" fill="${p.belly}"/>
      `;
    } else if (p.pattern === 'owl') {
      patternSvg = `
        <ellipse cx="50" cy="42" rx="18" ry="13" fill="#ffffff" stroke="#2f2720" stroke-width="2.2"/>
        <line x1="34" y1="54" x2="66" y2="54" stroke="#2f2720" stroke-width="2.2" stroke-linecap="round"/>
        <circle cx="25" cy="59" r="2" fill="#fff" opacity="0.85"/>
        <circle cx="29" cy="65" r="2" fill="#fff" opacity="0.85"/>
        <circle cx="75" cy="59" r="2" fill="#fff" opacity="0.85"/>
        <circle cx="71" cy="65" r="2" fill="#fff" opacity="0.85"/>
      `;
    } else if (p.pattern === 'spot') {
      patternSvg = `
        <circle cx="29" cy="58" r="5" fill="${p.wing}" opacity="0.85"/>
        <circle cx="71" cy="62" r="4.5" fill="${p.wing}" opacity="0.85"/>
      `;
    } else if (p.pattern === 'crest') {
      patternSvg = `
        <path d="M41 22 C43 12 49 12 50 20 C51 11 58 12 59 22 Z" fill="${p.head}" stroke="#3a2a20" stroke-width="1.5"/>
      `;
    } else if (p.pattern === 'wave') {
      patternSvg = `
        <path d="M24 55 Q28 52 32 55 M24 61 Q28 58 32 61 M68 55 Q72 52 76 55 M68 61 Q72 58 76 61" stroke="#1b4332" stroke-width="1.8" fill="none" stroke-linecap="round" opacity="0.5"/>
        <circle cx="35" cy="44" r="3.6" fill="${p.cheek}" opacity="0.85"/>
        <circle cx="65" cy="44" r="3.6" fill="${p.cheek}" opacity="0.85"/>
      `;
    } else if (!isShima) {
      patternSvg = `
        <ellipse cx="35" cy="45" rx="6.2" ry="4.5" fill="${p.cheek}" opacity="0.92"/>
        <ellipse cx="65" cy="45" rx="6.2" ry="4.5" fill="${p.cheek}" opacity="0.92"/>
      `;
    }
  }

  const tailSvg = isShima
    ? `<path d="M68 68 L91 80 L87 86 L64 74 Z" fill="#343a40" stroke="#2d2638" stroke-width="2" stroke-linejoin="round"/>`
    : isParakeet
    ? `<path d="M66 72 L86 88 L79 92 L60 77 Z" fill="${p.wing}" stroke="#2d2638" stroke-width="2" stroke-linejoin="round"/>`
    : `<path d="M66 68 L83 78 L78 83 L62 74 Z" fill="${p.wing}" stroke="#2d2638" stroke-width="2" stroke-linejoin="round"/>`;

  const beakSvg = isShima
    ? `<polygon points="46,43 54,43 50,48" fill="${p.beak}" stroke="#2d2638" stroke-width="1.4" stroke-linejoin="round"/>`
    : `<path d="M43 42 Q50 38 57 42 Q55 51 50 51 Q45 51 43 42 Z" fill="${p.beak}" stroke="#2d2638" stroke-width="1.8" stroke-linejoin="round"/>`;

  const svg = `
    <svg class="bird-visual__svg${locked ? ' bird-visual__svg--locked' : ''}" viewBox="0 0 100 100" aria-hidden="true">
      ${tailSvg}
      <path d="M41 80 L41 90 M37 90 L45 90 M59 80 L59 90 M55 90 L63 90" stroke="#d98a6c" stroke-width="3" stroke-linecap="round"/>
      <ellipse cx="50" cy="60" rx="${isShima ? 29 : 26}" ry="${isShima ? 25 : 23}" fill="${p.body}" stroke="#2d2638" stroke-width="2.4"/>
      ${
        p.pattern !== 'gouldian'
          ? `<ellipse cx="50" cy="66" rx="18" ry="15" fill="${p.belly}" opacity="0.92"/>`
          : ''
      }
      <circle cx="50" cy="40" r="${isShima ? 22 : 20}" fill="${p.head}" stroke="#2d2638" stroke-width="2.4"/>
      <ellipse cx="26" cy="61" rx="7.5" ry="14" transform="rotate(14 26 61)" fill="${p.wing}" stroke="#2d2638" stroke-width="2.2"/>
      <ellipse cx="74" cy="61" rx="7.5" ry="14" transform="rotate(-14 74 61)" fill="${p.wing}" stroke="#2d2638" stroke-width="2.2"/>
      ${patternSvg}
      ${
        !locked
          ? `
            <circle cx="40" cy="39" r="${isShima ? 3.2 : 3.5}" fill="#22223b"/>
            <circle cx="60" cy="39" r="${isShima ? 3.2 : 3.5}" fill="#22223b"/>
            <circle cx="38.8" cy="37.8" r="1.2" fill="#ffffff"/>
            <circle cx="58.8" cy="37.8" r="1.2" fill="#ffffff"/>
            ${
              isShima
                ? `<ellipse cx="34" cy="43" rx="3.8" ry="2.2" fill="#ffb3c6" opacity="0.7"/>
                   <ellipse cx="66" cy="43" rx="3.8" ry="2.2" fill="#ffb3c6" opacity="0.7"/>`
                : ''
            }
          `
          : ''
      }
      ${beakSvg}
      ${!locked && accessory ? accessory.svg : ''}
    </svg>
  `;

  return `
    <div class="bird-visual" data-pose="${pose}" style="width:${size}px;height:${size}px;">
      ${svg}
    </div>
  `;
}
