/**
 * 《潮蝕協議》純數值聚合與戰鬥計算引擎
 * 嚴格落實 GDD 0.3 / 2.1.1.1 / 第 3 章 / 第 4 章 / 第 10 章 / 附錄 A 上限規範
 */
import { ACCESSORY_MAP, ARMOR_MAP } from '../data/equipment';
import { MODULE_MAP } from '../data/modules';
import { SKILL_NODE_MAP } from '../data/skillTree';
import {
  ARMOR_SLOTS,
  BASE_PLAYER_STATS,
  ELEMENT_PAIR_LOOKUP,
  STAT_CAPS,
  STAT_FLOORS,
  type ArmorSlot,
  type ElementType,
  type PlayerStats,
} from '../data/types';
import { WEAPON_MAP } from '../data/weapons';

export interface EquippedLoadout {
  weaponIds: string[];
  weaponLevels: Record<string, number>;
  armor: Partial<Record<ArmorSlot, { id: string; level: number }>>;
  amulet?: { id: string; level: number };
  ring?: { id: string; level: number };
}

/** 聚合進場基礎屬性 + 長期強化樹 + 裝備 + 局內模組 */
export function computePlayerStats(
  unlockedSkillIds: string[],
  loadout: EquippedLoadout,
  acquiredModules: Record<string, number>,
): PlayerStats {
  const s: PlayerStats = {
    ...BASE_PLAYER_STATS,
    elementPairBonus: {},
  };

  let skillDamagePct = 0;
  let skillMaxHealthPct = 0;
  let skillMoveSpeedPct = 0;
  let skillJumpHeightPct = 0;
  let skillPayloadSizePct = 0;
  let skillCritDamagePct = 0;

  // 1. 長期強化樹（取同組最高階或累計：GDD 3.2–3.6 各階為該線目前總增幅）
  const highestByGroup: Record<string, number> = {};
  for (const id of unlockedSkillIds) {
    const node = SKILL_NODE_MAP[id];
    if (!node?.statDelta) continue;
    const d = node.statDelta;
    if (d.damagePct !== undefined) highestByGroup.damagePct = Math.max(highestByGroup.damagePct ?? 0, d.damagePct);
    if (d.weaponSlots !== undefined) s.weaponSlots = Math.max(s.weaponSlots, d.weaponSlots);
    if (d.critChance !== undefined) highestByGroup.critChance = Math.max(highestByGroup.critChance ?? 0, d.critChance);
    if (d.critDamagePct !== undefined) highestByGroup.critDamagePct = Math.max(highestByGroup.critDamagePct ?? 0, d.critDamagePct);
    if (d.moveSpeedPct !== undefined) highestByGroup.moveSpeedPct = Math.max(highestByGroup.moveSpeedPct ?? 0, d.moveSpeedPct);
    if (d.jumpHeightPct !== undefined) highestByGroup.jumpHeightPct = Math.max(highestByGroup.jumpHeightPct ?? 0, d.jumpHeightPct);
    if (d.maxHealthPct !== undefined) highestByGroup.maxHealthPct = Math.max(highestByGroup.maxHealthPct ?? 0, d.maxHealthPct);
    if (d.armor !== undefined) highestByGroup.armor = Math.max(highestByGroup.armor ?? 0, d.armor);
    if (d.thorns !== undefined) highestByGroup.thorns = Math.max(highestByGroup.thorns ?? 0, d.thorns);
    if (d.heartDropBonus !== undefined) highestByGroup.heartDropBonus = Math.max(highestByGroup.heartDropBonus ?? 0, d.heartDropBonus);
    if (d.healthRegenPct !== undefined) highestByGroup.healthRegenPct = Math.max(highestByGroup.healthRegenPct ?? 0, d.healthRegenPct);
    if (d.lifesteal !== undefined) highestByGroup.lifesteal = Math.max(highestByGroup.lifesteal ?? 0, d.lifesteal);
    if (d.probeLuck !== undefined) highestByGroup.probeLuck = Math.max(highestByGroup.probeLuck ?? 0, d.probeLuck);
    if (d.attackSpeedPct !== undefined) highestByGroup.attackSpeedPct = Math.max(highestByGroup.attackSpeedPct ?? 0, d.attackSpeedPct);
    if (d.attackRange !== undefined) s.attackRange = Math.max(s.attackRange, d.attackRange);
    if (d.payloadSizePct !== undefined) highestByGroup.payloadSizePct = Math.max(highestByGroup.payloadSizePct ?? 0, d.payloadSizePct);
  }

  skillDamagePct = highestByGroup.damagePct ?? 0;
  skillMaxHealthPct = highestByGroup.maxHealthPct ?? 0;
  skillMoveSpeedPct = highestByGroup.moveSpeedPct ?? 0;
  skillJumpHeightPct = highestByGroup.jumpHeightPct ?? 0;
  skillPayloadSizePct = highestByGroup.payloadSizePct ?? 0;
  skillCritDamagePct = highestByGroup.critDamagePct ?? 0;

  s.critChance += highestByGroup.critChance ?? 0;
  s.armor += highestByGroup.armor ?? 0;
  s.thorns += highestByGroup.thorns ?? 0;
  s.heartDropBonus += highestByGroup.heartDropBonus ?? 0;
  s.healthRegenPct += highestByGroup.healthRegenPct ?? 0;
  s.lifesteal += highestByGroup.lifesteal ?? 0;
  s.probeLuck += highestByGroup.probeLuck ?? 0;
  s.attackSpeedPct += highestByGroup.attackSpeedPct ?? 0;

  // 2. 裝備（護甲 + 護符 + 戒指）
  let flatArmorHealth = 0;
  let equipDamagePct = 0;

  for (const slot of ARMOR_SLOTS) {
    const eq = loadout.armor[slot];
    if (!eq) continue;
    const def = ARMOR_MAP[eq.id];
    if (!def) continue;
    const row = def.levels[Math.max(0, Math.min(def.levels.length - 1, eq.level - 1))];
    if (!row) continue;
    flatArmorHealth += row.maxHealth;
    if (row.armor) s.armor += row.armor;
    if (row.evasion) s.evasion += row.evasion;
  }

  for (const acc of [loadout.amulet, loadout.ring]) {
    if (!acc) continue;
    const def = ACCESSORY_MAP[acc.id];
    if (!def) continue;
    const row = def.levels[Math.max(0, Math.min(def.levels.length - 1, acc.level - 1))];
    if (!row) continue;
    equipDamagePct += row.damagePct;
    if (row.critChance) s.critChance += row.critChance;
    if (row.healthRegen) s.healthRegen += row.healthRegen;
    if (row.lifesteal) s.lifesteal += row.lifesteal;
    if (row.attackSpeedPct) s.attackSpeedPct += row.attackSpeedPct;
    if (row.moveSpeed) s.moveSpeedMult += row.moveSpeed;
    if (row.payloadSize) s.payloadSize += row.payloadSize;
  }

  // 3. 局內改造模組（GDD 第 4 章）
  let moduleHealthMultAdd = 0;

  for (const [cardId, count] of Object.entries(acquiredModules)) {
    if (count <= 0) continue;
    const card = MODULE_MAP[cardId];
    if (!card) continue;
    const d = card.delta;

    if (d.armor) s.armor += d.armor * count;
    if (d.attackSpeedPct) s.attackSpeedPct += d.attackSpeedPct * count;
    if (d.critChance) s.critChance += d.critChance * count;
    if (d.critDamage) s.critDamage += d.critDamage * count;
    if (d.damageMult) s.damageMult += d.damageMult * count;
    if (d.maxHealthMult) moduleHealthMultAdd += d.maxHealthMult * count;
    if (d.knockbackResist) s.knockbackResist += d.knockbackResist * count;
    if (d.probeLuck) s.probeLuck += d.probeLuck * count;
    if (d.moveSpeedMult) s.moveSpeedMult += d.moveSpeedMult * count;
    if (d.projectileSpeedMult) s.projectileSpeedMult += d.projectileSpeedMult * count;
    if (d.regenPct) s.healthRegenPct += d.regenPct * count;
    if (d.igniteChance) s.igniteChance += d.igniteChance * count;
    if (d.igniteDamagePct) s.igniteDamagePct += d.igniteDamagePct * count;
    if (d.bossDamagePct) s.bossDamagePct += d.bossDamagePct * count;
    if (d.freezeChance) s.freezeChance += d.freezeChance * count;
    if (d.lifesteal) s.lifesteal += d.lifesteal * count;
    if (d.pierce) s.pierceBonus += d.pierce * count;
    if (d.ricochet) s.ricochetBonus += d.ricochet * count;
    if (d.payloadSize) s.payloadSize += d.payloadSize * count;
    if (d.thorns) s.thorns += d.thorns * count;
    if (d.cacheRecoveryPct) s.cacheRecoveryPct += d.cacheRecoveryPct * count;
    if (d.arcChainChance) s.arcChainChance += d.arcChainChance * count;
    if (d.arcChainTargets) s.arcChainTargets += d.arcChainTargets * count;
    if (d.bonusProjectiles) s.bonusProjectiles += d.bonusProjectiles * count;
    if (d.evasion) s.evasion += d.evasion * count;
    if (d.extraJumps) s.extraJumps += d.extraJumps * count;
    if (d.elementPair) {
      s.elementPairBonus[d.elementPair.pair] =
        (s.elementPairBonus[d.elementPair.pair] ?? 0) + d.elementPair.pct * count;
    }
    if (d.multiSpectrumPct) s.multiSpectrumPerElPct += d.multiSpectrumPct * count;
    if (d.singleSourcePct) s.singleSourceBonusPct += d.singleSourcePct * count;

    if (card.key === 'splitVolley') s.hasSplitVolley = true;
    if (card.key === 'backupCore') s.hasBackupCore = true;
    if (card.key === 'markslayer') s.hasMarkslayer = true;
    if (card.key === 'anchorStance') s.hasAnchorStance = true;
  }

  // 應用倍率合成
  s.maxHealth = Math.round(
    (BASE_PLAYER_STATS.maxHealth + flatArmorHealth) *
      (1 + skillMaxHealthPct / 100) *
      (1 + moduleHealthMultAdd),
  );
  s.damageMult = Number(
    (s.damageMult * (1 + (skillDamagePct + equipDamagePct) / 100)).toFixed(3),
  );
  s.critDamage = Number((s.critDamage * (1 + skillCritDamagePct / 100)).toFixed(3));
  s.moveSpeedMult = Math.max(STAT_FLOORS.moveSpeedMult, Number((s.moveSpeedMult * (1 + skillMoveSpeedPct / 100)).toFixed(3)));
  s.jumpHeight = Number((BASE_PLAYER_STATS.jumpHeight * (1 + skillJumpHeightPct / 100)).toFixed(2));
  s.payloadSize = Math.max(STAT_FLOORS.payloadSize, Number((s.payloadSize * (1 + skillPayloadSizePct / 100)).toFixed(2)));

  // 強制套用 GDD 硬上限
  s.armor = Math.min(STAT_CAPS.armor, Math.max(0, s.armor));
  s.evasion = Math.min(STAT_CAPS.evasion, Math.max(0, s.evasion));
  s.thorns = Math.min(STAT_CAPS.thorns, Math.max(0, s.thorns));
  s.knockbackResist = Math.min(STAT_CAPS.knockbackResist, Math.max(0, s.knockbackResist));
  s.probeLuck = Math.min(STAT_CAPS.probeLuck, Math.max(0, s.probeLuck));
  s.dropLuck = Number((BASE_PLAYER_STATS.dropLuck * (1 + s.probeLuck / 200)).toFixed(2));

  return s;
}

