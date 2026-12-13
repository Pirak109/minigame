import {
  BOARD_SIZE,
  DEFAULT_PIECE_COUNT,
  DEFAULT_MOVES,
  TIMED_SECONDS,
  getStageConfig,
  createBoard,
  isAdjacent,
  swapCells,
  findMatches,
  calculateScore,
  clearAndRefill,
  findValidMoves,
  shuffleBoard,
} from './engine.js';
import { MATCH3_PIECES, MATCH3_SHARED_DEFS } from './theme.js';

const HINT_DELAY_MS = 5000;
const SWIPE_THRESHOLD_PX = 18;
const ENDLESS_POINT_STEP = 1000;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function mount(container, { storage, gameState, sound, showToast, goGarden }) {
  let mode = 'stage'; // 'stage' | 'timed' | 'moves' | 'endless'
  let stageConfig = null;
  let activePieceCount = DEFAULT_PIECE_COUNT;

  let board = [];
  let score = 0;
  let movesLeft = DEFAULT_MOVES;
  let timeLeft = TIMED_SECONDS;
  let timerStarted = false;
  let timerInterval = null;
  let totalMoves = 0;
  let clearedPieces = 0;
  let collectedCount = 0;
  let maxCombo = 0;
  let endlessPayouts = 0;

  let selected = null;
  let isAnimating = false;
  let isGameOver = false;
  let isUnmounted = false;

  let hintTimer = null;
  let hintPair = null;
  let dragState = null;

  const root = document.createElement('div');
  root.className = 'm3-root';
  root.innerHTML = `
    ${MATCH3_SHARED_DEFS}
    <div class="m3-mode-tabs" role="tablist" aria-label="ゲームモード">
      <button type="button" class="m3-mode-tab is-active" data-mode="stage" role="tab" aria-selected="true">🗺️ ステージ</button>
      <button type="button" class="m3-mode-tab" data-mode="timed" role="tab" aria-selected="false">⏱️ 60秒</button>
      <button type="button" class="m3-mode-tab" data-mode="moves" role="tab" aria-selected="false">🎯 30手</button>
      <button type="button" class="m3-mode-tab" data-mode="endless" role="tab" aria-selected="false">♾️ のんびり</button>
    </div>

    <div class="m3-stage-bar" id="m3-stage-bar" hidden></div>

    <div class="m3-hud">
      <div class="m3-stat">
        <span class="m3-stat__label">SCORE</span>
        <span class="m3-stat__value" id="m3-score">0</span>
      </div>
      <div class="m3-stat m3-stat--center" id="m3-moves-box">
        <span class="m3-stat__label" id="m3-moves-label">MOVES</span>
        <span class="m3-stat__value" id="m3-moves">25</span>
      </div>
      <div class="m3-stat">
        <span class="m3-stat__label" id="m3-right-label">TARGET</span>
        <span class="m3-stat__value" id="m3-best">0</span>
      </div>
    </div>

    <div class="m3-board-wrap">
      <div class="m3-board" id="m3-board" aria-label="パズル盤面"></div>
      <div class="m3-fx-layer" id="m3-fx"></div>
    </div>

    <div class="m3-controls">
      <button type="button" class="btn btn--secondary m3-ctrl-btn" id="m3-btn-hint">💡 ヒント</button>
      <button type="button" class="btn btn--secondary m3-ctrl-btn" id="m3-btn-restart">🔄 やり直す</button>
    </div>
  `;
  container.appendChild(root);

  const boardEl = root.querySelector('#m3-board');
  const fxEl = root.querySelector('#m3-fx');
  const stageBarEl = root.querySelector('#m3-stage-bar');
  const scoreEl = root.querySelector('#m3-score');
  const movesEl = root.querySelector('#m3-moves');
  const movesLabelEl = root.querySelector('#m3-moves-label');
  const movesBoxEl = root.querySelector('#m3-moves-box');
  const rightLabelEl = root.querySelector('#m3-right-label');
  const bestEl = root.querySelector('#m3-best');
  const hintBtn = root.querySelector('#m3-btn-hint');
  const restartBtn = root.querySelector('#m3-btn-restart');
  const modeTabs = root.querySelectorAll('.m3-mode-tab');

  const cellEls = Array.from({ length: BOARD_SIZE }, () =>
    Array(BOARD_SIZE).fill(null)
  );
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      const cell = document.createElement('div');
      cell.className = `m3-cell ${(r + c) % 2 === 0 ? 'm3-cell--a' : 'm3-cell--b'}`;
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      boardEl.appendChild(cell);
      cellEls[r][c] = cell;
    }
  }

  function isTimedActiveMode() {
    return mode === 'timed' || (mode === 'stage' && stageConfig?.isTimedStage);
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function startTimerIfNeeded() {
    if (!isTimedActiveMode() || timerStarted || isGameOver) return;
    timerStarted = true;
    timerInterval = setInterval(() => {
      if (isGameOver || isUnmounted) {
        stopTimer();
        return;
      }
      timeLeft = Math.max(0, timeLeft - 1);
      updateHud();
      if (timeLeft <= 0) {
        stopTimer();
        if (!isAnimating) {
          finishTimedGame();
        }
      }
    }, 1000);
  }

  function clearHint() {
    if (hintTimer) {
      clearTimeout(hintTimer);
      hintTimer = null;
    }
    if (hintPair) {
      for (const pos of hintPair) {
        cellEls[pos.r][pos.c].classList.remove('is-hint');
      }
      hintPair = null;
    }
  }

  function scheduleHint() {
    clearHint();
    if (isGameOver || isUnmounted) return;
    hintTimer = setTimeout(() => {
      if (!isAnimating && !isGameOver && !isUnmounted) {
        showHintMove();
      }
    }, HINT_DELAY_MS);
  }

  function showHintMove() {
    clearHint();
    const moves = findValidMoves(board);
    if (moves.length === 0) return;
    const pick = moves[Math.floor(Math.random() * moves.length)];
    hintPair = pick;
    for (const pos of pick) {
      cellEls[pos.r][pos.c].classList.add('is-hint');
    }
  }

  function isStageCleared() {
    if (mode !== 'stage' || !stageConfig) return false;
    const scoreOk = score >= stageConfig.targetScore;
    const collectOk =
      stageConfig.collectType === null || collectedCount >= stageConfig.collectTarget;
    return scoreOk && collectOk;
  }

  function updateStageBar() {
    if (mode !== 'stage' || !stageConfig) {
      stageBarEl.hidden = true;
      return;
    }

    stageBarEl.hidden = false;
    const scorePct = Math.min(100, Math.round((score / stageConfig.targetScore) * 100));
    const collectHtml =
      stageConfig.collectType !== null
        ? `
          <div class="m3-stage-collect${collectedCount >= stageConfig.collectTarget ? ' is-done' : ''}">
            <span class="m3-mini-piece">${MATCH3_PIECES[stageConfig.collectType].svg}</span>
            <span>${Math.min(collectedCount, stageConfig.collectTarget)}/${stageConfig.collectTarget}</span>
          </div>
        `
        : '';

    stageBarEl.innerHTML = `
      <div class="m3-stage-bar__top">
        <span class="m3-stage-badge">STAGE ${stageConfig.stage}</span>
        <span class="m3-stage-meta">
          ${stageConfig.isTimedStage ? '⏱️ タイムステージ' : `${stageConfig.pieceCount}色ピース`} ・ クリア ✨+${stageConfig.rewardPoints}pt
        </span>
        ${collectHtml}
      </div>
      <div class="progress-bar progress-bar--sm">
        <div class="progress-bar__fill" style="width:${scorePct}%"></div>
      </div>
    `;
  }

  function updateHud(scorePop = false) {
    scoreEl.textContent = score.toLocaleString();
    if (scorePop) {
      scoreEl.classList.remove('is-pop');
      void scoreEl.offsetWidth;
      scoreEl.classList.add('is-pop');
    }

    if (mode === 'stage' && stageConfig) {
      rightLabelEl.textContent = 'GOAL';
      bestEl.textContent = stageConfig.targetScore.toLocaleString();
      if (stageConfig.isTimedStage) {
        movesLabelEl.textContent = 'TIME';
        movesEl.textContent = `${timeLeft}s`;
        movesBoxEl.classList.toggle('is-low', timeLeft <= 10 && timeLeft > 0);
      } else {
        movesLabelEl.textContent = 'MOVES';
        movesEl.textContent = String(movesLeft);
        movesBoxEl.classList.toggle('is-low', movesLeft <= 5 && movesLeft > 0);
      }
      updateStageBar();
    } else if (mode === 'timed') {
      movesLabelEl.textContent = 'TIME';
      movesEl.textContent = `${timeLeft}s`;
      movesBoxEl.classList.toggle('is-low', timeLeft <= 10 && timeLeft > 0);
      rightLabelEl.textContent = 'BEST';
      const best = Math.max(storage.getHighScore('match3', 'timed'), score);
      bestEl.textContent = best.toLocaleString();
      stageBarEl.hidden = true;
    } else if (mode === 'moves') {
      movesLabelEl.textContent = 'MOVES';
      movesEl.textContent = String(movesLeft);
      movesBoxEl.classList.toggle('is-low', movesLeft <= 5 && movesLeft > 0);
      rightLabelEl.textContent = 'BEST';
      const best = Math.max(storage.getHighScore('match3', 'moves'), score);
      bestEl.textContent = best.toLocaleString();
      stageBarEl.hidden = true;
    } else {
      movesLabelEl.textContent = 'TURNS';
      movesEl.textContent = `∞ (${totalMoves})`;
      movesBoxEl.classList.remove('is-low');
      rightLabelEl.textContent = 'BEST';
      const best = Math.max(storage.getHighScore('match3', 'endless'), score);
      bestEl.textContent = best.toLocaleString();
      stageBarEl.hidden = true;
    }
  }

  function createPieceEl(piece) {
    const def = MATCH3_PIECES[piece.type];
    const el = document.createElement('div');
    el.className = 'm3-piece';
    el.dataset.id = String(piece.id);
    el.dataset.type = String(piece.type);
    el.innerHTML = def.svg;
    return el;
  }

  function renderBoard(dropMap = null) {
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        const cell = cellEls[r][c];
        const piece = board[r][c];
        cell.classList.toggle(
          'is-selected',
          Boolean(selected && selected.r === r && selected.c === c)
        );
        cell.innerHTML = '';
        if (piece) {
          const pieceEl = createPieceEl(piece);
          if (dropMap && dropMap.has(piece.id)) {
            const rows = dropMap.get(piece.id);
            pieceEl.style.setProperty('--drop-rows', String(rows));
            pieceEl.classList.add('is-dropping');
          }
          cell.appendChild(pieceEl);
        }
      }
    }
  }

  function spawnFloatingText(text, r, c, variant = 'score') {
    const el = document.createElement('div');
    el.className = `m3-float m3-float--${variant}`;
    el.textContent = text;
    el.style.left = `${((c + 0.5) / BOARD_SIZE) * 100}%`;
    el.style.top = `${((r + 0.5) / BOARD_SIZE) * 100}%`;
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 850);
  }

  function spawnBanner(text) {
    const el = document.createElement('div');
    el.className = 'm3-banner';
    el.textContent = text;
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }

  function startNewGame(nextMode = mode) {
    mode = nextMode;
    stopTimer();
    clearHint();
    removeModal();

    if (mode === 'stage') {
      stageConfig = getStageConfig(gameState.getMatch3Stage());
      activePieceCount = stageConfig.pieceCount;
      movesLeft = stageConfig.movesLimit || 0;
      timeLeft = stageConfig.timeLimit || TIMED_SECONDS;
    } else {
      stageConfig = null;
      activePieceCount = DEFAULT_PIECE_COUNT;
      movesLeft = DEFAULT_MOVES;
      timeLeft = TIMED_SECONDS;
    }

    board = createBoard(activePieceCount);
    score = 0;
    timerStarted = false;
    totalMoves = 0;
    clearedPieces = 0;
    collectedCount = 0;
    maxCombo = 0;
    endlessPayouts = 0;
    selected = null;
    isAnimating = false;
    isGameOver = false;

    modeTabs.forEach((tab) => {
      const active = tab.dataset.mode === mode;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });

    updateHud();
    renderBoard();
    scheduleHint();
  }

  function setSelected(pos) {
    if (selected) {
      cellEls[selected.r][selected.c].classList.remove('is-selected');
    }
    selected = pos;
    if (selected) {
      cellEls[selected.r][selected.c].classList.add('is-selected');
    }
  }

  async function animateSwapDom(r1, c1, r2, c2, revert = false) {
    const p1 = cellEls[r1][c1].firstElementChild;
    const p2 = cellEls[r2][c2].firstElementChild;
    if (!p1 || !p2) return;

    const dx = (c2 - c1) * 100;
    const dy = (r2 - r1) * 100;

    p1.style.transition = 'transform 0.14s ease-out';
    p2.style.transition = 'transform 0.14s ease-out';
    p1.style.transform = `translate(${dx}%, ${dy}%)`;
    p2.style.transform = `translate(${-dx}%, ${-dy}%)`;

    await wait(150);

    if (revert) {
      p1.style.transform = 'translate(0%, 0%)';
      p2.style.transform = 'translate(0%, 0%)';
      await wait(150);
    }

    p1.style.transition = '';
    p2.style.transition = '';
    p1.style.transform = '';
    p2.style.transform = '';
  }

  function finishTimedGame() {
    if (isGameOver || isUnmounted) return;
    isGameOver = true;
    isAnimating = false;
    stopTimer();
    clearHint();

    if (mode === 'stage') {
      const cleared = isStageCleared();
      completeStage(cleared);
    } else {
      sound.playFinish();
      const earned = Math.min(200, Math.max(30, Math.floor(score / 40)));
      const res = gameState.addPoints(earned, true);
      const bestInfo = storage.updateHighScore('match3', 'timed', score);
      showScoreResultModal({
        title: 'タイムアップ！',
        subtitle: '60秒スコアアタック の結果',
        earnedPoints: res.gain,
        bestInfo,
        shareTitle: 'Candy Pop 3 (60秒アタック)',
      });
    }
  }

  function completeStage(cleared) {
    isGameOver = true;
    isAnimating = false;
    stopTimer();
    clearHint();

    if (cleared) {
      sound.playReward();
      // 残り手数ボーナス
      const bonus = !stageConfig.isTimedStage ? movesLeft * 50 : timeLeft * 10;
      score += bonus;
      gameState.advanceMatch3Stage(stageConfig.stage);
      const res = gameState.addPoints(stageConfig.rewardPoints, true);
      showStageResultModal({ cleared: true, earnedPoints: res.gain, bonus });
    } else {
      sound.playFinish();
      // 失敗しても参加賞ポイントでゆるく進む
      const res = gameState.addPoints(25, true);
      showStageResultModal({ cleared: false, earnedPoints: res.gain, bonus: 0 });
    }
  }

  async function attemptSwap(r1, c1, r2, c2) {
    if (isAnimating || isGameOver) return;
    if (
      r2 < 0 ||
      r2 >= BOARD_SIZE ||
      c2 < 0 ||
      c2 >= BOARD_SIZE ||
      !isAdjacent(r1, c1, r2, c2)
    ) {
      return;
    }

    isAnimating = true;
    clearHint();
    setSelected(null);

    swapCells(board, r1, c1, r2, c2);
    const initialCheck = findMatches(board);

    if (initialCheck.matchedKeys.size === 0) {
      swapCells(board, r1, c1, r2, c2);
      sound.playInvalid();
      await animateSwapDom(r1, c1, r2, c2, true);
      isAnimating = false;
      scheduleHint();
      return;
    }

    // 有効手！タイム系モードならここでタイマー開始
    startTimerIfNeeded();

    sound.playSwap();
    await animateSwapDom(r1, c1, r2, c2, false);
    if (isUnmounted) return;

    renderBoard();

    totalMoves++;
    if (mode === 'moves' || (mode === 'stage' && !stageConfig.isTimedStage)) {
      movesLeft = Math.max(0, movesLeft - 1);
    }
    updateHud();

    let combo = 0;
    let currentMatches = initialCheck;

    while (currentMatches.matchedKeys.size > 0) {
      combo++;
      if (combo > maxCombo) maxCombo = combo;

      const gained = calculateScore(currentMatches.groups, combo);
      score += gained;
      clearedPieces += currentMatches.matchedKeys.size;

      // 収集ノルマ集計
      if (mode === 'stage' && stageConfig?.collectType !== null) {
        for (const key of currentMatches.matchedKeys) {
          const [r, c] = key.split(',').map(Number);
          if (board[r][c]?.type === stageConfig.collectType) {
            collectedCount++;
          }
        }
      }

      // 60秒アタックでは2連鎖以上で+2秒タイムボーナス！
      if (mode === 'timed' && combo >= 2 && timeLeft > 0) {
        timeLeft = Math.min(99, timeLeft + 2);
      }

      // エンドレスでは1000点ごとに共通ポイント自動付与
      if (mode === 'endless') {
        storage.updateHighScore('match3', 'endless', score);
        const totalExpectedPayouts = Math.floor(score / ENDLESS_POINT_STEP);
        if (totalExpectedPayouts > endlessPayouts) {
          const diff = totalExpectedPayouts - endlessPayouts;
          endlessPayouts = totalExpectedPayouts;
          const pts = diff * 25;
          gameState.addPoints(pts, true);
          showToast(`✨ お庭ポイント +${pts}pt ゲット！`, 1400);
        }
      }

      sound.playMatch(combo);
      updateHud(true);

      let sumR = 0;
      let sumC = 0;
      for (const key of currentMatches.matchedKeys) {
        const [r, c] = key.split(',').map(Number);
        sumR += r;
        sumC += c;
        const pieceEl = cellEls[r][c].firstElementChild;
        if (pieceEl) pieceEl.classList.add('is-matching');
      }

      const avgR = sumR / currentMatches.matchedKeys.size;
      const avgC = sumC / currentMatches.matchedKeys.size;
      spawnFloatingText(`+${gained}`, avgR, avgC, 'score');
      if (combo >= 2) {
        const extra = mode === 'timed' ? ' (+2s!)' : '';
        spawnFloatingText(
          `${combo} COMBO!${extra}`,
          Math.max(0.6, avgR - 0.8),
          avgC,
          'combo'
        );
      }

      await wait(210);
      if (isUnmounted) return;

      const dropMap = clearAndRefill(board, currentMatches.matchedKeys, activePieceCount);
      renderBoard(dropMap);

      await wait(240);
      if (isUnmounted) return;

      currentMatches = findMatches(board);
    }

    // 終了判定
    if (mode === 'stage') {
      if (isStageCleared()) {
        completeStage(true);
        return;
      }
      if (!stageConfig.isTimedStage && movesLeft <= 0) {
        completeStage(false);
        return;
      }
      if (stageConfig.isTimedStage && timeLeft <= 0) {
        completeStage(false);
        return;
      }
    } else if (mode === 'timed' && timeLeft <= 0) {
      finishTimedGame();
      return;
    } else if (mode === 'moves' && movesLeft <= 0) {
      isGameOver = true;
      isAnimating = false;
      sound.playFinish();
      const earned = Math.min(200, Math.max(30, Math.floor(score / 40)));
      const res = gameState.addPoints(earned, true);
      const bestInfo = storage.updateHighScore('match3', 'moves', score);
      showScoreResultModal({
        title: 'おつかれさま！',
        subtitle: `手数アタック (${DEFAULT_MOVES}手) の結果`,
        earnedPoints: res.gain,
        bestInfo,
        shareTitle: 'Candy Pop 3 (30手アタック)',
      });
      return;
    }

    // 詰み判定 → 自動シャッフル
    if (findValidMoves(board).length === 0) {
      spawnBanner('シャッフル！');
      await wait(420);
      if (isUnmounted) return;
      board = shuffleBoard(board, activePieceCount);
      renderBoard();
      await wait(180);
    }

    isAnimating = false;
    scheduleHint();
  }

  function removeModal() {
    const existing = document.querySelector('.modal-backdrop');
    if (existing) existing.remove();
  }

  function buildRewardBarSnippet(earnedPoints) {
    const nextMs = gameState.getNextMilestone();
    const claimableCount = gameState.getClaimableRewards().length;
    return `
      <div class="m3-reward-box${claimableCount > 0 ? ' is-ready' : ''}">
        <div class="m3-reward-box__top">
          <span>✨ お庭ポイント <strong>+${earnedPoints}pt</strong></span>
          <span>${
            claimableCount > 0
              ? `🎁 ごほうび ${claimableCount}件 達成！`
              : `つぎまで あと ${nextMs.remaining}pt`
          }</span>
        </div>
        <div class="progress-bar progress-bar--sm">
          <div class="progress-bar__fill" style="width:${nextMs.percent}%"></div>
        </div>
        <div class="m3-reward-box__next">つぎ：${nextMs.reward.icon} ${nextMs.reward.label}</div>
      </div>
    `;
  }

  function showStageResultModal({ cleared, earnedPoints, bonus }) {
    removeModal();
    const claimableCount = gameState.getClaimableRewards().length;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true">
        <div class="modal-card__badge">${cleared ? `🎉 STAGE ${stageConfig.stage} CLEAR!` : `STAGE ${stageConfig.stage}`}</div>
        <h2 class="modal-card__title">${cleared ? 'ステージクリア！' : 'あとちょっと！'}</h2>
        <p class="modal-card__sub">${
          cleared
            ? bonus > 0
              ? `残りボーナス +${bonus.toLocaleString()}点！`
              : 'みごと目標を達成しました！'
            : '参加賞のポイントをもらえたよ。もう一回チャレンジしよう！'
        }</p>

        <div class="m3-result-score">${score.toLocaleString()}</div>

        ${buildRewardBarSnippet(earnedPoints)}

        <div class="modal-actions">
          ${
            claimableCount > 0
              ? `<button type="button" class="btn btn--primary btn--full" id="m3-res-garden">🏡 お庭でごほうびを受け取る！</button>`
              : ''
          }
          <button type="button" class="btn ${claimableCount > 0 ? 'btn--secondary' : 'btn--primary'} btn--full" id="m3-res-next">
            ${cleared ? `次のステージ (Stage ${stageConfig.stage + 1}) へ` : 'もう一回チャレンジ'}
          </button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const gardenBtn = backdrop.querySelector('#m3-res-garden');
    if (gardenBtn) {
      gardenBtn.addEventListener('click', () => {
        sound.playTap();
        removeModal();
        goGarden();
      });
    }

    backdrop.querySelector('#m3-res-next').addEventListener('click', () => {
      sound.playTap();
      startNewGame('stage');
    });
  }

  function showScoreResultModal({ title, subtitle, earnedPoints, bestInfo, shareTitle }) {
    removeModal();
    const claimableCount = gameState.getClaimableRewards().length;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true">
        ${bestInfo.isNew ? '<div class="modal-card__badge">🎉 NEW BEST!</div>' : ''}
        <h2 class="modal-card__title">${title}</h2>
        <p class="modal-card__sub">${subtitle}</p>

        <div class="m3-result-score">${score.toLocaleString()}</div>

        <div class="m3-result-grid">
          <div class="m3-result-item">
            <span class="m3-result-item__label">ベスト</span>
            <span class="m3-result-item__val">${bestInfo.best.toLocaleString()}</span>
          </div>
          <div class="m3-result-item">
            <span class="m3-result-item__label">最大コンボ</span>
            <span class="m3-result-item__val">${maxCombo} 連鎖</span>
          </div>
          <div class="m3-result-item">
            <span class="m3-result-item__label">消した数</span>
            <span class="m3-result-item__val">${clearedPieces} 個</span>
          </div>
        </div>

        ${buildRewardBarSnippet(earnedPoints)}

        <div class="modal-actions">
          ${
            claimableCount > 0
              ? `<button type="button" class="btn btn--primary btn--full" id="m3-res-garden">🏡 お庭でごほうびを受け取る！</button>`
              : ''
          }
          <button type="button" class="btn ${claimableCount > 0 ? 'btn--secondary' : 'btn--primary'} btn--full" id="m3-res-retry">もう一回あそぶ</button>
          <button type="button" class="btn btn--secondary btn--full" id="m3-res-copy">📋 スコアをコピー</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    const gardenBtn = backdrop.querySelector('#m3-res-garden');
    if (gardenBtn) {
      gardenBtn.addEventListener('click', () => {
        sound.playTap();
        removeModal();
        goGarden();
      });
    }

    backdrop.querySelector('#m3-res-retry').addEventListener('click', () => {
      sound.playTap();
      startNewGame(mode);
    });

    backdrop.querySelector('#m3-res-copy').addEventListener('click', async () => {
      sound.playTap();
      const shareText = `🍬 ${shareTitle}\nスコア: ${score.toLocaleString()}点 (最大${maxCombo}連鎖 / ${clearedPieces}個消し)`;
      try {
        await navigator.clipboard.writeText(shareText);
        showToast('スコアをコピーしました！');
      } catch {
        showToast('コピーできませんでした');
      }
    });
  }

  function getCellFromTarget(target) {
    const cell = target.closest('.m3-cell');
    if (!cell || !boardEl.contains(cell)) return null;
    return {
      r: Number(cell.dataset.r),
      c: Number(cell.dataset.c),
    };
  }

  function onPointerDown(e) {
    if (isAnimating || isGameOver) return;
    const pos = getCellFromTarget(e.target);
    if (!pos) return;

    dragState = {
      pointerId: e.pointerId,
      r: pos.r,
      c: pos.c,
      startX: e.clientX,
      startY: e.clientY,
      swiped: false,
    };

    try {
      boardEl.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  }

  function onPointerMove(e) {
    if (!dragState || dragState.pointerId !== e.pointerId || dragState.swiped) {
      return;
    }

    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (Math.hypot(dx, dy) < SWIPE_THRESHOLD_PX) return;

    dragState.swiped = true;
    let nr = dragState.r;
    let nc = dragState.c;
    if (Math.abs(dx) > Math.abs(dy)) {
      nc += dx > 0 ? 1 : -1;
    } else {
      nr += dy > 0 ? 1 : -1;
    }
    attemptSwap(dragState.r, dragState.c, nr, nc);
  }

  function onPointerUp(e) {
    if (!dragState || dragState.pointerId !== e.pointerId) return;
    const wasSwiped = dragState.swiped;
    const pos = { r: dragState.r, c: dragState.c };
    dragState = null;

    if (wasSwiped || isAnimating || isGameOver) return;

    sound.playTap();
    if (!selected) {
      setSelected(pos);
      return;
    }
    if (selected.r === pos.r && selected.c === pos.c) {
      setSelected(null);
      return;
    }
    if (isAdjacent(selected.r, selected.c, pos.r, pos.c)) {
      attemptSwap(selected.r, selected.c, pos.r, pos.c);
    } else {
      setSelected(pos);
    }
  }

  function onPointerCancel() {
    dragState = null;
  }

  boardEl.addEventListener('pointerdown', onPointerDown);
  boardEl.addEventListener('pointermove', onPointerMove);
  boardEl.addEventListener('pointerup', onPointerUp);
  boardEl.addEventListener('pointercancel', onPointerCancel);

  modeTabs.forEach((tab) => {
    tab.addEventListener('click', () => {
      const next = tab.dataset.mode;
      if (next === mode && !isGameOver) return;
      sound.playTap();
      startNewGame(next);
    });
  });

  hintBtn.addEventListener('click', () => {
    if (isAnimating || isGameOver) return;
    sound.playTap();
    showHintMove();
  });

  restartBtn.addEventListener('click', () => {
    sound.playTap();
    startNewGame(mode);
    showToast('新しくスタートしました', 1200);
  });

  startNewGame('stage');

  return () => {
    isUnmounted = true;
    stopTimer();
    clearHint();
    removeModal();
    boardEl.removeEventListener('pointerdown', onPointerDown);
    boardEl.removeEventListener('pointermove', onPointerMove);
    boardEl.removeEventListener('pointerup', onPointerUp);
    boardEl.removeEventListener('pointercancel', onPointerCancel);
  };
}
