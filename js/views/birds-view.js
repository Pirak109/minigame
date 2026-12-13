import { BIRDS } from '../data/birds.js';
import { REWARD_TRACK } from '../data/rewards.js';
import { renderBirdVisual } from '../bird-visual.js';
import { escapeHtml } from '../state.js';

export function mountBirdsView(container, ctx) {
  const { gameState, sound, openBirdDetail } = ctx;

  const root = document.createElement('div');
  root.className = 'view-stack';
  container.appendChild(root);

  function render() {
    const unlockedCount = gameState.getUnlockedBirdIds().length;

    root.innerHTML = `
      <section class="view-header-card">
        <h2 class="view-header-card__title">📖 バード図鑑</h2>
        <p class="view-header-card__sub">
          お迎え済み：<strong>${unlockedCount} / ${BIRDS.length} 羽</strong>　
          タップで着せ替え・羽色・なかよし度を確認できます。
        </p>
      </section>

      <div class="bird-grid">
        ${BIRDS.map((bird) => {
          const bState = gameState.getBirdState(bird.id);
          const unlocked = Boolean(bState?.unlocked);
          const level = unlocked ? gameState.getAffectionLevel(bird.id) : 0;
          const rewardEntry = REWARD_TRACK.find(
            (r) => r.type === 'bird' && r.birdId === bird.id
          );
          const displayName = unlocked
            ? escapeHtml(bState.nickname || bird.name)
            : '？？？';

          return `
            <button
              type="button"
              class="bird-card${unlocked ? '' : ' is-locked'}"
              data-bird-id="${bird.id}"
              ${unlocked ? '' : 'disabled'}
            >
              ${unlocked && bState.pinned ? '<span class="bird-card__pin" title="お庭に固定中">⭐</span>' : ''}
              ${unlocked && level >= 5 ? '<span class="bird-card__medal" title="なかよしMAX">🏅</span>' : ''}
              <div class="bird-card__visual">
                ${renderBirdVisual(bird, {
                  variantId: bState?.activeVariant,
                  accessoryId: bState?.accessoryId,
                  locked: !unlocked,
                  size: 78,
                })}
              </div>
              <div class="bird-card__name">${displayName}</div>
              ${
                unlocked
                  ? `<div class="bird-card__hearts hearts">${'♥'.repeat(level)}${'♡'.repeat(5 - level)}</div>`
                  : `<div class="bird-card__lock-hint">${
                      rewardEntry ? `累計 ${rewardEntry.points.toLocaleString()}pt` : '未発見'
                    }</div>`
              }
            </button>
          `;
        }).join('')}
      </div>
    `;

    root.querySelectorAll('.bird-card:not(.is-locked)').forEach((card) => {
      card.addEventListener('click', () => {
        sound.playTap();
        openBirdDetail(card.dataset.birdId, () => render());
      });
    });
  }

  render();

  return () => {
    document.querySelectorAll('.modal-backdrop').forEach((m) => m.remove());
  };
}