/** 計算武器單次命中最終傷害（含元素聯組、多譜、同源、首領特化、暴擊） */
export function computeHitDamage(params: {
  baseDamage: number;
  weaponElement: ElementType;
  equippedWeaponIds: string[];
  stats: PlayerStats;
  isBoss: boolean;
  rng?: () => number;
}): { damage: number; isCrit: boolean } {
  const { baseDamage, weaponElement, equippedWeaponIds, stats, isBoss, rng = Math.random } = params;

  // 元素聯組加成（GDD 4.7.1）
  const pairKey = ELEMENT_PAIR_LOOKUP[weaponElement];
  const pairPct = stats.elementPairBonus[pairKey] ?? 0;

  // 多譜（不同元素種類數）與同源（2 把以上同元素）
  const elementCounts = new Map<ElementType, number>();
  for (const wid of equippedWeaponIds) {
    const w = WEAPON_MAP[wid];
    if (!w) continue;
    elementCounts.set(w.element, (elementCounts.get(w.element) ?? 0) + 1);
  }
  const distinctElements = elementCounts.size;
  const multiPct = distinctElements * stats.multiSpectrumPerElPct;
  const sameCount = elementCounts.get(weaponElement) ?? 0;
  const singlePct = sameCount >= 2 ? stats.singleSourceBonusPct : 0;

  const bossPct = isBoss ? stats.bossDamagePct : 0;
  const totalBonusMult = 1 + (pairPct + multiPct + singlePct + bossPct) / 100;

  const isCrit = rng() * 100 < stats.critChance;
  const critMult = isCrit ? stats.critDamage : 1;

  const finalDamage = Math.max(1, Math.round(baseDamage * stats.damageMult * totalBonusMult * critMult));
  return { damage: finalDamage, isCrit };
}

