/**
 * 《潮蝕協議》96 項可追蹤戰術里程碑系統（6 大分類 × 16 項）
 * 提供長期進度目標、成就獎勵 CR 回收與生涯檔案追蹤，零干擾戰鬥主視場
 */
import { REGIONS } from './regions';
import type { MilestoneCategory, MilestoneDef } from './types';
import type { MetaProfile } from '../logic/metaStore';

export const MILESTONE_CATEGORY_LABEL: Record<MilestoneCategory, string> = {
  combat: '尸潮殲滅',
  regions: '戰區壓制',
  arsenal: '軍械收藏',
  gear: '裝備整備',
  growth: '強化與補給',
  mastery: '戰術精通',
};

export const MILESTONE_CATEGORY_ORDER: MilestoneCategory[] = [
  'combat',
  'regions',
  'arsenal',
  'gear',
  'growth',
  'mastery',
];

export interface MilestoneProgress extends MilestoneDef {
  current: number;
  completed: boolean;
  claimed: boolean;
  claimable: boolean;
}

interface InternalMilestone extends MilestoneDef {
  measure: (profile: MetaProfile) => number;
}

function getMaxWeaponLevel(profile: MetaProfile): number {
  let maxLv = 0;
  for (const w of Object.values(profile.ownedWeapons)) {
    if (w.level > maxLv) maxLv = w.level;
  }
  return maxLv;
}

function getMaxArmorLevel(profile: MetaProfile): number {
  let maxLv = 0;
  for (const a of Object.values(profile.ownedArmors)) {
    if (a.level > maxLv) maxLv = a.level;
  }
  return maxLv;
}

function getMaxAccessoryLevel(profile: MetaProfile): number {
  let maxLv = 0;
  for (const a of Object.values(profile.ownedAccessories)) {
    if (a.level > maxLv) maxLv = a.level;
  }
  return maxLv;
}

const COMBAT_MILESTONES: InternalMilestone[] = [
  { id: 'c_kills_10', category: 'combat', title: '初次清剿', description: '累計擊殺 10 名感染者', target: 10, rewardCR: 15, measure: (p) => p.lifetimeStats.totalKills },
  { id: 'c_kills_50', category: 'combat', title: '防線哨兵', description: '累計擊殺 50 名感染者', target: 50, rewardCR: 30, measure: (p) => p.lifetimeStats.totalKills },
  { id: 'c_kills_150', category: 'combat', title: '外圍清道夫', description: '累計擊殺 150 名感染者', target: 150, rewardCR: 60, measure: (p) => p.lifetimeStats.totalKills },
  { id: 'c_kills_400', category: 'combat', title: '街區淨化者', description: '累計擊殺 400 名感染者', target: 400, rewardCR: 120, measure: (p) => p.lifetimeStats.totalKills },
  { id: 'c_kills_1000', category: 'combat', title: '千尸斬', description: '累計擊殺 1,000 名感染者', target: 1000, rewardCR: 250, measure: (p) => p.lifetimeStats.totalKills },
  { id: 'c_kills_2500', category: 'combat', title: '潮蝕粉碎者', description: '累計擊殺 2,500 名感染者', target: 2500, rewardCR: 500, measure: (p) => p.lifetimeStats.totalKills },
  { id: 'c_kills_5000', category: 'combat', title: '亡潮收割機', description: '累計擊殺 5,000 名感染者', target: 5000, rewardCR: 1000, measure: (p) => p.lifetimeStats.totalKills },
  { id: 'c_kills_10000', category: 'combat', title: '萬骸終結者', description: '累計擊殺 10,000 名感染者', target: 10000, rewardCR: 2500, measure: (p) => p.lifetimeStats.totalKills },
  { id: 'c_elites_1', category: 'combat', title: '精英獵手 I', description: '累計擊殺 1 名精英變異感染者', target: 1, rewardCR: 25, measure: (p) => p.lifetimeStats.elitesKilled },
  { id: 'c_elites_10', category: 'combat', title: '精英獵手 II', description: '累計擊殺 10 名精英變異感染者', target: 10, rewardCR: 80, measure: (p) => p.lifetimeStats.elitesKilled },
  { id: 'c_elites_35', category: 'combat', title: '精英獵手 III', description: '累計擊殺 35 名精英變異感染者', target: 35, rewardCR: 220, measure: (p) => p.lifetimeStats.elitesKilled },
  { id: 'c_elites_100', category: 'combat', title: '畸變剋星', description: '累計擊殺 100 名精英變異感染者', target: 100, rewardCR: 650, measure: (p) => p.lifetimeStats.elitesKilled },
  { id: 'c_boss_1', category: 'combat', title: '首領討伐 I', description: '累計擊殺 1 名區域首領', target: 1, rewardCR: 50, measure: (p) => p.lifetimeStats.bossesKilled },
  { id: 'c_boss_5', category: 'combat', title: '首領討伐 II', description: '累計擊殺 5 名區域首領', target: 5, rewardCR: 180, measure: (p) => p.lifetimeStats.bossesKilled },
  { id: 'c_boss_20', category: 'combat', title: '首領討伐 III', description: '累計擊殺 20 名區域首領', target: 20, rewardCR: 600, measure: (p) => p.lifetimeStats.bossesKilled },
  { id: 'c_dmg_100k', category: 'combat', title: '火力傾瀉', description: '累計造成 100,000 點總傷害', target: 100000, rewardCR: 450, measure: (p) => p.lifetimeStats.totalDamageDealt },
];

