import {
  BOARD_SIZE,
  TIMED_SECONDS,
  MATCH3_MODES,
  MATCH3_DIFFICULTIES,
  getDifficulty,
  getStageConfig,
  calculateRewardPoints,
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

const PREFS_KEY = 'match3:prefs';
const HINT_DELAY_MS = 5000;
const SWIPE_THRESHOLD_PX = 18;

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function mount(container, { storage, gameState, sound, showToast, goGarden }) {
  // 前回のモード＆難易度選択を復元
  const savedPrefs = storage.get(PREFS_KEY, null) || {};
  let mode = MATCH3_MODES[savedPrefs.mode] ? savedPrefs.mode : 'stage';
  let difficulty = MATCH3_DIFFICULTIES[savedPrefs.difficulty]
    ? savedPrefs.difficulty
    : 'normal';

  let stageConfig = null;
  let activePieceCount = 6;

  let board = [];
  let score = 0;
  let movesLeft = 0;
  let timeLeft = TIMED_SECONDS;
  let timerStarted = false;
  let timerInterval = null;
  let clearedPieces = 0;
  let collectedCount = 0;
  let maxCombo = 0;

  let selected = null;
  let isAnimating = false;
  let isGameOver = false;
  let isUnmounted = false;

  let hintTimer = null;
  let hintPair = null;
  let dragState = null;

  // プレイ画面用DOM参照
  let boardEl = null;
  let fxEl = null;
  let stageBarEl = null;
  let scoreEl = null;
  let movesEl = null;
  let movesLabelEl = null;
  let movesBoxEl = null;
  let rightLabelEl = null;
  let bestEl = null;
  let cellEls = [];

  const root = document.createElement('div');
  root.className = 'm3-root';
  container.appendChild(root);

  function savePrefs() {
    storage.set(PREFS_KEY, { mode, difficulty });
  }

  function stopTimer() {
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  function clearHint() {
    if (hintTimer) {
      clearTimeout(hintTimer);
      hintTimer = null;
    }
    if (hintPair && cellEls.length === BOARD_SIZE) {
      for (const pos of hintPair) {
        cellEls[pos.r]?.[pos.c]?.classList.remove('is-hint');
      }
    }
    hintPair = null;
  }

  function removeModal() {
    const existing = document.querySelector('.modal-backdrop');
    if (existing) existing.remove();
  }

  function cleanupBoardEvents() {
    if (!boardEl) return;
    boardEl.removeEventListener('pointerdown', onPointerDown);
    boardEl.removeEventListener('pointermove', onPointerMove);
    boardEl.removeEventListener('pointerup', onPointerUp);
    boardEl.removeEventListener('pointercancel', onPointerCancel);
    boardEl = null;
  }

  /* ============================================================
     1. スタート前 準備画面（モード＆難易度プルダウン）
     ============================================================ */
  function renderSetupScreen() {
    stopTimer();
    clearHint();
    removeModal();
    cleanupBoardEvents();

    const modeDef = MATCH3_MODES[mode];
    const diffDef = getDifficulty(difficulty);
    const currentStage = gameState.getMatch3Stage();
    const previewStage = getStageConfig(currentStage, difficulty);
    const timedBest = storage.getHighScore('match3', `timed:${difficulty}`);

    const piecesHtml = MATCH3_PIECES.slice(0, diffDef.pieceCount)
      .map((p) => `<span class="m3-setup-piece">${p.svg}</span>`)
      .join('');

    const summaryRows =
      mode === 'stage'
        ? `
          <div class="m3-setup-kv">
            <span>挑戦中ステージ</span>
            <strong>STAGE ${previewStage.stage}${previewStage.isTimedStage ? '（⏱️タイム）' : ''}</strong>
          </div>
          <div class="m3-setup-kv">
            <span>目標スコア</span>
            <strong>${previewStage.targetScore.toLocaleString()} 点</strong>
          </div>
          <div class="m3-setup-kv">
            <span>制限</span>
            <strong>${previewStage.isTimedStage ? `${previewStage.timeLimit}秒` : `${previewStage.movesLimit}手`}</strong>
          </div>
        `
        : `
          <div class="m3-setup-kv">
            <span>制限時間</span>
            <strong>${TIMED_SECONDS}秒（2連鎖以上で +2秒）</strong>
          </div>
          <div class="m3-setup-kv">
            <span>この難易度のベスト</span>
            <strong>${timedBest > 0 ? `${timedBest.toLocaleString()} 点` : 'まだ記録なし'}</strong>
          </div>
        `;

    root.innerHTML = `
      ${MATCH3_SHARED_DEFS}
      <div class="m3-setup-card">
        <div class="m3-setup-head">
          <div class="m3-setup-icon">🍬</div>
          <div>
            <h2 class="m3-setup-title">Candy Pop 3</h2>
            <p class="m3-setup-sub">モードと難易度を選んでスタートしよう</p>
          </div>
        </div>

        <div class="m3-field">
          <label class="m3-field__label" for="m3-select-mode">モード</label>
          <select class="m3-select" id="m3-select-mode">
            ${Object.values(MATCH3_MODES)
              .map(
                (m) =>
                  `<option value="${m.id}"${m.id === mode ? ' selected' : ''}>${m.label}</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="m3-field">
          <label class="m3-field__label" for="m3-select-diff">難易度</label>
          <select class="m3-select" id="m3-select-diff">
            ${Object.values(MATCH3_DIFFICULTIES)
              .map(
                (d) =>
                  `<option value="${d.id}"${d.id === difficulty ? ' selected' : ''}>${d.label}</option>`
              )
              .join('')}
          </select>
        </div>

        <div class="m3-setup-summary">
          <p class="m3-setup-desc">${modeDef.description}</p>
          ${summaryRows}
          <div class="m3-setup-kv">
            <span>ポイント倍率</span>
            <strong class="m3-setup-mult">×${diffDef.pointMultiplier.toFixed(1)}（スコア連動）</strong>
          </div>
          <div class="m3-setup-pieces">
            <span class="m3-setup-pieces__label">登場ピース（${diffDef.pieceCount}色）</span>
            <div class="m3-setup-pieces__row">${piecesHtml}</div>
          </div>
        </div>

        <button type="button" class="btn btn--primary btn--full m3-start-btn" id="m3-btn-start">
          ▶ スタート
        </button>
      </div>
    `;

    root.querySelector('#m3-select-mode').addEventListener('change', (e) => {
      sound.playTap();
      mode = e.target.value;
      savePrefs();
      renderSetupScreen();
    });

    root.querySelector('#m3-select-diff').addEventListener('change', (e) => {
      sound.playTap();
      difficulty = e.target.value;
      savePrefs();
      renderSetupScreen();
    });

    root.querySelector('#m3-btn-start').addEventListener('click', () => {
      sound.playTap();
      savePrefs();
      enterPlayScreen();
    });
  }

  /* ============================================================
     2. プレイ画面（ステージ / タイムアタック）
     ============================================================ */
  function enterPlayScreen() {
    stopTimer();
    clearHint();
    removeModal();
    cleanupBoardEvents();

    const diffDef = getDifficulty(difficulty);
    const modeLabel =
      mode === 'stage'
        ? `🗺️ STAGE ${gameState.getMatch3Stage()}`
        : `⏱️ 60秒アタック`;

    root.innerHTML = `
      ${MATCH3_SHARED_DEFS}
      <div class="m3-play-banner">
        <div class="m3-play-banner__info">
          <span class="pill pill--accent">${modeLabel}</span>
          <span class="pill">${diffDef.shortLabel} (pt ×${diffDef.pointMultiplier.toFixed(1)})</span>
        </div>
        <button type="button" class="m3-change-btn" id="m3-btn-setup">設定変更</button>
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
          <span class="m3-stat__label" id="m3-right-label">GOAL</span>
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

    boardEl = root.querySelector('#m3-board');
    fxEl = root.querySelector('#m3-fx');
    stageBarEl = root.querySelector('#m3-stage-bar');
    scoreEl = root.querySelector('#m3-score');
    movesEl = root.querySelector('#m3-moves');
    movesLabelEl = root.querySelector('#m3-moves-label');
    movesBoxEl = root.querySelector('#m3-moves-box');
    rightLabelEl = root.querySelector('#m3-right-label');
    bestEl = root.querySelector('#m3-best');

    cellEls = Array.from({ length: BOARD_SIZE }, () =>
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

    boardEl.addEventListener('pointerdown', onPointerDown);
    boardEl.addEventListener('pointermove', onPointerMove);
    boardEl.addEventListener('pointerup', onPointerUp);
    boardEl.addEventListener('pointercancel', onPointerCancel);

    root.querySelector('#m3-btn-setup').addEventListener('click', () => {
      sound.playTap();
      renderSetupScreen();
    });

    root.querySelector('#m3-btn-hint').addEventListener('click', () => {
      if (isAnimating || isGameOver) return;
      sound.playTap();
      showHintMove();
    });

    root.querySelector('#m3-btn-restart').addEventListener('click', () => {
      sound.playTap();
      startRound();
      showToast('新しくスタートしました', 1200);
    });

    startRound();
  }

  function isTimedActiveMode() {
    return mode === 'timed' || (mode === 'stage' && stageConfig?.isTimedStage);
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
    if (!stageBarEl) return;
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
          ${stageConfig.isTimedStage ? '⏱️ タイムステージ' : `${stageConfig.pieceCount}色ピース`} ・ 高スコアほどpt増！
        </span>
        ${collectHtml}
      </div>
      <div class="progress-bar progress-bar--sm">
        <div class="progress-bar__fill" style="width:${scorePct}%"></div>
      </div>
    `;
  }

  function updateHud(scorePop = false) {
    if (!scoreEl) return;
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
    } else {
      movesLabelEl.textContent = 'TIME';
      movesEl.textContent = `${timeLeft}s`;
      movesBoxEl.classList.toggle('is-low', timeLeft <= 10 && timeLeft > 0);
      rightLabelEl.textContent = 'BEST';
      const best = Math.max(storage.getHighScore('match3', `timed:${difficulty}`), score);
      bestEl.textContent = best.toLocaleString();
      if (stageBarEl) stageBarEl.hidden = true;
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
    if (!fxEl) return;
    const el = document.createElement('div');
    el.className = `m3-float m3-float--${variant}`;
    el.textContent = text;
    el.style.left = `${((c + 0.5) / BOARD_SIZE) * 100}%`;
    el.style.top = `${((r + 0.5) / BOARD_SIZE) * 100}%`;
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 850);
  }

  function spawnBanner(text) {
    if (!fxEl) return;
    const el = document.createElement('div');
    el.className = 'm3-banner';
    el.textContent = text;
    fxEl.appendChild(el);
    setTimeout(() => el.remove(), 950);
  }

  function startRound() {
    stopTimer();
    clearHint();
    removeModal();

    const diffDef = getDifficulty(difficulty);
    activePieceCount = diffDef.pieceCount;

    if (mode === 'stage') {
      stageConfig = getStageConfig(gameState.getMatch3Stage(), difficulty);
      movesLeft = stageConfig.movesLimit || 0;
      timeLeft = stageConfig.timeLimit || TIMED_SECONDS;
      const badge = root.querySelector('.m3-play-banner__info .pill--accent');
      if (badge) badge.textContent = `🗺️ STAGE ${stageConfig.stage}`;
    } else {
      stageConfig = null;
      movesLeft = 0;
      timeLeft = TIMED_SECONDS;
    }

    board = createBoard(activePieceCount);
    score = 0;
    timerStarted = false;
    clearedPieces = 0;
    collectedCount = 0;
    maxCombo = 0;
    selected = null;
    isAnimating = false;
    isGameOver = false;

    updateHud();
    renderBoard();
    scheduleHint();
  }

  function setSelected(pos) {
    if (selected && cellEls[selected.r]?.[selected.c]) {
      cellEls[selected.r][selected.c].classList.remove('is-selected');
    }
    selected = pos;
    if (selected && cellEls[selected.r]?.[selected.c]) {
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
      completeStage(isStageCleared());
    } else {
      sound.playFinish();
      const earned = calculateRewardPoints({
        mode: 'timed',
        difficultyId: difficulty,
        score,
        cleared: true,
      });
      const res = gameState.addPoints(earned, true);
      const bestInfo = storage.updateHighScore('match3', `timed:${difficulty}`, score);
      const diffDef = getDifficulty(difficulty);
      showTimedResultModal({
        earnedPoints: res.gain,
        bestInfo,
        diffDef,
      });
    }
  }

  function completeStage(cleared) {
    isGameOver = true;
    isAnimating = false;
    stopTimer();
    clearHint();

    const diffDef = getDifficulty(difficulty);
    if (cleared) {
      sound.playReward();
      const bonus = !stageConfig.isTimedStage ? movesLeft * 60 : timeLeft * 15;
      score += bonus;
      gameState.advanceMatch3Stage(stageConfig.stage);
      const earned = calculateRewardPoints({
        mode: 'stage',
        difficultyId: difficulty,
        score,
        cleared: true,
      });
      const res = gameState.addPoints(earned, true);
      showStageResultModal({ cleared: true, earnedPoints: res.gain, bonus, diffDef });
    } else {
      sound.playFinish();
      const earned = calculateRewardPoints({
        mode: 'stage',
        difficultyId: difficulty,
        score,
        cleared: false,
      });
      const res = gameState.addPoints(earned, true);
      showStageResultModal({ cleared: false, earnedPoints: res.gain, bonus: 0, diffDef });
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

    startTimerIfNeeded();

    sound.playSwap();
    await animateSwapDom(r1, c1, r2, c2, false);
    if (isUnmounted) return;

    renderBoard();

    if (mode === 'stage' && !stageConfig.isTimedStage) {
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

      if (mode === 'stage' && stageConfig?.collectType !== null) {
        for (const key of currentMatches.matchedKeys) {
          const [r, c] = key.split(',').map(Number);
          if (board[r][c]?.type === stageConfig.collectType) {
            collectedCount++;
          }
        }
      }

      // タイムアタックでは2連鎖以上で+2秒ボーナス
      if (mode === 'timed' && combo >= 2 && timeLeft > 0) {
        timeLeft = Math.min(99, timeLeft + 2);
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
    }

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

  function buildRewardBarSnippet(earnedPoints, diffDef) {
    const nextMs = gameState.getNextMilestone();
    const claimableCount = gameState.getClaimableRewards().length;
    return `
      <div class="m3-reward-box${claimableCount > 0 ? ' is-ready' : ''}">
        <div class="m3-reward-box__top">
          <span>✨ 獲得 <strong>+${earnedPoints}pt</strong> <small>(×${diffDef.pointMultiplier.toFixed(1)})</small></span>
          <span>${
            claimableCount > 0
              ? `🎁 ごほうび ${claimableCount}件！`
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

  function showStageResultModal({ cleared, earnedPoints, bonus, diffDef }) {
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
              ? `残りボーナス +${bonus.toLocaleString()}点！スコア連動でポイントUP！`
              : 'みごと目標を達成しました！'
            : '参加賞のポイントをもらえたよ。難易度を下げて挑戦してもOK！'
        }</p>

        <div class="m3-result-score">${score.toLocaleString()}</div>

        ${buildRewardBarSnippet(earnedPoints, diffDef)}

        <div class="modal-actions">
          ${
            claimableCount > 0
              ? `<button type="button" class="btn btn--primary btn--full" id="m3-res-garden">🏡 お庭でごほうびを受け取る！</button>`
              : ''
          }
          <button type="button" class="btn ${claimableCount > 0 ? 'btn--secondary' : 'btn--primary'} btn--full" id="m3-res-next">
            ${cleared ? `次のステージ (Stage ${stageConfig.stage + 1}) へ` : 'もう一回チャレンジ'}
          </button>
          <button type="button" class="btn btn--secondary btn--full" id="m3-res-setup">モード・難易度を変更</button>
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
      startRound();
    });

    backdrop.querySelector('#m3-res-setup').addEventListener('click', () => {
      sound.playTap();
      renderSetupScreen();
    });
  }

  function showTimedResultModal({ earnedPoints, bestInfo, diffDef }) {
    removeModal();
    const claimableCount = gameState.getClaimableRewards().length;
    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true">
        ${bestInfo.isNew ? '<div class="modal-card__badge">🎉 NEW BEST!</div>' : ''}
        <h2 class="modal-card__title">タイムアップ！</h2>
        <p class="modal-card__sub">60秒タイムアタック（${diffDef.shortLabel}）の結果</p>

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

        ${buildRewardBarSnippet(earnedPoints, diffDef)}

        <div class="modal-actions">
          ${
            claimableCount > 0
              ? `<button type="button" class="btn btn--primary btn--full" id="m3-res-garden">🏡 お庭でごほうびを受け取る！</button>`
              : ''
          }
          <button type="button" class="btn ${claimableCount > 0 ? 'btn--secondary' : 'btn--primary'} btn--full" id="m3-res-retry">もう一回あそぶ</button>
          <button type="button" class="btn btn--secondary btn--full" id="m3-res-copy">📋 スコアをコピー</button>
          <button type="button" class="btn btn--secondary btn--full" id="m3-res-setup">モード・難易度を変更</button>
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
      startRound();
    });

    backdrop.querySelector('#m3-res-setup').addEventListener('click', () => {
      sound.playTap();
      renderSetupScreen();
    });

    backdrop.querySelector('#m3-res-copy').addEventListener('click', async () => {
      sound.playTap();
      const shareText = `🍬 Candy Pop 3 (60秒アタック / ${diffDef.shortLabel})\nスコア: ${score.toLocaleString()}点 (最大${maxCombo}連鎖 / ${clearedPieces}個消し)`;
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
    if (!cell || !boardEl || !boardEl.contains(cell)) return null;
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

  // 最初は必ずスタート前準備画面を表示！
  renderSetupScreen();

  return () => {
    isUnmounted = true;
    stopTimer();
    clearHint();
    removeModal();
    cleanupBoardEvents();
  };
}
