/**
 * 《潮蝕協議》裝備重構評級與配裝診斷引擎（對接強化樹 sys_grading 節點）
 * 純函數計算當前配置之火力、生存、元素協同與強化深度評級，並給出可執行整備建議
 */
import { ACCESSORY_MAP, ARMOR_MAP } from '../data/equipment';
import { SKILL_TREE_NODES } from '../data/skillTree';
import { ARMOR_SLOTS, STAT_CAPS, type ElementType } from '../data/types';
import { getWeaponLevelStats, WEAPON_MAP } from '../data/weapons';
import { getMaxWeaponSlots, profileToLoadout, type MetaProfile } from './metaStore';
import { computePlayerStats } from './stats';

export type LoadoutGrade = 'S' | 'A' | 'B' | 'C' | 'D';

export interface ResonancePair {
  id: string;
  name: string;
  pairLabel: string;
}

export type LoadoutArchetype = 'solo' | 'single_source' | 'multi_spectrum';

/** GDD 4.7.1 元素联组对应（五对共振） */
const ELEMENT_RESONANCE_PAIRS: {
  id: string;
  name: string;
  a: ElementType;
  b: ElementType;
  pairLabel: string;
}[] = [
  { id: 'thermal_gust', name: '炙風', a: 'heat', b: 'wind', pairLabel: '熱 + 風' },
  { id: 'cryo_aqua', name: '冰水聯', a: 'cryo', b: 'aqua', pairLabel: '冷 + 水' },
  { id: 'geo_terra', name: '岩土聯', a: 'geo', b: 'terra', pairLabel: '岩 + 植' },
  { id: 'arc_steel', name: '電弧聯', a: 'arc', b: 'steel', pairLabel: '電 + 鋼' },
  { id: 'null_toxin', name: '暗蝕聯', a: 'null', b: 'toxin', pairLabel: '暗 + 毒' },
];

const ARCHETYPE_META: Record<LoadoutArchetype, { label: string; recommendation: string }> = {
  solo: {
    label: '單武器核心',
    recommendation: '局內優先抓取「單源」模組，或補裝第二把武器解鎖多譜系增傷。',
  },
  single_source: {
    label: '單源純系構築',
    recommendation: '全武器同屬，可完整吃滿「單源」模組大幅倍增輸出。',
  },
  multi_spectrum: {
    label: '多譜系構築',
    recommendation: '武器涵蓋多種元素，可吃「多譜」模組；湊齊聯組元素對可觸發元素共鳴。',
  },
};

export interface LoadoutEvaluation {
  grade: LoadoutGrade;
  score: number;
  offenseScore: number;
  defenseScore: number;
  synergyScore: number;
  metaScore: number;
  distinctElements: ElementType[];
  resonancePairs: ResonancePair[];
  archetype: LoadoutArchetype;
  archetypeLabel: string;
  suggestions: string[];
}