const REGION_MILESTONES: InternalMilestone[] = [
  ...REGIONS.map((r, idx): InternalMilestone => ({
    id: `r_clear_${r.id}`,
    category: 'regions',
    title: `收復：${r.name}`,
    description: `於任意難度通關「${r.name}」全部 ${r.targetWaves} 尸潮`,
    target: 1,
    rewardCR: Math.round(40 * Math.pow(1.65, idx)),
    measure: (p) => (p.clearedRegions.includes(r.id) ? 1 : 0),
  })),
  ...REGIONS.map((r, idx): InternalMilestone => ({
    id: `r_nm_${r.id}`,
    category: 'regions',
    title: `噩夢壓制：${r.name}`,
    description: `於噩夢難度（2x）通關「${r.name}」`,
    target: 1,
    rewardCR: Math.round(90 * Math.pow(1.75, idx)),
    measure: (p) => (p.lifetimeStats.clearedNightmareRegions.includes(r.id) ? 1 : 0),
  })),
];

const ARSENAL_MILESTONES: InternalMilestone[] = [
  { id: 'a_own_3', category: 'arsenal', title: '初具規模', description: '武器庫持有 3 種不同武器', target: 3, rewardCR: 30, measure: (p) => Object.keys(p.ownedWeapons).length },
  { id: 'a_own_5', category: 'arsenal', title: '戰術軍火庫', description: '武器庫持有 5 種不同武器', target: 5, rewardCR: 65, measure: (p) => Object.keys(p.ownedWeapons).length },
  { id: 'a_own_8', category: 'arsenal', title: '武裝整備官', description: '武器庫持有 8 種不同武器', target: 8, rewardCR: 140, measure: (p) => Object.keys(p.ownedWeapons).length },
  { id: 'a_own_12', category: 'arsenal', title: '重裝收藏家', description: '武器庫持有 12 種不同武器', target: 12, rewardCR: 320, measure: (p) => Object.keys(p.ownedWeapons).length },
  { id: 'a_own_15', category: 'arsenal', title: '末世軍火商', description: '武器庫持有 15 種不同武器', target: 15, rewardCR: 650, measure: (p) => Object.keys(p.ownedWeapons).length },
  { id: 'a_own_18', category: 'arsenal', title: '全軍械制霸', description: '集齊全部 18 種自動武器原型', target: 18, rewardCR: 1500, measure: (p) => Object.keys(p.ownedWeapons).length },
  { id: 'a_lv_2', category: 'arsenal', title: '武器調校 II', description: '將任意一把武器強化至 Lv.2', target: 2, rewardCR: 20, measure: getMaxWeaponLevel },
  { id: 'a_lv_3', category: 'arsenal', title: '武器調校 III', description: '將任意一把武器強化至 Lv.3', target: 3, rewardCR: 45, measure: getMaxWeaponLevel },
  { id: 'a_lv_5', category: 'arsenal', title: '精密改裝 V', description: '將任意一把武器強化至 Lv.5', target: 5, rewardCR: 120, measure: getMaxWeaponLevel },
  { id: 'a_lv_7', category: 'arsenal', title: '高階武裝 VII', description: '將任意一把武器強化至 Lv.7', target: 7, rewardCR: 280, measure: getMaxWeaponLevel },
  { id: 'a_lv_9', category: 'arsenal', title: '超頻武裝 IX', description: '將任意一把武器強化至 Lv.9', target: 9, rewardCR: 650, measure: getMaxWeaponLevel },
  { id: 'a_lv_11', category: 'arsenal', title: '終極鍛造 XI', description: '將任意一把武器強化至最高階 Lv.11', target: 11, rewardCR: 1600, measure: getMaxWeaponLevel },
  { id: 'a_eq_3', category: 'arsenal', title: '三槽滿載', description: '同時掛載 3 把自動武器出戰', target: 3, rewardCR: 25, measure: (p) => p.equippedWeaponIds.length },
  { id: 'a_eq_4', category: 'arsenal', title: '四槽擴編', description: '同時掛載 4 把自動武器出戰', target: 4, rewardCR: 120, measure: (p) => p.equippedWeaponIds.length },
  { id: 'a_eq_5', category: 'arsenal', title: '五槽火力網', description: '同時掛載 5 把自動武器出戰', target: 5, rewardCR: 350, measure: (p) => p.equippedWeaponIds.length },
  { id: 'a_eq_6', category: 'arsenal', title: '六槽全開', description: '同時掛載 6 把自動武器出戰', target: 6, rewardCR: 900, measure: (p) => p.equippedWeaponIds.length },
];

