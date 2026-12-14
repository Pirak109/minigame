import {
  GARDEN_ZONES,
  BIRDS,
  getBirdById,
  getZoneById,
} from '../data/birds.js';
import { FURNITURE_ITEMS } from '../data/items.js';
import { REWARD_TRACK } from '../data/rewards.js';
import { renderBirdVisual, setBirdVisualPose } from '../bird-visual.js';
import { escapeHtml } from '../state.js';

const MAX_GARDEN_BIRDS = 9;

export function mountGardenView(container, ctx) {
  const {
    gameState,
    sound,
    showToast,
    navigate,
    toggleSound,
    openBirdDetail,
    openSettings,
  } = ctx;

  let behaviorTimer = null;
  let selectedBirdId = null;
  let visitingIds = [];
  let isUnmounted = false;

  // 模様替えモード状態
  let isDecorating = false;
  let selectedFurnitureId = null;
  let currentZoneIdx = 0;

  // 各鳥のアクター状態: id -> { el, x, y, facing, busyUntil, animTimers: [] }
  const birdActors = new Map();
  const globalTimers = new Set();

  function addTimeout(fn, ms) {
    const t = setTimeout(() => {
      globalTimers.delete(t);
      if (!isUnmounted) fn();
    }, ms);
    globalTimers.add(t);
    return t;
  }

  function clearActorAnims(actor) {
    if (!actor) return;
    actor.animTimers.forEach((id) => {
      clearTimeout(id);
      clearInterval(id);
    });
    actor.animTimers = [];
  }

  function clearAllTimers() {
    if (behaviorTimer) {
      clearInterval(behaviorTimer);
      behaviorTimer = null;
    }
    globalTimers.forEach((t) => clearTimeout(t));
    globalTimers.clear();
    birdActors.forEach((actor) => clearActorAnims(actor));
  }

  const root = document.createElement('div');
  root.className = 'garden-fullscreen';
  container.appendChild(root);

  function pickVisitingBirds() {
    const unlocked = gameState.getUnlockedBirdIds();
    const pinned = unlocked.filter((id) => gameState.getBirdState(id)?.pinned);
    const others = unlocked.filter((id) => !gameState.getBirdState(id)?.pinned);

    for (let i = others.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [others[i], others[j]] = [others[j], others[i]];
    }

    return [...pinned, ...others].slice(0, MAX_GARDEN_BIRDS);
  }

  function setActorPose(actor, poseKey, facing = null) {
    if (!actor || !actor.el) return;
    setBirdVisualPose(actor.el, poseKey);
    if (facing !== null) {
      actor.facing = facing;
      const body = actor.el.querySelector('.garden-bird__body');
      if (body) body.style.setProperty('--facing', String(facing));
    }
  }

  function playAlternatingPose(actor, poseA, poseB, intervalMs, durationMs, onEnd) {
    clearActorAnims(actor);
    let toggle = false;
    setActorPose(actor, poseB);
    const iv = setInterval(() => {
      if (isUnmounted) {
        clearInterval(iv);
        return;
      }
      toggle = !toggle;
      setActorPose(actor, toggle ? poseA : poseB);
    }, intervalMs);
    actor.animTimers.push(iv);

    const endT = setTimeout(() => {
      clearInterval(iv);
      if (!isUnmounted && onEnd) onEnd();
    }, durationMs);
    actor.animTimers.push(endT);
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
    addTimeout(() => el.remove(), 950);
  }

  /**
   * 鳥のお気に入りエリア周辺へ空から飛んでくる演出
   */
  function flyInBird(birdId, targetX, targetY, delayMs = 0) {
    const actor = birdActors.get(birdId);
    if (!actor) return;

    const fromLeft = Math.random() > 0.5;
    const startX = fromLeft ? Math.max(-4, targetX - 18) : Math.min(104, targetX + 18);
    const startY = 16 + Math.random() * 12;
    const flyFacing = targetX >= startX ? 1 : -1;

    clearActorAnims(actor);
    actor.busyUntil = Date.now() + delayMs + 1400;

    actor.el.classList.add('is-instant', 'is-flying');
    actor.el.style.left = `${startX}%`;
    actor.el.style.top = `${startY}%`;
    actor.el.style.zIndex = '75';
    setActorPose(actor, 'side-flap', flyFacing);

    const startT = setTimeout(() => {
      if (isUnmounted) return;
      actor.el.classList.remove('is-instant');
      void actor.el.offsetWidth;

      actor.x = targetX;
      actor.y = targetY;
      actor.el.style.left = `${targetX}%`;
      actor.el.style.top = `${targetY}%`;
      actor.el.style.zIndex = String(Math.round(targetY));

      playAlternatingPose(actor, 'side-idle', 'side-flap', 110, 1120, () => {
        actor.el.classList.remove('is-flying');
        setActorPose(actor, 'front-idle', 1);
      });
    }, 60 + delayMs);
    actor.animTimers.push(startT);
  }

  /**
   * お散歩（パタパタ＆ぴょんぴょん移動：ワールド全体 4%〜96% に対応）
   */
  function moveBird(birdId, nextX, nextY, onArrive = null) {
    const actor = birdActors.get(birdId);
    if (!actor) return;

    const clampedX = Math.max(4, Math.min(96, nextX));
    const clampedY = Math.max(46, Math.min(73, nextY));
    const moveFacing = clampedX >= actor.x ? 1 : -1;

    actor.x = clampedX;
    actor.y = clampedY;
    actor.busyUntil = Date.now() + 1250;

    actor.el.classList.remove('is-instant', 'is-flying', 'is-mochi');
    actor.el.style.left = `${clampedX}%`;
    actor.el.style.top = `${clampedY}%`;
    actor.el.style.zIndex = String(Math.round(clampedY));

    setActorPose(actor, 'side-flap', moveFacing);
    actor.el.classList.remove('is-hopping');
    void actor.el.offsetWidth;
    actor.el.classList.add('is-hopping');

    playAlternatingPose(actor, 'side-idle', 'side-flap', 155, 1120, () => {
      actor.el.classList.remove('is-hopping');
      if (onArrive) {
        onArrive();
      } else {
        setActorPose(actor, 'side-idle', moveFacing);
      }
    });
  }

  /**
   * すずめ水浴び場が設置されているときだけ、設置座標へ行って水浴び → 羽繕い！
   */
  function playBathForBird(birdId, bathPos) {
    const actor = birdActors.get(birdId);
    if (!actor || !bathPos) return;

    actor.busyUntil = Date.now() + 5600;
    const tx = Math.max(5, Math.min(95, bathPos.x + (Math.random() * 2 - 1)));
    const ty = Math.max(47, Math.min(73, bathPos.y + 3));

    moveBird(birdId, tx, ty, () => {
      setActorPose(actor, 'front-flap', 1);
      playAlternatingPose(actor, 'front-idle', 'front-flap', 115, 2200, () => {
        setActorPose(actor, 'front-preen', 1);
        spawnGardenFx('✨', actor.x, actor.y - 10);
        const t = setTimeout(() => {
          setActorPose(actor, 'front-idle', 1);
        }, 1800);
        actor.animTimers.push(t);
      });

      for (let s = 0; s < 4; s++) {
        const st = setTimeout(() => {
          spawnGardenFx(
            s % 2 === 0 ? '💦' : '💧',
            actor.x + (Math.random() * 4 - 2),
            actor.y - 8 - Math.random() * 6
          );
        }, s * 460);
        actor.animTimers.push(st);
      }
    });
  }

  /**
   * お気に入りエリア中心ののんびり仕草（たまに隣エリアへ遠征・水浴び場があれば確率で水浴び）
   */
  function runIdleAction(birdId) {
    const actor = birdActors.get(birdId);
    const def = getBirdById(birdId);
    if (!actor || !def || Date.now() < actor.busyUntil) return;

    const bathPos = gameState.getFurniturePlacement('birdbath');
    const roll = Math.random();

    if (bathPos && roll < 0.14) {
      playBathForBird(birdId, bathPos);
      return;
    }

    if (roll < 0.38) {
      const zone = getZoneById(def.preferredZone);
      // 80%はお気に入りエリア内でお散歩、20%は少し遠くまで遠征
      let nx;
      if (Math.random() < 0.8) {
        nx = actor.x + (Math.random() * 14 - 7);
        nx = Math.max(zone.minX, Math.min(zone.maxX, nx));
      } else {
        nx = actor.x + (Math.random() * 24 - 12);
      }
      const ny = actor.y + (Math.random() * 14 - 7);
      moveBird(birdId, nx, ny);
    } else if (roll < 0.55) {
      clearActorAnims(actor);
      actor.busyUntil = Date.now() + 3400;
      actor.el.classList.add('is-mochi');
      setActorPose(actor, 'front-mochi', 1);
      spawnGardenFx('♪', actor.x, actor.y - 10);
      const t = setTimeout(() => {
        actor.el.classList.remove('is-mochi');
        setActorPose(actor, 'front-idle', 1);
      }, 3200);
      actor.animTimers.push(t);
    } else if (roll < 0.71) {
      clearActorAnims(actor);
      actor.busyUntil = Date.now() + 2600;
      actor.el.classList.remove('is-mochi');
      setActorPose(actor, 'front-stretch', Math.random() > 0.5 ? 1 : -1);
      const t = setTimeout(() => {
        setActorPose(actor, 'front-idle', 1);
      }, 2400);
      actor.animTimers.push(t);
    } else if (roll < 0.86) {
      clearActorAnims(actor);
      actor.busyUntil = Date.now() + 2600;
      actor.el.classList.remove('is-mochi');
      setActorPose(actor, 'front-preen', Math.random() > 0.5 ? 1 : -1);
      const t = setTimeout(() => {
        setActorPose(actor, 'front-idle', 1);
      }, 2400);
      actor.animTimers.push(t);
    } else if (roll < 0.94) {
      clearActorAnims(actor);
      actor.busyUntil = Date.now() + 2400;
      actor.el.classList.remove('is-mochi');
      setActorPose(actor, 'back-idle', 1);
      const t = setTimeout(() => {
        setActorPose(actor, 'front-idle', 1);
      }, 2200);
      actor.animTimers.push(t);
    } else {
      clearActorAnims(actor);
      actor.busyUntil = Date.now() + 1800;
      actor.el.classList.remove('is-mochi');
      setActorPose(actor, 'front-idle', 1);
    }
  }

  function getCurrentViewCenterXPercent() {
    const vp = root.querySelector('#garden-viewport');
    const world = root.querySelector('#garden-world');
    if (!vp || !world || world.clientWidth === 0) return 16.5;
    const centerPx = vp.scrollLeft + vp.clientWidth / 2;
    return Math.max(8, Math.min(92, (centerPx / world.clientWidth) * 100));
  }

  function updateZoneChipFromScroll() {
    const vp = root.querySelector('#garden-viewport');
    const world = root.querySelector('#garden-world');
    const chip = root.querySelector('#btn-zone-jump');
    if (!vp || !world || !chip) return;

    const pct = getCurrentViewCenterXPercent();
    let idx = 0;
    if (pct >= 66.6) idx = 2;
    else if (pct >= 33.3) idx = 1;

    currentZoneIdx = idx;
    const z = GARDEN_ZONES[idx];
    chip.textContent = `${z.icon} ${z.name}`;

    // スクロールしたら初回スワイプヒントを消す
    const swipeHint = root.querySelector('#garden-swipe-hint');
    if (swipeHint && vp.scrollLeft > 24) {
      swipeHint.classList.add('is-hidden');
    }
  }

  function scrollToZone(zoneIdx) {
    const vp = root.querySelector('#garden-viewport');
    const world = root.querySelector('#garden-world');
    if (!vp || !world) return;
    const targetLeft = (world.clientWidth / 3) * zoneIdx;
    vp.scrollTo({ left: targetLeft, behavior: 'smooth' });
  }

  function renderAll(withFlyIn = true) {
    clearAllTimers();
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

    const nextBirdText =
      nextBirdMs && nextBirdMs.id !== nextMs.reward.id
        ? `次の鳥まであと ${Math.max(0, nextBirdMs.points - state.totalPoints).toLocaleString()}pt`
        : '';

    root.innerHTML = `
      <!-- 横スクロール可能なパノラマ箱庭ビューポート -->
      <div class="garden-viewport" id="garden-viewport">
        <div class="garden-world" id="garden-world">
          <!-- 3エリア連続背景（左：おうちの芝生 / 中央：緑の森 / 右：水辺） -->
          <div class="garden-panorama-sky">
            <div class="garden-sun"></div>
            <div class="garden-cloud garden-cloud--1"></div>
            <div class="garden-cloud garden-cloud--2"></div>
            <div class="garden-cloud garden-cloud--3"></div>
            <div class="garden-cloud garden-cloud--4"></div>
          </div>

          <!-- 左：おうちの芝生 景観 -->
          <div class="zone-decor zone-decor--garden">
            <div class="garden-hills"></div>
            <div class="garden-fence"></div>
            <div class="zone-tuft zone-tuft--1">🌼</div>
            <div class="zone-tuft zone-tuft--2">🍀</div>
          </div>

          <!-- 中央：緑の森 景観 -->
          <div class="zone-decor zone-decor--forest">
            <div class="forest-canopy forest-canopy--1"></div>
            <div class="forest-canopy forest-canopy--2"></div>
            <div class="forest-tree forest-tree--1">🌲</div>
            <div class="forest-tree forest-tree--2">🌳</div>
            <div class="forest-tree forest-tree--3">🌲</div>
            <div class="forest-stump">🪵</div>
            <div class="forest-mushroom">🍄</div>
          </div>

          <!-- 右：水辺 景観 -->
          <div class="zone-decor zone-decor--waterside">
            <div class="water-hills"></div>
            <div class="water-pond">
              <div class="water-shimmer water-shimmer--1"></div>
              <div class="water-shimmer water-shimmer--2"></div>
            </div>
            <div class="water-reed water-reed--1">🌾</div>
            <div class="water-reed water-reed--2">🪷</div>
            <div class="water-stone water-stone--1"></div>
            <div class="water-stone water-stone--2"></div>
          </div>

          <div class="garden-panorama-ground"></div>

          <!-- 模様替えモード時の配置ガイド領域 -->
          <div class="garden-place-zone" id="garden-place-zone" hidden>
            <span class="garden-place-zone__label">ここをタップして配置 👆</span>
          </div>

          <!-- 家具レイヤー（自由座標配置） -->
          <div class="garden-furniture-layer" id="garden-furniture-layer"></div>

          <!-- ごはんボウル -->
          <div class="garden-food-bowl" id="garden-food-bowl" hidden>🌾</div>

          <!-- 鳥レイヤー -->
          <div class="garden-birds-layer" id="garden-birds-layer"></div>

          <!-- エフェクト層 -->
          <div class="garden-fx-layer" id="garden-fx-layer"></div>
        </div>
      </div>

      <!-- 初回スワイプ案内 -->
      <div class="garden-swipe-hint" id="garden-swipe-hint">← 横スクロールで森・水辺も見えるよ →</div>

      <!-- 上部オーバーレイHUD（通常モード） -->
      <div class="garden-hud-top" id="garden-hud-top">
        <div class="garden-top-row">
          <div class="garden-top-pills">
            <button type="button" class="hud-pill hud-pill--area" id="btn-zone-jump" title="タップでエリア移動">
              🏡 おうちの芝生
            </button>
            <div class="hud-pill">
              <span>✨</span><strong id="g-points">${state.points.toLocaleString()}</strong>
            </div>
            <div class="hud-pill">
              <span>🐦</span><strong>${unlockedCount}/${BIRDS.length}</strong>
            </div>
          </div>
          <div class="garden-top-btns">
            <button type="button" class="hud-circle-btn" id="g-btn-sound" aria-label="効果音切替">
              ${sound.enabled ? '🔊' : '🔇'}
            </button>
            <button type="button" class="hud-circle-btn" id="g-btn-settings" aria-label="設定・機種変更">
              ⚙️
            </button>
          </div>
        </div>

        <div class="hud-milestone${claimable.length > 0 ? ' is-ready' : ''}">
          <div class="hud-milestone__main">
            <div class="hud-milestone__top">
              <span class="hud-milestone__label">
                ${claimable.length > 0 ? `🎁 ごほうび ${claimable.length}件 到着！` : `${nextMs.reward.icon} ${nextMs.reward.label}`}
              </span>
              <span class="hud-milestone__remain">
                ${nextMs.ready ? '受取OK' : `あと ${nextMs.remaining.toLocaleString()}pt`}
              </span>
            </div>
            <div class="progress-bar progress-bar--sm">
              <div class="progress-bar__fill" style="width:${nextMs.percent}%"></div>
            </div>
            ${
              nextBirdText
                ? `<div class="hud-milestone__sub">累計 ${state.totalPoints.toLocaleString()}pt ・ ${nextBirdText}</div>`
                : `<div class="hud-milestone__sub">累計 ${state.totalPoints.toLocaleString()}pt</div>`
            }
          </div>
          ${
            claimable.length > 0
              ? `<button type="button" class="btn btn--primary hud-milestone__claim" id="btn-claim-reward">受け取る</button>`
              : `<button type="button" class="hud-milestone__list" id="btn-reward-list">一覧</button>`
          }
        </div>
      </div>

      <!-- 模様替えモード専用 上部バー -->
      <div class="decorate-hud-top" id="decorate-hud-top" hidden>
        <div class="decorate-banner">
          <div class="decorate-banner__text">
            <strong>🪴 模様替えモード</strong>
            <span>家具を選んで好きな地面をタップ（横スクロールOK）</span>
          </div>
          <button type="button" class="btn btn--primary decorate-done-btn" id="btn-decorate-done">✓ 完了</button>
        </div>
      </div>

      <!-- 下部オーバーレイHUD（通常モード） -->
      <div class="garden-hud-bottom" id="garden-hud-bottom">
        <div class="garden-selected-bar" id="garden-selected-bar" hidden></div>

        <div class="hud-dock">
          <div class="hud-dock__left">
            <button type="button" class="hud-fab" id="btn-feed">
              <span class="hud-fab__badge" id="g-food">${state.food}</span>
              <span class="hud-fab__icon">🌾</span>
              <span class="hud-fab__label">ごはん</span>
            </button>
            <button type="button" class="hud-fab" id="btn-decorate">
              <span class="hud-fab__icon">🪴</span>
              <span class="hud-fab__label">模様替え</span>
            </button>
          </div>

          <button type="button" class="hud-play-btn" id="btn-go-games">
            <span class="hud-play-btn__icon">🎮</span>
            <span class="hud-play-btn__text">
              <strong>あそぶ</strong>
              <small>ミニゲーム</small>
            </span>
          </button>
        </div>
      </div>

      <!-- 模様替えモード専用 下部家具トレイ -->
      <div class="decorate-hud-bottom" id="decorate-hud-bottom" hidden>
        <div class="decorate-tray-card" id="decorate-tray-card"></div>
      </div>
    `;

    renderFurniture();
    renderBirds(withFlyIn);
    bindEvents();
    startBehaviors();

    // 4秒後に初回スワイプ案内をフェードアウト
    addTimeout(() => {
      const hint = root.querySelector('#garden-swipe-hint');
      if (hint) hint.classList.add('is-hidden');
    }, 4500);
  }

  function renderFurniture() {
    const layer = root.querySelector('#garden-furniture-layer');
    if (!layer) return;
    const state = gameState.get();
    const placements = state.furniturePlacements || {};
    layer.innerHTML = '';

    Object.entries(placements).forEach(([id, pos]) => {
      const item = FURNITURE_ITEMS.find((f) => f.id === id);
      if (!item || !pos) return;
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `garden-prop${isDecorating && selectedFurnitureId === id ? ' is-selected-prop' : ''}`;
      el.dataset.furnitureId = id;
      el.style.left = `${pos.x}%`;
      el.style.top = `${pos.y}%`;
      el.style.zIndex = String(Math.round(pos.y) - 1);
      el.title = item.name;
      el.innerHTML = `<span class="garden-prop__icon">${item.icon}</span>`;

      el.addEventListener('click', (e) => {
        if (!isDecorating) return;
        e.stopPropagation();
        sound.playTap();
        selectedFurnitureId = id;
        renderFurniture();
        renderDecorateTray();
      });

      layer.appendChild(el);
    });
  }

  function renderDecorateTray() {
    const tray = root.querySelector('#decorate-tray-card');
    if (!tray) return;
    const state = gameState.get();
    const owned = FURNITURE_ITEMS.filter((f) => state.ownedFurniture.includes(f.id));

    if (owned.length === 0) {
      tray.innerHTML = `
        <div class="decorate-empty-row">
          <span>まだ家具を持っていません。ショップやごほうびで手に入れよう！</span>
          <button type="button" class="btn btn--primary decorate-shop-btn" id="btn-dec-shop">🛍️ ショップ</button>
        </div>
      `;
      tray.querySelector('#btn-dec-shop').addEventListener('click', () => {
        sound.playTap();
        setDecorateMode(false);
        navigate('#/shop');
      });
      return;
    }

    if (!selectedFurnitureId || !state.ownedFurniture.includes(selectedFurnitureId)) {
      selectedFurnitureId = owned[0].id;
    }

    const isSelectedPlaced = Boolean(state.furniturePlacements?.[selectedFurnitureId]);
    const selectedItem = owned.find((f) => f.id === selectedFurnitureId);

    tray.innerHTML = `
      <div class="decorate-tray-head">
        <span class="decorate-tray-status">
          選択中：<strong>${selectedItem.icon} ${selectedItem.name}</strong>
          <small>${isSelectedPlaced ? '（地面タップで移動）' : '（地面タップで配置）'}</small>
        </span>
        ${
          isSelectedPlaced
            ? `<button type="button" class="decorate-remove-btn" id="btn-remove-prop">📦 しまう</button>`
            : ''
        }
      </div>
      <div class="decorate-tray-scroll">
        ${owned
          .map((item) => {
            const placed = Boolean(state.furniturePlacements?.[item.id]);
            const active = item.id === selectedFurnitureId;
            return `
              <button type="button" class="decorate-chip${active ? ' is-active' : ''}" data-item-id="${item.id}">
                <span class="decorate-chip__icon">${item.icon}</span>
                <span class="decorate-chip__name">${item.name}</span>
                <span class="decorate-chip__badge">${placed ? '設置中' : '未設置'}</span>
              </button>
            `;
          })
          .join('')}
      </div>
    `;

    tray.querySelectorAll('.decorate-chip').forEach((btn) => {
      btn.addEventListener('click', () => {
        sound.playTap();
        selectedFurnitureId = btn.dataset.itemId;
        renderFurniture();
        renderDecorateTray();
      });
    });

    const removeBtn = tray.querySelector('#btn-remove-prop');
    if (removeBtn) {
      removeBtn.addEventListener('click', () => {
        sound.playTap();
        gameState.removeFurniturePlacement(selectedFurnitureId);
        renderFurniture();
        renderDecorateTray();
        showToast(`${selectedItem.name}をしまいました`, 1300);
      });
    }
  }

  function setDecorateMode(active) {
    isDecorating = active;
    root.classList.toggle('is-decorating', active);

    const hudTop = root.querySelector('#garden-hud-top');
    const hudBottom = root.querySelector('#garden-hud-bottom');
    const decTop = root.querySelector('#decorate-hud-top');
    const decBottom = root.querySelector('#decorate-hud-bottom');
    const placeZone = root.querySelector('#garden-place-zone');

    if (hudTop) hudTop.hidden = active;
    if (hudBottom) hudBottom.hidden = active;
    if (decTop) decTop.hidden = !active;
    if (decBottom) decBottom.hidden = !active;
    if (placeZone) placeZone.hidden = !active;

    if (active) {
      selectedBirdId = null;
      const bar = root.querySelector('#garden-selected-bar');
      if (bar) bar.hidden = true;
      renderDecorateTray();
    }
    renderFurniture();
  }

  function renderBirds(withFlyIn = true) {
    const layer = root.querySelector('#garden-birds-layer');
    layer.innerHTML = '';

    // 鳥をお気に入りエリアごとに均等分散させる
    const zoneBuckets = new Map();
    visitingIds.forEach((id) => {
      const def = getBirdById(id);
      const zId = def?.preferredZone || 'garden';
      if (!zoneBuckets.has(zId)) zoneBuckets.set(zId, []);
      zoneBuckets.get(zId).push(id);
    });

    let globalIdx = 0;
    visitingIds.forEach((birdId) => {
      const def = getBirdById(birdId);
      const bState = gameState.getBirdState(birdId);
      if (!def || !bState) return;

      const zone = getZoneById(def.preferredZone);
      const bucket = zoneBuckets.get(zone.id) || [birdId];
      const localIdx = bucket.indexOf(birdId);
      const count = bucket.length;

      const spreadX =
        count === 1
          ? zone.centerX
          : zone.minX + 3 + ((zone.maxX - zone.minX - 6) / (count - 1)) * localIdx;
      const x = Math.max(zone.minX, Math.min(zone.maxX, spreadX + (Math.random() * 3 - 1.5)));
      const y = 52 + (localIdx % 2) * 13 + (Math.random() * 5 - 2.5);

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
        <div class="garden-bird__body" style="--facing:1; --delay:${(globalIdx * 0.35).toFixed(2)}s;">
          ${renderBirdVisual(def, {
            variantId: bState.activeVariant,
            accessoryId: bState.accessoryId,
            size: 84,
            pose: 'front-idle',
          })}
          ${level >= 5 ? '<span class="garden-bird__sparkle" aria-hidden="true">✨</span>' : ''}
        </div>
        <span class="garden-bird__shadow"></span>
      `;

      actorEl.addEventListener('click', (e) => {
        if (isDecorating) return;
        e.stopPropagation();
        handleBirdTap(birdId);
      });

      layer.appendChild(actorEl);
      const actor = {
        el: actorEl,
        x,
        y,
        facing: 1,
        busyUntil: 0,
        animTimers: [],
      };
      birdActors.set(birdId, actor);

      if (withFlyIn) {
        flyInBird(birdId, x, y, globalIdx * 240);
      }
      globalIdx++;
    });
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
    const petInfo = gameState.getDailyPetInfo(birdId);
    const displayName = bState.nickname
      ? `${escapeHtml(bState.nickname)}（${def.name}）`
      : def.name;

    bar.hidden = false;
    bar.innerHTML = `
      <div class="garden-selected-bar__info">
        <div>
          <div class="garden-selected-bar__name">
            <strong>${displayName}</strong>
            <span class="hearts">${'♥'.repeat(level)}${'♡'.repeat(5 - level)}</span>
          </div>
          <div class="garden-selected-bar__sub">
            今日のなでなで好感度：${petInfo.count}/${petInfo.limit}回${petInfo.remaining === 0 ? '（また明日♪）' : ''}
          </div>
        </div>
      </div>
      <div class="garden-selected-bar__actions">
        <button type="button" class="pill pill--accent garden-selected-bar__btn" id="btn-open-bird-detail">
          詳細 ›
        </button>
        <button type="button" class="garden-selected-bar__close" id="btn-close-selected" aria-label="閉じる">✕</button>
      </div>
    `;
    bar.querySelector('#btn-open-bird-detail').addEventListener('click', () => {
      sound.playTap();
      openBirdDetail(birdId, () => renderAll(false));
    });
    bar.querySelector('#btn-close-selected').addEventListener('click', () => {
      selectedBirdId = null;
      bar.hidden = true;
    });
  }

  function handleBirdTap(birdId) {
    const actor = birdActors.get(birdId);
    const def = getBirdById(birdId);
    if (!actor || !def) return;

    sound.playChirp(def.chirpFreq);

    actor.el.classList.remove('is-happy', 'is-mochi');
    void actor.el.offsetWidth;
    actor.el.classList.add('is-happy');

    actor.busyUntil = Date.now() + 950;
    playAlternatingPose(actor, 'front-idle', 'front-flap', 120, 720, () => {
      setActorPose(actor, 'front-idle', 1);
    });

    const res = gameState.petBird(birdId);
    if (res.gained) {
      spawnGardenFx(
        res.leveledUp ? `♡${res.level} UP!` : '💛 +♡',
        actor.x,
        actor.y - 10
      );
      if (res.leveledUp) {
        sound.playReward();
        showToast(`${def.name}のなかよし度が ♡${res.level} になりました！`);
      }
    } else {
      spawnGardenFx('♪', actor.x, actor.y - 10);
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

    // いま見ているエリアの中央にごはんボウルを置く！
    const bowlX = getCurrentViewCenterXPercent();
    const bowlY = 61;
    const bowl = root.querySelector('#garden-food-bowl');
    if (bowl) {
      bowl.style.left = `${bowlX}%`;
      bowl.style.top = `${bowlY}%`;
      bowl.hidden = false;
      bowl.classList.remove('is-active');
      void bowl.offsetWidth;
      bowl.classList.add('is-active');
      addTimeout(() => {
        if (bowl) bowl.hidden = true;
      }, 3600);
    }

    let i = 0;
    const total = Math.max(1, birdActors.size);
    birdActors.forEach((actor, birdId) => {
      const offset = total === 1 ? -4.5 : (i % 2 === 0 ? -5.5 : 5.5) + ((i - 1) * 1.2);
      const tx = Math.max(5, Math.min(95, bowlX + offset));
      const ty = bowlY + ((i % 3) - 1) * 4.5;
      const eatFacing = tx <= bowlX ? 1 : -1;

      actor.busyUntil = Date.now() + 3800;
      moveBird(birdId, tx, ty, () => {
        setActorPose(actor, 'side-eat', eatFacing);
        spawnGardenFx('😋', actor.x, actor.y - 10);
        playAlternatingPose(actor, 'side-idle', 'side-eat', 260, 2100, () => {
          setActorPose(actor, 'front-idle', 1);
        });
      });
      i++;
    });

    const foodEl = root.querySelector('#g-food');
    const pointsEl = root.querySelector('#g-points');
    const updated = gameState.get();
    if (foodEl) foodEl.textContent = String(updated.food);
    if (pointsEl) pointsEl.textContent = updated.points.toLocaleString();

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

  function startBehaviors() {
    behaviorTimer = setInterval(() => {
      if (visitingIds.length === 0) return;
      const pick = visitingIds[Math.floor(Math.random() * visitingIds.length)];
      runIdleAction(pick);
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
      renderAll(isBird);
    });
  }

  function bindEvents() {
    const vp = root.querySelector('#garden-viewport');
    const world = root.querySelector('#garden-world');

    // 横スクロールに連動して現在エリア名を更新
    vp.addEventListener('scroll', updateZoneChipFromScroll, { passive: true });

    // エリアチップをタップすると次のエリアへスムーズにジャンプ
    root.querySelector('#btn-zone-jump').addEventListener('click', () => {
      sound.playTap();
      const nextIdx = (currentZoneIdx + 1) % GARDEN_ZONES.length;
      scrollToZone(nextIdx);
    });

    const soundBtn = root.querySelector('#g-btn-sound');
    if (soundBtn) {
      soundBtn.addEventListener('click', () => {
        const enabled = toggleSound();
        soundBtn.textContent = enabled ? '🔊' : '🔇';
      });
    }

    const settingsBtn = root.querySelector('#g-btn-settings');
    if (settingsBtn) {
      settingsBtn.addEventListener('click', () => {
        sound.playTap();
        openSettings();
      });
    }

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
      setDecorateMode(true);
    });
    root.querySelector('#btn-decorate-done').addEventListener('click', () => {
      sound.playTap();
      setDecorateMode(false);
    });
    root.querySelector('#btn-go-games').addEventListener('click', () => {
      sound.playTap();
      navigate('#/games');
    });

    // 横スクロールと区別しつつ、地面タップで家具を自由配置！
    let tapStart = null;
    world.addEventListener('pointerdown', (e) => {
      tapStart = { x: e.clientX, y: e.clientY };
    });

    world.addEventListener('pointerup', (e) => {
      if (!tapStart) return;
      const dist = Math.hypot(e.clientX - tapStart.x, e.clientY - tapStart.y);
      tapStart = null;
      if (dist > 12) return; // 横スクロールのドラッグは無視

      if (isDecorating) {
        if (e.target.closest('.garden-prop')) return;
        if (!selectedFurnitureId) return;

        const rect = world.getBoundingClientRect();
        const xPct = ((e.clientX - rect.left) / rect.width) * 100;
        const yPct = ((e.clientY - rect.top) / rect.height) * 100;

        // 空や下部UIの上をタップしても地面エリア(44〜74%)にやさしく収める
        const clampedY = Math.max(44, Math.min(74, yPct));
        const clampedX = Math.max(3, Math.min(97, xPct));

        if (gameState.placeFurnitureAt(selectedFurnitureId, clampedX, clampedY)) {
          sound.playTap();
          renderFurniture();
          renderDecorateTray();
          spawnGardenFx('✨', clampedX, clampedY - 6);
        }
        return;
      }

      // 通常モードで背景タップ → 選択中の鳥バーを閉じる
      if (!e.target.closest('.garden-bird') && selectedBirdId) {
        selectedBirdId = null;
        const bar = root.querySelector('#garden-selected-bar');
        if (bar) bar.hidden = true;
      }
    });
  }

  renderAll(true);

  return () => {
    isUnmounted = true;
    clearAllTimers();
    document.querySelectorAll('.modal-backdrop').forEach((m) => m.remove());
  };
}
