const PREFIX = 'pocket-minigames:';

export const storage = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },

  set(key, value) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // プライベートブラウズ等で保存できない場合は無視
    }
  },

  getHighScore(gameId, mode = 'default') {
    return Number(this.get(`best:${gameId}:${mode}`, 0)) || 0;
  },

  updateHighScore(gameId, mode, score) {
    const prev = this.getHighScore(gameId, mode);
    if (score > prev) {
      this.set(`best:${gameId}:${mode}`, score);
      return { best: score, isNew: true };
    }
    return { best: prev, isNew: false };
  },
};
