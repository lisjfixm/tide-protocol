/**
 * 《潮蝕協議》專業軍械與裝備整備台（2 欄主從佈局）
 * 左欄：6 槽武器架 + 護甲/飾品穿戴總覽 + 實時聚合進場作戰面板
 * 右欄：可切換「武器庫（附前後級數值對比強化台） / 護甲與飾品 / 職業系統」
 */
import React, { useMemo, useState } from 'react';
import {
  ACCESSORIES,
  ACCESSORY_MAP,
  ARMOR_MAP,
  ARMORS,
  CLASS_MAP,
  CLASSES,
} from '../game/data/equipment';
import {
  ELEMENT_LABEL,
  RARITY_COLOR,
  RARITY_LABEL,
  RARITY_ORDER_RANK,
  type ArmorSlot,
  type ElementType,
  type Rarity,
} from '../game/data/types';
import { getWeaponLevelStats, WEAPON_MAP, WEAPONS } from '../game/data/weapons';
import {
  getMaxWeaponSlots,
  profileToLoadout,
  type MetaProfile,
} from '../game/logic/metaStore';
import { evaluateLoadout } from '../game/logic/loadoutAdvisor';
import { computePlayerStats } from '../game/logic/stats';
import { getWeaponPoolStatus, WEAPON_POOL_MIN } from '../game/logic/weaponPool';
import {
  AccessorySchematicSvg,
  ArmorSchematicSvg,
  ClassEmblemSvg,
  CornerBrackets,
  WeaponSchematicSvg,
} from './TacticalGlyphs';

type ArsenalSubTab = 'weapons' | 'gear' | 'classes';

interface ArsenalPanelProps {
  profile: MetaProfile;
  onToggleWeapon: (weaponId: string) => void;
  onToggleWeaponPool?: (weaponId: string) => void;
  onUpgradeWeapon: (weaponId: string) => void;
  onEquipArmor: (slot: ArmorSlot, armorId: string) => void;
  onUpgradeArmor: (armorId: string) => void;
  onEquipAccessory: (kind: 'amulet' | 'ring', id: string) => void;
  onUpgradeAccessory: (accessoryId: string) => void;
  onUpgradeAllGear: () => void;
  onSelectClass: (classId: string) => void;
  onSavePreset: (slotIndex: number) => void;
  onApplyPreset: (slotIndex: number) => void;
  onAutoEquipBest: () => void;
  onGoToChests: () => void;
  onGoToTree: () => void;
}

const ARMOR_SLOT_LABEL: Record<ArmorSlot, string> = {
  helmet: '頭盔',
  chest: '胸甲',
  legs: '護腿',
};

type GearSlotKey = 'helmet' | 'chest' | 'legs' | 'amulet' | 'ring';
type GearSlotFilter = 'all' | GearSlotKey;


function getRarityRadialWash(rarity: Rarity, color: string): string | undefined {
  if (rarity === 'advanced' || rarity === 'elite' || rarity === 'mythic') {
    return `radial-gradient(ellipse 85% 55% at 50% 0%, ${color}24 0%, transparent 72%)`;
  }
  return undefined;
}

function getWeaponUpgradeCost(rarity: Rarity, level: number): number | null {
  if (level >= 11) return null;
  const factor =
    rarity === 'common'
      ? 1
      : rarity === 'refined'
        ? 2.2
        : rarity === 'advanced'
          ? 4.5
          : rarity === 'elite'
            ? 9
            : 18;
  return Math.round(20 * level * level * factor);
}

