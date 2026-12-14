import { AREAS, BIRDS, getBirdById } from '../data/birds.js';
import { FURNITURE_ITEMS } from '../data/items.js';
import { REWARD_TRACK } from '../data/rewards.js';
import { renderBirdVisual, setBirdVisualPose } from '../bird-visual.js';
import { escapeHtml } from '../state.js';

const MAX_GARDEN_BIRDS = 7;

export function mountGardenView(container, ctx) {
  const { gameState, sound, showToast, navigate, toggleSound, openBirdDetail, openSettings } = ctx;

  let activeAreaId = AREAS[0].id;
  let behaviorTimer = null;
  let selectedBirdId = null;
  let visitingIds = [];
  let isUnmounted = false;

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

  /**
   * 2つのポーズを一定間隔で交互に切り替える（パタパタ羽ばたき・水浴び・ついばみ用）
   */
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
   * 空からパタパタ飛んできてお庭に着地する演出
   */
  function flyInBird(birdId, targetX, targetY, delayMs = 0) {
    const actor = birdActors.get(birdId);
    if (!actor) return;

    const fromLeft = targetX >= 50;
    const startX = fromLeft ? -10 : 110;
    const startY = 16 + Math.random() * 12;
    const flyFacing = fromLeft ? 1 : -1;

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
   * お散歩（パタパタ＆ぴょんぴょん移動）
   */
  function moveBird(birdId, nextX, nextY, onArrive = null) {
    const actor = birdActors.get(birdId);
    if (!actor) return;

    // 下部HUDと上部HUDを避けて芝生エリア（46%〜74%）でのびのび移動
    const clampedX = Math.max(14, Math.min(86, nextX));
    const clampedY = Math.max(46, Math.min(74, nextY));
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
   * すずめ水浴び場が設置されているときだけ、たまに発生するパタパタ水浴び → 羽繕い
   */
  function playBathForBird(birdId, targetX, targetY) {
    const actor = birdActors.get(birdId);
    if (!actor) return;

    actor.busyUntil = Date.now() + 5600;
    moveBird(birdId, targetX, targetY, () => {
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
            actor.x + (Math.random() * 14 - 7),
            actor.y - 8 - Math.random() * 6
          );
        }, s * 460);
        actor.animTimers.push(st);
      }
    });
  }

  /**
   * 9ポーズを使ったのんびり仕草
   * ※水浴びは「すずめ水浴び場」を設置しているときのみ低確率（約14%）で発生
   */
  function runIdleAction(birdId) {
    const actor = birdActors.get(birdId);
    if (!actor || Date.now() < actor.busyUntil) return;

    const hasBathFurniture = (gameState.get().placedFurniture || []).includes('birdbath');
    const roll = Math.random();

    if (hasBathFurniture && roll < 0.14) {
      // 水浴び場付近（rightスロット）へ行って水浴び！
      playBathForBird(birdId, 80, 56);
      return;
    }

    if (roll < 0.36) {
      // お散歩
      const nx = actor.x + (Math.random() * 34 - 17);
      const ny = actor.y + (Math.random() * 16 - 8);
      moveBird(birdId, nx, ny);
    } else if (roll < 0.54) {
      // 餅文鳥（正面もち）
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
    } else if (roll < 0.70) {
      // スサー！（片翼＆片足ストレッチ）
      clearActorAnims(actor);
      actor.busyUntil = Date.now() + 2600;
      actor.el.classList.remove('is-mochi');
      setActorPose(actor, 'front-stretch', Math.random() > 0.5 ? 1 : -1);
      const t = setTimeout(() => {
        setActorPose(actor, 'front-idle', 1);
      }, 2400);
      actor.animTimers.push(t);
    } else if (roll < 0.85) {
      // 片羽つつき（羽繕い）
      clearActorAnims(actor);
      actor.busyUntil = Date.now() + 2600;
      actor.el.classList.remove('is-mochi');
      setActorPose(actor, 'front-preen', Math.random() > 0.5 ? 1 : -1);
      const t = setTimeout(() => {
        setActorPose(actor, 'front-idle', 1);
      }, 2400);
      actor.animTimers.push(t);
    } else if (roll < 0.94) {
      // 後ろ姿
      clearActorAnims(actor);
      actor.busyUntil = Date.now() + 2400;
      actor.el.classList.remove('is-mochi');
      setActorPose(actor, 'back-idle', 1);
      const t = setTimeout(() => {
        setActorPose(actor, 'front-idle', 1);
      }, 2200);
      actor.animTimers.push(t);
    } else {
      // 正面でおすまし
      clearActorAnims(actor);
      actor.busyUntil = Date.now() + 1800;
      actor.el.classList.remove('is-mochi');
      setActorPose(actor, 'front-idle', 1);
    }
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
      <!-- 全画面の箱庭ステージ -->
      <section class="garden-stage garden-stage--full garden-bg--home" id="garden-stage">
        <div class="garden-sky">
          <div class="garden-sun"></div>
          <div class="garden-cloud garden-cloud--1"></div>
          <div class="garden-cloud garden-cloud--2"></div>
        </div>
        <div class="garden-hills"></div>
        <div class="garden-fence"></div>
        <div class="garden-ground"></div>

        <!-- 家具レイヤー -->
        <div class="garden-furniture-layer" id="garden-furniture-layer"></div>

        <!-- ごはんボウル -->
        <div class="garden-food-bowl" id="garden-food-bowl" hidden>🌾</div>

        <!-- 鳥レイヤー -->
        <div class="garden-birds-layer" id="garden-birds-layer"></div>

        <!-- エフェクト層 -->
        <div class="garden-fx-layer" id="garden-fx-layer"></div>

        <!-- 上部オーバーレイHUD（ソシャゲ風） -->
        <div class="garden-hud-top">
          <div class="garden-top-row">
            <div class="garden-top-pills">
              <button type="button" class="hud-pill hud-pill--area" id="btn-area-info">
                🌿 ${AREAS.find((a) => a.id === activeAreaId)?.name || 'お庭'}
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

          <!-- コンパクトな共通ごほうびバー -->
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

        <!-- 下部オーバーレイHUD（ソシャゲ風フローティングボタン） -->
        <div class="garden-hud-bottom">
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
      </section>
    `;

    renderFurniture();
    renderBirds(withFlyIn);
    bindEvents();
    startBehaviors();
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

  function renderBirds(withFlyIn = true) {
    const layer = root.querySelector('#garden-birds-layer');
    layer.innerHTML = '';

    const count = visitingIds.length;
    visitingIds.forEach((birdId, idx) => {
      const def = getBirdById(birdId);
      const bState = gameState.getBirdState(birdId);
      if (!def || !bState) return;

      const spreadX = count === 1 ? 50 : 20 + (60 / (count - 1)) * idx;
      const x = Math.max(16, Math.min(84, spreadX + (Math.random() * 8 - 4)));
      const y = 52 + (idx % 2) * 14 + (Math.random() * 6 - 3);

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
        <div class="garden-bird__body" style="--facing:1; --delay:${(idx * 0.35).toFixed(2)}s;">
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
        flyInBird(birdId, x, y, idx * 240);
      }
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

    // 1日3回まで好感度アップ。4回目以降も可愛く反応は続ける！
    const res = gameState.petBird(birdId);
    if (res.gained) {
      spawnGardenFx(
        res.leveledUp ? `♡${res.level} UP!` : `💛 +♡`,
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

    const bowl = root.querySelector('#garden-food-bowl');
    if (bowl) {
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
      const tx = total === 1 ? 38 : 50 + (i % 2 === 0 ? -15 : 15) + (i * 3 - 4);
      const ty = 60 + ((i % 3) - 1) * 5;
      const eatFacing = tx <= 50 ? 1 : -1;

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

  function showAreaModal() {
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true">
        <h2 class="modal-card__title">🗺️ エリアせんたく</h2>
        <p class="modal-card__sub">ゆくゆくは世界中の鳥がいるいろんなエリアへ出かけられます</p>
        <div class="decorate-list">
          ${AREAS.map(
            (a) => `
            <div class="decorate-item${a.id === activeAreaId ? ' is-placed' : ''}">
              <span class="decorate-item__icon">${a.unlocked ? '🌿' : '🔒'}</span>
              <div style="flex:1;text-align:left;">
                <div class="decorate-item__name">${a.name}</div>
                <div style="font-size:0.72rem;color:var(--text-muted);">${a.subtitle}</div>
              </div>
              <span class="pill ${a.id === activeAreaId ? 'pill--accent' : ''}">${a.unlocked ? 'いまここ' : '準備中'}</span>
            </div>
          `
          ).join('')}
        </div>
        <div class="modal-actions">
          <button type="button" class="btn btn--secondary btn--full" id="close-area">とじる</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    backdrop.querySelector('#close-area').addEventListener('click', () => {
      sound.playTap();
      backdrop.remove();
    });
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
      renderAll(isBird);
    });
  }

  function bindEvents() {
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

    const areaBtn = root.querySelector('#btn-area-info');
    if (areaBtn) {
      areaBtn.addEventListener('click', () => {
        sound.playTap();
        showAreaModal();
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
      showDecorateModal();
    });
    root.querySelector('#btn-go-games').addEventListener('click', () => {
      sound.playTap();
      navigate('#/games');
    });

    // 背景の何もない場所をタップしたら鳥選択バーを閉じる
    root.querySelector('#garden-stage').addEventListener('click', (e) => {
      if (e.target.closest('.garden-hud-top, .garden-hud-bottom, .garden-bird')) return;
      if (selectedBirdId) {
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
