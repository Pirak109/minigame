import { GAMES } from './games-registry.js';
import { storage } from './storage.js';
import { sound } from './sound.js';

const mainEl = document.getElementById('main-content');
const titleEl = document.getElementById('top-title');
const backBtn = document.getElementById('btn-back');
const soundBtn = document.getElementById('btn-sound');

let currentCleanup = null;
let toastTimer = null;

function showToast(message, duration = 2000) {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  if (toastTimer) clearTimeout(toastTimer);

  const el = document.createElement('div');
  el.className = 'toast';
  el.textContent = message;
  document.body.appendChild(el);

  toastTimer = setTimeout(() => {
    el.remove();
  }, duration);
}

function updateSoundButton() {
  soundBtn.textContent = sound.enabled ? '🔊' : '🔇';
  soundBtn.setAttribute('aria-label', sound.enabled ? '効果音オン' : '効果音オフ');
  soundBtn.classList.toggle('icon-btn--muted', !sound.enabled);
}

function cleanupCurrentView() {
  if (typeof currentCleanup === 'function') {
    currentCleanup();
    currentCleanup = null;
  }
  mainEl.innerHTML = '';
}

function renderHome() {
  cleanupCurrentView();
  titleEl.textContent = 'Pocket Minigames';
  backBtn.hidden = true;

  const wrapper = document.createElement('div');

  const hero = document.createElement('section');
  hero.className = 'home-hero';
  hero.innerHTML = `
    <div class="home-hero__badge">✨ 広告なし・無料ミニゲーム集</div>
    <h2 class="home-hero__heading">すきま時間に、さくっとパズル。</h2>
    <p class="home-hero__sub">ホーム画面に追加すれば、アプリみたいにいつでもすぐ遊べます。</p>
  `;
  wrapper.appendChild(hero);

  const label = document.createElement('div');
  label.className = 'section-label';
  label.textContent = 'GAMES';
  wrapper.appendChild(label);

  const grid = document.createElement('div');
  grid.className = 'game-grid';

  GAMES.forEach((game) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `game-card${game.status === 'soon' ? ' game-card--soon' : ''}`;
    if (game.status === 'soon') {
      card.disabled = true;
    }

    const bestMoves = game.id === 'match3' ? storage.getHighScore('match3', 'moves') : 0;
    const bestPill =
      bestMoves > 0
        ? `<span class="pill pill--accent">🏆 Best ${bestMoves.toLocaleString()}</span>`
        : '';

    const tagsHtml = game.tags
      .map((t) => `<span class="pill">${t}</span>`)
      .join('');

    card.innerHTML = `
      <div class="game-card__thumb" style="background: ${game.thumbBg}">
        <span>${game.icon}</span>
      </div>
      <div class="game-card__body">
        <h3 class="game-card__title">${game.title}</h3>
        <p class="game-card__desc">${game.description}</p>
        <div class="game-card__meta">
          ${bestPill}
          ${tagsHtml}
        </div>
      </div>
      ${game.status === 'ready' ? '<span class="game-card__arrow" aria-hidden="true">›</span>' : ''}
    `;

    if (game.status === 'ready') {
      card.addEventListener('click', () => {
        sound.playTap();
        window.location.hash = `#/game/${game.id}`;
      });
    }

    grid.appendChild(card);
  });

  wrapper.appendChild(grid);

  const footer = document.createElement('footer');
  footer.className = 'home-footer';
  footer.textContent = 'ハイスコアはこの端末に保存されます';
  wrapper.appendChild(footer);

  mainEl.appendChild(wrapper);
}

async function renderGame(gameId) {
  const game = GAMES.find((g) => g.id === gameId && g.status === 'ready');
  if (!game) {
    window.location.hash = '#/';
    return;
  }

  cleanupCurrentView();
  titleEl.textContent = game.title;
  backBtn.hidden = false;

  try {
    const mod = await game.load();
    currentCleanup = mod.mount(mainEl, {
      storage,
      sound,
      showToast,
      goHome: () => {
        window.location.hash = '#/';
      },
    });
  } catch (err) {
    console.error('Failed to load game:', err);
    showToast('ゲームの読み込みに失敗しました');
    window.location.hash = '#/';
  }
}

function handleRoute() {
  const hash = window.location.hash || '#/';
  const match = hash.match(/^#\/game\/([a-z0-9-]+)$/i);
  if (match) {
    renderGame(match[1]);
  } else {
    renderHome();
  }
}

backBtn.addEventListener('click', () => {
  sound.playTap();
  window.location.hash = '#/';
});

soundBtn.addEventListener('click', () => {
  const enabled = sound.toggle();
  updateSoundButton();
  showToast(enabled ? '効果音：オン' : '効果音：オフ', 1200);
});

window.addEventListener('hashchange', handleRoute);

// PWA Service Worker 登録
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

updateSoundButton();
handleRoute();