const GEAR_MILESTONES: InternalMilestone[] = [
  { id: 'g_arm_2', category: 'gear', title: '基礎防護', description: '持有 2 件不同戰術護甲', target: 2, rewardCR: 25, measure: (p) => Object.keys(p.ownedArmors).length },
  { id: 'g_arm_5', category: 'gear', title: '裝甲整補', description: '持有 5 件不同戰術護甲', target: 5, rewardCR: 90, measure: (p) => Object.keys(p.ownedArmors).length },
  { id: 'g_arm_10', category: 'gear', title: '重甲收藏家', description: '持有 10 件不同戰術護甲', target: 10, rewardCR: 260, measure: (p) => Object.keys(p.ownedArmors).length },
  { id: 'g_arm_16', category: 'gear', title: '全套裝甲庫', description: '持有 16 件戰術護甲', target: 16, rewardCR: 900, measure: (p) => Object.keys(p.ownedArmors).length },
  { id: 'g_arm_lv2', category: 'gear', title: '護甲強化 II', description: '將任意護甲升級至 Lv.2', target: 2, rewardCR: 35, measure: getMaxArmorLevel },
  { id: 'g_arm_lv4', category: 'gear', title: '護甲強化 IV', description: '將任意護甲升級至 Lv.4', target: 4, rewardCR: 160, measure: getMaxArmorLevel },
  { id: 'g_arm_lv6', category: 'gear', title: '滿階裝甲 VI', description: '將任意護甲升級至滿級 Lv.6', target: 6, rewardCR: 600, measure: getMaxArmorLevel },
  { id: 'g_acc_1', category: 'gear', title: '首枚飾品', description: '持有 1 件護符或戒指', target: 1, rewardCR: 30, measure: (p) => Object.keys(p.ownedAccessories).length },
  { id: 'g_acc_4', category: 'gear', title: '飾品整備', description: '持有 4 件不同護符或戒指', target: 4, rewardCR: 120, measure: (p) => Object.keys(p.ownedAccessories).length },
  { id: 'g_acc_8', category: 'gear', title: '核心飾品庫', description: '持有 8 件不同護符或戒指', target: 8, rewardCR: 380, measure: (p) => Object.keys(p.ownedAccessories).length },
  { id: 'g_acc_lv2', category: 'gear', title: '飾品淬煉 II', description: '將任意護符或戒指升級至 Lv.2', target: 2, rewardCR: 45, measure: getMaxAccessoryLevel },
  { id: 'g_acc_lv4', category: 'gear', title: '飾品淬煉 IV', description: '將任意護符或戒指升級至 Lv.4', target: 4, rewardCR: 200, measure: getMaxAccessoryLevel },
  { id: 'g_acc_lv6', category: 'gear', title: '極致飾品 VI', description: '將任意護符或戒指升級至滿級 Lv.6', target: 6, rewardCR: 750, measure: getMaxAccessoryLevel },
  { id: 'g_cls_2', category: 'gear', title: '雙職專精', description: '解鎖 2 名行動職業', target: 2, rewardCR: 150, measure: (p) => p.unlockedClasses.length },
  { id: 'g_cls_4', category: 'gear', title: '多面特工', description: '解鎖 4 名行動職業', target: 4, rewardCR: 600, measure: (p) => p.unlockedClasses.length },
  { id: 'g_cls_6', category: 'gear', title: '全職業授權', description: '解鎖全部 6 名行動職業', target: 6, rewardCR: 2500, measure: (p) => p.unlockedClasses.length },
];

