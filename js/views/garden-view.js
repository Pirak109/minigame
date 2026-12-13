import { AREAS, BIRDS, getBirdById } from '../data/birds.js';
import { FURNITURE_ITEMS } from '../data/items.js';
import { REWARD_TRACK } from '../data/rewards.js';
import { renderBirdVisual } from '../bird-visual.js';
import { escapeHtml } from '../state.js';

const MAX_GARDEN_BIRDS = 7;

export function mountGardenView(container, ctx) {
  const { gameState, sound, showToast, navigate, openBirdDetail } = ctx;

  let activeAreaId = AREAS[0].id;
  let wanderTimer = null;
  let selectedBirdId = null;
  let visitingIds = [];

  const root = document.createElement('div');
  root.className = 'garden-root';
  container.appendChild(root);

  function pickVisitingBirds() {
    const unlocked = gameState.getUnlockedBirdIds();
    const pinned = unlocked.filter((id) => gameState.getBirdState(id)?.pinned);
    const others = unlocked.filter((id) => !gameState.getBirdState(id)?.pinned);

    // 非ピン留めはランダム訪問（ねこあつめ方式）
    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }

    return [...pinned, ...others].slice(0, MAX_GARDEN_BIRDS);
  }

  // お庭内の鳥の座標管理
  const birdActors = new Map(); // id -> { el, x, y, facing }

  function renderAll() {
    if (wanderTimer) {
      clearInterval(wanderTimer);
      wanderTimer = null;
    }
    birdActors.clear();

    const state = gameState.get();
    const claimable = gameState.getClaimableRewards();
    const nextMs = gameState.getNextMilestone();
    const nextBirdMs = gameState.getNextBirdMilestone();
    const unlockedCount = gameState.getUnlockedBirdIds().length;

    visitingIds = pickVisitingBirds();
    if (selectedBirdId && !visitingIds.includes(selectedBirdId)) {
      selectedBirdId = null;
    }

    const nextBirdNote =
      nextBirdMs && nextBirdMs.id !== nextMs.reward.id
        ? `<div class="reward-card__sub">次の新しい鳥（${nextBirdMs.label.replace('新しい鳥', '')}）まで あと ${Math.max(0, nextBirdMs.points - state.totalPoints).toLocaleString()}pt</div>`
        : '';

    root.innerHTML = `
      <!-- ステータスバー -->
      <div class="garden-stats">
        <div class="stat-chip">
          <span class="stat-chip__icon">✨</span>
          <span class="stat-chip__val" id="g-points">${state.points.toLocaleString()}</span>
          <span class="stat-chip__unit">pt</span>
        </div>
        <div class="stat-chip">
          <span class="stat-chip__icon">🌾</span>
          <span class="stat-chip__val" id="g-food">${state.food}</span>
          <span class="stat-chip__unit">ごはん</span>
        </div>
        <div class="stat-chip">
          <span class="stat-chip__icon">🐦</span>
          <span class="stat-chip__val">${unlockedCount}/${BIRDS.length}</span>
          <span class="stat-chip__unit">羽</span>
        </div>
      </div>

      <!-- 共通ごほうびバー -->
      <section class="reward-card${claimable.length > 0 ? ' reward-card--ready' : ''}">
        <div class="reward-card__top">
          <div class="reward-card__info">
            <div class="reward-card__eyebrow">
              ${claimable.length > 0 ? `🎉 ごほうびが ${claimable.length}件 届いています！` : '次のマイルストーンごほうび'}
            </div>
            <div class="reward-card__title">
              <span>${nextMs.reward.icon}</span>
              <span>${nextMs.reward.label}</span>
            </div>
          </div>
          ${
            claimable.length > 0
              ? `<button type="button" class="btn btn--primary reward-card__claim" id="btn-claim-reward">🎁 受け取る</button>`
              : `<button type="button" class="reward-card__list-btn" id="btn-reward-list">一覧 ›</button>`
          }
        </div>
        <div class="progress-bar">
          <div class="progress-bar__fill" style="width:${nextMs.percent}%"></div>
        </div>
        <div class="reward-card__foot">
          <span>累計 ${state.totalPoints.toLocaleString()}pt</span>
          <span>${nextMs.ready ? '受け取りOK！' : `あと ${nextMs.remaining.toLocaleString()}pt`}</span>
        </div>
        ${nextBirdNote}
      </section>

      <!-- エリア切替 -->
      <div class="area-bar">
        ${AREAS.map(
          (area) => `
          <button
            type="button"
            class="area-pill${area.id === activeAreaId ? ' is-active' : ''}${!area.unlocked ? ' is-locked' : ''}"
            data-area="${area.id}"
            ${!area.unlocked ? 'disabled' : ''}
          >
            ${area.unlocked ? '🌿' : '🔒'} ${area.name}
          </button>
        `
        ).join('')}
      </div>

      <!-- お庭キャンバス -->
      <section class="garden-stage garden-bg--home" id="garden-stage">
        <div class="garden-sky">
          <div class="garden-sun"></div>
          <div class="garden-cloud garden-cloud--1"></div>
          <div class="garden-cloud garden-cloud--2"></div>
        </div>
        <div class="garden-fence"></div>
        <div class="garden-ground"></div>

        <!-- 家具レイヤー -->
        <div class="garden-furniture-layer" id="garden-furniture-layer"></div>

        <!-- ごはんボウル表示用 -->
        <div class="garden-food-bowl" id="garden-food-bowl" hidden>🌾</div>

        <!-- 鳥レイヤー -->
        <div class="garden-birds-layer" id="garden-birds-layer"></div>

        <!-- エフェクト層 -->
        <div class="garden-fx-layer" id="garden-fx-layer"></div>

        <div class="garden-stage__hint">鳥をタップしてなでてみよう 💛</div>
      </section>

      <!-- タップした鳥のミニ情報バー -->
      <div class="garden-selected-bar" id="garden-selected-bar" hidden></div>

      <!-- お庭アクションボタン -->
      <div class="garden-actions">
        <button type="button" class="btn btn--secondary garden-action-btn" id="btn-feed">
          🌾 ごはん (${state.food})
        </button>
        <button type="button" class="btn btn--secondary garden-action-btn" id="btn-decorate">
          🪴 模様替え
        </button>
      </div>

      <button type="button" class="btn btn--primary btn--full garden-play-cta" id="btn-go-games">
        🎮 ミニゲームであそぶ（ポイントを貯める）
      </button>
    `;

    renderFurniture();
    renderBirds();
    bindEvents();
    startWandering();
  }

  function renderFurniture() {
    const layer = root.querySelector('#garden-furniture-layer');
    const placed = gameState.get().placedFurniture || [];
    layer.innerHTML = '';

    placed.forEach((id) => {
      const item = FURNITURE_ITEMS.find((f) => f.id === id);
      if (!item) return;
      const el = document.createElement('div');
      el.className = `garden-prop garden-prop--${item.slot}`;
      el.title = item.name;
      el.innerHTML = `<span class="garden-prop__icon">${item.icon}</span>`;
      layer.appendChild(el);
    });
  }

  function renderBirds() {
    const layer = root.querySelector('#garden-birds-layer');
    layer.innerHTML = '';

    const count = visitingIds.length;
    visitingIds.forEach((birdId, idx) => {
      const def = getBirdById(birdId);
      const bState = gameState.getBirdState(birdId);
      if (!def || !bState) return;

      // 初期位置をきれいに分散
      const spreadX = count === 1 ? 50 : 18 + (64 / (count - 1)) * idx;
      const x = Math.max(14, Math.min(86, spreadX + (Math.random() * 8 - 4)));
      const y = 52 + (idx % 2) * 18 + (Math.random() * 8 - 4);
      const facing = Math.random() > 0.5 ? 1 : -1;

      const actorEl = document.createElement('button');
      actorEl.type = 'button';
      actorEl.className = 'garden-bird';
      actorEl.dataset.birdId = birdId;
      actorEl.style.left = `${x}%`;
      actorEl.style.top = `${y}%`;
      actorEl.style.zIndex = String(Math.round(y));

      const level = gameState.getAffectionLevel(birdId);
      const displayName = bState.nickname || def.name;
      actorEl.setAttribute('aria-label', `${displayName}をなでる`);

      actorEl.innerHTML = `
        <div class="garden-bird__body" style="--facing:${facing}; --delay:${(idx * 0.35).toFixed(2)}s;">
          ${renderBirdVisual(def, {
            variantId: bState.activeVariant,
            accessoryId: bState.accessoryId,
            size: 68,
          })}
          ${level >= 5 ? '<span class="garden-bird__sparkle" aria-hidden="true">✨</span>' : ''}
        </div>
        <span class="garden-bird__shadow"></span>
      `;

      actorEl.addEventListener('click', () => handleBirdTap(birdId));

      layer.appendChild(actorEl);
      birdActors.set(birdId, { el: actorEl, x, y, facing });
    });
  }

  function spawnGardenFx(text, xPercent, yPercent) {
    const fxLayer = root.querySelector('#garden-fx-layer');
    if (!fxLayer) return;
    const el = document.createElement('div');
    el.className = 'garden-fx';
    el.textContent = text;
    el.style.left = `${xPercent}%`;
    el.style.top = `${yPercent}%`;
    fxLayer.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }

  function updateSelectedBar(birdId) {
    const bar = root.querySelector('#garden-selected-bar');
    if (!bar) return;
    const def = getBirdById(birdId);
    const bState = gameState.getBirdState(birdId);
    if (!def || !bState) {
      bar.hidden = true;
      return;
    }
    const level = gameState.getAffectionLevel(birdId);
    const displayName = bState.nickname
      ? `${escapeHtml(bState.nickname)}（${def.name}）`
      : def.name;

    bar.hidden = false;
    bar.innerHTML = `
      <div class="garden-selected-bar__info">
        <strong>${displayName}</strong>
        <span class="hearts">${'♥'.repeat(level)}${'♡'.repeat(5 - level)}</span>
      </div>
      <button type="button" class="pill pill--accent garden-selected-bar__btn" id="btn-open-bird-detail">
        着せ替え・詳細 ›
      </button>
    `;
    bar.querySelector('#btn-open-bird-detail').addEventListener('click', () => {
      sound.playTap();
      openBirdDetail(birdId, () => renderAll());
    });
  }

  function handleBirdTap(birdId) {
    const actor = birdActors.get(birdId);
    const def = getBirdById(birdId);
    if (!actor || !def) return;

    sound.playChirp(def.chirpFreq);

    // ぴょんと跳ねる演出
    actor.el.classList.remove('is-happy');
    void actor.el.offsetWidth;
    actor.el.classList.add('is-happy');

    const res = gameState.addAffection(birdId, 4);
    spawnGardenFx(res.leveledUp ? `♡${res.level} UP!` : '💛', actor.x, actor.y - 14);
    if (res.leveledUp) {
      sound.playReward();
      showToast(`${def.name}のなかよし度が ♡${res.level} になりました！`);
    }

    selectedBirdId = birdId;
    updateSelectedBar(birdId);
  }

  function handleFeed() {
    const state = gameState.get();
    if (state.food <= 0) {
      sound.playInvalid();
      showToast('ごはんがありません！ショップかゲームで手に入れよう');
      return;
    }

    const result = gameState.feedGardenBirds(visitingIds);
    if (!result) return;

    sound.playReward();

    // 中央にごはんボウルを出して鳥たちが集まる！
    const bowl = root.querySelector('#garden-food-bowl');
    if (bowl) {
      bowl.hidden = false;
      bowl.classList.remove('is-active');
      void bowl.offsetWidth;
      bowl.classList.add('is-active');
      setTimeout(() => {
        if (bowl) bowl.hidden = true;
      }, 2200);
    }

    let i = 0;
    birdActors.forEach((actor, birdId) => {
      const angle = (i / Math.max(1, birdActors.size)) * Math.PI * 2;
      const tx = 50 + Math.cos(angle) * 16;
      const ty = 66 + Math.sin(angle) * 10;
      moveBird(birdId, tx, ty);
      setTimeout(() => {
        spawnGardenFx('😋', tx, ty - 14);
      }, 280 + i * 90);
      i++;
    });

    // 表示数値更新
    const foodEl = root.querySelector('#g-food');
    const pointsEl = root.querySelector('#g-points');
    const feedBtn = root.querySelector('#btn-feed');
    const updated = gameState.get();
    if (foodEl) foodEl.textContent = String(updated.food);
    if (pointsEl) pointsEl.textContent = updated.points.toLocaleString();
    if (feedBtn) feedBtn.textContent = `🌾 ごはん (${updated.food})`;

    if (result.levelUps.length > 0) {
      const names = result.levelUps
        .map((u) => `${getBirdById(u.birdId)?.name}♡${u.level}`)
        .join('・');
      showToast(`もぐもぐ！なかよしUP: ${names}（お礼+${result.bonusPoints}pt）`, 2600);
    } else {
      showToast(`みんなでごはんタイム！お礼に +${result.bonusPoints}pt もらったよ`, 2000);
    }

    if (selectedBirdId) {
      updateSelectedBar(selectedBirdId);
    }
  }

  function moveBird(birdId, nextX, nextY) {
    const actor = birdActors.get(birdId);
    if (!actor) return;
    const facing = nextX >= actor.x ? -1 : 1;
    actor.x = Math.max(12, Math.min(88, nextX));
    actor.y = Math.max(46, Math.min(82, nextY));
    actor.facing = facing;
    actor.el.style.left = `${actor.x}%`;
    actor.el.style.top = `${actor.y}%`;
    actor.el.style.zIndex = String(Math.round(actor.y));
    const body = actor.el.querySelector('.garden-bird__body');
    if (body) {
      body.style.setProperty('--facing', String(facing));
    }
    actor.el.classList.remove('is-hopping');
    void actor.el.offsetWidth;
    actor.el.classList.add('is-hopping');
  }

  function startWandering() {
    wanderTimer = setInterval(() => {
      if (visitingIds.length === 0) return;
      const pick = visitingIds[Math.floor(Math.random() * visitingIds.length)];
      const actor = birdActors.get(pick);
      if (!actor) return;
      const nx = actor.x + (Math.random() * 28 - 14);
      const ny = actor.y + (Math.random() * 14 - 7);
      moveBird(pick, nx, ny);
    }, 2400);
  }

  function showRewardListModal() {
    const state = gameState.get();
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card modal-card--scroll" role="dialog" aria-modal="true">
        <h2 class="modal-card__title">🎁 ごほうびロード</h2>
        <p class="modal-card__sub">どのミニゲームを遊んでも累計ポイントが溜まります（現在 ${state.totalPoints.toLocaleString()}pt）</p>
        <div class="reward-road-list">
          ${REWARD_TRACK.map((r) => {
            const claimed = state.claimedRewards.includes(r.id);
            const reached = state.totalPoints >= r.points;
            return `
              <div class="reward-road-item${claimed ? ' is-claimed' : ''}${r.major ? ' is-major' : ''}">
                <span class="reward-road-item__icon">${r.icon}</span>
                <div class="reward-road-item__body">
                  <div class="reward-road-item__label">${r.label}</div>
                  <div class="reward-road-item__pts">${r.points.toLocaleString()}pt</div>
                </div>
                <span class="reward-road-item__status">
                  ${claimed ? '✓ 受取済' : reached ? '🎁 達成!' : '🔒'}
                </span>
              </div>
            `;
          }).join('')}
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn--secondary btn--full" id="close-road">とじる</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    backdrop.querySelector('#close-road').addEventListener('click', () => {
      sound.playTap();
      backdrop.remove();
    });
  }

  function showDecorateModal() {
    const state = gameState.get();
    const owned = FURNITURE_ITEMS.filter((f) => state.ownedFurniture.includes(f.id));

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true">
        <h2 class="modal-card__title">🪴 お庭の模様替え</h2>
        <p class="modal-card__sub">持っている家具をタップしてお庭に置いたりしまったりできます</p>
        ${
          owned.length === 0
            ? `<div class="empty-note">まだ家具を持っていません。<br/>ごほうびバーやショップで手に入れよう！</div>`
            : `<div class="decorate-list">
                ${owned
                  .map((item) => {
                    const placed = state.placedFurniture.includes(item.id);
                    return `
                      <button type="button" class="decorate-item${placed ? ' is-placed' : ''}" data-item="${item.id}">
                        <span class="decorate-item__icon">${item.icon}</span>
                        <span class="decorate-item__name">${item.name}</span>
                        <span class="pill ${placed ? 'pill--accent' : ''}">${placed ? '設置中' : 'しまっている'}</span>
                      </button>
                    `;
                  })
                  .join('')}
              </div>`
        }
        <div class="modal-actions">
          ${
            owned.length === 0
              ? `<button type="button" class="btn btn--primary btn--full" id="go-shop-from-dec">🛍️ ショップを見る</button>`
              : ''
          }
          <button type="button" class="btn btn--secondary btn--full" id="close-dec">とじる</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    backdrop.querySelectorAll('.decorate-item').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.item;
        const isNowPlaced = gameState.toggleFurniturePlaced(id);
        sound.playTap();
        btn.classList.toggle('is-placed', isNowPlaced);
        const pill = btn.querySelector('.pill');
        pill.textContent = isNowPlaced ? '設置中' : 'しまっている';
        pill.classList.toggle('pill--accent', isNowPlaced);
        renderFurniture();
      });
    });

    const shopBtn = backdrop.querySelector('#go-shop-from-dec');
    if (shopBtn) {
      shopBtn.addEventListener('click', () => {
        sound.playTap();
        backdrop.remove();
        navigate('#/shop');
      });
    }

    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    backdrop.querySelector('#close-dec').addEventListener('click', () => {
      sound.playTap();
      backdrop.remove();
    });
  }

  function showRewardClaimedModal(result) {
    const { reward, note } = result;
    const isBird = reward.type === 'bird';
    const birdDef = isBird ? getBirdById(reward.birdId) : null;

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-card__badge">${isBird ? '🐦 新しい仲間！' : '🎁 ごほうびGET！'}</div>
        <h2 class="modal-card__title">${reward.label}</h2>
        ${
          birdDef
            ? `<div class="reward-bird-showcase">${renderBirdVisual(birdDef, { size: 120 })}</div>`
            : `<div class="reward-icon-showcase">${reward.icon}</div>`
        }
        <p class="modal-card__sub">${note}</p>
        <div class="modal-actions">
          <button type="button" class="btn btn--primary btn--full" id="close-claimed">やったね！</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.querySelector('#close-claimed').addEventListener('click', () => {
      sound.playTap();
      backdrop.remove();
      renderAll();
    });
  }

  function bindEvents() {
    const claimBtn = root.querySelector('#btn-claim-reward');
    if (claimBtn) {
      claimBtn.addEventListener('click', () => {
        const res = gameState.claimNextReward();
        if (!res) return;
        sound.playReward();
        showRewardClaimedModal(res);
      });
    }

    const listBtn = root.querySelector('#btn-reward-list');
    if (listBtn) {
      listBtn.addEventListener('click', () => {
        sound.playTap();
        showRewardListModal();
      });
    }

    root.querySelector('#btn-feed').addEventListener('click', handleFeed);
    root.querySelector('#btn-decorate').addEventListener('click', () => {
      sound.playTap();
      showDecorateModal();
    });
    root.querySelector('#btn-go-games').addEventListener('click', () => {
      sound.playTap();
      navigate('#/games');
    });
  }

  renderAll();

  return () => {
    if (wanderTimer) clearInterval(wanderTimer);
    document.querySelectorAll('.modal-backdrop').forEach((m) => m.remove());
  };
}
