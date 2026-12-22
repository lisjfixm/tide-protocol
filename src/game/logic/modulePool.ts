/**
 * 《潮蝕協議》附錄 A 自擬改造模組抽池引擎（完全對齊附錄 A.1–A.7）
 * - 兩層決策：先抽稀有度檔位權重，再於該檔位內按單卡權重抽卡
 * - 偵測度（上限 150%）僅作用於第一層檔位權重，係數：0 / 0.3 / 0.7 / 1.2 / 2.0
 * - 等級門檻：1-4 制式/精煉；5+ 突入；10+ 菁英；15+ 永續（且須偵測度 >= 60%）
 * - 保底：連續 5 次未出突入+ → 突入權重 x2；連續 8 次未出菁英+ → 菁英權重 x2
 * - 制式核心三項（輸出/結構值/射速）檔內權重 1.3
 * - 偵測度卡自衰減：每已持有 1 張，後續偵測度卡檔內權重 x0.7^n
 * - 後期退出曲線：緩存回收 / 御風 / 機動於 10-14 級 x0.5，15+ 級權重歸 0
 * - Unstackable 已擁有即移出池子；滿上限屬性卡退出池子；三選項禁止重複
 */
import { MODULE_CARDS } from '../data/modules';
import {
  STAT_CAPS,
  type ModuleCardDef,
  type ModuleRarity,
  type PlayerStats,
} from '../data/types';

export const BASE_TIER_WEIGHTS: Record<ModuleRarity, number> = {
  common: 55,
  refined: 28,
  advanced: 12,
  elite: 4.5,
  mythic: 0.5,
};

export const LUCK_TIER_COEFFS: Record<ModuleRarity, number> = {
  common: 0,
  refined: 0.3,
  advanced: 0.7,
  elite: 1.2,
  mythic: 2.0,
};

export interface ModulePoolState {
  level: number;
  stats: PlayerStats;
  acquiredModules: Record<string, number>;
  disabledCardIds?: Set<string>;
  missesSinceAdvanced: number;
  missesSinceElite: number;
}

/** 計算附錄 A 第一層各稀有度檔位調整後權重 */
export function computeTierWeights(state: ModulePoolState): Record<ModuleRarity, number> {
  const luckRatio = Math.min(STAT_CAPS.probeLuck, Math.max(0, state.stats.probeLuck ?? 0)) / 100;
  const w: Record<ModuleRarity, number> = {
    common: BASE_TIER_WEIGHTS.common * (1 + luckRatio * LUCK_TIER_COEFFS.common),
    refined: BASE_TIER_WEIGHTS.refined * (1 + luckRatio * LUCK_TIER_COEFFS.refined),
    advanced: state.level >= 5
      ? BASE_TIER_WEIGHTS.advanced * (1 + luckRatio * LUCK_TIER_COEFFS.advanced)
      : 0,
    elite: state.level >= 10
      ? BASE_TIER_WEIGHTS.elite * (1 + luckRatio * LUCK_TIER_COEFFS.elite)
      : 0,
    // A.5.3 永續門檻：須同時滿足 15 級且偵測度 >= 60%
    mythic: state.level >= 15 && (state.stats.probeLuck ?? 0) >= 60
      ? BASE_TIER_WEIGHTS.mythic * (1 + luckRatio * LUCK_TIER_COEFFS.mythic)
      : 0,
  };

  // A.5.2 保底：只抬權重，不與偵測度疊成額外乘算之外的改表
  if (w.advanced > 0 && state.missesSinceAdvanced >= 5) {
    w.advanced += BASE_TIER_WEIGHTS.advanced;
  }
  if (w.elite > 0 && state.missesSinceElite >= 8) {
    w.elite += BASE_TIER_WEIGHTS.elite;
  }

  return w;
}

