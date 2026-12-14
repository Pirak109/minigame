import { storage } from './storage.js';
import { BIRDS, getBirdById } from './data/birds.js';
import { REWARD_TRACK, REPEAT_INTERVAL } from './data/rewards.js';

const STATE_KEY = 'garden-state-v1';

export function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// なかよし度♡1〜♡5に必要な経験値
export const AFFECTION_THRESHOLDS = [0, 20, 50, 90, 140];
export const DAILY_PET_LIMIT = 3;
export const PET_AFFECTION_GAIN = 5;

function getTodayKey() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const DEFAULT_FURNITURE_POS = {
  perch: { x: 8, y: 52 },
  flowerbed: { x: 11, y: 69 },
  birdbath: { x: 26, y: 55 },
  birdhouse: { x: 17, y: 45 },
  lantern: { x: 27, y: 69 },
};

function createInitialState() {
  const starter = BIRDS.find((b) => b.starter) || BIRDS[0];
  return {
    points: 60, // 最初から少しだけポイントを持っておく
    totalPoints: 0, // 累計ポイント（ごほうびバーの進捗・減らない）
    food: 3, // 初期ごはん3回分
    claimedRewards: [], // 受取済みマイルストーンID
    repeatClaimedCount: 0,
    ownedFurniture: [],
    placedFurniture: [],
    furniturePlacements: {}, // { [itemId]: { x: 0..100, y: 45..74 } }
    ownedAccessories: [],
    birds: {
      [starter.id]: {
        unlocked: true,
        affectionExp: 0,
        nickname: '',
        pinned: true,
        activeVariant: starter.variants[0].id,
        unlockedVariants: [starter.variants[0].id],
        accessoryId: null,
      },
    },
    match3Stage: 1,
  };
}

class GameStateManager {
  constructor() {
    this.state = this.load();
    this.listeners = new Set();
  }

  load() {
    const saved = storage.get(STATE_KEY, null);
    const initial = createInitialState();
    if (!saved || typeof saved !== 'object') {
      return initial;
    }
    const merged = {
      ...initial,
      ...saved,
      birds: {
        ...initial.birds,
        ...(saved.birds || {}),
      },
      furniturePlacements: {
        ...(saved.furniturePlacements || {}),
      },
    };
    // 旧セーブデータの placedFurniture を自由座標へ自動マイグレーション
    (merged.placedFurniture || []).forEach((id, idx) => {
      if (!merged.furniturePlacements[id]) {
        merged.furniturePlacements[id] = DEFAULT_FURNITURE_POS[id] || {
          x: Math.min(28, 9 + idx * 5),
          y: 56 + (idx % 2) * 10,
        };
      }
    });
    return merged;
  }

