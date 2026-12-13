/**
 * ミニゲーム一覧レジストリ
 * 新しいミニゲームを追加するときは、games/ 以下にフォルダを作ってここに追加します。
 */
export const GAMES = [
  {
    id: 'match3',
    title: 'Candy Pop 3',
    subtitle: '3マッチパズル',
    description: '同じピースを3つ以上揃えて消す、定番の連鎖パズル。手数アタックとエンドレスで遊べます。',
    icon: '🍬',
    thumbBg: 'linear-gradient(135deg, #ff7aa8, #ffb36b)',
    tags: ['手数アタック', 'エンドレス'],
    status: 'ready',
    load: () => import('../games/match3/index.js'),
  },
  {
    id: 'coming-soon-1',
    title: 'Next Minigame',
    subtitle: '準備中',
    description: '次のミニゲーム（ブロックパズルやウォーターソートなど）をここに追加予定です。',
    icon: '🧩',
    thumbBg: 'linear-gradient(135deg, #cbd5e1, #e2e8f0)',
    tags: ['Coming Soon'],
    status: 'soon',
  },
];
