import { FOOD_ITEMS, FURNITURE_ITEMS, ACCESSORY_ITEMS } from '../data/items.js';

export function mountShopView(container, ctx) {
  const { gameState, sound, showToast } = ctx;
  let activeTab = 'food'; // 'food' | 'furniture' | 'accessory'

  const root = document.createElement('div');
  root.className = 'view-stack';
  container.appendChild(root);

  function render() {
    const state = gameState.get();

    root.innerHTML = `
      <section class="view-header-card">
        <div class="shop-balance-row">
          <div>
            <h2 class="view-header-card__title">🛍️ お庭ショップ</h2>
            <p class="view-header-card__sub">ポイントを使ってもごほうびバーは減りません！</p>
          </div>
          <div class="stat-chip stat-chip--strong">
            <span>✨</span>
            <strong>${state.points.toLocaleString()}</strong>
            <span class="stat-chip__unit">pt</span>
          </div>
        </div>
      </section>

      <div class="shop-tabs" role="tablist">
        <button type="button" class="shop-tab${activeTab === 'food' ? ' is-active' : ''}" data-tab="food">🌾 ごはん</button>
        <button type="button" class="shop-tab${activeTab === 'furniture' ? ' is-active' : ''}" data-tab="furniture">🪴 家具</button>
        <button type="button" class="shop-tab${activeTab === 'accessory' ? ' is-active' : ''}" data-tab="accessory">🎀 おしゃれ</button>
      </div>

      <div class="shop-list" id="shop-list"></div>
    `;

    root.querySelectorAll('.shop-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (btn.dataset.tab === activeTab) return;
        sound.playTap();
        activeTab = btn.dataset.tab;
        render();
      });
    });

    const listEl = root.querySelector('#shop-list');

    if (activeTab === 'food') {
      FOOD_ITEMS.forEach((item) => {
        const card = document.createElement('div');
        card.className = 'shop-item';
        card.innerHTML = `
          <div class="shop-item__icon">${item.icon}</div>
          <div class="shop-item__body">
            <div class="shop-item__name">${item.name}</div>
            <div class="shop-item__desc">${item.description}</div>
          </div>
          <button type="button" class="btn btn--primary shop-buy-btn">✨ ${item.cost}pt</button>
        `;
        card.querySelector('.shop-buy-btn').addEventListener('click', () => {
          if (!gameState.spendPoints(item.cost)) {
            sound.playInvalid();
            showToast('ポイントが足りません');
            return;
          }
          gameState.addFood(item.amount);
          sound.playReward();
          showToast(`${item.name}を購入しました！（ごはん+${item.amount}）`);
          render();
        });
        listEl.appendChild(card);
      });
    } else if (activeTab === 'furniture') {
      FURNITURE_ITEMS.forEach((item) => {
        const owned = state.ownedFurniture.includes(item.id);
        const placed = state.placedFurniture.includes(item.id);
        const card = document.createElement('div');
        card.className = 'shop-item';
        card.innerHTML = `
          <div class="shop-item__icon">${item.icon}</div>
          <div class="shop-item__body">
            <div class="shop-item__name">${item.name}</div>
            <div class="shop-item__desc">${item.description}</div>
          </div>
          ${
            owned
              ? `<button type="button" class="btn ${placed ? 'btn--secondary' : 'btn--primary'} shop-buy-btn">
                   ${placed ? '設置中' : 'お庭に置く'}
                 </button>`
              : `<button type="button" class="btn btn--primary shop-buy-btn">✨ ${item.cost}pt</button>`
          }
        `;
        card.querySelector('.shop-buy-btn').addEventListener('click', () => {
          if (owned) {
            const nowPlaced = gameState.toggleFurniturePlaced(item.id);
            sound.playTap();
            showToast(nowPlaced ? `${item.name}をお庭に置きました！` : `${item.name}をしまいました`);
            render();
            return;
          }
          if (!gameState.spendPoints(item.cost)) {
            sound.playInvalid();
            showToast('ポイントが足りません');
            return;
          }
          gameState.grantFurniture(item.id, true);
          sound.playReward();
          showToast(`${item.name}を購入してお庭に置きました！`);
          render();
        });
        listEl.appendChild(card);
      });
    } else {
      ACCESSORY_ITEMS.forEach((item) => {
        const owned = state.ownedAccessories.includes(item.id);
        const card = document.createElement('div');
        card.className = 'shop-item';
        card.innerHTML = `
          <div class="shop-item__icon">${item.icon}</div>
          <div class="shop-item__body">
            <div class="shop-item__name">${item.name}</div>
            <div class="shop-item__desc">${item.description}</div>
          </div>
          ${
            owned
              ? `<span class="pill pill--accent">所持済み</span>`
              : `<button type="button" class="btn btn--primary shop-buy-btn">✨ ${item.cost}pt</button>`
          }
        `;
        const buyBtn = card.querySelector('.shop-buy-btn');
        if (buyBtn) {
          buyBtn.addEventListener('click', () => {
            if (!gameState.spendPoints(item.cost)) {
              sound.playInvalid();
              showToast('ポイントが足りません');
              return;
            }
            gameState.grantAccessory(item.id);
            sound.playReward();
            showToast(`${item.name}を購入しました！図鑑から鳥に着せられます`);
            render();
          });
        }
        listEl.appendChild(card);
      });
    }
  }

  render();
  return () => {};
}
