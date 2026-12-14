const PREFIX = 'pocket-minigames:';
const BACKUP_FORMAT = 'hidamari-bird-garden-save';
const BACKUP_VERSION = 1;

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

  /**
   * このアプリの全セーブデータをJSON文字列として書き出す（機種変更用）
   */
  exportBackupJson() {
    const data = {};
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const fullKey = localStorage.key(i);
        if (fullKey && fullKey.startsWith(PREFIX)) {
          const shortKey = fullKey.slice(PREFIX.length);
          data[shortKey] = JSON.parse(localStorage.getItem(fullKey));
        }
      }
    } catch {
      // ignore
    }

    return JSON.stringify(
      {
        format: BACKUP_FORMAT,
        version: BACKUP_VERSION,
        exportedAt: new Date().toISOString(),
        data,
      },
      null,
      2
    );
  },

  /**
   * 書き出したJSON文字列からセーブデータを検証＆復元する
   */
  importBackupJson(jsonText) {
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch {
      return { ok: false, error: 'ファイルの形式が正しくありません（JSONではありません）' };
    }

    if (
      !parsed ||
      parsed.format !== BACKUP_FORMAT ||
      typeof parsed.data !== 'object' ||
      parsed.data === null ||
      Array.isArray(parsed.data)
    ) {
      return { ok: false, error: 'ひだまりバードガーデンのセーブデータではありません' };
    }

    try {
      // 既存のアプリ用キーをいったん消してから復元
      const toRemove = [];
      for (let i = 0; i < localStorage.length; i++) {
        const fullKey = localStorage.key(i);
        if (fullKey && fullKey.startsWith(PREFIX)) {
          toRemove.push(fullKey);
        }
      }
      toRemove.forEach((k) => localStorage.removeItem(k));

      for (const [shortKey, value] of Object.entries(parsed.data)) {
        localStorage.setItem(PREFIX + shortKey, JSON.stringify(value));
      }
      return { ok: true };
    } catch {
      return { ok: false, error: 'ブラウザに保存できませんでした' };
    }
  },
};