const GROWTH_MILESTONES: InternalMilestone[] = [
  { id: 's_node_1', category: 'growth', title: '協議啟動', description: '於長期強化樹解鎖 1 個節點', target: 1, rewardCR: 15, measure: (p) => p.unlockedSkillIds.length },
  { id: 's_node_5', category: 'growth', title: '神經擴充 I', description: '於長期強化樹解鎖 5 個節點', target: 5, rewardCR: 40, measure: (p) => p.unlockedSkillIds.length },
  { id: 's_node_15', category: 'growth', title: '神經擴充 II', description: '於長期強化樹解鎖 15 個節點', target: 15, rewardCR: 120, measure: (p) => p.unlockedSkillIds.length },
  { id: 's_node_30', category: 'growth', title: '神經擴充 III', description: '於長期強化樹解鎖 30 個節點', target: 30, rewardCR: 320, measure: (p) => p.unlockedSkillIds.length },
  { id: 's_node_50', category: 'growth', title: '強化樹架構師', description: '於長期強化樹解鎖 50 個節點', target: 50, rewardCR: 850, measure: (p) => p.unlockedSkillIds.length },
  { id: 's_node_70', category: 'growth', title: '全樹滿貫', description: '解鎖全部 71 個已開放強化樹節點', target: 71, rewardCR: 2400, measure: (p) => p.unlockedSkillIds.length },
  { id: 's_chest_1', category: 'growth', title: '初次解碼', description: '累計開啟 1 個補給箱', target: 1, rewardCR: 15, measure: (p) => p.lifetimeStats.chestsOpened },
  { id: 's_chest_5', category: 'growth', title: '物資回收員', description: '累計開啟 5 個補給箱', target: 5, rewardCR: 45, measure: (p) => p.lifetimeStats.chestsOpened },
  { id: 's_chest_15', category: 'growth', title: '空投常客', description: '累計開啟 15 個補給箱', target: 15, rewardCR: 110, measure: (p) => p.lifetimeStats.chestsOpened },
  { id: 's_chest_40', category: 'growth', title: '軍需大戶', description: '累計開啟 40 個補給箱', target: 40, rewardCR: 300, measure: (p) => p.lifetimeStats.chestsOpened },
  { id: 's_chest_100', category: 'growth', title: '百箱解碼王', description: '累計開啟 100 個補給箱', target: 100, rewardCR: 900, measure: (p) => p.lifetimeStats.chestsOpened },
  { id: 's_cr_500', category: 'growth', title: '第一桶金', description: '累計獲得 500 信用點（CR）', target: 500, rewardCR: 40, measure: (p) => p.lifetimeStats.totalCredits },
  { id: 's_cr_2500', category: 'growth', title: '資源充沛', description: '累計獲得 2,500 信用點（CR）', target: 2500, rewardCR: 120, measure: (p) => p.lifetimeStats.totalCredits },
  { id: 's_cr_10000', category: 'growth', title: '後勤巨擘', description: '累計獲得 10,000 信用點（CR）', target: 10000, rewardCR: 360, measure: (p) => p.lifetimeStats.totalCredits },
  { id: 's_cr_50000', category: 'growth', title: '黑市大亨', description: '累計獲得 50,000 信用點（CR）', target: 50000, rewardCR: 1000, measure: (p) => p.lifetimeStats.totalCredits },
  { id: 's_cr_200000', category: 'growth', title: '協議贊助商', description: '累計獲得 200,000 信用點（CR）', target: 200000, rewardCR: 3000, measure: (p) => p.lifetimeStats.totalCredits },
];

