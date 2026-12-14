import { getBirdById, getVariant } from '../data/birds.js';
import { ACCESSORY_ITEMS } from '../data/items.js';
import {
  renderBirdVisual,
  BIRD_POSES,
  BIRD_POSE_KEYS,
  setBirdVisualPose,
} from '../bird-visual.js';
import { escapeHtml } from '../state.js';

/**
 * お庭・図鑑のどちらからも開ける鳥の詳細モーダル
 * - なかよし度♡1〜♡5 と共通ごほうび（豆知識・名前付け・なかよしリボン）
 * - ⭐ お庭に固定（ピン留め）
 * - 🎨 羽色バリエーション（鳥種ごとに0〜何種でも対応）
 * - 🎀 おしゃれアイテム着せ替え
 */
export function openBirdDetailModal(birdId, { gameState, sound, showToast }, onChanged) {
  const bird = getBirdById(birdId);
  if (!bird) return;

  const existing = document.querySelector('.modal-backdrop');
  if (existing) existing.remove();

  const backdrop = document.createElement('div');
  backdrop.className = 'modal-backdrop';
  document.body.appendChild(backdrop);

  let previewPoseIdx = 0;

  function render() {
    const state = gameState.get();
    const bState = gameState.getBirdState(birdId);
    if (!bState || !bState.unlocked) {
      backdrop.remove();
      return;
    }

    const aff = gameState.getAffectionProgress(birdId);
    const ownedAcc = ACCESSORY_ITEMS.filter((a) =>
      state.ownedAccessories.includes(a.id)
    );
    const displayName = escapeHtml(bState.nickname || bird.name);
    const nicknameAttr = escapeHtml(bState.nickname || '');
    const activeVar = getVariant(bird, bState.activeVariant);
    const hasSprite = Boolean(activeVar?.spriteSheet);
    const currentPoseKey = BIRD_POSE_KEYS[previewPoseIdx % BIRD_POSE_KEYS.length];

    backdrop.innerHTML = `
      <div class="modal-card modal-card--scroll bird-detail-modal" role="dialog" aria-modal="true">
        <div class="bird-detail__header">
          <div>
            <div class="bird-detail__sub">${bird.enName}</div>
            <h2 class="bird-detail__name">
              ${displayName}
              ${aff.level >= 5 ? '<span class="gold-badge" title="なかよしMAX">🏅</span>' : ''}
            </h2>
          </div>
          <button type="button" class="pill ${bState.pinned ? 'pill--accent' : ''}" id="bd-pin">
            ${bState.pinned ? '⭐ お庭に固定中' : '☆ 固定する'}
          </button>
        </div>

        <div class="bird-detail__preview" id="bd-preview">
          ${renderBirdVisual(bird, {
            variantId: bState.activeVariant,
            accessoryId: bState.accessoryId,
            size: 124,
            pose: currentPoseKey,
          })}
          ${
            hasSprite
              ? `<span class="bird-detail__pose-tag" id="bd-pose-tag">タップでポーズ切替：${BIRD_POSES[currentPoseKey].label}</span>`
              : ''
          }
        </div>

        <p class="bird-detail__bio">${bird.bio}</p>

        <!-- なかよし度 -->
        <div class="bd-section">
          <div class="bd-section__head">
            <span>なかよし度 <strong class="hearts">${'♥'.repeat(aff.level)}${'♡'.repeat(5 - aff.level)}</strong></span>
            <span class="bd-small">${aff.level >= 5 ? 'MAX!' : `つぎまで ${aff.max - aff.current}`}</span>
          </div>
          <div class="progress-bar progress-bar--sm">
            <div class="progress-bar__fill" style="width:${aff.percent}%"></div>
          </div>

          <div class="bd-affection-perks">
            <div class="bd-perk${aff.level >= 2 ? ' is-open' : ''}">
              <span class="bd-perk__lv">♡2</span>
              <span>${aff.level >= 2 ? bird.trivia1 : '豆知識①（なでる・ごはんで解放）'}</span>
            </div>
            <div class="bd-perk${aff.level >= 3 ? ' is-open' : ''}">
              <span class="bd-perk__lv">♡3</span>
              <span>${aff.level >= 3 ? 'お名前つけ解放！' : 'この子に好きな名前をつけられる'}</span>
            </div>
            <div class="bd-perk${aff.level >= 4 ? ' is-open' : ''}">
              <span class="bd-perk__lv">♡4</span>
              <span>${aff.level >= 4 ? bird.trivia2 : '豆知識②（もう少し仲良くなると解放）'}</span>
            </div>
            <div class="bd-perk${aff.level >= 5 ? ' is-open' : ''}">
              <span class="bd-perk__lv">♡5</span>
              <span>${aff.level >= 5 ? '🏅 なかよしリボン＆キラキラオーラ獲得！' : 'なかよしリボン＆お庭キラキラ演出'}</span>
            </div>
          </div>
        </div>

        <!-- 名前つけ（♡3で解放） -->
        ${
          aff.level >= 3
            ? `
            <div class="bd-section">
              <div class="bd-section__head"><span>✏️ お名前</span></div>
              <div class="bd-name-row">
                <input type="text" class="bd-input" id="bd-nickname" maxlength="12" placeholder="${bird.name}" value="${nicknameAttr}" />
                <button type="button" class="btn btn--secondary bd-save-btn" id="bd-save-name">保存</button>
              </div>
            </div>
          `
            : ''
        }

        <!-- 羽色バリエーション（2種以上ある鳥のみ表示） -->
        ${
          bird.variants.length > 1
            ? `
            <div class="bd-section">
              <div class="bd-section__head">
                <span>🎨 羽色バリエーション</span>
                <span class="bd-small">所持 ${state.points.toLocaleString()}pt</span>
              </div>
              <div class="bd-chip-grid">
                ${bird.variants
                  .map((v) => {
                    const owned = bState.unlockedVariants.includes(v.id);
                    const active = bState.activeVariant === v.id;
                    return `
                      <button type="button" class="bd-choice${active ? ' is-active' : ''}" data-variant="${v.id}">
                        <span>${v.name}</span>
                        <span class="bd-choice__sub">${active ? '適用中' : owned ? '切替' : `✨${v.cost}pt`}</span>
                      </button>
                    `;
                  })
                  .join('')}
              </div>
            </div>
          `
            : ''
        }

        <!-- おしゃれ着せ替え -->
        <div class="bd-section">
          <div class="bd-section__head">
            <span>🎀 おしゃれ着せ替え</span>
          </div>
          ${
            ownedAcc.length === 0
              ? `<div class="bd-small" style="text-align:left;">まだおしゃれアイテムがありません（ごほうびバーやショップで手に入ります）</div>`
              : `
                <div class="bd-chip-grid">
                  <button type="button" class="bd-choice${!bState.accessoryId ? ' is-active' : ''}" data-acc="">
                    <span>なし</span>
                    <span class="bd-choice__sub">${!bState.accessoryId ? '適用中' : 'はずす'}</span>
                  </button>
                  ${ownedAcc
                    .map((a) => {
                      const active = bState.accessoryId === a.id;
                      return `
                        <button type="button" class="bd-choice${active ? ' is-active' : ''}" data-acc="${a.id}">
                          <span>${a.icon} ${a.name}</span>
                          <span class="bd-choice__sub">${active ? '着用中' : 'つける'}</span>
                        </button>
                      `;
                    })
                    .join('')}
                </div>
              `
          }
        </div>

        <div class="modal-actions">
          <button type="button" class="btn btn--secondary btn--full" id="bd-close">とじる</button>
        </div>
      </div>
    `;

    const previewEl = backdrop.querySelector('#bd-preview');
    previewEl.addEventListener('click', () => {
      sound.playChirp(bird.chirpFreq);
      if (hasSprite) {
        previewPoseIdx = (previewPoseIdx + 1) % BIRD_POSE_KEYS.length;
        const nextPose = BIRD_POSE_KEYS[previewPoseIdx];
        setBirdVisualPose(previewEl, nextPose);
        const tag = backdrop.querySelector('#bd-pose-tag');
        if (tag) tag.textContent = `タップでポーズ切替：${BIRD_POSES[nextPose].label}`;
      }
    });

    backdrop.querySelector('#bd-pin').addEventListener('click', () => {
      sound.playTap();
      const pinned = gameState.togglePin(birdId);
      showToast(pinned ? `${bird.name}をお庭に固定しました` : '固定を解除しました', 1400);
      render();
      if (onChanged) onChanged();
    });

    const saveNameBtn = backdrop.querySelector('#bd-save-name');
    if (saveNameBtn) {
      saveNameBtn.addEventListener('click', () => {
        const val = backdrop.querySelector('#bd-nickname').value;
        gameState.setNickname(birdId, val);
        sound.playTap();
        showToast('お名前を保存しました！', 1400);
        render();
        if (onChanged) onChanged();
      });
    }

    backdrop.querySelectorAll('[data-variant]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const vid = btn.dataset.variant;
        const vDef = bird.variants.find((v) => v.id === vid);
        if (!vDef) return;
        const owned = bState.unlockedVariants.includes(vid);
        if (owned) {
          gameState.setActiveVariant(birdId, vid);
          sound.playTap();
          render();
          if (onChanged) onChanged();
        } else {
          const ok = gameState.unlockVariant(birdId, vid, vDef.cost);
          if (ok) {
            sound.playReward();
            showToast(`「${vDef.name}」カラーを解放しました！`);
            render();
            if (onChanged) onChanged();
          } else {
            sound.playInvalid();
            showToast(`ポイントが足りません（必要: ${vDef.cost}pt）`);
          }
        }
      });
    });

    backdrop.querySelectorAll('[data-acc]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const aid = btn.dataset.acc || null;
        gameState.setAccessory(birdId, aid);
        sound.playTap();
        render();
        if (onChanged) onChanged();
      });
    });

    backdrop.querySelector('#bd-close').addEventListener('click', () => {
      sound.playTap();
      backdrop.remove();
    });
  }

  backdrop.addEventListener('click', (e) => {
    if (e.target === backdrop) backdrop.remove();
  });

  render();
}
