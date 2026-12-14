import { GAMES } from './games-registry.js';
import { storage } from './storage.js';
import { sound } from './sound.js';
import { gameState } from './state.js';
import { mountGardenView } from './views/garden-view.js';
import { mountGamesView } from './views/games-view.js';
import { mountBirdsView } from './views/birds-view.js';
import { mountShopView } from './views/shop-view.js';
import { openBirdDetailModal } from './views/bird-detail-modal.js';
import { openSettingsModal } from './views/settings-modal.js';

const shellEl = document.getElementById('app-shell');
const topBarEl = document.querySelector('.top-bar');
const mainEl = document.getElementById('main-content');
const titleEl = document.getElementById('top-title');
const backBtn = document.getElementById('btn-back');
const soundBtn = document.getElementById('btn-sound');
const settingsBtn = document.getElementById('btn-settings');
const bottomNav = document.getElementById('bottom-nav');
const gardenDot = document.getElementById('nav-garden-dot');
const navTabs = document.querySelectorAll('.nav-tab');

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

function updateRewardDot() {
  if (!gardenDot) return;
  gardenDot.hidden = gameState.getClaimableRewards().length === 0;
}

function setNavState(activeRoute, showNav, isFullGarden = false) {
  bottomNav.hidden = !showNav;
  shellEl.classList.toggle('app-shell--with-nav', showNav);
  shellEl.classList.toggle('app-shell--garden-full', isFullGarden);
  if (topBarEl) {
    topBarEl.hidden = isFullGarden;
  }
  navTabs.forEach((tab) => {
    const isActive = tab.dataset.route === activeRoute;
    tab.classList.toggle('is-active', isActive);
    tab.setAttribute('aria-current', isActive ? 'page' : 'false');
  });
}

function cleanupCurrentView() {
  if (typeof currentCleanup === 'function') {
    currentCleanup();
    currentCleanup = null;
  }
  mainEl.innerHTML = '';
}

function navigate(hash) {
  if (window.location.hash === hash) {
    handleRoute();
  } else {
    window.location.hash = hash;
  }
}

function createViewContext() {
  return {
    storage,
    gameState,
    sound,
    showToast,
    navigate,
    toggleSound: () => {
      const enabled = sound.toggle();
      updateSoundButton();
      showToast(enabled ? '効果音：オン' : '効果音：オフ', 1200);
      return enabled;
    },
    openBirdDetail: (birdId, onChanged) =>
      openBirdDetailModal(birdId, { gameState, sound, showToast }, onChanged),
    openSettings: () => openSettingsModal({ storage, sound, showToast }),
  };
}

async function renderGame(gameId) {
  const game = GAMES.find((g) => g.id === gameId && g.status === 'ready');
  if (!game) {
    navigate('#/games');
    return;
  }

  cleanupCurrentView();
  titleEl.textContent = game.title;
  backBtn.hidden = false;
  setNavState(null, false);

  try {
    const mod = await game.load();
    currentCleanup = mod.mount(mainEl, {
      storage,
      gameState,
      sound,
      showToast,
      goHome: () => navigate('#/games'),
      goGarden: () => navigate('#/'),
    });
  } catch (err) {
    console.error('Failed to load game:', err);
    showToast('ゲームの読み込みに失敗しました');
    navigate('#/games');
  }
}

function handleRoute() {
  const hash = window.location.hash || '#/';
  const gameMatch = hash.match(/^#\/game\/([a-z0-9-]+)$/i);

  if (gameMatch) {
    renderGame(gameMatch[1]);
    return;
  }

  cleanupCurrentView();
  backBtn.hidden = true;
  const ctx = createViewContext();

  if (hash === '#/games') {
    titleEl.textContent = 'ミニゲーム集';
    setNavState('#/games', true, false);
    currentCleanup = mountGamesView(mainEl, ctx);
  } else if (hash === '#/birds') {
    titleEl.textContent = 'バード図鑑';
    setNavState('#/birds', true, false);
    currentCleanup = mountBirdsView(mainEl, ctx);
  } else if (hash === '#/shop') {
    titleEl.textContent = 'お庭ショップ';
    setNavState('#/shop', true, false);
    currentCleanup = mountShopView(mainEl, ctx);
  } else {
    titleEl.textContent = 'ひだまりバードガーデン';
    setNavState('#/', true, true);
    currentCleanup = mountGardenView(mainEl, ctx);
  }

  updateRewardDot();
}

backBtn.addEventListener('click', () => {
  sound.playTap();
  navigate('#/games');
});

soundBtn.addEventListener('click', () => {
  const enabled = sound.toggle();
  updateSoundButton();
  showToast(enabled ? '効果音：オン' : '効果音：オフ', 1200);
});

if (settingsBtn) {
  settingsBtn.addEventListener('click', () => {
    sound.playTap();
    openSettingsModal({ storage, sound, showToast });
  });
}

navTabs.forEach((tab) => {
  tab.addEventListener('click', () => {
    sound.playTap();
    navigate(tab.dataset.route);
  });
});

gameState.subscribe(() => {
  updateRewardDot();
});

window.addEventListener('hashchange', handleRoute);

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

updateSoundButton();
updateRewardDot();
handleRoute();
