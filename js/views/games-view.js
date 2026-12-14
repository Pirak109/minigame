import { GAMES } from '../games-registry.js';

export function mountGamesView(container, ctx) {
  const { gameState, storage, sound, navigate } = ctx;

  const state = gameState.get();
  const nextMs = gameState.getNextMilestone();

  const root = document.createElement('div');
  root.className = 'view-stack';
  root.innerHTML = `
    <section class="view-header-card">
      <h2 class="view-header-card__title">🎮 ミニゲーム集</h2>
      <p class="view-header-card__sub">
        どのゲーム・どのモードを遊んでも共通ポイントが貯まり、お庭に鳥やごほうびが増えていきます！
      </p>
      <div class="games-progress-mini">
        <span>つぎのごほうび：${nextMs.reward.icon} ${nextMs.reward.label}</span>
        <strong>${nextMs.ready ? '🎁 お庭で受取OK!' : `あと ${nextMs.remaining}pt`}</strong>
      </div>
    </section>

    <div class="game-grid" id="games-grid"></div>
  `;
  container.appendChild(root);

  const grid = root.querySelector('#games-grid');

  GAMES.forEach((game) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = `game-card${game.status === 'soon' ? ' game-card--soon' : ''}`;
    if (game.status === 'soon') card.disabled = true;

    let extraPill = '';
    if (game.id === 'match3') {
      const stage = state.match3Stage || 1;
      const bestTime = Math.max(
        storage.getHighScore('match3', 'timed:easy'),
        storage.getHighScore('match3', 'timed:normal'),
        storage.getHighScore('match3', 'timed:hard'),
        storage.getHighScore('match3', 'timed')
      );
      extraPill = `<span class="pill pill--accent">🗺️ Stage ${stage}</span>`;
      if (bestTime > 0) {
        extraPill += `<span class="pill">⏱️ ${bestTime.toLocaleString()}</span>`;
      }
    }

    const tagsHtml = game.tags.map((t) => `<span class="pill">${t}</span>`).join('');

    card.innerHTML = `
      <div class="game-card__thumb" style="background: ${game.thumbBg}">
        <span>${game.icon}</span>
      </div>
      <div class="game-card__body">
        <h3 class="game-card__title">${game.title}</h3>
        <p class="game-card__desc">${game.description}</p>
        <div class="game-card__meta">
          ${extraPill}
          ${tagsHtml}
        </div>
      </div>
      ${game.status === 'ready' ? '<span class="game-card__arrow" aria-hidden="true">›</span>' : ''}
    `;

    if (game.status === 'ready') {
      card.addEventListener('click', () => {
        sound.playTap();
        navigate(`#/game/${game.id}`);
      });
    }

    grid.appendChild(card);
  });

  return () => {};
}
