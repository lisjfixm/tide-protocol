/**
 * 《潮蝕協議》補給箱開箱（GDD 第 9 章）與區域結算掉落計算
 */
import { ACCESSORIES, ARMORS, SUPPLY_CHESTS } from '../data/equipment';
import { DIFFICULTIES, REGION_MAP } from '../data/regions';
import type { ChestTier, DifficultyId, Rarity } from '../data/types';
import { WEAPONS } from '../data/weapons';

export interface ChestDropResult {
  kind: 'weapon' | 'armor' | 'amulet' | 'ring';
  id: string;
  name: string;
  rarity: Rarity;
}

/** 依 GDD 9.1.2 常規五箱掉率表抽取單次戰利品 */
export function rollSupplyChest(tier: ChestTier, rng: () => number = Math.random): ChestDropResult {
  const chest = SUPPLY_CHESTS[tier];
  const entries = Object.entries(chest.dropRates) as [Rarity, number][];
  const total = entries.reduce((sum, [, pct]) => sum + pct, 0);

  let roll = rng() * total;
  let pickedRarity: Rarity = entries[0][0];
  for (const [rarity, pct] of entries) {
    roll -= pct;
    if (roll <= 0) {
      pickedRarity = rarity;
      break;
    }
  }

  // 在該稀有度內從武器 / 護甲 / 護符 / 戒指候選池抽選（優先給武器 45%、護甲 25%、護符 15%、戒指 15%）
  const weaponPool = WEAPONS.filter((w) => w.rarity === pickedRarity);
  const armorPool = ARMORS.filter((a) => a.rarity === pickedRarity);
  const amuletPool = ACCESSORIES.filter((a) => a.kind === 'amulet' && a.rarity === pickedRarity);
  const ringPool = ACCESSORIES.filter((a) => a.kind === 'ring' && a.rarity === pickedRarity);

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
  const buckets = rawBuckets.filter((b) => b.weight > 0);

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