export const ArsenalPanel: React.FC<ArsenalPanelProps> = ({
  profile,
  onToggleWeapon,
  onToggleWeaponPool,
  onUpgradeWeapon,
  onEquipArmor,
  onUpgradeArmor,
  onEquipAccessory,
  onUpgradeAccessory,
  onUpgradeAllGear,
  onSelectClass,
  onSavePreset,
  onApplyPreset,
  onAutoEquipBest,
  onGoToChests,
  onGoToTree,
}) => {
  const [subTab, setSubTab] = useState<ArsenalSubTab>('weapons');
  const [rarityFilter, setRarityFilter] = useState<Rarity | 'all'>('all');
  const [elementFilter, setElementFilter] = useState<ElementType | 'all'>('all');
  const [showGrowthCurve, setShowGrowthCurve] = useState(false);
  const ownedWeaponIds = useMemo(
    () => Object.keys(profile.ownedWeapons),
    [profile.ownedWeapons],
  );
  const filteredWeaponIds = useMemo(
    () =>
      ownedWeaponIds.filter((wid) => {
        const w = WEAPON_MAP[wid];
        if (!w) return false;
        if (rarityFilter !== 'all' && w.rarity !== rarityFilter) return false;
        if (elementFilter !== 'all' && w.element !== elementFilter) return false;
        return true;
      }),
    [ownedWeaponIds, rarityFilter, elementFilter],
  );
  const [selectedWeaponId, setSelectedWeaponId] = useState<string>(
    () => profile.equippedWeaponIds[0] ?? ownedWeaponIds[0] ?? 'standard_blade',
  );

  const activeWeaponId = profile.ownedWeapons[selectedWeaponId]
    ? selectedWeaponId
    : ownedWeaponIds[0] ?? 'standard_blade';

  const maxSlots = getMaxWeaponSlots(profile.unlockedSkillIds);
  const activeClass = CLASS_MAP[profile.activeClassId] ?? CLASS_MAP.scavenger;

  // 實時計算裝備與強化樹套用後的進場戰鬥數值
  const liveStats = useMemo(
    () =>
      computePlayerStats(
        profile.unlockedSkillIds,
        profileToLoadout(profile),
        {},
      ),
    [profile],
  );
  const gradingUnlocked = profile.unlockedSkillIds.includes('sys_grading');
  const loadoutEval = useMemo(() => evaluateLoadout(profile), [profile]);

  const selectedWeaponDef = WEAPON_MAP[activeWeaponId];
  const selectedWeaponData = profile.ownedWeapons[activeWeaponId];
  const selectedRow =
    selectedWeaponDef && selectedWeaponData
      ? getWeaponLevelStats(activeWeaponId, selectedWeaponData.level)
      : null;
  const nextRow =
    selectedWeaponDef && selectedWeaponData && selectedWeaponData.level < 11
      ? getWeaponLevelStats(activeWeaponId, selectedWeaponData.level + 1)
      : null;
  const selectedUpgradeCost =
    selectedWeaponDef && selectedWeaponData
      ? getWeaponUpgradeCost(selectedWeaponDef.rarity, selectedWeaponData.level)
      : null;
  const isSelectedEquipped = profile.equippedWeaponIds.includes(activeWeaponId);
  const canEquipMore = profile.equippedWeaponIds.length < maxSlots;
  const weaponPoolStatus = getWeaponPoolStatus(profile.disabledWeaponIds);
  const isWeaponPoolDisabled = (profile.disabledWeaponIds ?? []).includes(activeWeaponId);
  const canToggleWeaponPool = isWeaponPoolDisabled
    ? true
    : !isSelectedEquipped && weaponPoolStatus.available > WEAPON_POOL_MIN;

  const equippedHelmet = profile.equippedArmor.helmet
    ? ARMOR_MAP[profile.equippedArmor.helmet]
    : null;
  const equippedChest = profile.equippedArmor.chest
    ? ARMOR_MAP[profile.equippedArmor.chest]
    : null;
  const equippedLegs = profile.equippedArmor.legs
    ? ARMOR_MAP[profile.equippedArmor.legs]
    : null;
  const equippedAmulet = profile.equippedAmuletId
    ? ACCESSORY_MAP[profile.equippedAmuletId]
    : null;
  const equippedRing = profile.equippedRingId
    ? ACCESSORY_MAP[profile.equippedRingId]
    : null;

  // v1.9.0 裝備介面：統一護甲與飾品模型、槽位篩選、即時數值差對比與主檢視台
  const [gearSlotFilter, setGearSlotFilter] = useState<GearSlotFilter>('all');
  const [gearOnlyUpgradeable, setGearOnlyUpgradeable] = useState(false);
  const [selectedGearKey, setSelectedGearKey] = useState<string | null>(null);

  const gearItems = useMemo(() => {
    type GearDelta = { text: string; tone: 'up' | 'down' | 'neutral' };
    type UnifiedGear = {
      key: string;
      category: 'armor' | 'accessory';
      id: string;
      slotKey: GearSlotKey;
      slotLabel: string;
      name: string;
      setName?: string;
      rarity: Rarity;
      level: number;
      maxLevel: number;
      copies: number;
      equipped: boolean;
      canUpgrade: boolean;
      upgradeCR: number | null;
      reqCopies: number | null;
      primaryText: string;
      secondaryText: string;
      deltaVsEquipped: GearDelta | null;
      armorSlot?: ArmorSlot;
      accKind?: 'amulet' | 'ring';
      armorRow?: (typeof ARMORS)[number]['levels'][number];
      armorNext?: (typeof ARMORS)[number]['levels'][number] | null;
      accRow?: (typeof ACCESSORIES)[number]['levels'][number];
      accNext?: (typeof ACCESSORIES)[number]['levels'][number] | null;
    };

    const list: UnifiedGear[] = [];

    for (const [aid, d] of Object.entries(profile.ownedArmors)) {
      const def = ARMOR_MAP[aid];
      if (!def) continue;
      const equipped = profile.equippedArmor[def.slot] === aid;
      const row = def.levels[Math.min(def.levels.length - 1, d.level - 1)];
      const nextRowA = d.level < def.levels.length ? def.levels[d.level] : null;
      const canUpgrade =
        row.upgradeCR !== null &&
        row.copies !== null &&
        nextRowA !== null &&
        profile.credits >= row.upgradeCR &&
        d.copies >= row.copies;

      let deltaVsEquipped: GearDelta | null = null;
      if (!equipped) {
        const eqId = profile.equippedArmor[def.slot];
        if (!eqId) {
          deltaVsEquipped = { text: `+${row.maxHealth} 結構`, tone: 'up' };
        } else {
          const eqDef = ARMOR_MAP[eqId];
          const eqData = profile.ownedArmors[eqId];
          if (eqDef && eqData) {
            const eqRow = eqDef.levels[Math.min(eqDef.levels.length - 1, eqData.level - 1)];
            const diffHp = row.maxHealth - eqRow.maxHealth;
            if (diffHp > 0) {
              deltaVsEquipped = { text: `+${diffHp} 結構`, tone: 'up' };
            } else if (diffHp < 0) {
              deltaVsEquipped = { text: `${diffHp} 結構`, tone: 'down' };
            } else {
              deltaVsEquipped = { text: '結構持平', tone: 'neutral' };
            }
          }
        }
      }

      const secParts: string[] = [];
      if (row.armor) secParts.push(`+${row.armor}% 鍍層`);
      if (row.evasion) secParts.push(`+${row.evasion}% 規避`);

      list.push({
        key: `armor:${aid}`,
        category: 'armor',
        id: aid,
        slotKey: def.slot,
        slotLabel: ARMOR_SLOT_LABEL[def.slot],
        name: def.name,
        setName: def.setName,
        rarity: def.rarity,
        level: d.level,
        maxLevel: def.levels.length,
        copies: d.copies,
        equipped,
        canUpgrade,
        upgradeCR: row.upgradeCR,
        reqCopies: row.copies,
        primaryText: `+${row.maxHealth} 結構`,
        secondaryText: secParts.join(' · '),
        deltaVsEquipped,
        armorSlot: def.slot,
        armorRow: row,
        armorNext: nextRowA,
      });
    }

    for (const [id, d] of Object.entries(profile.ownedAccessories)) {
      const def = ACCESSORY_MAP[id];
      if (!def) continue;
      const equipped =
        def.kind === 'amulet'
          ? profile.equippedAmuletId === id
          : profile.equippedRingId === id;
      const row = def.levels[Math.min(def.levels.length - 1, d.level - 1)];
      const nextRowAcc = d.level < def.levels.length ? def.levels[d.level] : null;
      const canUpgrade =
        row.upgradeCR !== null &&
        row.copies !== null &&
        nextRowAcc !== null &&
        profile.credits >= row.upgradeCR &&
        d.copies >= row.copies;

      let deltaVsEquipped: GearDelta | null = null;
      if (!equipped) {
        const eqId = def.kind === 'amulet' ? profile.equippedAmuletId : profile.equippedRingId;
        if (!eqId) {
          deltaVsEquipped = { text: `+${row.damagePct}% 輸出`, tone: 'up' };
        } else {
          const eqDef = ACCESSORY_MAP[eqId];
          const eqData = profile.ownedAccessories[eqId];
          if (eqDef && eqData) {
            const eqRow = eqDef.levels[Math.min(eqDef.levels.length - 1, eqData.level - 1)];
            const diffDmg = row.damagePct - eqRow.damagePct;
            if (diffDmg > 0) {
              deltaVsEquipped = { text: `+${diffDmg}% 輸出`, tone: 'up' };
            } else if (diffDmg < 0) {
              deltaVsEquipped = { text: `${diffDmg}% 輸出`, tone: 'down' };
            } else {
              deltaVsEquipped = { text: '輸出持平', tone: 'neutral' };
            }
          }
        }
      }

      const secParts: string[] = [];
      if (row.critChance) secParts.push(`+${row.critChance}% 暴擊`);
      if (row.attackSpeedPct) secParts.push(`+${row.attackSpeedPct}% 射速`);
      if (row.lifesteal) secParts.push(`+${row.lifesteal}% 汲取`);
      if (row.healthRegen) secParts.push(`+${row.healthRegen} 自癒`);
      if (row.moveSpeed) secParts.push(`+${Math.round(row.moveSpeed * 100)}% 機動`);

      list.push({
        key: `acc:${id}`,
        category: 'accessory',
        id,
        slotKey: def.kind,
        slotLabel: def.kind === 'amulet' ? '護符' : '戒指',
        name: def.name,
        rarity: def.rarity,
        level: d.level,
        maxLevel: def.levels.length,
        copies: d.copies,
        equipped,
        canUpgrade,
        upgradeCR: row.upgradeCR,
        reqCopies: row.copies,
        primaryText: `+${row.damagePct}% 輸出`,
        secondaryText: secParts.join(' · '),
        deltaVsEquipped,
        accKind: def.kind,
        accRow: row,
        accNext: nextRowAcc,
      });
    }

    list.sort((a, b) => {
      if (a.equipped !== b.equipped) return a.equipped ? -1 : 1;
      if (a.canUpgrade !== b.canUpgrade) return a.canUpgrade ? -1 : 1;
      const rDiff = RARITY_ORDER_RANK[b.rarity] - RARITY_ORDER_RANK[a.rarity];
      if (rDiff !== 0) return rDiff;
      return b.level - a.level;
    });

    return list;
  }, [profile]);

  const upgradeableGearCount = useMemo(
    () => gearItems.filter((g) => g.canUpgrade).length,
    [gearItems],
  );

  const filteredGearItems = useMemo(
    () =>
      gearItems.filter((g) => {
        if (gearSlotFilter !== 'all' && g.slotKey !== gearSlotFilter) return false;
        if (gearOnlyUpgradeable && !g.canUpgrade) return false;
        return true;
      }),
    [gearItems, gearSlotFilter, gearOnlyUpgradeable],
  );

  const activeGearItem = useMemo(() => {
    if (selectedGearKey) {
      const found = gearItems.find((g) => g.key === selectedGearKey);
      if (found) return found;
    }
    return filteredGearItems[0] ?? gearItems[0] ?? null;
  }, [gearItems, filteredGearItems, selectedGearKey]);

  const equippedGearCount =
    (equippedHelmet ? 1 : 0) +
    (equippedChest ? 1 : 0) +
    (equippedLegs ? 1 : 0) +
    (equippedAmulet ? 1 : 0) +
    (equippedRing ? 1 : 0);

  const focusGearSlot = (slot: GearSlotKey) => {
    setSubTab('gear');
    setGearSlotFilter(slot);
    setGearOnlyUpgradeable(false);
    const equippedKey =
      slot === 'helmet' && profile.equippedArmor.helmet
        ? `armor:${profile.equippedArmor.helmet}`
        : slot === 'chest' && profile.equippedArmor.chest
          ? `armor:${profile.equippedArmor.chest}`
          : slot === 'legs' && profile.equippedArmor.legs
            ? `armor:${profile.equippedArmor.legs}`
            : slot === 'amulet' && profile.equippedAmuletId
              ? `acc:${profile.equippedAmuletId}`
              : slot === 'ring' && profile.equippedRingId
                ? `acc:${profile.equippedRingId}`
                : null;
    if (equippedKey) {
      setSelectedGearKey(equippedKey);
      return;
    }
    const firstInSlot = gearItems.find((g) => g.slotKey === slot);
    if (firstInSlot) {
      setSelectedGearKey(firstInSlot.key);
    }
  };

  return (
    <div className="panel-enter grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* ==================== 左欄：作戰配置總覽與實時面板 ==================== */}
      <aside className="lg:col-span-4 flex flex-col gap-4 bg-[#0d1218] border border-slate-800 p-4">
        {/* 出戰職業摘要 */}
        <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-800/90">
          <div className="flex items-center gap-3 min-w-0">
            <ClassEmblemSvg
              classId={activeClass.id}
              color={
                activeClass.rarity === 'starter'
                  ? '#e0912a'
                  : RARITY_COLOR[activeClass.rarity]
              }
              className="w-10 h-10 shrink-0"
            />
            <div className="min-w-0">
              <div className="text-[11px] text-slate-400">出戰職業</div>
              <div className="text-sm font-bold text-slate-100 truncate">
                {activeClass.name}
                <span className="text-slate-500 font-mono text-xs ml-1.5">
                  {activeClass.codeName}
                </span>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setSubTab('classes')}
            className="px-2.5 py-1 text-xs text-slate-300 hover:text-white bg-[#161e29] hover:bg-[#1e2938] border border-slate-700/90 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
          >
            切換
          </button>
        </div>

        {/* 3 組戰術配裝預設方案（一鍵儲存與切換） */}
        <div className="bg-[#0a0f15] border border-slate-800 p-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-[10px] text-slate-400">
            <span className="font-semibold text-slate-300">配裝預設與一鍵優化</span>
            <button
              type="button"
              data-testid="auto-equip-best-btn"
              onClick={onAutoEquipBest}
              className="px-2 py-0.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-[10px] cursor-pointer transition-colors"
            >
              一鍵最強配裝
            </button>
          </div>
          <div className="text-[10px] font-mono tabular-nums text-slate-400 flex items-center justify-between bg-[#0f151f] px-2 py-1 border border-slate-800/80">
            <span>武 {Object.keys(profile.ownedWeapons).length}/{WEAPONS.length}</span>
            <span>甲 {Object.keys(profile.ownedArmors).length}/{ARMORS.length}</span>
            <span>飾 {Object.keys(profile.ownedAccessories).length}/{ACCESSORIES.length}</span>
            <span>職 {profile.unlockedClasses.length}/{CLASSES.length}</span>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[0, 1, 2].map((slotIdx) => {
              const preset = profile.loadoutPresets?.[slotIdx] ?? null;
              return (
                <div key={slotIdx} className="bg-[#111722] border border-slate-800 p-1.5 flex flex-col gap-1">
                  <div className="text-[10px] font-mono text-slate-300 truncate">
                    {preset ? `${preset.name} (${preset.equippedWeaponIds?.length ?? 0}武)` : `空槽 #${slotIdx + 1}`}
                  </div>
                  <div className="flex gap-1">
                    <button
                      type="button"
                      disabled={!preset}
                      onClick={() => onApplyPreset(slotIdx)}
                      className="flex-1 py-0.5 text-[10px] bg-sky-700 hover:bg-sky-600 disabled:bg-slate-800 disabled:text-slate-600 text-white font-semibold cursor-pointer disabled:cursor-not-allowed"
                    >
                      套用
                    </button>
                    <button
                      type="button"
                      onClick={() => onSavePreset(slotIdx)}
                      className="flex-1 py-0.5 text-[10px] bg-[#1a2230] hover:bg-slate-700 text-amber-300 cursor-pointer"
                    >
                      儲存
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* 裝備重構評級與配裝診斷摘要（對接強化樹 sys_grading 節點） */}
        <div className="bg-[#0a0f15] border border-slate-800 p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[10px] text-slate-400">配裝重構評級</div>
              <div className="text-xs font-mono tabular-nums text-slate-200 mt-0.5">
                綜合評分 <span className="text-amber-300 font-bold">{loadoutEval.score}</span> / 100
              </div>
            </div>
            <div
              className="w-9 h-9 border flex items-center justify-center font-mono text-lg font-black"
              style={{
                borderColor:
                  loadoutEval.grade === 'S'
                    ? '#fb7185'
                    : loadoutEval.grade === 'A'
                      ? '#f59e0b'
                      : loadoutEval.grade === 'B'
                        ? '#38bdf8'
                        : '#64748b',
                color:
                  loadoutEval.grade === 'S'
                    ? '#fb7185'
                    : loadoutEval.grade === 'A'
                      ? '#f59e0b'
                      : loadoutEval.grade === 'B'
                        ? '#38bdf8'
                        : '#cbd5e1',
              }}
            >
              {loadoutEval.grade}
            </div>
          </div>

          {gradingUnlocked ? (
            <>
              <div className="grid grid-cols-4 gap-1.5 text-[10px] font-mono tabular-nums text-center pt-1.5 border-t border-slate-800/90">
                <div className="bg-[#10161f] py-1">
                  <div className="text-slate-500">火力</div>
                  <div className="text-slate-200 font-bold">{loadoutEval.offenseScore}</div>
                </div>
                <div className="bg-[#10161f] py-1">
                  <div className="text-slate-500">生存</div>
                  <div className="text-slate-200 font-bold">{loadoutEval.defenseScore}</div>
                </div>
                <div className="bg-[#10161f] py-1">
                  <div className="text-slate-500">協同</div>
                  <div className="text-slate-200 font-bold">{loadoutEval.synergyScore}</div>
                </div>
                <div className="bg-[#10161f] py-1">
                  <div className="text-slate-500">深度</div>
                  <div className="text-slate-200 font-bold">{loadoutEval.metaScore}</div>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1 pt-1.5">
                <span className="text-[10px] text-slate-500">{loadoutEval.archetypeLabel}</span>
                {loadoutEval.resonancePairs.map((pair) => (
                  <span
                    key={pair.id}
                    className="text-[10px] px-1.5 py-0.5 bg-[#16202c] border border-violet-800/60 text-violet-300"
                  >
                    {pair.name}
                  </span>
                ))}
              </div>
              <ul className="text-[11px] text-slate-300 space-y-1 pt-1">
                {loadoutEval.suggestions.slice(0, 2).map((tip, idx) => (
                  <li key={idx} className="leading-snug">• {tip}</li>
                ))}
              </ul>
            </>
          ) : (
            <button
              type="button"
              onClick={onGoToTree}
              className="w-full py-1.5 px-2 bg-[#131a24] hover:bg-[#1a2433] border border-slate-700/80 text-[11px] text-sky-300 cursor-pointer transition-colors text-left"
            >
              於長期強化樹解鎖「重構評級系統」展開四維診斷建議 →
            </button>
          )}
        </div>

        {/* 6 格戰術武器掛架 */}
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-xs font-semibold text-slate-200">
              武器掛架
            </span>
            <span className="text-[11px] font-mono tabular-nums text-slate-400">
              {profile.equippedWeaponIds.length} / {maxSlots} 啟用
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: 6 }).map((_, idx) => {
              const locked = idx >= maxSlots;
              const wid = profile.equippedWeaponIds[idx];
              const wdef = wid ? WEAPON_MAP[wid] : null;
              const wdata = wid ? profile.ownedWeapons[wid] : null;
              const isSelected = wid === activeWeaponId && subTab === 'weapons';

              if (locked) {
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={onGoToTree}
                    title="前往長期強化樹擴充武器槽"
                    className="h-[72px] bg-[#0a0e13] border border-dashed border-slate-800 hover:border-slate-600 flex flex-col items-center justify-center gap-1 text-slate-600 hover:text-slate-400 cursor-pointer transition-colors"
                  >
                    <span className="font-mono text-[10px]">槽位 {idx + 1}</span>
                    <span className="text-[10px]">待強化樹解鎖</span>
                  </button>
                );
              }

              if (!wdef || !wdata) {
                return (
                  <div
                    key={idx}
                    className="h-[72px] bg-[#10161e] border border-slate-800/90 flex flex-col items-center justify-center text-slate-500"
                  >
                    <span className="font-mono text-[10px]">空槽 {idx + 1}</span>
                  </div>
                );
              }

              const rColor = RARITY_COLOR[wdef.rarity];
              return (
                <button
                  key={idx}
                  type="button"
                  onClick={() => {
                    setSubTab('weapons');
                    setSelectedWeaponId(wid);
                  }}
                  className={`card-lift relative h-[72px] p-1.5 border flex flex-col items-center justify-between cursor-pointer transition-colors overflow-hidden ${
                    isSelected
                      ? 'bg-[#1a2330] border-amber-400/90'
                      : 'bg-[#131a23] border-slate-700/80 hover:border-slate-500'
                  }`}
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-[2px]"
                    style={{ backgroundColor: rColor }}
                  />
                  <WeaponSchematicSvg
                    archetype={wdef.archetype}
                    color={rColor}
                    className="w-8 h-8"
                  />
                  <div className="w-full flex items-center justify-between text-[10px] leading-none px-0.5">
                    <span className="text-slate-200 truncate max-w-[56px]">
                      {wdef.name}
                    </span>
                    <span className="font-mono text-amber-300 shrink-0">
                      Lv.{wdata.level}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 防具與飾品：純向量戰術裝備人偶總覽 (v1.9.0) */}
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-200">
                戰術裝備人偶
              </span>
              <span className="text-[10px] font-mono tabular-nums text-slate-400">
                {equippedGearCount}/5 已裝
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                setSubTab('gear');
                setGearSlotFilter('all');
              }}
              className="text-[11px] text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              檢視全部
            </button>
          </div>

          <div className="relative bg-[#0c1016] border border-slate-800/90 p-2.5 grid grid-cols-12 gap-2 items-center">
            {/* 左欄：頭盔 / 胸甲 / 護腿 */}
            <div className="col-span-4 flex flex-col gap-1.5">
              {(
                [
                  {
                    key: 'helmet' as const,
                    label: '頭盔',
                    item: equippedHelmet,
                    level: profile.equippedArmor.helmet
                      ? profile.ownedArmors[profile.equippedArmor.helmet]?.level
                      : undefined,
                  },
                  {
                    key: 'chest' as const,
                    label: '胸甲',
                    item: equippedChest,
                    level: profile.equippedArmor.chest
                      ? profile.ownedArmors[profile.equippedArmor.chest]?.level
                      : undefined,
                  },
                  {
                    key: 'legs' as const,
                    label: '護腿',
                    item: equippedLegs,
                    level: profile.equippedArmor.legs
                      ? profile.ownedArmors[profile.equippedArmor.legs]?.level
                      : undefined,
                  },
                ]
              ).map((slotObj) => {
                const color = slotObj.item
                  ? RARITY_COLOR[slotObj.item.rarity]
                  : '#475569';
                const isFocused = subTab === 'gear' && gearSlotFilter === slotObj.key;
                return (
                  <button
                    key={slotObj.key}
                    type="button"
                    onClick={() => focusGearSlot(slotObj.key)}
                    title={slotObj.item ? `${slotObj.item.name} (Lv.${slotObj.level ?? 1})` : `${slotObj.label}（未裝備）`}
                    className={`relative px-1.5 py-1.5 bg-[#121821] hover:bg-[#192230] border text-left flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isFocused ? 'border-amber-500/90' : 'border-slate-800'
                    }`}
                  >
                    {slotObj.item && (
                      <div
                        className="absolute top-0 bottom-0 left-0 w-[2px]"
                        style={{ backgroundColor: color }}
                      />
                    )}
                    <ArmorSchematicSvg slot={slotObj.key} color={color} className="w-5 h-5 shrink-0" />
                    <div className="min-w-0 leading-tight">
                      <div className="text-[10px] text-slate-300 truncate">{slotObj.label}</div>
                      <div className="text-[9px] font-mono tabular-nums text-slate-500 truncate">
                        {slotObj.level ? `Lv.${slotObj.level}` : '空槽'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* 中央：純向量戰術人形裝甲輪廓 */}
            <div className="col-span-4 flex items-center justify-center">
              {(() => {
                const cHead = equippedHelmet ? RARITY_COLOR[equippedHelmet.rarity] : '#334155';
                const cChest = equippedChest ? RARITY_COLOR[equippedChest.rarity] : '#334155';
                const cLegs = equippedLegs ? RARITY_COLOR[equippedLegs.rarity] : '#334155';
                const cAmulet = equippedAmulet ? RARITY_COLOR[equippedAmulet.rarity] : '#334155';
                const cRing = equippedRing ? RARITY_COLOR[equippedRing.rarity] : '#334155';
                return (
                  <svg
                    viewBox="0 0 100 148"
                    className="w-full max-w-[92px] h-[132px]"
                    fill="none"
                    aria-label="戰術裝備人偶輪廓"
                  >
                    {/* 連接導線 */}
                    <line x1="2" y1="22" x2="34" y2="22" stroke={cHead} strokeWidth="1" strokeDasharray="2 2" opacity="0.7" />
                    <line x1="2" y1="68" x2="26" y2="68" stroke={cChest} strokeWidth="1" strokeDasharray="2 2" opacity="0.7" />
                    <line x1="2" y1="118" x2="34" y2="118" stroke={cLegs} strokeWidth="1" strokeDasharray="2 2" opacity="0.7" />
                    <line x1="66" y1="54" x2="98" y2="54" stroke={cAmulet} strokeWidth="1" strokeDasharray="2 2" opacity="0.7" />
                    <line x1="76" y1="92" x2="98" y2="92" stroke={cRing} strokeWidth="1" strokeDasharray="2 2" opacity="0.7" />

                    {/* 頭盔 */}
                    <path
                      d="M38 14 L50 8 L62 14 L63 29 L50 34 L37 29 Z"
                      fill={`${cHead}1f`}
                      stroke={cHead}
                      strokeWidth="1.6"
                    />
                    <path d="M41 21 H59" stroke={cHead} strokeWidth="1.8" opacity="0.9" />

                    {/* 胸甲與雙肩 */}
                    <path
                      d="M32 40 L50 36 L68 40 L74 58 L67 84 L50 90 L33 84 L26 58 Z"
                      fill={`${cChest}1c`}
                      stroke={cChest}
                      strokeWidth="1.6"
                    />
                    <path d="M37 48 L50 53 L63 48" stroke={cChest} strokeWidth="1.2" opacity="0.8" />
                    <path d="M26 58 L20 82 L26 86 L31 68" stroke={cChest} strokeWidth="1.2" opacity="0.6" />
                    <path d="M74 58 L80 82 L74 86 L69 68" stroke={cChest} strokeWidth="1.2" opacity="0.6" />

                    {/* 核心護符節點 */}
                    <polygon
                      points="50,55 57,63 50,71 43,63"
                      fill={`${cAmulet}33`}
                      stroke={cAmulet}
                      strokeWidth="1.6"
                    />
                    <circle cx="50" cy="63" r="2" fill={cAmulet} />

                    {/* 戒指節點（右腕） */}
                    <circle
                      cx="76"
                      cy="90"
                      r="5.5"
                      fill={`${cRing}2a`}
                      stroke={cRing}
                      strokeWidth="1.6"
                    />
                    <circle cx="76" cy="90" r="1.8" fill={cRing} />

                    {/* 護腿 */}
                    <path
                      d="M35 92 L48 94 L46 138 L36 138 Z"
                      fill={`${cLegs}1c`}
                      stroke={cLegs}
                      strokeWidth="1.5"
                    />
                    <path
                      d="M65 92 L52 94 L54 138 L64 138 Z"
                      fill={`${cLegs}1c`}
                      stroke={cLegs}
                      strokeWidth="1.5"
                    />
                  </svg>
                );
              })()}
            </div>

            {/* 右欄：護符 / 戒指 + 可升提示 */}
            <div className="col-span-4 flex flex-col gap-1.5">
              {(
                [
                  {
                    key: 'amulet' as const,
                    label: '護符',
                    item: equippedAmulet,
                    level: profile.equippedAmuletId
                      ? profile.ownedAccessories[profile.equippedAmuletId]?.level
                      : undefined,
                  },
                  {
                    key: 'ring' as const,
                    label: '戒指',
                    item: equippedRing,
                    level: profile.equippedRingId
                      ? profile.ownedAccessories[profile.equippedRingId]?.level
                      : undefined,
                  },
                ]
              ).map((slotObj) => {
                const color = slotObj.item
                  ? RARITY_COLOR[slotObj.item.rarity]
                  : '#475569';
                const isFocused = subTab === 'gear' && gearSlotFilter === slotObj.key;
                return (
                  <button
                    key={slotObj.key}
                    type="button"
                    onClick={() => focusGearSlot(slotObj.key)}
                    title={slotObj.item ? `${slotObj.item.name} (Lv.${slotObj.level ?? 1})` : `${slotObj.label}（未裝備）`}
                    className={`relative px-1.5 py-1.5 bg-[#121821] hover:bg-[#192230] border text-left flex items-center gap-1.5 cursor-pointer transition-colors ${
                      isFocused ? 'border-amber-500/90' : 'border-slate-800'
                    }`}
                  >
                    {slotObj.item && (
                      <div
                        className="absolute top-0 bottom-0 right-0 w-[2px]"
                        style={{ backgroundColor: color }}
                      />
                    )}
                    <AccessorySchematicSvg kind={slotObj.key} color={color} className="w-5 h-5 shrink-0" />
                    <div className="min-w-0 leading-tight">
                      <div className="text-[10px] text-slate-300 truncate">{slotObj.label}</div>
                      <div className="text-[9px] font-mono tabular-nums text-slate-500 truncate">
                        {slotObj.level ? `Lv.${slotObj.level}` : '空槽'}
                      </div>
                    </div>
                  </button>
                );
              })}

              {/* 可強化摘要徽章 */}
              <button
                type="button"
                onClick={() => {
                  setSubTab('gear');
                  setGearSlotFilter('all');
                  if (upgradeableGearCount > 0) setGearOnlyUpgradeable(true);
                }}
                className={`px-1.5 py-1.5 border text-[10px] font-mono tabular-nums text-center cursor-pointer transition-colors ${
                  upgradeableGearCount > 0
                    ? 'bg-lime-950/50 border-lime-500/60 text-lime-300 hover:bg-lime-900/50'
                    : 'bg-[#121821] border-slate-800 text-slate-500 hover:text-slate-300'
                }`}
              >
                {upgradeableGearCount > 0 ? `可強化 ${upgradeableGearCount} 件` : '全裝已就緒'}
              </button>
            </div>
          </div>
        </div>

        {/* 實時聚合進場戰鬥面板（真實連結 computePlayerStats） */}
        <div className="pt-3 border-t border-slate-800/90">
          <div className="flex items-baseline justify-between mb-2.5">
            <span className="text-xs font-semibold text-slate-200">
              進場作戰面板預覽
            </span>
            <span className="text-[11px] text-slate-500">含強化樹與裝備</span>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
            <StatRow label="結構值" value={String(liveStats.maxHealth)} highlight />
            <StatRow label="輸出倍率" value={`x${liveStats.damageMult.toFixed(2)}`} highlight />
            <StatRow label="暴擊率" value={`${liveStats.critChance}%`} />
            <StatRow label="暴擊傷害" value={`x${liveStats.critDamage.toFixed(2)}`} />
            <StatRow label="射速" value={`${liveStats.attackSpeedPct}%`} />
            <StatRow label="鍍層減傷" value={`${liveStats.armor}%`} />
            <StatRow label="機動倍率" value={`x${liveStats.moveSpeedMult.toFixed(2)}`} />
            <StatRow label="模組偵測度" value={`${liveStats.probeLuck}%`} />
          </div>
        </div>
      </aside>

      {/* ==================== 右欄：分頁作業區 ==================== */}
      <div className="lg:col-span-8 flex flex-col gap-4 min-w-0">
        {/* 子頁籤切換列 */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div className="flex items-center gap-1 bg-[#0b0f14] p-1 border border-slate-800">
            {(
              [
                { id: 'weapons', label: `武器庫 (${ownedWeaponIds.length})` },
                {
                  id: 'gear',
                  label: `護甲與飾品 (${Object.keys(profile.ownedArmors).length + Object.keys(profile.ownedAccessories).length})`,
                },
                { id: 'classes', label: `職業系統 (${profile.unlockedClasses.length}/${CLASSES.length})` },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={subTab === item.id}
                onClick={() => setSubTab(item.id)}
                className={`px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap ${
                  subTab === item.id
                    ? 'bg-amber-600 text-slate-950'
                    : 'text-slate-300 hover:text-white hover:bg-[#171f2b]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onGoToChests}
            className="text-xs text-amber-400 hover:text-amber-300 cursor-pointer whitespace-nowrap"
          >
            前往補給箱獲取更多裝備 →
          </button>
        </div>

        {/* ==================== 子頁籤 A：武器庫 + 精密強化檢視台 ==================== */}
        {subTab === 'weapons' && (
          <div className="flex flex-col gap-4">
            {/* 選中武器精密檢視與前後級強化台 */}
            {selectedWeaponDef && selectedWeaponData && selectedRow && (
              <div className="relative bg-[#121821] border border-slate-700/90 p-4 sm:p-5">
                <CornerBrackets color={RARITY_COLOR[selectedWeaponDef.rarity]} />
                <div
                  className="absolute top-0 left-0 right-0 h-[2px]"
                  style={{ backgroundColor: RARITY_COLOR[selectedWeaponDef.rarity] }}
                />

                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                  {/* 左：藍圖展示框 + 等級進度格 */}
                  <div className="md:col-span-4 flex flex-col items-center justify-center bg-[#0c1016] border border-slate-800 p-4">
                    <WeaponSchematicSvg
                      archetype={selectedWeaponDef.archetype}
                      color={RARITY_COLOR[selectedWeaponDef.rarity]}
                      className="w-20 h-20"
                    />
                    <div className="mt-3 w-full">
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1.5">
                        <span style={{ color: RARITY_COLOR[selectedWeaponDef.rarity] }} className="font-bold">
                          {RARITY_LABEL[selectedWeaponDef.rarity]}
                        </span>
                        <span className="text-slate-300">
                          Lv.{selectedWeaponData.level} / 11
                        </span>
                      </div>
                      {/* 11 格等級刻度條 */}
                      <div className="grid grid-cols-11 gap-1">
                        {Array.from({ length: 11 }).map((_, idx) => (
                          <div
                            key={idx}
                            className="h-1.5"
                            style={{
                              backgroundColor:
                                idx < selectedWeaponData.level
                                  ? RARITY_COLOR[selectedWeaponDef.rarity]
                                  : '#1e293b',
                            }}
                          />
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* 右：武器說明、前後級數值對比與操作按鈕 */}
                  <div className="md:col-span-8 flex flex-col gap-3">
                    <div>
                      <div className="flex flex-wrap items-baseline justify-between gap-2">
                        <h3 className="text-lg font-bold text-slate-100">
                          {selectedWeaponDef.name}
                          <span className="ml-2 text-xs font-mono text-slate-400 font-normal">
                            {selectedWeaponDef.codeName}
                          </span>
                        </h3>
                        <span className="text-xs text-slate-400">
                          {ELEMENT_LABEL[selectedWeaponDef.element]}屬 · 持有副本 {selectedWeaponData.copies}
                        </span>
                      </div>
                      <p className="text-xs text-slate-300 leading-relaxed mt-1.5">
                        {selectedWeaponDef.description}
                      </p>
                    </div>

                    {/* 前後級數值對比矩陣 */}
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#0c1016] border border-slate-800/90 p-3">
                      <DeltaMetric
                        label="基礎傷害"
                        current={String(selectedRow.damage)}
                        next={nextRow && nextRow.damage !== selectedRow.damage ? String(nextRow.damage) : undefined}
                      />
                      <DeltaMetric
                        label="攻擊間隔"
                        current={selectedRow.cooldown === null ? '〔待補〕' : `${selectedRow.cooldown}s`}
                        next={
                          nextRow &&
                          nextRow.cooldown !== null &&
                          nextRow.cooldown !== selectedRow.cooldown
                            ? `${nextRow.cooldown}s`
                            : undefined
                        }
                      />
                      <DeltaMetric
                        label="擊退衝擊"
                        current={String(selectedRow.knockback)}
                        next={
                          nextRow && nextRow.knockback !== selectedRow.knockback
                            ? String(nextRow.knockback)
                            : undefined
                        }
                      />
                      <DeltaMetric
                        label={
                          selectedRow.projectiles
                            ? '發射彈道'
                            : selectedRow.radius
                              ? '作用半徑'
                              : '穿透次數'
                        }
                        current={String(
                          selectedRow.projectiles ??
                            selectedRow.radius ??
                            selectedRow.pierce ??
                            '—',
                        )}
                        next={
                          nextRow
                            ? (() => {
                                const cur =
                                  selectedRow.projectiles ??
                                  selectedRow.radius ??
                                  selectedRow.pierce;
                                const nxt =
                                  nextRow.projectiles ??
                                  nextRow.radius ??
                                  nextRow.pierce;
                                return nxt !== undefined && nxt !== cur ? String(nxt) : undefined;
                              })()
                            : undefined
                        }
                      />
                    </div>

                    {/* 主操作列：裝備 / 卸下 + 強化 */}
                    <div className="flex flex-wrap items-center gap-2.5 pt-1">
                      <button
                        type="button"
                        disabled={!isSelectedEquipped && !canEquipMore}
                        onClick={() => onToggleWeapon(activeWeaponId)}
                        className={`flex-1 min-w-[140px] py-2.5 px-4 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                          isSelectedEquipped
                            ? 'bg-[#1f2937] hover:bg-[#2a374a] border border-slate-600 text-slate-100'
                            : 'bg-amber-600 hover:bg-amber-500 text-slate-950'
                        }`}
                      >
                        {isSelectedEquipped
                          ? profile.equippedWeaponIds.length <= 1
                            ? '已裝備（至少保留 1 把）'
                            : '從武器槽卸下'
                          : canEquipMore
                            ? '裝備至武器槽'
                            : '武器槽已滿'}
                      </button>

                      {selectedUpgradeCost !== null ? (
                        <button
                          type="button"
                          data-testid="upgrade-selected-weapon"
                          disabled={profile.credits < selectedUpgradeCost}
                          onClick={() => onUpgradeWeapon(activeWeaponId)}
                          className="flex-1 min-w-[160px] py-2.5 px-4 text-xs font-bold font-mono tabular-nums bg-lime-600 hover:bg-lime-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                        >
                          強化至 Lv.{selectedWeaponData.level + 1} · {selectedUpgradeCost.toLocaleString()} CR
                        </button>
                      ) : (
                        <div className="px-4 py-2.5 text-xs font-mono font-bold text-amber-300 bg-[#18202c] border border-amber-500/40">
                          已達最高階 Lv.11
                        </div>
                      )}
                    </div>

                    {/* GDD 11.8.1 武器池過濾：停用後補給箱不再開出；總池最低 15 把 */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-800/70 text-[10px] text-slate-400">
                      <span>
                        補給箱武器掉落池{' '}
                        <b className="text-slate-200 font-mono tabular-nums">
                          {weaponPoolStatus.available}/{weaponPoolStatus.total}
                        </b>{' '}
                        · 最低 {WEAPON_POOL_MIN} 把
                      </span>
                      <button
                        type="button"
                        data-testid="toggle-weapon-pool"
                        disabled={!canToggleWeaponPool}
                        onClick={() => onToggleWeaponPool?.(activeWeaponId)}
                        title={
                          isWeaponPoolDisabled
                            ? '恢復此武器進入補給箱掉落池'
                            : isSelectedEquipped
                              ? '此武器正於出戰配置中，請先卸下再停用'
                              : weaponPoolStatus.available <= WEAPON_POOL_MIN
                                ? `武器池最低需保留 ${WEAPON_POOL_MIN} 把`
                                : '停用後補給箱不再開出此武器'
                        }
                        className={`px-2.5 py-1 text-[10px] font-semibold border cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed transition-colors ${
                          isWeaponPoolDisabled
                            ? 'bg-sky-900/40 border-sky-600/60 text-sky-200 hover:bg-sky-800/50'
                            : 'bg-[#1a2230] border-slate-600/80 text-slate-300 hover:bg-slate-700/60'
                        }`}
                      >
                        {isWeaponPoolDisabled ? '恢復武器掉落' : '停用武器掉落'}
                      </button>
                    </div>

                    {/* Section 33：Lv.1 -> Lv.11 完整成長曲線折疊預覽 */}
                    <div className="pt-2 border-t border-slate-800/80">
                      <button
                        type="button"
                        onClick={() => setShowGrowthCurve((v) => !v)}
                        className="text-[11px] font-semibold text-sky-300 hover:text-sky-200 cursor-pointer"
                      >
                        {showGrowthCurve ? '收合 Lv.1–11 完整成長曲線 ▲' : '檢視 Lv.1–11 完整成長曲線與費用 ▼'}
                      </button>
                      {showGrowthCurve && (
                        <div className="mt-2 overflow-x-auto bg-[#090d13] border border-slate-800 p-2">
                          <table className="w-full text-left text-[10px] font-mono tabular-nums">
                            <thead>
                              <tr className="text-slate-400 border-b border-slate-800">
                                <th className="py-1 pr-2">等級</th>
                                <th className="py-1 pr-2">傷害</th>
                                <th className="py-1 pr-2">攻速</th>
                                <th className="py-1 pr-2">擊退</th>
                                <th className="py-1">升下級費用</th>
                              </tr>
                            </thead>
                            <tbody>
                              {selectedWeaponDef.levels.map((lvRow) => {
                                const costNext = getWeaponUpgradeCost(selectedWeaponDef.rarity, lvRow.level);
                                const isCur = lvRow.level === selectedWeaponData.level;
                                return (
                                  <tr
                                    key={lvRow.level}
                                    className={`border-b border-slate-800/50 ${isCur ? 'text-amber-300 font-bold bg-amber-950/20' : 'text-slate-300'}`}
                                  >
                                    <td className="py-1 pr-2">Lv.{lvRow.level}</td>
                                    <td className="py-1 pr-2">{lvRow.damage}</td>
                                    <td className="py-1 pr-2">{lvRow.cooldown === null ? '〔待補〕' : `${lvRow.cooldown}s`}</td>
                                    <td className="py-1 pr-2">{lvRow.knockback}</td>
                                    <td className="py-1">{costNext === null ? '滿級' : `${costNext.toLocaleString()} CR`}</td>
                                  </tr>
                                );
                              })}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 已持有武器庫格網 */}
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                <div className="text-xs font-semibold text-slate-400">
                  已持有武器清單（點選以檢視詳細參數與強化）
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {(['all', 'common', 'refined', 'advanced', 'elite', 'mythic'] as const).map((rf) => (
                    <button
                      key={rf}
                      type="button"
                      aria-pressed={rarityFilter === rf}
                      onClick={() => setRarityFilter(rf)}
                      className={`px-2 py-0.5 text-[10px] border cursor-pointer transition-colors ${
                        rarityFilter === rf
                          ? 'bg-slate-200 border-slate-200 text-slate-950 font-bold'
                          : 'bg-[#10151d] border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {rf === 'all' ? '全部' : RARITY_LABEL[rf]}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-1 mb-2.5">
                {(['all', 'heat', 'wind', 'cryo', 'aqua', 'geo', 'terra', 'arc', 'steel', 'null', 'toxin'] as const).map((ef) => (
                  <button
                    key={ef}
                    type="button"
                    aria-pressed={elementFilter === ef}
                    onClick={() => setElementFilter(ef)}
                    className={`px-2 py-0.5 text-[10px] border cursor-pointer transition-colors ${
                      elementFilter === ef
                        ? 'bg-sky-500 border-sky-400 text-slate-950 font-bold'
                        : 'bg-[#0e131b] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {ef === 'all' ? '全元素' : `${ELEMENT_LABEL[ef]}屬`}
                  </button>
                ))}
              </div>
              {filteredWeaponIds.length === 0 ? (
                <div className="float-idle bg-[#10151d] border border-slate-800 p-5 text-center text-xs text-slate-400">
                  {ownedWeaponIds.length === 0
                    ? '尚未取得任何武器，可前往補給箱回收武器藍圖。'
                    : '目前篩選條件下沒有符合的武器，可切換稀有度或元素條件。'}
                </div>
              ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {filteredWeaponIds.map((wid) => {
                  const def = WEAPON_MAP[wid];
                  const data = profile.ownedWeapons[wid];
                  if (!def || !data) return null;
                  const equipped = profile.equippedWeaponIds.includes(wid);
                  const selected = wid === activeWeaponId;
                  const rColor = RARITY_COLOR[def.rarity];
                  const row = getWeaponLevelStats(wid, data.level);
                  const upCost = getWeaponUpgradeCost(def.rarity, data.level);
                  const readyToUpgrade = upCost !== null && profile.credits >= upCost;

                  return (
                    <button
                      key={wid}
                      type="button"
                      onClick={() => setSelectedWeaponId(wid)}
                      className={`card-lift relative text-left p-3 border transition-colors cursor-pointer flex items-center gap-3 overflow-hidden ${
                        selected
                          ? 'bg-[#1a2330] border-amber-400'
                          : equipped
                            ? 'bg-[#141b25] border-slate-600 hover:border-slate-400'
                            : 'bg-[#10151d] border-slate-800 hover:border-slate-600'
                      }`}
                    >
                      <div
                        className="absolute top-0 left-0 right-0 h-[2px]"
                        style={{ backgroundColor: rColor }}
                      />
                      {equipped && (
                        <div className="absolute top-0 bottom-0 left-0 w-[3px] bg-amber-400" />
                      )}
                      <div className="w-11 h-11 bg-[#0b0f14] border border-slate-800 flex items-center justify-center shrink-0">
                        <WeaponSchematicSvg
                          archetype={def.archetype}
                          color={rColor}
                          className="w-9 h-9"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold text-slate-100 truncate">
                            {def.name}
                          </span>
                          <span className="flex items-center gap-1 shrink-0">
                            {readyToUpgrade && (
                              <span className="px-1 py-0.2 bg-lime-600/90 text-slate-950 font-sans text-[9px] font-bold">
                                可升
                              </span>
                            )}
                            <span className="font-mono text-[11px] text-amber-300">
                              Lv.{data.level}
                            </span>
                          </span>
                        </div>
                        <div className="text-[11px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                          <span style={{ color: rColor }}>{RARITY_LABEL[def.rarity]}</span>
                          <span aria-hidden="true">·</span>
                          <span>{ELEMENT_LABEL[def.element]}屬</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono tabular-nums text-slate-300">
                            傷害 {row.damage}
                          </span>
                        </div>
                        <div className="text-[10px] mt-1 font-medium text-slate-400">
                          {equipped ? (
                            <span className="text-amber-400">作戰掛載中</span>
                          ) : (
                            <span>備用庫存</span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
              )}
            </div>
          </div>
        )}

        {/* ==================== 子頁籤 B：護甲與飾品（v1.9.0 主檢視台 + 精簡 3 欄格） ==================== */}
        {subTab === 'gear' && (
          <div className="flex flex-col gap-4">
            {gearItems.length === 0 ? (
              <div className="bg-[#10151d] border border-slate-800 p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                <div>
                  <div className="text-sm font-bold text-slate-100">尚未持有任何防具或飾品</div>
                  <p className="text-xs text-slate-400 mt-1">
                    開啟補給箱可隨機回收各階頭盔、胸甲、護腿、核心護符與作戰戒指。
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onGoToChests}
                  className="tactical-cut px-4 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
                >
                  前往補給箱
                </button>
              </div>
            ) : (
              <>
                {/* 頂部主檢視台（對齊武器檢視台美學） */}
                {activeGearItem && (() => {
                  const rColor = RARITY_COLOR[activeGearItem.rarity];
                  const radialWash = getRarityRadialWash(activeGearItem.rarity, rColor);
                  const copiesPct =
                    activeGearItem.reqCopies && activeGearItem.reqCopies > 0
                      ? Math.min(100, Math.round((activeGearItem.copies / activeGearItem.reqCopies) * 100))
                      : 100;
                  const copiesReady =
                    activeGearItem.reqCopies !== null && activeGearItem.copies >= activeGearItem.reqCopies;
                  const crReady =
                    activeGearItem.upgradeCR !== null && profile.credits >= activeGearItem.upgradeCR;

                  return (
                    <div
                      className="relative bg-[#101620] border border-slate-800 p-4 sm:p-5 overflow-hidden"
                      style={radialWash ? { backgroundImage: radialWash } : undefined}
                    >
                      <CornerBrackets color={rColor} />
                      <div
                        className="absolute top-0 left-0 right-0 h-[2px]"
                        style={{ backgroundColor: rColor }}
                      />

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
                        {/* 左：向量藍圖展示框 + 等級刻度條 */}
                        <div className="md:col-span-4 flex flex-col items-center justify-center bg-[#0c1016] border border-slate-800 p-4">
                          {activeGearItem.category === 'armor' && activeGearItem.armorSlot ? (
                            <ArmorSchematicSvg
                              slot={activeGearItem.armorSlot}
                              color={rColor}
                              className="w-20 h-20"
                            />
                          ) : (
                            <AccessorySchematicSvg
                              kind={activeGearItem.accKind ?? 'amulet'}
                              color={rColor}
                              className="w-20 h-20"
                            />
                          )}
                          <div className="mt-3 w-full">
                            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1.5">
                              <span style={{ color: rColor }} className="font-bold">
                                {RARITY_LABEL[activeGearItem.rarity]}
                              </span>
                              <span className="text-slate-300">
                                Lv.{activeGearItem.level} / {activeGearItem.maxLevel}
                              </span>
                            </div>
                            <div
                              className="grid gap-1"
                              style={{
                                gridTemplateColumns: `repeat(${activeGearItem.maxLevel}, minmax(0, 1fr))`,
                              }}
                            >
                              {Array.from({ length: activeGearItem.maxLevel }).map((_, idx) => (
                                <div
                                  key={idx}
                                  className="h-1.5"
                                  style={{
                                    backgroundColor:
                                      idx < activeGearItem.level ? rColor : '#1e293b',
                                  }}
                                />
                              ))}
                            </div>
                          </div>
                        </div>

                        {/* 右：名稱、前後級數值對比、份數進度條與主操作 */}
                        <div className="md:col-span-8 flex flex-col gap-3">
                          <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <h3 className="text-lg font-bold text-slate-100">
                                {activeGearItem.name}
                              </h3>
                              <span className="px-1.5 py-0.5 text-[10px] font-mono bg-slate-800/90 text-slate-300 border border-slate-700/80">
                                {activeGearItem.slotLabel}
                              </span>
                              {activeGearItem.equipped && (
                                <span className="px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/20 text-amber-300 border border-amber-500/50">
                                  目前穿戴中
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-2 text-xs text-slate-400">
                              {activeGearItem.setName && (
                                <span>{activeGearItem.setName}</span>
                              )}
                              {activeGearItem.deltaVsEquipped && (
                                <span
                                  className={`px-1.5 py-0.5 text-[11px] font-mono tabular-nums border ${
                                    activeGearItem.deltaVsEquipped.tone === 'up'
                                      ? 'bg-lime-950/60 border-lime-500/50 text-lime-300'
                                      : activeGearItem.deltaVsEquipped.tone === 'down'
                                        ? 'bg-rose-950/60 border-rose-500/50 text-rose-300'
                                        : 'bg-slate-900 border-slate-700 text-slate-400'
                                  }`}
                                >
                                  對比已裝：{activeGearItem.deltaVsEquipped.text}
                                </span>
                              )}
                            </div>
                          </div>

                          {/* 前後級數值對比矩陣 */}
                          {activeGearItem.category === 'armor' && activeGearItem.armorRow ? (
                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 bg-[#0c1016] border border-slate-800/90 p-3">
                              <DeltaMetric
                                label="結構值"
                                current={`+${activeGearItem.armorRow.maxHealth}`}
                                next={
                                  activeGearItem.armorNext &&
                                  activeGearItem.armorNext.maxHealth !== activeGearItem.armorRow.maxHealth
                                    ? `+${activeGearItem.armorNext.maxHealth}`
                                    : undefined
                                }
                              />
                              <DeltaMetric
                                label="鍍層減傷"
                                current={activeGearItem.armorRow.armor ? `+${activeGearItem.armorRow.armor}%` : '—'}
                                next={
                                  activeGearItem.armorNext?.armor &&
                                  activeGearItem.armorNext.armor !== activeGearItem.armorRow.armor
                                    ? `+${activeGearItem.armorNext.armor}%`
                                    : undefined
                                }
                              />
                              <DeltaMetric
                                label="規避率"
                                current={activeGearItem.armorRow.evasion ? `+${activeGearItem.armorRow.evasion}%` : '—'}
                                next={
                                  activeGearItem.armorNext?.evasion &&
                                  activeGearItem.armorNext.evasion !== activeGearItem.armorRow.evasion
                                    ? `+${activeGearItem.armorNext.evasion}%`
                                    : undefined
                                }
                              />
                            </div>
                          ) : activeGearItem.accRow ? (
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 bg-[#0c1016] border border-slate-800/90 p-3">
                              <DeltaMetric
                                label="輸出加成"
                                current={`+${activeGearItem.accRow.damagePct}%`}
                                next={
                                  activeGearItem.accNext &&
                                  activeGearItem.accNext.damagePct !== activeGearItem.accRow.damagePct
                                    ? `+${activeGearItem.accNext.damagePct}%`
                                    : undefined
                                }
                              />
                              <DeltaMetric
                                label="暴擊率"
                                current={activeGearItem.accRow.critChance ? `+${activeGearItem.accRow.critChance}%` : '—'}
                                next={
                                  activeGearItem.accNext?.critChance &&
                                  activeGearItem.accNext.critChance !== activeGearItem.accRow.critChance
                                    ? `+${activeGearItem.accNext.critChance}%`
                                    : undefined
                                }
                              />
                              <DeltaMetric
                                label="射速"
                                current={activeGearItem.accRow.attackSpeedPct ? `+${activeGearItem.accRow.attackSpeedPct}%` : '—'}
                                next={
                                  activeGearItem.accNext?.attackSpeedPct &&
                                  activeGearItem.accNext.attackSpeedPct !== activeGearItem.accRow.attackSpeedPct
                                    ? `+${activeGearItem.accNext.attackSpeedPct}%`
                                    : undefined
                                }
                              />
                              <DeltaMetric
                                label="生命汲取"
                                current={activeGearItem.accRow.lifesteal ? `+${activeGearItem.accRow.lifesteal}%` : '—'}
                                next={
                                  activeGearItem.accNext?.lifesteal &&
                                  activeGearItem.accNext.lifesteal !== activeGearItem.accRow.lifesteal
                                    ? `+${activeGearItem.accNext.lifesteal}%`
                                    : undefined
                                }
                              />
                            </div>
                          ) : null}

                          {/* 副本份數進度條與強化費用 */}
                          <div className="bg-[#0c1016] border border-slate-800/80 px-3 py-2">
                            {activeGearItem.upgradeCR !== null && activeGearItem.reqCopies !== null ? (
                              <div className="flex flex-col gap-1.5">
                                <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                                  <span className={copiesReady ? 'text-lime-400 font-semibold' : 'text-slate-300'}>
                                    強化份數：{activeGearItem.copies} / {activeGearItem.reqCopies}
                                  </span>
                                  <span className={crReady ? 'text-amber-300' : 'text-rose-400'}>
                                    費用：{activeGearItem.upgradeCR} CR
                                  </span>
                                </div>
                                <div className="h-1.5 bg-slate-800 overflow-hidden">
                                  <div
                                    className="h-full transition-all duration-300"
                                    style={{
                                      width: `${copiesPct}%`,
                                      backgroundColor: copiesReady ? '#84cc16' : rColor,
                                    }}
                                  />
                                </div>
                              </div>
                            ) : (
                              <div className="text-[11px] font-mono text-amber-300">
                                已達最高強化階級 Lv.{activeGearItem.maxLevel}（持有副本 {activeGearItem.copies}）
                              </div>
                            )}
                          </div>

                          {/* 主操作列：穿戴/卸下 + 單件強化 + 一鍵強化 */}
                          <div className="flex flex-wrap items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                if (activeGearItem.category === 'armor' && activeGearItem.armorSlot) {
                                  onEquipArmor(activeGearItem.armorSlot, activeGearItem.id);
                                } else if (activeGearItem.accKind) {
                                  onEquipAccessory(activeGearItem.accKind, activeGearItem.id);
                                }
                              }}
                              className={`tactical-cut flex-1 min-w-[120px] py-2 px-4 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                                activeGearItem.equipped
                                  ? 'bg-[#1f2937] hover:bg-[#2a374a] border border-slate-600 text-slate-100'
                                  : 'bg-amber-600 hover:bg-amber-500 text-slate-950'
                              }`}
                            >
                              {activeGearItem.equipped
                                ? '卸下此裝備'
                                : activeGearItem.category === 'armor'
                                  ? '立即穿戴'
                                  : '立即裝備'}
                            </button>

                            {activeGearItem.upgradeCR !== null && activeGearItem.reqCopies !== null && (
                              <button
                                type="button"
                                disabled={!activeGearItem.canUpgrade}
                                onClick={() => {
                                  if (activeGearItem.category === 'armor') {
                                    onUpgradeArmor(activeGearItem.id);
                                  } else {
                                    onUpgradeAccessory(activeGearItem.id);
                                  }
                                }}
                                className="py-2 px-4 bg-lime-600 hover:bg-lime-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-bold text-xs cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                              >
                                強化至 Lv.{activeGearItem.level + 1}
                              </button>
                            )}

                            <button
                              type="button"
                              data-testid="upgrade-all-gear-btn"
                              disabled={upgradeableGearCount === 0}
                              onClick={onUpgradeAllGear}
                              className="py-2 px-3 bg-[#152019] hover:bg-[#1d2e22] disabled:bg-[#111720] disabled:text-slate-600 border border-lime-700/60 disabled:border-slate-800 text-lime-300 font-semibold text-xs cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                            >
                              一鍵強化全部 ({upgradeableGearCount})
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })()}

                {/* 槽位篩選列 + 僅看可強化 */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {(
                      [
                        { id: 'all' as const, label: '全部裝備' },
                        { id: 'helmet' as const, label: '頭盔' },
                        { id: 'chest' as const, label: '胸甲' },
                        { id: 'legs' as const, label: '護腿' },
                        { id: 'amulet' as const, label: '護符' },
                        { id: 'ring' as const, label: '戒指' },
                      ]
                    ).map((chip) => {
                      const count =
                        chip.id === 'all'
                          ? gearItems.length
                          : gearItems.filter((g) => g.slotKey === chip.id).length;
                      const active = gearSlotFilter === chip.id;
                      return (
                        <button
                          key={chip.id}
                          type="button"
                          aria-pressed={active}
                          onClick={() => setGearSlotFilter(chip.id)}
                          className={`px-2.5 py-1 text-xs border cursor-pointer transition-colors font-mono tabular-nums ${
                            active
                              ? 'bg-amber-600/20 border-amber-500 text-amber-300 font-semibold'
                              : 'bg-[#101620] border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                          }`}
                        >
                          <span className="font-sans">{chip.label}</span> ({count})
                        </button>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    onClick={() => setGearOnlyUpgradeable((v) => !v)}
                    className={`px-2.5 py-1 text-xs border cursor-pointer transition-colors ${
                      gearOnlyUpgradeable
                        ? 'bg-lime-600/20 border-lime-500 text-lime-300 font-semibold'
                        : 'bg-[#101620] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    僅看可強化 ({upgradeableGearCount})
                  </button>
                </div>

                {/* 精簡 3 欄裝備格（單擊切換主檢視台，附即時數值差） */}
                {filteredGearItems.length === 0 ? (
                  <div className="float-idle bg-[#10151d] border border-slate-800 p-5 text-center text-xs text-slate-400">
                    目前篩選條件下沒有符合的裝備，可切換槽位或取消「僅看可強化」。
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                    {filteredGearItems.map((item) => {
                      const rColor = RARITY_COLOR[item.rarity];
                      const isSelected = activeGearItem?.key === item.key;
                      const radialWash = getRarityRadialWash(item.rarity, rColor);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setSelectedGearKey(item.key)}
                          style={radialWash ? { backgroundImage: radialWash } : undefined}
                          className={`card-lift relative p-3 border text-left flex flex-col gap-2 cursor-pointer transition-colors overflow-hidden ${
                            isSelected
                              ? 'bg-[#182230] border-amber-400/90'
                              : item.equipped
                                ? 'bg-[#141d28] border-amber-600/50 hover:border-amber-500/80'
                                : 'bg-[#111720] border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          {/* 頂部稀有度色條 */}
                          <div
                            className="absolute top-0 left-0 right-0 h-[2px]"
                            style={{ backgroundColor: rColor }}
                          />
                          {/* 左側 3px 琥珀已穿戴色條 */}
                          {item.equipped && (
                            <div className="absolute top-0 bottom-0 left-0 w-[3px] bg-amber-400" />
                          )}

                          <div className="flex items-start gap-2.5">
                            <div className="w-10 h-10 bg-[#0b0f14] border border-slate-800 flex items-center justify-center shrink-0">
                              {item.category === 'armor' && item.armorSlot ? (
                                <ArmorSchematicSvg slot={item.armorSlot} color={rColor} className="w-7 h-7" />
                              ) : (
                                <AccessorySchematicSvg kind={item.accKind ?? 'amulet'} color={rColor} className="w-7 h-7" />
                              )}
                            </div>

                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-1 text-[10px]">
                                <span className="truncate">
                                  <span style={{ color: rColor }} className="font-semibold">
                                    {RARITY_LABEL[item.rarity]}
                                  </span>
                                  <span className="text-slate-600 mx-1">·</span>
                                  <span className="text-slate-400">{item.slotLabel}</span>
                                </span>
                                <span className="font-mono tabular-nums text-slate-300 shrink-0">
                                  Lv.{item.level}
                                </span>
                              </div>

                              <div className="text-xs font-bold text-slate-100 truncate mt-0.5">
                                {item.name}
                              </div>

                              <div className="flex items-center justify-between gap-1 mt-1 text-[11px] font-mono tabular-nums">
                                <span className="text-slate-300 truncate">{item.primaryText}</span>
                                {item.equipped ? (
                                  <span className="text-[10px] font-sans font-semibold text-amber-300 shrink-0">
                                    已裝
                                  </span>
                                ) : item.deltaVsEquipped ? (
                                  <span
                                    className={`text-[10px] shrink-0 ${
                                      item.deltaVsEquipped.tone === 'up'
                                        ? 'text-lime-400'
                                        : item.deltaVsEquipped.tone === 'down'
                                          ? 'text-rose-400'
                                          : 'text-slate-500'
                                    }`}
                                  >
                                    {item.deltaVsEquipped.text}
                                  </span>
                                ) : null}
                              </div>
                            </div>
                          </div>

                          {/* 底部精簡資訊列：副屬性 / 份數 / 可升徽章 */}
                          <div className="pt-1.5 border-t border-slate-800/70 flex items-center justify-between gap-2 text-[10px] font-mono tabular-nums">
                            <span className="text-slate-400 truncate">
                              {item.secondaryText || (item.reqCopies ? `份數 ${item.copies}/${item.reqCopies}` : '已滿階')}
                            </span>
                            {item.canUpgrade && (
                              <span className="px-1.5 py-0.5 bg-lime-600 text-slate-950 font-sans font-bold text-[10px] shrink-0">
                                可升
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* ==================== 子頁籤 C：六大職業名冊 ==================== */}
        {subTab === 'classes' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {CLASSES.map((c) => {
              const unlocked = profile.unlockedClasses.includes(c.id);
              const active = profile.activeClassId === c.id;
              const color =
                c.rarity === 'starter' ? '#e0912a' : RARITY_COLOR[c.rarity];

              return (
                <div
                  key={c.id}
                  className={`relative p-4 border flex flex-col justify-between gap-3 ${
                    active
                      ? 'bg-[#18212e] border-amber-500'
                      : 'bg-[#111720] border-slate-800'
                  }`}
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-[2px]"
                    style={{ backgroundColor: color }}
                  />
                  <div className="flex items-start gap-3">
                    <ClassEmblemSvg
                      classId={c.id}
                      color={color}
                      className="w-11 h-11 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <span className="text-sm font-bold text-slate-100">{c.name}</span>
                        <span className="font-mono text-[11px] text-slate-400">
                          {c.codeName}
                        </span>
                      </div>
                      <div className="text-xs text-amber-300 mt-1 font-medium">
                        主動技能：{c.skillName} · 冷卻 {c.cooldownSec}s
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed mt-1.5">
                        {c.skillDesc}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={!unlocked && profile.credits < c.costCR}
                    onClick={() => onSelectClass(c.id)}
                    className={`w-full py-2 text-xs font-bold cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                      active
                        ? 'bg-slate-700 text-slate-200'
                        : unlocked
                          ? 'bg-sky-600 hover:bg-sky-500 text-white'
                          : 'bg-amber-600 hover:bg-amber-500 text-slate-950 font-mono tabular-nums'
                    }`}
                  >
                    {active
                      ? '目前出戰中'
                      : unlocked
                        ? '切換為出戰職業'
                        : `解鎖職業 · ${c.costCR.toLocaleString()} CR`}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

function StatRow({
  label,
  value,
  highlight = false,
}: {
  label: string;
  value: string;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between border-b border-slate-800/60 pb-1.5">
      <span className="text-slate-400">{label}</span>
      <span
        className={`font-mono tabular-nums font-bold ${
          highlight ? 'text-amber-300' : 'text-slate-100'
        }`}
      >
        {value}
      </span>
    </div>
  );
}

function DeltaMetric({
  label,
  current,
  next,
}: {
  label: string;
  current: string;
  next?: string;
}) {
  return (
    <div className="flex flex-col gap-0.5">
      <span className="text-[11px] text-slate-400">{label}</span>
      <div className="font-mono tabular-nums text-sm font-bold text-slate-100 flex items-baseline gap-1.5">
        <span>{current}</span>
        {next && (
          <span className="text-xs text-lime-400 font-semibold">→ {next}</span>
        )}
      </div>
    </div>
  );
}
