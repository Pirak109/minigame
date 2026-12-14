export const BOARD_SIZE = 8;
export const DEFAULT_PIECE_COUNT = 6;
export const TIMED_SECONDS = 60;

export const MATCH3_MODES = {
  stage: {
    id: 'stage',
    label: '🗺️ ステージモード',
    shortLabel: 'ステージ',
    description: '目標スコアや収集ノルマを達成して次のステージへ進みます。高スコアでクリアするほどポイントUP！',
  },
  timed: {
    id: 'timed',
    label: '⏱️ タイムアタック（60秒）',
    shortLabel: '60秒アタック',
    description: '60秒間でハイスコアを狙うスピード勝負！2連鎖以上のコンボで+2秒のタイムボーナス。',
  },
};

export const MATCH3_DIFFICULTIES = {
  easy: {
    id: 'easy',
    label: '🌱 やさしい（5色 / pt ×1.0）',
    shortLabel: '🌱 やさしい',
    pieceCount: 5,
    pointMultiplier: 1.0,
    scoreFactor: 0.85,
    movesBonus: 3,
    description: 'ピース5色。連鎖が起きやすくサクサク楽しめます。',
  },
  normal: {
    id: 'normal',
    label: '⭐ ふつう（6色 / pt ×1.3）',
    shortLabel: '⭐ ふつう',
    pieceCount: 6,
    pointMultiplier: 1.3,
    scoreFactor: 1.0,
    movesBonus: 0,
    description: 'ピース6色。ちょうどいい定番パズルバランス。',
  },
  hard: {
    id: 'hard',
    label: '🔥 むずかしい（7色 / pt ×1.7）',
    shortLabel: '🔥 むずかしい',
    pieceCount: 7,
    pointMultiplier: 1.7,
    scoreFactor: 1.2,
    movesBonus: -2,
    description: 'ピース7色。歯ごたえ抜群＆もらえるポイントが大幅アップ！',
  },
};

export function getDifficulty(difficultyId) {
  return MATCH3_DIFFICULTIES[difficultyId] || MATCH3_DIFFICULTIES.normal;
}

/**
 * スコア＆難易度連動のお庭ポイント計算
 */
export function calculateRewardPoints({ mode, difficultyId, score, cleared = true }) {
  const diff = getDifficulty(difficultyId);
  if (mode === 'stage') {
    if (cleared) {
      return Math.min(350, Math.round((50 + score / 45) * diff.pointMultiplier));
    }
    return Math.min(50, Math.round((15 + score / 150) * diff.pointMultiplier));
  }
  // タイムアタック
  return Math.min(350, Math.round((20 + score / 45) * diff.pointMultiplier));
}

let nextPieceId = 1;

function createPiece(type) {
  return {
    id: nextPieceId++,
    type,
  };
}

function randomType(pieceCount = DEFAULT_PIECE_COUNT) {
  return Math.floor(Math.random() * pieceCount);
}

/**
 * ステージ番号（全難易度共通）＋難易度に応じた設定を生成
 */
export function getStageConfig(stageNum, difficultyId = 'normal') {
  const s = Math.max(1, Math.floor(stageNum));
  const diff = getDifficulty(difficultyId);
  const pieceCount = diff.pieceCount;
  const isTimedStage = s >= 5 && s % 5 === 0;
  const hasCollectGoal = !isTimedStage && s >= 4 && s % 3 === 1;

  const baseTarget = isTimedStage
    ? 1700 + Math.min(4200, (s - 5) * 180)
    : 1000 + (s - 1) * 260;

  const targetScore = Math.round((baseTarget * diff.scoreFactor) / 50) * 50;
  const baseMoves = Math.max(18, 25 - Math.floor((s - 1) / 4));
  const movesLimit = Math.max(15, baseMoves + diff.movesBonus);
  const timeLimit = isTimedStage ? 60 : null;

  const collectType = hasCollectGoal ? (s - 1) % pieceCount : null;
  const collectTarget = hasCollectGoal
    ? Math.min(34, 14 + Math.floor(s / 2) * 2)
    : 0;

  return {
    stage: s,
    difficulty: diff,
    pieceCount,
    isTimedStage,
    movesLimit: isTimedStage ? null : movesLimit,
    timeLimit,
    targetScore,
    collectType,
    collectTarget,
  };
}

/**
 * 初期マッチがなく、かつ有効手が1つ以上ある8x8盤面を生成
 */
export function createBoard(pieceCount = DEFAULT_PIECE_COUNT) {
  for (let attempt = 0; attempt < 50; attempt++) {
    const board = Array.from({ length: BOARD_SIZE }, () =>
      Array(BOARD_SIZE).fill(null)
    );

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        let type;
        let guard = 0;
        do {
          type = randomType(pieceCount);
          guard++;
        } while (
          guard < 25 &&
          ((c >= 2 &&
            board[r][c - 1].type === type &&
            board[r][c - 2].type === type) ||
            (r >= 2 &&
              board[r - 1][c].type === type &&
              board[r - 2][c].type === type))
        );
        board[r][c] = createPiece(type);
      }
    }

    if (findValidMoves(board).length > 0) {
      return board;
    }
  }

  const board = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => createPiece(randomType(pieceCount)))
  );
  return shuffleBoard(board, pieceCount);
}

