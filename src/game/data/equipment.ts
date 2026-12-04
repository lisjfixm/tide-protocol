/**
 * 《潮蝕協議》補給箱（GDD 第 9 章）、護甲／護符／戒指（第 10 章）與職業（第 6 章）
 */
import type { AccessoryDef, ArmorItemDef, ChestDef, ChestTier, ClassDef } from './types';

/** GDD 9.1.1 & 9.1.2 常規五箱與精確掉率 */
export const SUPPLY_CHESTS: Record<ChestTier, ChestDef> = {
  common: {
    tier: 'common',
    name: '制式箱',
    codeName: 'Common Chest',
    costCR: 15,
    dropRates: { common: 80, refined: 20 },
  },
  refined: {
    tier: 'refined',
    name: '精煉箱',
    codeName: 'Rare Chest',
    costCR: 50,
    dropRates: { common: 56, refined: 40, advanced: 4 },
  },
  advanced: {
    tier: 'advanced',
    name: '突入箱',
    codeName: 'Epic Chest',
    costCR: 250,
    dropRates: { common: 26, refined: 45, advanced: 25, elite: 4 },
  },
  elite: {
    tier: 'elite',
    name: '菁英箱',
    codeName: 'Legendary Chest',
    costCR: 2500,
    dropRates: { refined: 15, advanced: 46.5, elite: 33.5, mythic: 5 },
  },
  mythic: {
    tier: 'mythic',
    name: '永續箱',
    codeName: 'Mythic Chest',
    costCR: 25000,
    dropRates: { advanced: 15, elite: 50, mythic: 30, worn: 5 },
  },
};

export const CHEST_ORDER: ChestTier[] = ['common', 'refined', 'advanced', 'elite', 'mythic'];