/** 計算玩家承受傷害、規避與鍍層減免前反蝕（GDD 0.3 & 3.4.3） */
export function computeIncomingDamage(params: {
  rawDamage: number;
  stats: PlayerStats;
  rng?: () => number;
}): { evaded: boolean; finalDamage: number; thornsReflect: number } {
  const { rawDamage, stats, rng = Math.random } = params;
  if (rng() * 100 < stats.evasion) {
    return { evaded: true, finalDamage: 0, thornsReflect: 0 };
  }
  // 反蝕於鍍層減免前計算（GDD 3.4.3 & 4.3.1.28）
  const thornsReflect = stats.thorns > 0 ? Math.round((rawDamage * stats.thorns) / 100) : 0;
  const reduction = Math.min(STAT_CAPS.armor, stats.armor) / 100;
  const finalDamage = Math.max(1, Math.round(rawDamage * (1 - reduction)));
  return { evaded: false, finalDamage, thornsReflect };
}

/**
 * GDD 11.5.1.6 挑戰修飾符「Half Strength」：傷害／體型／移速／攻速／運氣／經驗獲取全部 ×0.5。
 * - 傷害：damageMult ×0.5
 * - 體型：payloadSize ×0.5（引擎同時把角色模型縮放 ×0.5）
 * - 移速：moveSpeedMult ×0.5
 * - 攻速：attackSpeedPct ×0.5
 * - 運氣：probeLuck 與 dropLuck ×0.5
 * - 經驗獲取：引擎於 XP 拾取時另行 ×0.5
 * 回傳新物件，不改動輸入 stats。
 */
export function applyHalfStrengthStats(stats: PlayerStats): PlayerStats {
  return {
    ...stats,
    damageMult: stats.damageMult * 0.5,
    payloadSize: stats.payloadSize * 0.5,
    moveSpeedMult: stats.moveSpeedMult * 0.5,
    attackSpeedPct: stats.attackSpeedPct * 0.5,
    probeLuck: stats.probeLuck * 0.5,
    dropLuck: stats.dropLuck * 0.5,
  };
}
