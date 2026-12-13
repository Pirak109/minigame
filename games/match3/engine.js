export const BOARD_SIZE = 8;
export const PIECE_COUNT = 6;
export const DEFAULT_MOVES = 30;

let nextPieceId = 1;

function createPiece(type) {
  return {
    id: nextPieceId++,
    type,
  };
}

function randomType() {
  return Math.floor(Math.random() * PIECE_COUNT);
}

/**
 * 初期マッチがなく、かつ有効手が1つ以上ある8x8盤面を生成
 */
export function createBoard() {
  for (let attempt = 0; attempt < 50; attempt++) {
    const board = Array.from({ length: BOARD_SIZE }, () =>
      Array(BOARD_SIZE).fill(null)
    );

    for (let r = 0; r < BOARD_SIZE; r++) {
      for (let c = 0; c < BOARD_SIZE; c++) {
        let type;
        let guard = 0;
        do {
          type = randomType();
          guard++;
        } while (
          guard < 20 &&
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

  // 万一のフォールバック
  const board = Array.from({ length: BOARD_SIZE }, () =>
    Array.from({ length: BOARD_SIZE }, () => createPiece(randomType()))
  );
  return shuffleBoard(board);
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
 * 戻り値: { matchedKeys: Set<'r,c'>, groups: Array<{ cells: Array<{r,c}>, length: number }> }
 */
export function findMatches(board) {
  const matchedKeys = new Set();
  const groups = [];

  // 横方向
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

  // 縦方向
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
 * 戻り値: 落下したピースの移動量マップ Map<pieceId, dropRows>
 */
export function clearAndRefill(board, matchedKeys) {
  for (const key of matchedKeys) {
    const [r, c] = key.split(',').map(Number);
    board[r][c] = null;
  }

  const dropMap = new Map();

  for (let c = 0; c < BOARD_SIZE; c++) {
    let writeRow = BOARD_SIZE - 1;

    // 既存ピースを下へ詰める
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

    // 空いた上部に新規ピースを補充
    const missingCount = writeRow + 1;
    for (let r = writeRow; r >= 0; r--) {
      const piece = createPiece(randomType());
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
      // 右と入れ替え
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
      // 下と入れ替え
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
 * 詰んだときに盤面をシャッフル（初期マッチなし＆有効手ありになるまで）
 */
export function shuffleBoard(board) {
  const types = [];
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      types.push(board[r][c].type);
    }
  }

  for (let attempt = 0; attempt < 60; attempt++) {
    // Fisher-Yates シャッフル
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

  return createBoard();
}
