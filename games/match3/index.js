import {
  BOARD_SIZE,
  DEFAULT_MOVES,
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

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function mount(container, { storage, sound, showToast, goHome }) {
  let mode = 'moves'; // 'moves' | 'endless'
  let board = [];
  let score = 0;
  let movesLeft = DEFAULT_MOVES;
  let totalMoves = 0;
  let clearedPieces = 0;
  let maxCombo = 0;
  let selected = null; // { r, c } | null
  let isAnimating = false;
  let isGameOver = false;
  let isUnmounted = false;

  let hintTimer = null;
  let hintPair = null;

  // スワイプ追跡用
  let dragState = null;

  // DOM構築
  const root = document.createElement('div');
  root.className = 'm3-root';
  root.innerHTML = `
    ${MATCH3_SHARED_DEFS}
    <div class="m3-mode-tabs" role="tablist" aria-label="ゲームモード">
      <button type="button" class="m3-mode-tab is-active" data-mode="moves" role="tab" aria-selected="true">
        🎯 手数アタック (${DEFAULT_MOVES}手)
      </button>
      <button type="button" class="m3-mode-tab" data-mode="endless" role="tab" aria-selected="false">
        ♾️ エンドレス
      </button>
    </div>

    <div class="m3-hud">
      <div class="m3-stat">
        <span class="m3-stat__label">SCORE</span>
        <span class="m3-stat__value" id="m3-score">0</span>
      </div>
      <div class="m3-stat m3-stat--center" id="m3-moves-box">
        <span class="m3-stat__label" id="m3-moves-label">MOVES</span>
        <span class="m3-stat__value" id="m3-moves">${DEFAULT_MOVES}</span>
      </div>
      <div class="m3-stat">
        <span class="m3-stat__label">BEST</span>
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
  const scoreEl = root.querySelector('#m3-score');
  const movesEl = root.querySelector('#m3-moves');
  const movesLabelEl = root.querySelector('#m3-moves-label');
  const movesBoxEl = root.querySelector('#m3-moves-box');
  const bestEl = root.querySelector('#m3-best');
  const hintBtn = root.querySelector('#m3-btn-hint');
  const restartBtn = root.querySelector('#m3-btn-restart');
  const modeTabs = root.querySelectorAll('.m3-mode-tab');

  // 8x8 のセル土台を一度だけ生成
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

  function updateHud(scorePop = false) {
    scoreEl.textContent = score.toLocaleString();
    if (scorePop) {
      scoreEl.classList.remove('is-pop');
      void scoreEl.offsetWidth;
      scoreEl.classList.add('is-pop');
    }

    if (mode === 'moves') {
      movesLabelEl.textContent = 'MOVES';
      movesEl.textContent = String(movesLeft);
      movesBoxEl.classList.toggle('is-low', movesLeft <= 5 && movesLeft > 0);
    } else {
      movesLabelEl.textContent = 'TURNS';
      movesEl.textContent = `∞ (${totalMoves})`;
      movesBoxEl.classList.remove('is-low');
    }

    const best = Math.max(storage.getHighScore('match3', mode), score);
    bestEl.textContent = best.toLocaleString();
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
    clearHint();
    removeModal();

    board = createBoard();
    score = 0;
    movesLeft = DEFAULT_MOVES;
    totalMoves = 0;
    clearedPieces = 0;
    maxCombo = 0;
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

    p1.style.transition = 'transform 0.15s ease-out';
    p2.style.transition = 'transform 0.15s ease-out';
    p1.style.transform = `translate(${dx}%, ${dy}%)`;
    p2.style.transform = `translate(${-dx}%, ${-dy}%)`;

    await wait(160);

    if (revert) {
      p1.style.transform = 'translate(0%, 0%)';
      p2.style.transform = 'translate(0%, 0%)';
      await wait(160);
    }

    p1.style.transition = '';
    p2.style.transition = '';
    p1.style.transform = '';
    p2.style.transform = '';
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

    // 仮入れ替えしてマッチ判定
    swapCells(board, r1, c1, r2, c2);
    const initialCheck = findMatches(board);

    if (initialCheck.matchedKeys.size === 0) {
      // マッチしない → 戻す
      swapCells(board, r1, c1, r2, c2);
      sound.playInvalid();
      await animateSwapDom(r1, c1, r2, c2, true);
      isAnimating = false;
      scheduleHint();
      return;
    }

    // 有効な手！
    sound.playSwap();
    await animateSwapDom(r1, c1, r2, c2, false);
    if (isUnmounted) return;

    renderBoard();

    totalMoves++;
    if (mode === 'moves') {
      movesLeft = Math.max(0, movesLeft - 1);
    }
    updateHud();

    // 連鎖ループ
    let combo = 0;
    let currentMatches = initialCheck;

    while (currentMatches.matchedKeys.size > 0) {
      combo++;
      if (combo > maxCombo) maxCombo = combo;

      const gained = calculateScore(currentMatches.groups, combo);
      score += gained;
      clearedPieces += currentMatches.matchedKeys.size;
      storage.updateHighScore('match3', mode, score);

      sound.playMatch(combo);
      updateHud(true);

      // 消滅アニメーション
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
        spawnFloatingText(`${combo} COMBO!`, Math.max(0.6, avgR - 0.8), avgC, 'combo');
      }

      await wait(220);
      if (isUnmounted) return;

      // 落下＆補充
      const dropMap = clearAndRefill(board, currentMatches.matchedKeys);
      renderBoard(dropMap);

      await wait(250);
      if (isUnmounted) return;

      currentMatches = findMatches(board);
    }

    // 手数アタック終了判定
    if (mode === 'moves' && movesLeft <= 0) {
      isGameOver = true;
      isAnimating = false;
      sound.playFinish();
      showResultModal();
      return;
    }

    // 詰み判定 → 自動シャッフル
    if (findValidMoves(board).length === 0) {
      spawnBanner('シャッフル！');
      await wait(450);
      if (isUnmounted) return;
      board = shuffleBoard(board);
      renderBoard();
      await wait(200);
    }

    isAnimating = false;
    scheduleHint();
  }

  function removeModal() {
    const existing = document.querySelector('.modal-backdrop');
    if (existing) existing.remove();
  }

  function showResultModal() {
    removeModal();
    const { best, isNew } = storage.updateHighScore('match3', 'moves', score);

    const backdrop = document.createElement('div');
    backdrop.className = 'modal-backdrop';
    backdrop.innerHTML = `
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="m3-result-title">
        ${isNew ? '<div class="modal-card__badge">🎉 NEW BEST!</div>' : ''}
        <h2 class="modal-card__title" id="m3-result-title">おつかれさま！</h2>
        <p class="modal-card__sub">手数アタック (${DEFAULT_MOVES}手) の結果</p>

        <div class="m3-result-score">${score.toLocaleString()}</div>

        <div class="m3-result-grid">
          <div class="m3-result-item">
            <span class="m3-result-item__label">ベスト</span>
            <span class="m3-result-item__val">${best.toLocaleString()}</span>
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

        <div class="modal-actions">
          <button type="button" class="btn btn--primary btn--full" id="m3-res-retry">もう一回あそぶ</button>
          <button type="button" class="btn btn--secondary btn--full" id="m3-res-copy">📋 スコアをコピー</button>
          <button type="button" class="btn btn--secondary btn--full" id="m3-res-endless">♾️ エンドレスで遊ぶ</button>
        </div>
      </div>
    `;
    document.body.appendChild(backdrop);

    backdrop.querySelector('#m3-res-retry').addEventListener('click', () => {
      sound.playTap();
      startNewGame('moves');
    });

    backdrop.querySelector('#m3-res-endless').addEventListener('click', () => {
      sound.playTap();
      startNewGame('endless');
    });

    backdrop.querySelector('#m3-res-copy').addEventListener('click', async () => {
      sound.playTap();
      const shareText = `🍬 Candy Pop 3 (手数アタック)\nスコア: ${score.toLocaleString()}点 (最大${maxCombo}連鎖 / ${clearedPieces}個消し)`;
      try {
        await navigator.clipboard.writeText(shareText);
        showToast('スコアをコピーしました！');
      } catch {
        showToast('コピーできませんでした');
      }
    });
  }

  // ポインター操作（スワイプ＆タップ両対応）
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

    // タップ操作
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

  // 初期スタート
  startNewGame('moves');

  // クリーンアップ関数（ホームへ戻るときに呼ばれる）
  return () => {
    isUnmounted = true;
    clearHint();
    removeModal();
    boardEl.removeEventListener('pointerdown', onPointerDown);
    boardEl.removeEventListener('pointermove', onPointerMove);
    boardEl.removeEventListener('pointerup', onPointerUp);
    boardEl.removeEventListener('pointercancel', onPointerCancel);
  };
}