const MASTERY_MILESTONES: InternalMilestone[] = [
  { id: 'm_runs_1', category: 'mastery', title: '首次部署', description: '完成 1 次戰區出擊行動', target: 1, rewardCR: 20, measure: (p) => p.lifetimeStats.runs },
  { id: 'm_runs_5', category: 'mastery', title: '熟練特遣', description: '累計完成 5 次戰區出擊行動', target: 5, rewardCR: 50, measure: (p) => p.lifetimeStats.runs },
  { id: 'm_runs_15', category: 'mastery', title: '前線老兵', description: '累計完成 15 次戰區出擊行動', target: 15, rewardCR: 140, measure: (p) => p.lifetimeStats.runs },
  { id: 'm_runs_40', category: 'mastery', title: '不屈戰線', description: '累計完成 40 次戰區出擊行動', target: 40, rewardCR: 420, measure: (p) => p.lifetimeStats.runs },
  { id: 'm_win_1', category: 'mastery', title: '首戰告捷', description: '累計取得 1 次防線壓制勝利', target: 1, rewardCR: 45, measure: (p) => p.lifetimeStats.victories },
  { id: 'm_win_5', category: 'mastery', title: '常勝特勤', description: '累計取得 5 次防線壓制勝利', target: 5, rewardCR: 150, measure: (p) => p.lifetimeStats.victories },
  { id: 'm_win_15', category: 'mastery', title: '潮蝕克星', description: '累計取得 15 次防線壓制勝利', target: 15, rewardCR: 480, measure: (p) => p.lifetimeStats.victories },
  { id: 'm_win_30', category: 'mastery', title: '傳奇指揮官', description: '累計取得 30 次防線壓制勝利', target: 30, rewardCR: 1200, measure: (p) => p.lifetimeStats.victories },
  { id: 'm_wave_5', category: 'mastery', title: '站穩腳跟', description: '單局抵達第 5 尸潮', target: 5, rewardCR: 25, measure: (p) => p.lifetimeStats.highestWave },
  { id: 'm_wave_10', category: 'mastery', title: '十潮生還', description: '單局抵達第 10 尸潮', target: 10, rewardCR: 70, measure: (p) => p.lifetimeStats.highestWave },
  { id: 'm_wave_15', category: 'mastery', title: '十五潮激戰', description: '單局抵達第 15 尸潮', target: 15, rewardCR: 200, measure: (p) => p.lifetimeStats.highestWave },
  { id: 'm_wave_20', category: 'mastery', title: '深潮極限', description: '單局抵達第 20 尸潮', target: 20, rewardCR: 550, measure: (p) => p.lifetimeStats.highestWave },
  { id: 'm_streak_10', category: 'mastery', title: '火力連擊 I', description: '單局達成 10 連殺動能', target: 10, rewardCR: 30, measure: (p) => p.lifetimeStats.maxKillStreak },
  { id: 'm_streak_25', category: 'mastery', title: '火力連擊 II', description: '單局達成 25 連殺動能', target: 25, rewardCR: 90, measure: (p) => p.lifetimeStats.maxKillStreak },
  { id: 'm_streak_50', category: 'mastery', title: '無雙清場', description: '單局達成 50 連殺動能', target: 50, rewardCR: 260, measure: (p) => p.lifetimeStats.maxKillStreak },
  { id: 'm_streak_100', category: 'mastery', title: '百連斬狂潮', description: '單局達成 100 連殺動能', target: 100, rewardCR: 800, measure: (p) => p.lifetimeStats.maxKillStreak },
];

const ALL_INTERNAL_MILESTONES: InternalMilestone[] = [
  ...COMBAT_MILESTONES,
  ...REGION_MILESTONES,
  ...ARSENAL_MILESTONES,
  ...GEAR_MILESTONES,
  ...GROWTH_MILESTONES,
  ...MASTERY_MILESTONES,
];

export const MILESTONES: MilestoneDef[] = ALL_INTERNAL_MILESTONES.map(
  ({ measure: _measure, ...def }) => def,
);

export const MILESTONE_MAP: Record<string, MilestoneDef> = Object.fromEntries(
  MILESTONES.map((m) => [m.id, m]),
);

/** 依當前存檔即時評估全數 96 項里程碑進度與可領取狀態 */
export function evaluateMilestones(profile: MetaProfile): MilestoneProgress[] {
  const claimedSet = new Set(profile.claimedMilestoneIds ?? []);
  return ALL_INTERNAL_MILESTONES.map((m) => {
    const raw = m.measure(profile);
    const current = Math.max(0, Math.min(m.target, Math.floor(raw)));
    const completed = current >= m.target;
    const claimed = claimedSet.has(m.id);
    return {
      id: m.id,
      category: m.category,
      title: m.title,
      description: m.description,
      target: m.target,
      rewardCR: m.rewardCR,
      current,
      completed,
      claimed,
      claimable: completed && !claimed,
    };
  });
}

export function countClaimableMilestones(profile: MetaProfile): number {
  return evaluateMilestones(profile).filter((m) => m.claimable).length;
}