  save() {
    storage.set(STATE_KEY, this.state);
    this.listeners.forEach((fn) => fn(this.state));
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  get() {
    return this.state;
  }

  /**
   * 共通ポイントを加算（所持ポイント＋累計ポイント）
   * ※ 累計ポイントは自動でごほうびバーを進めます
   */
  addPoints(amount, countTowardTrack = true) {
    const gain = Math.max(0, Math.round(amount));
    if (gain <= 0) return { gain: 0, newlyClaimable: 0 };
    const beforeClaimable = this.getClaimableRewards().length;
    this.state.points += gain;
    if (countTowardTrack) {
      this.state.totalPoints += gain;
    }
    this.save();
    const afterClaimable = this.getClaimableRewards().length;
    return {
      gain,
      newlyClaimable: Math.max(0, afterClaimable - beforeClaimable),
    };
  }

  spendPoints(cost) {
    if (this.state.points < cost) return false;
    this.state.points -= cost;
    this.save();
    return true;
  }

  addFood(amount) {
    this.state.food += amount;
    this.save();
  }

  unlockBird(birdId) {
    const def = getBirdById(birdId);
    if (!def) return false;
    if (this.state.birds[birdId]?.unlocked) return false;
    this.state.birds[birdId] = {
      unlocked: true,
      affectionExp: 0,
      nickname: '',
      pinned: false,
      activeVariant: def.variants[0].id,
      unlockedVariants: [def.variants[0].id],
      accessoryId: null,
    };
    this.save();
    return true;
  }

  getUnlockedBirdIds() {
    return BIRDS.filter((b) => this.state.birds[b.id]?.unlocked).map((b) => b.id);
  }

  getBirdState(birdId) {
    return this.state.birds[birdId] || null;
  }

  getAffectionLevel(birdId) {
    const exp = this.state.birds[birdId]?.affectionExp || 0;
    let level = 1;
    for (let i = 1; i < AFFECTION_THRESHOLDS.length; i++) {
      if (exp >= AFFECTION_THRESHOLDS[i]) {
        level = i + 1;
      }
    }
    return level;
  }

  getAffectionProgress(birdId) {
    const exp = this.state.birds[birdId]?.affectionExp || 0;
    const level = this.getAffectionLevel(birdId);
    if (level >= 5) {
      return { level: 5, current: 1, max: 1, percent: 100 };
    }
    const prev = AFFECTION_THRESHOLDS[level - 1];
    const next = AFFECTION_THRESHOLDS[level];
    const current = exp - prev;
    const max = next - prev;
    return {
      level,
      current,
      max,
      percent: Math.min(100, Math.round((current / max) * 100)),
    };
  }

  addAffection(birdId, expGain) {
    const b = this.state.birds[birdId];
    if (!b || !b.unlocked) return { leveledUp: false, level: 1, gained: 0 };
    const prevLevel = this.getAffectionLevel(birdId);
    const prevExp = b.affectionExp || 0;
    b.affectionExp = Math.min(AFFECTION_THRESHOLDS[4], prevExp + expGain);
    this.save();
    const nextLevel = this.getAffectionLevel(birdId);
    return {
      leveledUp: nextLevel > prevLevel,
      level: nextLevel,
      gained: b.affectionExp - prevExp,
    };
  }

  getDailyPetInfo(birdId) {
    const b = this.state.birds[birdId];
    const today = getTodayKey();
    if (!b || b.lastPetDate !== today) {
      return { count: 0, limit: DAILY_PET_LIMIT, remaining: DAILY_PET_LIMIT };
    }
    const count = b.dailyPetCount || 0;
    return {
      count,
      limit: DAILY_PET_LIMIT,
      remaining: Math.max(0, DAILY_PET_LIMIT - count),
    };
  }

  /**
   * なでなで（1羽につき1日 DAILY_PET_LIMIT 回まで好感度アップ）
   */
  petBird(birdId) {
    const b = this.state.birds[birdId];
    if (!b || !b.unlocked) {
      return { gained: false, leveledUp: false, level: 1, count: 0, limit: DAILY_PET_LIMIT };
    }
    const today = getTodayKey();
    if (b.lastPetDate !== today) {
      b.lastPetDate = today;
      b.dailyPetCount = 0;
    }

    if ((b.dailyPetCount || 0) >= DAILY_PET_LIMIT) {
      return {
        gained: false,
        leveledUp: false,
        level: this.getAffectionLevel(birdId),
        count: b.dailyPetCount,
        limit: DAILY_PET_LIMIT,
      };
    }

    b.dailyPetCount = (b.dailyPetCount || 0) + 1;
    const res = this.addAffection(birdId, PET_AFFECTION_GAIN);
    return {
      gained: true,
      leveledUp: res.leveledUp,
      level: res.level,
      count: b.dailyPetCount,
      limit: DAILY_PET_LIMIT,
    };
  }

  feedGardenBirds(birdIds) {
    if (this.state.food <= 0 || birdIds.length === 0) return null;
    this.state.food -= 1;
    const levelUps = [];
    for (const id of birdIds) {
      const res = this.addAffection(id, 10);
      if (res.leveledUp) {
        levelUps.push({ birdId: id, level: res.level });
      }
    }
    // お礼ポイント少し
    const bonusPoints = 10;
    this.state.points += bonusPoints;
    this.save();
    return { levelUps, bonusPoints };
  }

  togglePin(birdId) {
    const b = this.state.birds[birdId];
    if (!b || !b.unlocked) return false;
    b.pinned = !b.pinned;
    this.save();
    return b.pinned;
  }

  setNickname(birdId, nickname) {
    const b = this.state.birds[birdId];
    if (!b || !b.unlocked) return;
    b.nickname = nickname.trim().slice(0, 12);
    this.save();
  }

  unlockVariant(birdId, variantId, cost) {
    const b = this.state.birds[birdId];
    if (!b || !b.unlocked) return false;
    if (b.unlockedVariants.includes(variantId)) {
      b.activeVariant = variantId;
      this.save();
      return true;
    }
    if (!this.spendPoints(cost)) return false;
    b.unlockedVariants.push(variantId);
    b.activeVariant = variantId;
    this.save();
    return true;
  }

  setActiveVariant(birdId, variantId) {
    const b = this.state.birds[birdId];
    if (!b || !b.unlockedVariants.includes(variantId)) return;
    b.activeVariant = variantId;
    this.save();
  }

  setAccessory(birdId, accessoryId) {
    const b = this.state.birds[birdId];
    if (!b || !b.unlocked) return;
    b.accessoryId = accessoryId || null;
    this.save();
  }

  grantFurniture(itemId, autoPlace = true) {
    if (!this.state.ownedFurniture.includes(itemId)) {
      this.state.ownedFurniture.push(itemId);
      if (autoPlace) {
        const defPos = DEFAULT_FURNITURE_POS[itemId] || { x: 16, y: 58 };
        this.placeFurnitureAt(itemId, defPos.x, defPos.y);
      } else {
        this.save();
      }
      return true;
    }
    return false;
  }

  getFurniturePlacement(itemId) {
    return this.state.furniturePlacements?.[itemId] || null;
  }

  placeFurnitureAt(itemId, xPercent, yPercent) {
    if (!this.state.ownedFurniture.includes(itemId)) return false;
    const x = Math.max(3, Math.min(97, Math.round(xPercent * 10) / 10));
    const y = Math.max(44, Math.min(74, Math.round(yPercent * 10) / 10));
    if (!this.state.furniturePlacements) this.state.furniturePlacements = {};
    this.state.furniturePlacements[itemId] = { x, y };
    if (!this.state.placedFurniture.includes(itemId)) {
      this.state.placedFurniture.push(itemId);
    }
    this.save();
    return true;
  }

  removeFurniturePlacement(itemId) {
    if (this.state.furniturePlacements) {
      delete this.state.furniturePlacements[itemId];
    }
    const idx = this.state.placedFurniture.indexOf(itemId);
    if (idx >= 0) {
      this.state.placedFurniture.splice(idx, 1);
    }
    this.save();
  }

  toggleFurniturePlaced(itemId) {
    if (!this.state.ownedFurniture.includes(itemId)) return false;
    if (this.state.placedFurniture.includes(itemId)) {
      this.removeFurniturePlacement(itemId);
      return false;
    } else {
      const defPos = DEFAULT_FURNITURE_POS[itemId] || { x: 16, y: 58 };
      this.placeFurnitureAt(itemId, defPos.x, defPos.y);
      return true;
    }
  }

  grantAccessory(itemId) {
    if (!this.state.ownedAccessories.includes(itemId)) {
      this.state.ownedAccessories.push(itemId);
      this.save();
      return true;
    }
    return false;
  }

  /**
   * 受け取り可能なごほうび一覧
   */
  getClaimableRewards() {
    const total = this.state.totalPoints;
    const claimable = REWARD_TRACK.filter(
      (r) => total >= r.points && !this.state.claimedRewards.includes(r.id)
    );

    const lastTrackPoint = REWARD_TRACK[REWARD_TRACK.length - 1].points;
    if (total > lastTrackPoint) {
      const possibleRepeats = Math.floor((total - lastTrackPoint) / REPEAT_INTERVAL);
      for (let i = this.state.repeatClaimedCount + 1; i <= possibleRepeats; i++) {
        claimable.push({
          id: `repeat-${i}`,
          points: lastTrackPoint + i * REPEAT_INTERVAL,
          type: 'repeat',
          label: 'リピートごほうび（ごはん×3 + 100pt）',
          icon: '🎁',
        });
      }
    }

    return claimable;
  }

  /**
   * 次の未達ごほうび情報（進捗バー表示用）
   */
  getNextMilestone() {
    const total = this.state.totalPoints;
    let prevPoints = 0;
    for (const r of REWARD_TRACK) {
      if (!this.state.claimedRewards.includes(r.id)) {
        const span = Math.max(1, r.points - prevPoints);
        const progress = Math.max(0, Math.min(1, (total - prevPoints) / span));
        return {
          reward: r,
          prevPoints,
          targetPoints: r.points,
          remaining: Math.max(0, r.points - total),
          percent: Math.round(progress * 100),
          ready: total >= r.points,
        };
      }
      prevPoints = r.points;
    }

    // 全達成後はリピート報酬
    const lastTrackPoint = REWARD_TRACK[REWARD_TRACK.length - 1].points;
    const nextIndex = this.state.repeatClaimedCount + 1;
    const targetPoints = lastTrackPoint + nextIndex * REPEAT_INTERVAL;
    const prev = targetPoints - REPEAT_INTERVAL;
    const progress = Math.max(0, Math.min(1, (total - prev) / REPEAT_INTERVAL));
    return {
      reward: {
        id: `repeat-${nextIndex}`,
        points: targetPoints,
        type: 'repeat',
        label: 'ごはん×3 + 100pt',
        icon: '🎁',
      },
      prevPoints: prev,
      targetPoints,
      remaining: Math.max(0, targetPoints - total),
      percent: Math.round(progress * 100),
      ready: total >= targetPoints,
    };
  }

  /**
   * 次の新しい鳥までの進捗情報
   */
  getNextBirdMilestone() {
    return (
      REWARD_TRACK.find(
        (r) => r.type === 'bird' && !this.state.claimedRewards.includes(r.id)
      ) || null
    );
  }

  /**
   * ごほうびを1件受け取る
   */
  claimNextReward() {
    const claimable = this.getClaimableRewards();
    if (claimable.length === 0) return null;
    const reward = claimable[0];

    if (reward.type === 'repeat') {
      this.state.repeatClaimedCount += 1;
      this.state.food += 3;
      this.state.points += 100;
      this.save();
      return { reward, note: 'ごはん×3 と 100pt をゲット！' };
    }

    this.state.claimedRewards.push(reward.id);
    let note = `${reward.label} をゲット！`;

    if (reward.type === 'food') {
      this.state.food += reward.amount;
    } else if (reward.type === 'points') {
      this.state.points += reward.amount;
    } else if (reward.type === 'furniture') {
      const added = this.grantFurniture(reward.itemId, true);
      if (!added) {
        this.state.points += 120;
        note = 'すでに持っていたので 120pt に交換しました！';
      }
    } else if (reward.type === 'accessory') {
      const added = this.grantAccessory(reward.itemId);
      if (!added) {
        this.state.points += 120;
        note = 'すでに持っていたので 120pt に交換しました！';
      }
    } else if (reward.type === 'bird') {
      this.unlockBird(reward.birdId);
      const bird = getBirdById(reward.birdId);
      note = `${bird?.name || '新しい鳥'}がお庭に遊びに来ました！`;
    }

    this.save();
    return { reward, note };
  }

  getMatch3Stage() {
    return this.state.match3Stage || 1;
  }

  advanceMatch3Stage(clearedStage) {
    if (clearedStage >= (this.state.match3Stage || 1)) {
      this.state.match3Stage = clearedStage + 1;
      this.save();
    }
  }
}

export const gameState = new GameStateManager();