/** 檢查卡牌是否因上限、不可疊加、手動禁用或後期退出而被排除 */
export function getCardIntraWeight(card: ModuleCardDef, state: ModulePoolState): number {
  if (state.disabledCardIds?.has(card.id)) return 0;

  // A.4.3 Unstackable 規則：同 key 一旦擁有即不可再抽
  if (!card.stackable) {
    const ownedSameKey = Object.entries(state.acquiredModules).some(([id, cnt]) => {
      if (cnt <= 0) return false;
      const owned = MODULE_CARDS.find((c) => c.id === id);
      return owned?.key === card.key;
    });
    if (ownedSameKey) return 0;
  }

  // A.6 硬上限排除
  if (card.key === 'armor' && (state.stats.armor ?? 0) >= STAT_CAPS.armor) return 0;
  if (card.key === 'thorns' && (state.stats.thorns ?? 0) >= STAT_CAPS.thorns) return 0;
  if (card.key === 'knockbackResist' && (state.stats.knockbackResist ?? 0) >= STAT_CAPS.knockbackResist) return 0;
  if (card.key === 'windSheer' && (state.stats.evasion ?? 0) >= STAT_CAPS.evasion) return 0;
  if (card.key === 'probeLuck' && (state.stats.probeLuck ?? 0) >= STAT_CAPS.probeLuck) return 0;

  // 基礎權重 1.0；A.4.2 制式核心三項權重 1.3
  let weight = 1.0;
  if (
    card.rarity === 'common' &&
    (card.key === 'damageMult' || card.key === 'maxHealthMult' || card.key === 'attackSpeed')
  ) {
    weight = 1.3;
  }

  // A.4.5 偵測度卡自衰減（0.7^n）
  if (card.key === 'probeLuck') {
    let ownedLuckCards = 0;
    for (const [id, cnt] of Object.entries(state.acquiredModules)) {
      if (cnt > 0 && MODULE_CARDS.find((c) => c.id === id)?.key === 'probeLuck') ownedLuckCards += cnt;
    }
    weight *= Math.pow(0.7, ownedLuckCards);
  }

  // A.5.5 後期退出曲線（緩存回收、御風、機動：10-14 級 x0.5，15+ 級歸 0）
  if (card.key === 'cacheRecovery' || card.key === 'windSheer' || card.key === 'moveSpeed') {
    if (state.level >= 15) return 0;
    if (state.level >= 10) weight *= 0.5;
  }

  return weight;
}

function pickWeighted<T>(items: { item: T; weight: number }[], rng: () => number): T | null {
  let total = 0;
  for (const entry of items) {
    if (entry.weight > 0) total += entry.weight;
  }
  if (total <= 0) return null;
  let roll = rng() * total;
  for (const entry of items) {
    if (entry.weight <= 0) continue;
    roll -= entry.weight;
    if (roll <= 0) return entry.item;
  }
  return items[items.length - 1]?.item ?? null;
}

/** 抽取 3 張不重複改造模組選項並回傳更新後的保底計數 */
export function rollModuleChoices(
  state: ModulePoolState,
  count = 3,
  rng: () => number = Math.random,
): {
  choices: ModuleCardDef[];
  nextMissesSinceAdvanced: number;
  nextMissesSinceElite: number;
} {
  const tierWeights = computeTierWeights(state);
  const chosen: ModuleCardDef[] = [];
  const chosenIds = new Set<string>();

  for (let i = 0; i < count; i++) {
    // 計算仍有候選卡的檔位
    const availableTiers: { item: ModuleRarity; weight: number }[] = [];
    for (const rarity of ['common', 'refined', 'advanced', 'elite', 'mythic'] as ModuleRarity[]) {
      const tw = tierWeights[rarity];
      if (tw <= 0) continue;
      const hasCandidate = MODULE_CARDS.some(
        (c) => c.rarity === rarity && !chosenIds.has(c.id) && getCardIntraWeight(c, state) > 0,
      );
      if (hasCandidate) {
        availableTiers.push({ item: rarity, weight: tw });
      }
    }

    const pickedRarity = pickWeighted(availableTiers, rng);
    if (!pickedRarity) break;

    const candidates = MODULE_CARDS.filter(
      (c) => c.rarity === pickedRarity && !chosenIds.has(c.id),
    )
      .map((item) => ({ item, weight: getCardIntraWeight(item, state) }))
      .filter((e) => e.weight > 0);

    const card = pickWeighted(candidates, rng);
    if (!card) break;
    chosen.push(card);
    chosenIds.add(card.id);
  }

  const hasAdvancedPlus = chosen.some(
    (c) => c.rarity === 'advanced' || c.rarity === 'elite' || c.rarity === 'mythic',
  );
  const hasElitePlus = chosen.some((c) => c.rarity === 'elite' || c.rarity === 'mythic');

  return {
    choices: chosen,
    nextMissesSinceAdvanced: hasAdvancedPlus ? 0 : state.missesSinceAdvanced + 1,
    nextMissesSinceElite: hasElitePlus ? 0 : state.missesSinceElite + 1,
  };
}