export function isAdjacent(r1, c1, r2, c2) {
  return Math.abs(r1 - r2) + Math.abs(c1 - c2) === 1;
}

export function swapCells(board, r1, c1, r2, c2) {
  const temp = board[r1][c1];
  board[r1][c1] = board[r2][c2];
  board[r2][c2] = temp;
}

/**
 * 縦横に3つ以上連続するマッチをすべて検出する
 */
export function findMatches(board) {
  const matchedKeys = new Set();
  const groups = [];

  for (let r = 0; r < BOARD_SIZE; r++) {
    let c = 0;
    while (c < BOARD_SIZE) {
      const cell = board[r][c];
      if (!cell) {
        c++;
        continue;
      }
      let end = c + 1;
      while (end < BOARD_SIZE && board[r][end] && board[r][end].type === cell.type) {
        end++;
      }
      const len = end - c;
      if (len >= 3) {
        const cells = [];
        for (let k = c; k < end; k++) {
          matchedKeys.add(`${r},${k}`);
          cells.push({ r, c: k });
        }
        groups.push({ cells, length: len });
      }
      c = end;
    }
  }

  for (let c = 0; c < BOARD_SIZE; c++) {
    let r = 0;
    while (r < BOARD_SIZE) {
      const cell = board[r][c];
      if (!cell) {
        r++;
        continue;
      }
      let end = r + 1;
      while (end < BOARD_SIZE && board[end][c] && board[end][c].type === cell.type) {
        end++;
      }
      const len = end - r;
      if (len >= 3) {
        const cells = [];
        for (let k = r; k < end; k++) {
          matchedKeys.add(`${k},${c}`);
          cells.push({ r: k, c });
        }
        groups.push({ cells, length: len });
      }
      r = end;
    }
  }

  return { matchedKeys, groups };
}

/**
 * スコア計算（3個=100, 4個=200, 5個以上=350 × コンボ倍率）
 */
export function calculateScore(groups, combo) {
  let base = 0;
  for (const g of groups) {
    if (g.length === 3) base += 100;
    else if (g.length === 4) base += 200;
    else base += 350;
  }
  const multiplier = 1 + (combo - 1) * 0.5;
  return Math.round(base * multiplier);
}

/**
 * マッチしたセルを空にし、上から落下＋新規補充を行う
 */
export function clearAndRefill(board, matchedKeys, pieceCount = DEFAULT_PIECE_COUNT) {
  for (const key of matchedKeys) {
    const [r, c] = key.split(',').map(Number);
    board[r][c] = null;
  }

  const dropMap = new Map();

  for (let c = 0; c < BOARD_SIZE; c++) {
    let writeRow = BOARD_SIZE - 1;

    for (let r = BOARD_SIZE - 1; r >= 0; r--) {
      if (board[r][c] !== null) {
        const piece = board[r][c];
        const dist = writeRow - r;
        if (dist > 0) {
          board[writeRow][c] = piece;
          board[r][c] = null;
          dropMap.set(piece.id, dist);
        }
        writeRow--;
      }
    }

    const missingCount = writeRow + 1;
    for (let r = writeRow; r >= 0; r--) {
      const piece = createPiece(randomType(pieceCount));
      board[r][c] = piece;
      dropMap.set(piece.id, missingCount);
    }
  }

  return dropMap;
}

/**
 * 入れ替えるとマッチになるペア一覧を返す
 */
export function findValidMoves(board) {
  const moves = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (c + 1 < BOARD_SIZE) {
        swapCells(board, r, c, r, c + 1);
        if (findMatches(board).matchedKeys.size > 0) {
          moves.push([
            { r, c },
            { r, c: c + 1 },
          ]);
        }
        swapCells(board, r, c, r, c + 1);
      }
      if (r + 1 < BOARD_SIZE) {
        swapCells(board, r, c, r + 1, c);
        if (findMatches(board).matchedKeys.size > 0) {
          moves.push([
            { r, c },
            { r: r + 1, c },
          ]);
        }
        swapCells(board, r, c, r + 1, c);
      }
    }
  }
  return moves;
}

/**
 * 詰んだときに盤面をシャッフル
 */
export function shuffleBoard(board, pieceCount = DEFAULT_PIECE_COUNT) {
  const types = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      types.push(board[r][c].type);
    }
  }

  for (let attempt = 0; attempt < 60; attempt++) {
    for (let i = types.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [types[i], types[j]] = [types[j], types[i]];
    }

    let idx = 0;
    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        board[r][c] = createPiece(types[idx++]);
      }
    }

    if (
      findMatches(board).matchedKeys.size === 0 &&
      findValidMoves(board).length > 0
    ) {
      return board;
    }
  }

  return createBoard(pieceCount);
}
