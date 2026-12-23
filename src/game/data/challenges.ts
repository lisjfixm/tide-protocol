/**
 * 《潮蝕協議》挑戰修飾符（GDD 11.5.1–11.5.2）
 * 正向修飾符總倍率相乘；負向修飾符僅於指定區域可選，倍率 x0.5。
 * 本原型僅收錄引擎已完整實作效果的修飾符；未收錄項目維持待實作，不臆造效果。
 */
import type { ChestTier } from './types';

export type ChallengeEffect =
  | 'pov_camera'
  | 'half_strength'
  | 'reverse_controls'
  | 'single_weapon'
  | 'double_trouble'
  | 'made_of_glass'
  | 'barebones'
  | 'disable_rocks';

export interface ChallengeDef {
  id: string;
  name: string;
  codeName: string;
  description: string;
  effect: ChallengeEffect;
  /** GDD 11.5 表列總倍率 */
  multiplier: number;
  negative?: boolean;
  /** 負向修飾符綁定區域（GDD 11.5.2） */
  regionId?: string;
}

export const CHALLENGES: readonly ChallengeDef[] = [
  {
    id: 'pov_you',
    name: '第一人稱',
    codeName: 'POV You',
    description: '鏡頭鎖定第一人稱視角',
    effect: 'pov_camera',
    multiplier: 1.1,
  },
  {
    id: 'dizzy_swarm',
    name: '暈眩尸潮',
    codeName: 'Dizzy Swarm',
    description: '移動控制反向（左＝右、前＝後）',
    effect: 'reverse_controls',
    multiplier: 1.1,
  },
  {
    id: 'one_handed',
    name: '單手作戰',
    codeName: 'One Handed',
    description: '只能使用出戰欄首位的一把武器',
    effect: 'single_weapon',
    multiplier: 1.2,
  },
  {
    id: 'half_strength',
    name: '半副身手',
    codeName: 'Half Strength',
    description: '傷害、體型、移速、攻速、運氣、經驗獲取全部 ×0.5',
    effect: 'half_strength',
    multiplier: 1.25,
  },
  {
    id: 'double_trouble',
    name: '雙倍災厄',
    codeName: 'Double Trouble',
    description: '敵人數量、速度、生命、傷害、彈道速度全部 ×2',
    effect: 'double_trouble',
    multiplier: 1.35,
  },
  {
    id: 'made_of_glass',
    name: '玻璃之軀',
    codeName: 'Made of Glass',
    description: '最大生命鎖定 1（1 HP）且無法提升',
    effect: 'made_of_glass',
    multiplier: 1.4,
  },
  {
    id: 'barebones',
    name: '赤手空拳',
    codeName: 'Barebones',
    description: '沒有護甲與裝備加成，僅靠武器存活',
    effect: 'barebones',
    multiplier: 1.5,
  },
  {
    id: 'disable_rocks',
    name: '禁用落石',
    codeName: 'Disable Rocks',
    description: '環境落石災害被禁用（僅地熱深井圖）',
    effect: 'disable_rocks',
    multiplier: 0.5,
    negative: true,
    regionId: 'geothermal_shaft',
  },
];

export const CHALLENGE_MAP: Record<string, ChallengeDef> = Object.fromEntries(
  CHALLENGES.map((c) => [c.id, c]),
);

/** 指定區域可選的挑戰修飾符（區域綁定負向修飾符僅在對應地圖出現） */
export function getAvailableChallenges(regionId: string): ChallengeDef[] {
  return CHALLENGES.filter((c) => !c.regionId || c.regionId === regionId);
}

/** 正規化並取指定區域生效中的挑戰（未知 id、重複、跨區負向一律過濾） */
export function getActiveChallenges(activeIds: readonly string[] | undefined, regionId: string): ChallengeDef[] {
  if (!Array.isArray(activeIds)) return [];
  const seen = new Set<string>();
  const out: ChallengeDef[] = [];
  for (const id of activeIds) {
    if (typeof id !== 'string' || seen.has(id)) continue;
    const def = CHALLENGE_MAP[id];
    if (!def) continue;
    if (def.regionId && def.regionId !== regionId) continue;
    seen.add(id);
    out.push(def);
  }
  return out;
}

/** 計算總掉落倍率（各修飾符相乘；無效／未生效項目忽略） */
export function computeChallengeMultiplier(activeIds: readonly string[] | undefined, regionId: string): number {
  const active = getActiveChallenges(activeIds, regionId);
  return active.reduce((acc, c) => acc * c.multiplier, 1);
}

export function hasChallengeEffect(
  activeIds: readonly string[] | undefined,
  regionId: string,
  effect: ChallengeEffect,
): boolean {
  return getActiveChallenges(activeIds, regionId).some((c) => c.effect === effect);
}

/** 切換單一修飾符（僅限當前區域可選清單；切換後自動剔除跨區殘留） */
export function toggleChallengeId(
  activeIds: readonly string[] | undefined,
  id: string,
  regionId: string,
): string[] {
  const available = new Set(getAvailableChallenges(regionId).map((c) => c.id));
  const current = getActiveChallenges(activeIds, regionId).map((c) => c.id);
  if (!available.has(id)) return current;
  return current.includes(id) ? current.filter((x) => x !== id) : [...current, id];
}

/**
 * 結算掉落倍率套用：信用點四捨五入；補給箱逐項以 floor(n × 倍率) + 小數機率進位，
 * 避免低倍率被無條件抹平。rng 可注入以便單測。
 */
export function applyChallengeRewardMultiplier(
  rewards: { creditsEarned: number; chestsEarned: Partial<Record<ChestTier, number>> },
  multiplier: number,
  rng: () => number = Math.random,
): { creditsEarned: number; chestsEarned: Partial<Record<ChestTier, number>> } {
  const mult = Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1;
  if (Math.abs(mult - 1) < 1e-9) {
    return { creditsEarned: rewards.creditsEarned, chestsEarned: { ...rewards.chestsEarned } };
  }
  const creditsEarned = Math.max(0, Math.round(rewards.creditsEarned * mult));
  const chestsEarned: Partial<Record<ChestTier, number>> = {};
  for (const [tier, rawAmt] of Object.entries(rewards.chestsEarned) as [ChestTier, number][]) {
    const amt = Math.max(0, rawAmt * mult);
    const base = Math.floor(amt);
    const frac = amt - base;
    const rolled = base + (frac > 0 && rng() < frac ? 1 : 0);
    if (rolled > 0) chestsEarned[tier] = rolled;
  }
  return { creditsEarned, chestsEarned };
}