export function evaluateLoadout(profile: MetaProfile): LoadoutEvaluation {
  const loadout = profileToLoadout(profile);
  const stats = computePlayerStats(profile.unlockedSkillIds, loadout, {});
  const maxSlots = getMaxWeaponSlots(profile.unlockedSkillIds);

  // 1. 火力指數（裝備武器總基礎傷害 × 輸出倍率 × 暴擊期望 × 射速）
  let rawWeaponDps = 0;
  const elCounts = new Map<ElementType, number>();
  for (const wid of loadout.weaponIds) {
    const def = WEAPON_MAP[wid];
    if (!def) continue;
    const lv = loadout.weaponLevels[wid] ?? 1;
    const row = getWeaponLevelStats(wid, lv);
    // cooldown 為 null 代表 GDD〔待補〕攻速；此處 0.65 僅為評級防禦估值，不回寫資料層
    const cd = Math.max(0.2, row.cooldown ?? 0.65);
    const projs = Math.max(1, (row.projectiles ?? 1) + stats.bonusProjectiles);
    rawWeaponDps += (row.damage * projs) / cd;
    elCounts.set(def.element, (elCounts.get(def.element) ?? 0) + 1);
  }
  const critExp = 1 + (Math.min(100, stats.critChance) / 100) * (stats.critDamage - 1);
  const effDps = rawWeaponDps * stats.damageMult * critExp * (stats.attackSpeedPct / 100);
  const offenseScore = Math.min(100, Math.round(Math.log10(Math.max(10, effDps)) * 28));

  // 2. 生存指數（有效血量 EHP + 閃避 + 回血）
  const armorMit = 1 - Math.min(STAT_CAPS.armor, stats.armor) / 100;
  const evaMit = 1 - Math.min(STAT_CAPS.evasion, stats.evasion) / 100;
  const ehp = stats.maxHealth / Math.max(0.15, armorMit * evaMit);
  const defenseScore = Math.min(100, Math.round(Math.log10(Math.max(20, ehp)) * 26 + stats.healthRegenPct * 4));

  // 3. 元素協同與槽位利用率
  const slotRatio = loadout.weaponIds.length / Math.max(1, maxSlots);
  const distinctElements = Array.from(elCounts.keys());
  const elSet = new Set(distinctElements);
  const resonancePairs: ResonancePair[] = ELEMENT_RESONANCE_PAIRS.filter(
    (p) => elSet.has(p.a) && elSet.has(p.b),
  ).map(({ id, name, pairLabel }) => ({ id, name, pairLabel }));
  const archetype: LoadoutArchetype =
    loadout.weaponIds.length <= 1
      ? 'solo'
      : distinctElements.length === 1
        ? 'single_source'
        : 'multi_spectrum';
  const archetypeMeta = ARCHETYPE_META[archetype];
  const hasSamePair = Array.from(elCounts.values()).some((c) => c >= 2);
  const synergyScore = Math.min(
    100,
    Math.round(slotRatio * 60 + Math.min(4, distinctElements.length) * 8 + (hasSamePair ? 8 : 0)),
  );

  // 4. 元進度深度（強化樹、護甲／飾品完整度）
  const armorSlotsFilled = ARMOR_SLOTS.filter((s) => Boolean(loadout.armor[s])).length;
  const accFilled = (loadout.amulet ? 1 : 0) + (loadout.ring ? 1 : 0);
  const metaScore = Math.min(
    100,
    Math.round((profile.unlockedSkillIds.length / SKILL_TREE_NODES.length) * 55 + (armorSlotsFilled / ARMOR_SLOTS.length) * 25 + (accFilled / 2) * 20),
  );

  const score = Math.round(offenseScore * 0.35 + defenseScore * 0.3 + synergyScore * 0.15 + metaScore * 0.2);
  const grade: LoadoutGrade =
    score >= 85 ? 'S' : score >= 70 ? 'A' : score >= 54 ? 'B' : score >= 38 ? 'C' : 'D';

  const suggestions: string[] = [];
  if (loadout.weaponIds.length < maxSlots) {
    const unequippedOwned = Object.keys(profile.ownedWeapons).filter(
      (id) => !profile.equippedWeaponIds.includes(id),
    );
    if (unequippedOwned.length > 0) {
      suggestions.push(`尚有 ${maxSlots - loadout.weaponIds.length} 個閒置武器槽，建議立刻掛載庫存武器。`);
    } else {
      suggestions.push(`武器槽尚餘 ${maxSlots - loadout.weaponIds.length} 格，可開啟補給箱擴充軍械。`);
    }
  }

  // 檢查是否有可升級的已持有護甲或飾品
  for (const [aid, d] of Object.entries(profile.ownedArmors)) {
    const def = ARMOR_MAP[aid];
    const row = def?.levels[Math.max(0, Math.min(def.levels.length - 1, d.level - 1))];
    if (def && row && row.upgradeCR !== null && row.copies !== null && d.copies >= row.copies && profile.credits >= row.upgradeCR) {
      suggestions.push(`「${def.name}」份數與信用點已足夠，可立即強化至 Lv.${d.level + 1}。`);
      break;
    }
  }
  for (const [accId, d] of Object.entries(profile.ownedAccessories)) {
    const def = ACCESSORY_MAP[accId];
    const row = def?.levels[Math.max(0, Math.min(def.levels.length - 1, d.level - 1))];
    if (def && row && row.upgradeCR !== null && row.copies !== null && d.copies >= row.copies && profile.credits >= row.upgradeCR) {
      suggestions.push(`「${def.name}」可強化至 Lv.${d.level + 1} 以直接提升全域輸出。`);
      break;
    }
  }

  if (armorSlotsFilled < ARMOR_SLOTS.length) {
    suggestions.push(`戰術護甲僅穿戴 ${armorSlotsFilled}/${ARMOR_SLOTS.length} 部位，補齊空槽可顯著拉高有效結構值。`);
  }
  if (!profile.unlockedSkillIds.includes('core_hub')) {
    suggestions.push('尚未免費啟動「強化樹核心」，前往長期強化樹即可 0 CR 啟用四向脈絡。');
  }
  suggestions.push(`${archetypeMeta.label}：${archetypeMeta.recommendation}`);
  if (resonancePairs.length > 0) {
    suggestions.push(`已觸發元素共鳴：${resonancePairs.map((p) => p.name).join('、')}。`);
  }
  if (suggestions.length === 0) {
    suggestions.push('目前配裝結構完整，建議挑戰更高難度戰區或累積 CR 解鎖高階強化節點。');
  }

  return {
    grade,
    score,
    offenseScore,
    defenseScore,
    synergyScore,
    metaScore,
    distinctElements,
    resonancePairs,
    archetype,
    archetypeLabel: archetypeMeta.label,
    suggestions: suggestions.slice(0, 4),
  };
}
