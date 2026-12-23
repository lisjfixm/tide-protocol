/**
 * 《潮蝕協議》補給箱開箱（GDD 第 9 章）與區域結算掉落計算
 */
import { ACCESSORIES, ARMORS, SUPPLY_CHESTS } from '../data/equipment';
import { DIFFICULTIES, REGION_MAP } from '../data/regions';
import type { ChestTier, DifficultyId, Rarity } from '../data/types';
import { WEAPONS } from '../data/weapons';
import { getEnabledWeapons } from './weaponPool';

export interface ChestDropResult {
  kind: 'weapon' | 'armor' | 'amulet' | 'ring';
  id: string;
  name: string;
  rarity: Rarity;
}

/** 依 GDD 9.1.2 常規五箱掉率表抽取單次戰利品 */
export function rollSupplyChest(
  tier: ChestTier,
  rng: () => number = Math.random,
  disabledWeaponIds: readonly string[] = [],
): ChestDropResult {
  // 防禦：未知 tier（異常配置）時以空表走全池首條目退避，避免讀到 undefined 的 dropRates
  const chest = SUPPLY_CHESTS[tier];
  const entries = chest ? (Object.entries(chest.dropRates) as [Rarity, number][]) : [];
  const total = entries.reduce((sum, [, pct]) => sum + pct, 0);

  // 防禦：掉率表為空（異常配置）時退回全池首條目的稀有度，避免取到 undefined
  const fallbackRarity = WEAPONS[0] ?? ARMORS[0] ?? ACCESSORIES[0];
  let pickedRarity: Rarity = fallbackRarity?.rarity ?? 'common';
  if (entries.length > 0) {
    let roll = rng() * total;
    pickedRarity = entries[0][0];
    for (const [rarity, pct] of entries) {
      roll -= pct;
      if (roll <= 0) {
        pickedRarity = rarity;
        break;
      }
    }
  }

  // GDD 11.8.1：停用武器不進入掉落池
  const enabledWeapons = getEnabledWeapons(disabledWeaponIds);

  // 在該稀有度內從武器 / 護甲 / 護符 / 戒指候選池抽選（優先給武器 45%、護甲 25%、護符 15%、戒指 15%）
  let weaponPool = enabledWeapons.filter((w) => w.rarity === pickedRarity);
  let armorPool = ARMORS.filter((a) => a.rarity === pickedRarity);
  let amuletPool = ACCESSORIES.filter((a) => a.kind === 'amulet' && a.rarity === pickedRarity);
  let ringPool = ACCESSORIES.filter((a) => a.kind === 'ring' && a.rarity === pickedRarity);

  // 防禦：該稀有度四個桶位全空時（異常配置或缺項），退回全池任取，避免空指標崩潰
  if (weaponPool.length + armorPool.length + amuletPool.length + ringPool.length === 0) {
    weaponPool = [...enabledWeapons];
    armorPool = ARMORS;
    amuletPool = ACCESSORIES.filter((a) => a.kind === 'amulet');
    ringPool = ACCESSORIES.filter((a) => a.kind === 'ring');
  }

  const rawBuckets: {
    kind: ChestDropResult['kind'];
    weight: number;
    items: { id: string; name: string; rarity: Rarity }[];
  }[] = [
    { kind: 'weapon', weight: weaponPool.length ? 45 : 0, items: weaponPool },
    { kind: 'armor', weight: armorPool.length ? 25 : 0, items: armorPool },
    { kind: 'amulet', weight: amuletPool.length ? 15 : 0, items: amuletPool },
    { kind: 'ring', weight: ringPool.length ? 15 : 0, items: ringPool },
  ];
  const buckets = rawBuckets.filter((b) => b.items.length > 0);
  if (buckets.length === 0) {
    // 最後防線：理論不可達，回傳第一把制式武器避免拋錯
    const fallback = enabledWeapons[0] ?? WEAPONS[0];
    return { kind: 'weapon', id: fallback.id, name: fallback.name, rarity: fallback.rarity };
  }

  const bTotal = buckets.reduce((s, b) => s + b.weight, 0);
  let bRoll = rng() * bTotal;
  let bucket = buckets[0];
  for (const b of buckets) {
    bRoll -= b.weight;
    if (bRoll <= 0) {
      bucket = b;
      break;
    }
  }

  const picked = bucket.items[Math.floor(rng() * bucket.items.length)] ?? bucket.items[0];
  return {
    kind: bucket.kind,
    id: picked.id,
    name: picked.name,
    rarity: picked.rarity,
  };
}

/** 計算區域通關／中途撤離結算獎勵（對齊 GDD 8.1 區域與難度倍率） */
export function computeRunRewards(params: {
  regionId: string;
  difficulty: DifficultyId;
  wavesCleared: number;
  targetWaves: number;
  kills: number;
  victory: boolean;
}): { creditsEarned: number; chestsEarned: Partial<Record<ChestTier, number>> } {
  const region = REGION_MAP[params.regionId];
  const diff = DIFFICULTIES[params.difficulty];
  if (!region || !diff) {
    return { creditsEarned: 0, chestsEarned: {} };
  }

  const progressRatio = params.victory
    ? 1
    : Math.min(0.85, Math.max(0.1, params.wavesCleared / Math.max(1, params.targetWaves)));

  const clearBonusCR = Math.round(region.baseCredits * diff.multiplier * progressRatio);
  const killCR = Math.round(params.kills * (0.4 + region.index * 0.25) * diff.multiplier);
  const creditsEarned = Math.max(params.kills > 0 ? 5 : 0, clearBonusCR + killCR);

  const chestsEarned: Partial<Record<ChestTier, number>> = {};
  for (const [tier, baseAmt] of Object.entries(region.baseChests) as [ChestTier, number][]) {
    const scaled = params.victory
      ? Math.round(baseAmt * diff.multiplier)
      : Math.floor(baseAmt * diff.multiplier * progressRatio * 0.6);
    if (scaled > 0) {
      chestsEarned[tier] = scaled;
    }
  }

  return { creditsEarned, chestsEarned };
}
