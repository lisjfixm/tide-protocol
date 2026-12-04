/**
 * 《潮蝕協議》長期強化樹（GDD 第 3 章）
 * 中心樞紐 + 四向主幹（右攻擊、下機動、左防禦、上向上）+ 攻擊子樹
 * 其餘四子樹（回收 / 終局亡潮 / 重構評級 / 模組）與跳躍力 IV 費用依 GDD 保留〔待補〕
 */
import type { SkillNodeDef } from './types';

export const SKILL_TREE_NODES: SkillNodeDef[] = [
  // 中心樞紐
  {
    id: 'core_hub',
    branch: 'center',
    group: '中心樞紐',
    name: '強化樹核心',
    effectLabel: '解鎖長期強化樹（免費）',
    costCR: 0,
    prereqId: null,
  },

  // ==================== 3.2 右·攻擊線 ====================
  { id: 'dmg_1', branch: 'right', group: '輸出', name: '輸出 I', effectLabel: '輸出 +8%', costCR: 10, prereqId: 'core_hub', statDelta: { damagePct: 8 } },
  { id: 'dmg_2', branch: 'right', group: '輸出', name: '輸出 II', effectLabel: '輸出 +20%', costCR: 100, prereqId: 'dmg_1', statDelta: { damagePct: 20 } },
  { id: 'dmg_3', branch: 'right', group: '輸出', name: '輸出 III', effectLabel: '輸出 +35%', costCR: 300, prereqId: 'dmg_2', statDelta: { damagePct: 35 } },
  { id: 'dmg_4', branch: 'right', group: '輸出', name: '輸出 IV', effectLabel: '輸出 +55%', costCR: 800, prereqId: 'dmg_3', statDelta: { damagePct: 55 } },
  { id: 'dmg_5', branch: 'right', group: '輸出', name: '輸出 V', effectLabel: '輸出 +100%', costCR: 2500, prereqId: 'dmg_4', statDelta: { damagePct: 100 } },
  { id: 'dmg_6', branch: 'right', group: '輸出', name: '輸出 VI', effectLabel: '輸出 +150%', costCR: 7500, prereqId: 'dmg_5', statDelta: { damagePct: 150 } },
  { id: 'dmg_7', branch: 'right', group: '輸出', name: '輸出 VII', effectLabel: '輸出 +220%', costCR: 20000, prereqId: 'dmg_6', statDelta: { damagePct: 220 } },
  { id: 'dmg_8', branch: 'right', group: '輸出', name: '輸出 VIII', effectLabel: '輸出 +300%', costCR: 60000, prereqId: 'dmg_7', statDelta: { damagePct: 300 } },
  { id: 'dmg_9', branch: 'right', group: '輸出', name: '輸出 IX', effectLabel: '輸出 +400%', costCR: 180000, prereqId: 'dmg_8', statDelta: { damagePct: 400 } },
  { id: 'dmg_10', branch: 'right', group: '輸出', name: '輸出 X', effectLabel: '輸出 +550%（滿級）', costCR: 540000, prereqId: 'dmg_9', maxRank: true, statDelta: { damagePct: 550 } },

  { id: 'slot_1', branch: 'right', group: '武器槽', name: '武器槽 I', effectLabel: '武器槽增至 4', costCR: 1000, prereqId: 'dmg_2', statDelta: { weaponSlots: 4 } },
  { id: 'slot_2', branch: 'right', group: '武器槽', name: '武器槽 II', effectLabel: '武器槽增至 5', costCR: 10000, prereqId: 'slot_1', statDelta: { weaponSlots: 5 } },
  { id: 'slot_3', branch: 'right', group: '武器槽', name: '武器槽 III', effectLabel: '武器槽增至 6（滿級）', costCR: 150000, prereqId: 'slot_2', maxRank: true, statDelta: { weaponSlots: 6 } },

  { id: 'crit_c_1', branch: 'right', group: '暴擊率', name: '暴擊率 I', effectLabel: '暴擊率 +3%', costCR: 500, prereqId: 'dmg_2', statDelta: { critChance: 3 } },
  { id: 'crit_c_2', branch: 'right', group: '暴擊率', name: '暴擊率 II', effectLabel: '暴擊率 +5%', costCR: 1500, prereqId: 'crit_c_1', statDelta: { critChance: 5 } },
  { id: 'crit_c_3', branch: 'right', group: '暴擊率', name: '暴擊率 III', effectLabel: '暴擊率 +8%（滿級）', costCR: 5000, prereqId: 'crit_c_2', maxRank: true, statDelta: { critChance: 8 } },

  { id: 'crit_d_1', branch: 'right', group: '暴擊傷害', name: '暴擊傷害 I', effectLabel: '暴擊傷害 +15%', costCR: 6000, prereqId: 'crit_c_3', statDelta: { critDamagePct: 15 } },
  { id: 'crit_d_2', branch: 'right', group: '暴擊傷害', name: '暴擊傷害 II', effectLabel: '暴擊傷害 +35%', costCR: 12000, prereqId: 'crit_d_1', statDelta: { critDamagePct: 35 } },
  { id: 'crit_d_3', branch: 'right', group: '暴擊傷害', name: '暴擊傷害 III', effectLabel: '暴擊傷害 +60%', costCR: 24000, prereqId: 'crit_d_2', statDelta: { critDamagePct: 60 } },
  { id: 'crit_d_4', branch: 'right', group: '暴擊傷害', name: '暴擊傷害 IV', effectLabel: '暴擊傷害 +100%（滿級）', costCR: 72000, prereqId: 'crit_d_3', maxRank: true, statDelta: { critDamagePct: 100 } },

  // ==================== 3.3 下·機動線 ====================
  { id: 'spd_1', branch: 'down', group: '機動速度', name: '機動 I', effectLabel: '機動速度 +15%', costCR: 8, prereqId: 'core_hub', statDelta: { moveSpeedPct: 15 } },
  { id: 'spd_2', branch: 'down', group: '機動速度', name: '機動 II', effectLabel: '機動速度 +30%', costCR: 100, prereqId: 'spd_1', statDelta: { moveSpeedPct: 30 } },
  { id: 'spd_3', branch: 'down', group: '機動速度', name: '機動 III', effectLabel: '機動速度 +45%', costCR: 300, prereqId: 'spd_2', statDelta: { moveSpeedPct: 45 } },
  { id: 'spd_4', branch: 'down', group: '機動速度', name: '機動 IV', effectLabel: '機動速度 +60%', costCR: 800, prereqId: 'spd_3', statDelta: { moveSpeedPct: 60 } },
  { id: 'spd_5', branch: 'down', group: '機動速度', name: '機動 V', effectLabel: '機動速度 +80%（滿級）', costCR: 2500, prereqId: 'spd_4', maxRank: true, statDelta: { moveSpeedPct: 80 } },

  { id: 'jmp_1', branch: 'down', group: '跳躍力', name: '跳躍力 I', effectLabel: '跳躍力 +20%', costCR: 50, prereqId: 'spd_1', statDelta: { jumpHeightPct: 20 } },
  { id: 'jmp_2', branch: 'down', group: '跳躍力', name: '跳躍力 II', effectLabel: '跳躍力 +30%', costCR: 200, prereqId: 'jmp_1', statDelta: { jumpHeightPct: 30 } },
  { id: 'jmp_3', branch: 'down', group: '跳躍力', name: '跳躍力 III', effectLabel: '跳躍力 +45%', costCR: 600, prereqId: 'jmp_2', statDelta: { jumpHeightPct: 45 } },
  { id: 'jmp_4', branch: 'down', group: '跳躍力', name: '跳躍力 IV', effectLabel: '跳躍力 +65%（滿級 · 費用〔待補〕）', costCR: null, prereqId: 'jmp_3', maxRank: true, statDelta: { jumpHeightPct: 65 } },

  // ==================== 3.4 左·防禦線 ====================
  { id: 'hp_1', branch: 'left', group: '結構值', name: '結構值 I', effectLabel: '結構值 +10%', costCR: 10, prereqId: 'core_hub', statDelta: { maxHealthPct: 10 } },
  { id: 'hp_2', branch: 'left', group: '結構值', name: '結構值 II', effectLabel: '結構值 +20%', costCR: 50, prereqId: 'hp_1', statDelta: { maxHealthPct: 20 } },
  { id: 'hp_3', branch: 'left', group: '結構值', name: '結構值 III', effectLabel: '結構值 +35%', costCR: 150, prereqId: 'hp_2', statDelta: { maxHealthPct: 35 } },
  { id: 'hp_4', branch: 'left', group: '結構值', name: '結構值 IV', effectLabel: '結構值 +50%', costCR: 750, prereqId: 'hp_3', statDelta: { maxHealthPct: 50 } },
  { id: 'hp_5', branch: 'left', group: '結構值', name: '結構值 V', effectLabel: '結構值 +65%', costCR: 2250, prereqId: 'hp_4', statDelta: { maxHealthPct: 65 } },
  { id: 'hp_6', branch: 'left', group: '結構值', name: '結構值 VI', effectLabel: '結構值 +85%', costCR: 6500, prereqId: 'hp_5', statDelta: { maxHealthPct: 85 } },
  { id: 'hp_7', branch: 'left', group: '結構值', name: '結構值 VII', effectLabel: '結構值 +105%', costCR: 20000, prereqId: 'hp_6', statDelta: { maxHealthPct: 105 } },
  { id: 'hp_8', branch: 'left', group: '結構值', name: '結構值 VIII', effectLabel: '結構值 +125%（滿級）', costCR: 60000, prereqId: 'hp_7', maxRank: true, statDelta: { maxHealthPct: 125 } },

  { id: 'arm_1', branch: 'left', group: '鍍層', name: '鍍層 I', effectLabel: '防禦 +6%', costCR: 100, prereqId: 'hp_2', statDelta: { armor: 6 } },
  { id: 'arm_2', branch: 'left', group: '鍍層', name: '鍍層 II', effectLabel: '防禦 +12%', costCR: 750, prereqId: 'arm_1', statDelta: { armor: 12 } },
  { id: 'arm_3', branch: 'left', group: '鍍層', name: '鍍層 III', effectLabel: '防禦 +20%（滿級）', costCR: 2000, prereqId: 'arm_2', maxRank: true, statDelta: { armor: 20 } },

  { id: 'thrn_1', branch: 'left', group: '反蝕', name: '反蝕 I', effectLabel: '反射 10% 受擊傷害', costCR: 4000, prereqId: 'arm_3', statDelta: { thorns: 10 } },
  { id: 'thrn_2', branch: 'left', group: '反蝕', name: '反蝕 II', effectLabel: '反射 20% 受擊傷害', costCR: 9000, prereqId: 'thrn_1', statDelta: { thorns: 20 } },
  { id: 'thrn_3', branch: 'left', group: '反蝕', name: '反蝕 III', effectLabel: '反射 30% 受擊傷害（滿級）', costCR: 20000, prereqId: 'thrn_2', maxRank: true, statDelta: { thorns: 30 } },

  { id: 'hrt_1', branch: 'left', group: '修復掉落', name: '修復掉落 I', effectLabel: '修復掉落機率 +5%', costCR: 20, prereqId: 'hp_1', statDelta: { heartDropBonus: 5 } },
  { id: 'hrt_2', branch: 'left', group: '修復掉落', name: '修復掉落 II', effectLabel: '修復掉落機率 +10%', costCR: 80, prereqId: 'hrt_1', statDelta: { heartDropBonus: 10 } },
  { id: 'hrt_3', branch: 'left', group: '修復掉落', name: '修復掉落 III', effectLabel: '修復掉落機率 +18%（滿級）', costCR: 350, prereqId: 'hrt_2', maxRank: true, statDelta: { heartDropBonus: 18 } },

  { id: 'reg_1', branch: 'left', group: '自癒速率', name: '自癒 I', effectLabel: '每秒回復 1% 結構值', costCR: 500, prereqId: 'hrt_2', statDelta: { healthRegenPct: 1 } },
  { id: 'reg_2', branch: 'left', group: '自癒速率', name: '自癒 II', effectLabel: '每秒回復 2% 結構值', costCR: 1500, prereqId: 'reg_1', statDelta: { healthRegenPct: 2 } },
  { id: 'reg_3', branch: 'left', group: '自癒速率', name: '自癒 III', effectLabel: '每秒回復 4% 結構值', costCR: 5000, prereqId: 'reg_2', statDelta: { healthRegenPct: 4 } },
  { id: 'reg_4', branch: 'left', group: '自癒速率', name: '自癒 IV', effectLabel: '每秒回復 6% 結構值', costCR: 12000, prereqId: 'reg_3', statDelta: { healthRegenPct: 6 } },
  { id: 'reg_5', branch: 'left', group: '自癒速率', name: '自癒 V', effectLabel: '每秒回復 9% 結構值（滿級）', costCR: 25000, prereqId: 'reg_4', maxRank: true, statDelta: { healthRegenPct: 9 } },

  { id: 'ls_1', branch: 'left', group: '汲取', name: '汲取 I', effectLabel: '5% 機率按造成傷害的一部分回血', costCR: 6000, prereqId: 'reg_2', statDelta: { lifesteal: 5 } },
  { id: 'ls_2', branch: 'left', group: '汲取', name: '汲取 II', effectLabel: '12% 機率按造成傷害的一部分回血', costCR: 18000, prereqId: 'ls_1', statDelta: { lifesteal: 12 } },
  { id: 'ls_3', branch: 'left', group: '汲取', name: '汲取 III', effectLabel: '20% 機率按造成傷害的一部分回血（滿級）', costCR: 54000, prereqId: 'ls_2', maxRank: true, statDelta: { lifesteal: 20 } },

  // ==================== 3.5 上·向上方向 ====================
  { id: 'luck_1', branch: 'up', group: '模組偵測', name: '模組偵測 I', effectLabel: '偵測度 +5%', costCR: 25, prereqId: 'core_hub', statDelta: { probeLuck: 5 } },
  { id: 'luck_2', branch: 'up', group: '模組偵測', name: '模組偵測 II', effectLabel: '偵測度 +12%', costCR: 100, prereqId: 'luck_1', statDelta: { probeLuck: 12 } },
  { id: 'luck_3', branch: 'up', group: '模組偵測', name: '模組偵測 III', effectLabel: '偵測度 +20%（滿級）', costCR: 1000, prereqId: 'luck_2', maxRank: true, statDelta: { probeLuck: 20 } },

  { id: 'sys_grading', branch: 'up', group: '系統解鎖', name: '重構評級', effectLabel: '解鎖防具與飾品重構評級系統', costCR: 750, prereqId: 'luck_2', maxRank: true, unlocksSystem: 'grading' },
  { id: 'sys_sandbox', branch: 'up', group: '系統解鎖', name: '模擬場模式', effectLabel: '解鎖區域選擇介面之模擬場', costCR: 1000000, prereqId: 'sys_grading', maxRank: true, unlocksSystem: 'sandbox' },

  // ==================== 3.6 攻擊子樹 ====================
  { id: 'aspd_1', branch: 'attack_sub', group: '射速', name: '射速 I', effectLabel: '射速 +5%', costCR: 25, prereqId: 'dmg_1', statDelta: { attackSpeedPct: 5 } },
  { id: 'aspd_2', branch: 'attack_sub', group: '射速', name: '射速 II', effectLabel: '射速 +12%', costCR: 100, prereqId: 'aspd_1', statDelta: { attackSpeedPct: 12 } },
  { id: 'aspd_3', branch: 'attack_sub', group: '射速', name: '射速 III', effectLabel: '射速 +20%', costCR: 500, prereqId: 'aspd_2', statDelta: { attackSpeedPct: 20 } },
  { id: 'aspd_4', branch: 'attack_sub', group: '射速', name: '射速 IV', effectLabel: '射速 +30%', costCR: 1500, prereqId: 'aspd_3', statDelta: { attackSpeedPct: 30 } },
  { id: 'aspd_5', branch: 'attack_sub', group: '射速', name: '射速 V', effectLabel: '射速 +42%（滿級）', costCR: 5000, prereqId: 'aspd_4', maxRank: true, statDelta: { attackSpeedPct: 42 } },

  { id: 'rng_1', branch: 'attack_sub', group: '攻擊範圍', name: '範圍 I', effectLabel: '攻擊範圍增至 45', costCR: 50, prereqId: 'dmg_1', statDelta: { attackRange: 45 } },
  { id: 'rng_2', branch: 'attack_sub', group: '攻擊範圍', name: '範圍 II', effectLabel: '攻擊範圍增至 60', costCR: 150, prereqId: 'rng_1', statDelta: { attackRange: 60 } },
  { id: 'rng_3', branch: 'attack_sub', group: '攻擊範圍', name: '範圍 III', effectLabel: '攻擊範圍增至 100（滿級）', costCR: 750, prereqId: 'rng_2', maxRank: true, statDelta: { attackRange: 100 } },

  { id: 'size_1', branch: 'attack_sub', group: '攻擊體型', name: '體型 I', effectLabel: '攻擊體型 +10%', costCR: 1200, prereqId: 'rng_2', statDelta: { payloadSizePct: 10 } },
  { id: 'size_2', branch: 'attack_sub', group: '攻擊體型', name: '體型 II', effectLabel: '攻擊體型 +20%', costCR: 4000, prereqId: 'size_1', statDelta: { payloadSizePct: 20 } },
  { id: 'size_3', branch: 'attack_sub', group: '攻擊體型', name: '體型 III', effectLabel: '攻擊體型 +35%（滿級）', costCR: 12000, prereqId: 'size_2', maxRank: true, statDelta: { payloadSizePct: 35 } },
];

export const SKILL_NODE_MAP: Record<string, SkillNodeDef> = Object.fromEntries(
  SKILL_TREE_NODES.map((n) => [n.id, n]),
);

/** GDD 3.7 其餘四子樹（節點明細依 GDD 標註〔待補〕） */
export const PENDING_SKILL_SUBTREES = [
  { id: 'salvage', name: '回收子樹', direction: '修改信用點獲取與拾取範圍', status: '〔待補〕' },
  { id: 'final_swarm', name: '終局亡潮子樹', direction: '修改跳潮上限、尸巢裂口出現率與跳過冷卻', status: '〔待補〕' },
  { id: 'grading_sub', name: '重構評級子樹', direction: '提升防具評級運氣、額外回血機率與每日行動憑證上限', status: '〔待補〕' },
  { id: 'module_sub', name: '模組子樹', direction: '強化局內重骰、放逐、快速升級與選項數量', status: '〔待補〕' },
];