// ==================== GDD 11.8.2 持久化升級卡池過濾 ====================
/** 各稀有度最低可抽卡池（GDD 11.8.2 表列），低於此值不得再排除 */
export const MODULE_POOL_MIN: Record<ModuleRarity, number> = {
  common: 8,
  refined: 15,
  advanced: 12,
  elite: 10,
  mythic: 10,
};

const MODULE_ID_SET = new Set(MODULE_CARDS.map((c) => c.id));
const MODULE_BY_RARITY: Record<ModuleRarity, ModuleCardDef[]> = {
  common: MODULE_CARDS.filter((c) => c.rarity === 'common'),
  refined: MODULE_CARDS.filter((c) => c.rarity === 'refined'),
  advanced: MODULE_CARDS.filter((c) => c.rarity === 'advanced'),
  elite: MODULE_CARDS.filter((c) => c.rarity === 'elite'),
  mythic: MODULE_CARDS.filter((c) => c.rarity === 'mythic'),
};

/** 正規化排除清單：僅保留目錄內 id、去重，且每稀有度排除數不超過 (總數 − 最低池) */
export function sanitizeDisabledModuleIds(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  const disabledByRarity: Record<ModuleRarity, number> = {
    common: 0,
    refined: 0,
    advanced: 0,
    elite: 0,
    mythic: 0,
  };
  for (const id of raw) {
    if (typeof id !== 'string' || !MODULE_ID_SET.has(id) || seen.has(id)) continue;
    const card = MODULE_CARDS.find((c) => c.id === id);
    if (!card) continue;
    const maxDisabled = Math.max(0, MODULE_BY_RARITY[card.rarity].length - MODULE_POOL_MIN[card.rarity]);
    if (disabledByRarity[card.rarity] >= maxDisabled) continue;
    seen.add(id);
    disabledByRarity[card.rarity] += 1;
    out.push(id);
  }
  return out;
}

export function getModulePoolStatus(disabledIds: readonly string[] | undefined): Record<
  ModuleRarity,
  { total: number; disabled: number; available: number; min: number }
> {
  const clean = sanitizeDisabledModuleIds(disabledIds);
  const disabledSet = new Set(clean);
  const out = {} as Record<ModuleRarity, { total: number; disabled: number; available: number; min: number }>;
  for (const rarity of ['common', 'refined', 'advanced', 'elite', 'mythic'] as ModuleRarity[]) {
    const total = MODULE_BY_RARITY[rarity].length;
    const disabled = MODULE_BY_RARITY[rarity].filter((c) => disabledSet.has(c.id)).length;
    out[rarity] = { total, disabled, available: total - disabled, min: MODULE_POOL_MIN[rarity] };
  }
  return out;
}

/** 切換單張卡牌的永久排除狀態；已達該稀有度最低池時拒絕再排除 */
export function toggleDisabledModuleId(
  disabledIds: readonly string[] | undefined,
  cardId: string,
): { ok: boolean; ids: string[] } {
  const clean = sanitizeDisabledModuleIds(disabledIds);
  if (!MODULE_ID_SET.has(cardId)) return { ok: false, ids: clean };
  if (clean.includes(cardId)) {
    return { ok: true, ids: clean.filter((id) => id !== cardId) };
  }
  const card = MODULE_CARDS.find((c) => c.id === cardId);
  if (!card) return { ok: false, ids: clean };
  const status = getModulePoolStatus(clean)[card.rarity];
  if (status.available <= status.min) {
    return { ok: false, ids: clean };
  }
  return { ok: true, ids: [...clean, cardId] };
}