/** GDD 10.1 護甲（精選六套常規池完整逐級數值） */
export const ARMORS: ArmorItemDef[] = [
  // 制式：鏽蝕合金（Copper）
  {
    id: 'rusted_helmet', setName: '鏽蝕合金', slot: 'helmet', rarity: 'common', name: '鏽蝕合金頭盔',
    levels: [
      { level: 1, maxHealth: 10, upgradeCR: 10, copies: 2 },
      { level: 2, maxHealth: 12, upgradeCR: 15, copies: 4 },
      { level: 3, maxHealth: 17, upgradeCR: 25, copies: 10 },
      { level: 4, maxHealth: 25, upgradeCR: 40, copies: 16 },
      { level: 5, maxHealth: 37, upgradeCR: 60, copies: 32 },
      { level: 6, maxHealth: 57, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'rusted_chest', setName: '鏽蝕合金', slot: 'chest', rarity: 'common', name: '鏽蝕合金胸甲',
    levels: [
      { level: 1, maxHealth: 20, upgradeCR: 0, copies: 2 },
      { level: 2, maxHealth: 22, upgradeCR: 10, copies: 4 },
      { level: 3, maxHealth: 27, upgradeCR: 15, copies: 10 },
      { level: 4, maxHealth: 35, upgradeCR: 25, copies: 16 },
      { level: 5, maxHealth: 47, upgradeCR: 40, copies: 32 },
      { level: 6, maxHealth: 67, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'rusted_legs', setName: '鏽蝕合金', slot: 'legs', rarity: 'common', name: '鏽蝕合金護腿',
    levels: [
      { level: 1, maxHealth: 15, upgradeCR: 0, copies: 2 },
      { level: 2, maxHealth: 17, upgradeCR: 10, copies: 4 },
      { level: 3, maxHealth: 22, upgradeCR: 15, copies: 10 },
      { level: 4, maxHealth: 30, upgradeCR: 25, copies: 16 },
      { level: 5, maxHealth: 42, upgradeCR: 40, copies: 32 },
      { level: 6, maxHealth: 62, upgradeCR: null, copies: null },
    ],
  },
  // 精煉：鍍層鋼（Silver）
  {
    id: 'plated_helmet', setName: '鍍層鋼', slot: 'helmet', rarity: 'refined', name: '鍍層鋼頭盔',
    levels: [
      { level: 1, maxHealth: 30, armor: 0, upgradeCR: 20, copies: 2 },
      { level: 2, maxHealth: 36, armor: 0, upgradeCR: 30, copies: 4 },
      { level: 3, maxHealth: 51, armor: 0, upgradeCR: 45, copies: 10 },
      { level: 4, maxHealth: 75, armor: 0, upgradeCR: 70, copies: 16 },
      { level: 5, maxHealth: 111, armor: 0, upgradeCR: 105, copies: 32 },
      { level: 6, maxHealth: 171, armor: 0, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'plated_chest', setName: '鍍層鋼', slot: 'chest', rarity: 'refined', name: '鍍層鋼胸甲',
    levels: [
      { level: 1, maxHealth: 50, armor: 5, upgradeCR: 20, copies: 2 },
      { level: 2, maxHealth: 56, armor: 5, upgradeCR: 30, copies: 4 },
      { level: 3, maxHealth: 71, armor: 5, upgradeCR: 45, copies: 10 },
      { level: 4, maxHealth: 95, armor: 5, upgradeCR: 70, copies: 16 },
      { level: 5, maxHealth: 131, armor: 5, upgradeCR: 105, copies: 32 },
      { level: 6, maxHealth: 191, armor: 5, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'plated_legs', setName: '鍍層鋼', slot: 'legs', rarity: 'refined', name: '鍍層鋼護腿',
    levels: [
      { level: 1, maxHealth: 40, armor: 3, upgradeCR: 20, copies: 2 },
      { level: 2, maxHealth: 46, armor: 3, upgradeCR: 30, copies: 4 },
      { level: 3, maxHealth: 61, armor: 3, upgradeCR: 45, copies: 10 },
      { level: 4, maxHealth: 85, armor: 3, upgradeCR: 70, copies: 16 },
      { level: 5, maxHealth: 121, armor: 3, upgradeCR: 105, copies: 32 },
      { level: 6, maxHealth: 181, armor: 3, upgradeCR: null, copies: null },
    ],
  },
  // 突入：箔金層（Gold）
  {
    id: 'gold_helmet', setName: '箔金層', slot: 'helmet', rarity: 'advanced', name: '箔金層頭盔',
    levels: [
      { level: 1, maxHealth: 90, armor: 10, upgradeCR: 50, copies: 2 },
      { level: 2, maxHealth: 108, armor: 10, upgradeCR: 75, copies: 4 },
      { level: 3, maxHealth: 153, armor: 10, upgradeCR: 115, copies: 10 },
      { level: 4, maxHealth: 225, armor: 10, upgradeCR: 175, copies: 16 },
      { level: 5, maxHealth: 333, armor: 10, upgradeCR: 265, copies: 32 },
      { level: 6, maxHealth: 513, armor: 10, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'gold_chest', setName: '箔金層', slot: 'chest', rarity: 'advanced', name: '箔金層胸甲',
    levels: [
      { level: 1, maxHealth: 150, upgradeCR: 50, copies: 2 },
      { level: 2, maxHealth: 168, upgradeCR: 75, copies: 4 },
      { level: 3, maxHealth: 213, upgradeCR: 115, copies: 10 },
      { level: 4, maxHealth: 285, upgradeCR: 175, copies: 16 },
      { level: 5, maxHealth: 393, upgradeCR: 265, copies: 32 },
      { level: 6, maxHealth: 573, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'gold_legs', setName: '箔金層', slot: 'legs', rarity: 'advanced', name: '箔金層護腿',
    levels: [
      { level: 1, maxHealth: 120, upgradeCR: 50, copies: 2 },
      { level: 2, maxHealth: 138, upgradeCR: 75, copies: 4 },
      { level: 3, maxHealth: 183, upgradeCR: 115, copies: 10 },
      { level: 4, maxHealth: 255, upgradeCR: 175, copies: 16 },
      { level: 5, maxHealth: 363, upgradeCR: 265, copies: 32 },
      { level: 6, maxHealth: 543, upgradeCR: null, copies: null },
    ],
  },
  // 菁英：鑽晶複合（Diamond）與 仲裁冠冕
  {
    id: 'diamond_helmet', setName: '鑽晶複合', slot: 'helmet', rarity: 'elite', name: '鑽晶複合頭盔',
    levels: [
      { level: 1, maxHealth: 270, upgradeCR: 100, copies: 2 },
      { level: 2, maxHealth: 324, upgradeCR: 150, copies: 4 },
      { level: 3, maxHealth: 459, upgradeCR: 225, copies: 10 },
      { level: 4, maxHealth: 675, upgradeCR: 340, copies: 16 },
      { level: 5, maxHealth: 999, upgradeCR: 510, copies: 32 },
      { level: 6, maxHealth: 1539, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'aegis_crown', setName: '仲裁冠冕', slot: 'helmet', rarity: 'elite', name: '仲裁冠冕',
    levels: [
      { level: 1, maxHealth: 120, armor: 0, evasion: 0, upgradeCR: 100, copies: 2 },
      { level: 2, maxHealth: 155, armor: 4, evasion: 0, upgradeCR: 150, copies: 4 },
      { level: 3, maxHealth: 210, armor: 8, evasion: 2, upgradeCR: 225, copies: 10 },
      { level: 4, maxHealth: 290, armor: 13, evasion: 5, upgradeCR: 340, copies: 16 },
      { level: 5, maxHealth: 405, armor: 18, evasion: 10, upgradeCR: 510, copies: 32 },
      { level: 6, maxHealth: 565, armor: 24, evasion: 18, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'diamond_chest', setName: '鑽晶複合', slot: 'chest', rarity: 'elite', name: '鑽晶複合胸甲',
    levels: [
      { level: 1, maxHealth: 450, upgradeCR: 100, copies: 2 },
      { level: 2, maxHealth: 504, upgradeCR: 150, copies: 4 },
      { level: 3, maxHealth: 639, upgradeCR: 225, copies: 10 },
      { level: 4, maxHealth: 885, upgradeCR: 340, copies: 16 },
      { level: 5, maxHealth: 1179, upgradeCR: 510, copies: 32 },
      { level: 6, maxHealth: 1719, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'diamond_legs', setName: '鑽晶複合', slot: 'legs', rarity: 'elite', name: '鑽晶複合護腿',
    levels: [
      { level: 1, maxHealth: 360, upgradeCR: 100, copies: 2 },
      { level: 2, maxHealth: 414, upgradeCR: 150, copies: 4 },
      { level: 3, maxHealth: 549, upgradeCR: 225, copies: 10 },
      { level: 4, maxHealth: 765, upgradeCR: 340, copies: 16 },
      { level: 5, maxHealth: 1089, upgradeCR: 510, copies: 32 },
      { level: 6, maxHealth: 1629, upgradeCR: null, copies: null },
    ],
  },
  // 永續：翠晶核心（Emerald）
  {
    id: 'emerald_helmet', setName: '翠晶核心', slot: 'helmet', rarity: 'mythic', name: '翠晶核心頭盔',
    levels: [
      { level: 1, maxHealth: 1350, upgradeCR: 250, copies: 2 },
      { level: 2, maxHealth: 1620, upgradeCR: 375, copies: 4 },
      { level: 3, maxHealth: 2295, upgradeCR: 560, copies: 10 },
      { level: 4, maxHealth: 3375, upgradeCR: 850, copies: 16 },
      { level: 5, maxHealth: 4995, upgradeCR: 1270, copies: 32 },
      { level: 6, maxHealth: 7695, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'emerald_chest', setName: '翠晶核心', slot: 'chest', rarity: 'mythic', name: '翠晶核心胸甲',
    levels: [
      { level: 1, maxHealth: 2250, upgradeCR: 250, copies: 2 },
      { level: 2, maxHealth: 2520, upgradeCR: 375, copies: 4 },
      { level: 3, maxHealth: 3195, upgradeCR: 560, copies: 10 },
      { level: 4, maxHealth: 4275, upgradeCR: 850, copies: 16 },
      { level: 5, maxHealth: 5895, upgradeCR: 1270, copies: 32 },
      { level: 6, maxHealth: 8595, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'emerald_legs', setName: '翠晶核心', slot: 'legs', rarity: 'mythic', name: '翠晶核心護腿',
    levels: [
      { level: 1, maxHealth: 1800, upgradeCR: 250, copies: 2 },
      { level: 2, maxHealth: 2070, upgradeCR: 375, copies: 4 },
      { level: 3, maxHealth: 2745, upgradeCR: 560, copies: 10 },
      { level: 4, maxHealth: 3825, upgradeCR: 850, copies: 16 },
      { level: 5, maxHealth: 5445, upgradeCR: 1270, copies: 32 },
      { level: 6, maxHealth: 8145, upgradeCR: null, copies: null },
    ],
  },
  // 破舊（原異質）：赤晶反應堆（Ruby）
  {
    id: 'ruby_helmet', setName: '赤晶反應堆', slot: 'helmet', rarity: 'worn', name: '赤晶反應堆頭盔',
    levels: [
      { level: 1, maxHealth: 4050, upgradeCR: 250, copies: 2 },
      { level: 2, maxHealth: 4860, upgradeCR: 375, copies: 4 },
      { level: 3, maxHealth: 6880, upgradeCR: 560, copies: 10 },
      { level: 4, maxHealth: 10100, upgradeCR: 850, copies: 16 },
      { level: 5, maxHealth: 15000, upgradeCR: 1270, copies: 32 },
      { level: 6, maxHealth: 23100, upgradeCR: null, copies: null },
    ],
  },
];

/** GDD 10.2 護符 & 10.3 戒指 */
export const ACCESSORIES: AccessoryDef[] = [
  {
    id: 'rusted_amulet', kind: 'amulet', rarity: 'common', name: '鏽蝕合金護符',
    levels: [
      { level: 1, damagePct: 3, upgradeCR: 10, copies: 2 },
      { level: 2, damagePct: 6, upgradeCR: 15, copies: 4 },
      { level: 3, damagePct: 10, upgradeCR: 25, copies: 10 },
      { level: 4, damagePct: 15, upgradeCR: 40, copies: 16 },
      { level: 5, damagePct: 21, upgradeCR: 60, copies: 32 },
      { level: 6, damagePct: 28, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'plated_amulet', kind: 'amulet', rarity: 'refined', name: '鍍層鋼護符',
    levels: [
      { level: 1, damagePct: 12, critChance: 0, upgradeCR: 20, copies: 2 },
      { level: 2, damagePct: 18, critChance: 0, upgradeCR: 30, copies: 4 },
      { level: 3, damagePct: 26, critChance: 0, upgradeCR: 45, copies: 10 },
      { level: 4, damagePct: 36, critChance: 2, upgradeCR: 70, copies: 16 },
      { level: 5, damagePct: 49, critChance: 6, upgradeCR: 105, copies: 32 },
      { level: 6, damagePct: 65, critChance: 13, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'gold_amulet', kind: 'amulet', rarity: 'advanced', name: '箔金層護符',
    levels: [
      { level: 1, damagePct: 28, healthRegen: 0, upgradeCR: 50, copies: 2 },
      { level: 2, damagePct: 37, healthRegen: 0, upgradeCR: 75, copies: 4 },
      { level: 3, damagePct: 49, healthRegen: 0, upgradeCR: 115, copies: 10 },
      { level: 4, damagePct: 64, healthRegen: 1, upgradeCR: 175, copies: 16 },
      { level: 5, damagePct: 83, healthRegen: 3, upgradeCR: 265, copies: 32 },
      { level: 6, damagePct: 106, healthRegen: 6, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'diamond_amulet', kind: 'amulet', rarity: 'elite', name: '鑽晶複合護符',
    levels: [
      { level: 1, damagePct: 60, critChance: 0, upgradeCR: 100, copies: 2 },
      { level: 2, damagePct: 80, critChance: 3, upgradeCR: 150, copies: 4 },
      { level: 3, damagePct: 107, critChance: 9, upgradeCR: 225, copies: 10 },
      { level: 4, damagePct: 142, critChance: 19, upgradeCR: 340, copies: 16 },
      { level: 5, damagePct: 187, critChance: 34, upgradeCR: 510, copies: 32 },
      { level: 6, damagePct: 245, critChance: 54, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'emerald_amulet', kind: 'amulet', rarity: 'mythic', name: '翠晶核心護符',
    levels: [
      { level: 1, damagePct: 200, lifesteal: 0, upgradeCR: 250, copies: 2 },
      { level: 2, damagePct: 265, lifesteal: 2, upgradeCR: 375, copies: 4 },
      { level: 3, damagePct: 350, lifesteal: 7, upgradeCR: 560, copies: 10 },
      { level: 4, damagePct: 465, lifesteal: 15, upgradeCR: 850, copies: 16 },
      { level: 5, damagePct: 610, lifesteal: 27, upgradeCR: 1270, copies: 32 },
      { level: 6, damagePct: 800, lifesteal: 43, upgradeCR: null, copies: null },
    ],
  },
  // 戒指
  {
    id: 'rusted_ring', kind: 'ring', rarity: 'common', name: '鏽蝕合金戒指',
    levels: [
      { level: 1, damagePct: 3, upgradeCR: 10, copies: 2 },
      { level: 2, damagePct: 6, upgradeCR: 15, copies: 4 },
      { level: 3, damagePct: 10, upgradeCR: 25, copies: 10 },
      { level: 4, damagePct: 15, upgradeCR: 40, copies: 16 },
      { level: 5, damagePct: 21, upgradeCR: 60, copies: 32 },
      { level: 6, damagePct: 28, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'plated_ring', kind: 'ring', rarity: 'refined', name: '鍍層鋼戒指',
    levels: [
      { level: 1, damagePct: 12, attackSpeedPct: 0, upgradeCR: 20, copies: 2 },
      { level: 2, damagePct: 18, attackSpeedPct: 0, upgradeCR: 30, copies: 4 },
      { level: 3, damagePct: 26, attackSpeedPct: 0, upgradeCR: 45, copies: 10 },
      { level: 4, damagePct: 36, attackSpeedPct: 2, upgradeCR: 70, copies: 16 },
      { level: 5, damagePct: 49, attackSpeedPct: 7, upgradeCR: 105, copies: 32 },
      { level: 6, damagePct: 65, attackSpeedPct: 17, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'gold_ring', kind: 'ring', rarity: 'advanced', name: '箔金層戒指',
    levels: [
      { level: 1, damagePct: 28, moveSpeed: 0, upgradeCR: 50, copies: 2 },
      { level: 2, damagePct: 37, moveSpeed: 0, upgradeCR: 75, copies: 4 },
      { level: 3, damagePct: 49, moveSpeed: 0, upgradeCR: 115, copies: 10 },
      { level: 4, damagePct: 64, moveSpeed: 0.2, upgradeCR: 175, copies: 16 },
      { level: 5, damagePct: 83, moveSpeed: 0.6, upgradeCR: 265, copies: 32 },
      { level: 6, damagePct: 106, moveSpeed: 1.0, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'diamond_ring', kind: 'ring', rarity: 'elite', name: '鑽晶複合戒指',
    levels: [
      { level: 1, damagePct: 60, payloadSize: 0, upgradeCR: 100, copies: 2 },
      { level: 2, damagePct: 80, payloadSize: 0.1, upgradeCR: 150, copies: 4 },
      { level: 3, damagePct: 107, payloadSize: 0.2, upgradeCR: 225, copies: 10 },
      { level: 4, damagePct: 142, payloadSize: 0.4, upgradeCR: 340, copies: 16 },
      { level: 5, damagePct: 187, payloadSize: 0.8, upgradeCR: 510, copies: 32 },
      { level: 6, damagePct: 245, payloadSize: 1.3, upgradeCR: null, copies: null },
    ],
  },
  {
    id: 'emerald_ring', kind: 'ring', rarity: 'mythic', name: '翠晶核心戒指',
    levels: [
      { level: 1, damagePct: 200, attackSpeedPct: 0, upgradeCR: 250, copies: 2 },
      { level: 2, damagePct: 265, attackSpeedPct: 5, upgradeCR: 375, copies: 4 },
      { level: 3, damagePct: 350, attackSpeedPct: 15, upgradeCR: 560, copies: 10 },
      { level: 4, damagePct: 465, attackSpeedPct: 30, upgradeCR: 850, copies: 16 },
      { level: 5, damagePct: 610, attackSpeedPct: 50, upgradeCR: 1270, copies: 32 },
      { level: 6, damagePct: 800, attackSpeedPct: 75, upgradeCR: null, copies: null },
    ],
  },
];

export const ARMOR_MAP: Record<string, ArmorItemDef> = Object.fromEntries(ARMORS.map((a) => [a.id, a]));
export const ACCESSORY_MAP: Record<string, AccessoryDef> = Object.fromEntries(ACCESSORIES.map((a) => [a.id, a]));

/** GDD 第 6 章職業列表 */
export const CLASSES: ClassDef[] = [
  {
    id: 'scavenger',
    name: '拾荒者',
    codeName: 'Scavenger',
    rarity: 'starter',
    costCR: 0,
    skillName: '基礎戰術翻滾',
    skillDesc: '初始職業，無專屬主動技能數值頁；按 Shift 執行短距緊急閃避。',
    cooldownSec: 5,
  },
  {
    id: 'shade_runner',
    name: '疾影特工',
    codeName: 'Shade Runner',
    rarity: 'common',
    costCR: 1000,
    skillName: '疾影突進',
    skillDesc: '向移動方向高速突進 20 格，擺脫包圍圈（1 級冷卻 4 秒）。',
    cooldownSec: 4,
  },
  {
    id: 'wanderer_gunner',
    name: '遊蕩槍手',
    codeName: 'Wanderer Gunner',
    rarity: 'refined',
    costCR: 5000,
    skillName: '快拔齊射',
    skillDesc: '立即無視冷卻觸發一輪全武器齊射（1 級冷卻 12 秒）。',
    cooldownSec: 12,
  },
  {
    id: 'resonance_adept',
    name: '諧波學者',
    codeName: 'Resonance Adept',
    rarity: 'advanced',
    costCR: 50000,
    skillName: '時滯場',
    skillDesc: '使全場感染者減速 50% 持續 4 秒，自身保持全速（1 級冷卻 60 秒）。',
    cooldownSec: 60,
  },
  {
    id: 'frame_operator',
    name: '構件操作員',
    codeName: 'Frame Operator',
    rarity: 'elite',
    costCR: 100000,
    skillName: '哨戒炮塔',
    skillDesc: '於當前位置部署自動射擊的哨戒脈衝，支援清場。',
    cooldownSec: 18,
  },
  {
    id: 'arbiter_support',
    name: '仲裁支援',
    codeName: 'Arbiter Support',
    rarity: 'mythic',
    costCR: 500000,
    skillName: '庇護領域',
    skillDesc: '展開保護領域並回復最大結構值，擊殺時額外回復 1% 結構值。',
    cooldownSec: 20,
  },
];

export const CLASS_MAP: Record<string, ClassDef> = Object.fromEntries(CLASSES.map((c) => [c.id, c]));
