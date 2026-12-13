/**
 * ミニゲーム一覧レジストリ
 * 新しいミニゲームを追加するときは、games/ 以下にフォルダを作ってここに追加します。
 */
export const GAMES = [
  {
    id: 'match3',
    title: 'Candy Pop 3',
    subtitle: '3マッチパズル',
    description: 'ステージ攻略・60秒タイムアタック・30手アタック・のんびりモードで共通ポイントを貯めよう！',
    icon: '🍬',
    thumbBg: 'linear-gradient(135deg, #ff7aa8, #ffb36b)',
    tags: ['ステージ', '60秒', '30手', 'のんびり'],
    status: 'ready',
    load: () => import('../games/match3/index.js'),
  },
  {
    id: 'coming-soon-1',
    title: 'Next Minigame',
    subtitle: '準備中',
    description: '2本目のミニゲーム（ブロックパズルやウォーターソート等）を追加しても同じお庭ポイントが貯まります。',
    icon: '🧩',
    thumbBg: 'linear-gradient(135deg, #cbd5e1, #e2e8f0)',
    tags: ['Coming Soon'],
    status: 'soon',
  },
];
