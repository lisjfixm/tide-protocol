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
  type ArmorSlot,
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
  onUpgradeWeapon: (weaponId: string) => void;
  onEquipArmor: (slot: ArmorSlot, armorId: string) => void;
  onUpgradeArmor: (armorId: string) => void;
  onEquipAccessory: (kind: 'amulet' | 'ring', id: string) => void;
  onUpgradeAccessory: (accessoryId: string) => void;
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
  onUpgradeWeapon,
  onEquipArmor,
  onUpgradeArmor,
  onEquipAccessory,
  onUpgradeAccessory,
  onSelectClass,
  onSavePreset,
  onApplyPreset,
  onAutoEquipBest,
  onGoToChests,
  onGoToTree,
}) => {
  const [subTab, setSubTab] = useState<ArsenalSubTab>('weapons');
  const [rarityFilter, setRarityFilter] = useState<Rarity | 'all'>('all');
  const ownedWeaponIds = useMemo(
    () => Object.keys(profile.ownedWeapons),
    [profile.ownedWeapons],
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

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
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
                    {preset ? `${preset.name} (${preset.equippedWeaponIds.length}武)` : `空槽 #${slotIdx + 1}`}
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
                    <span className="text-[10px]">強化樹解鎖</span>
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
                  className={`relative h-[72px] p-1.5 border flex flex-col items-center justify-between cursor-pointer transition-colors overflow-hidden ${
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

        {/* 防具與飾品 5 格穿戴總覽 */}
        <div>
          <div className="flex items-baseline justify-between mb-2">
            <span className="text-xs font-semibold text-slate-200">
              防具與飾品配置
            </span>
            <button
              type="button"
              onClick={() => setSubTab('gear')}
              className="text-[11px] text-amber-400 hover:text-amber-300 cursor-pointer"
            >
              管理配置
            </button>
          </div>
          <div className="grid grid-cols-5 gap-1.5">
            {(
              [
                {
                  key: 'helmet',
                  label: '頭盔',
                  item: equippedHelmet,
                  render: (c: string) => (
                    <ArmorSchematicSvg slot="helmet" color={c} className="w-6 h-6" />
                  ),
                },
                {
                  key: 'chest',
                  label: '胸甲',
                  item: equippedChest,
                  render: (c: string) => (
                    <ArmorSchematicSvg slot="chest" color={c} className="w-6 h-6" />
                  ),
                },
                {
                  key: 'legs',
                  label: '護腿',
                  item: equippedLegs,
                  render: (c: string) => (
                    <ArmorSchematicSvg slot="legs" color={c} className="w-6 h-6" />
                  ),
                },
                {
                  key: 'amulet',
                  label: '護符',
                  item: equippedAmulet,
                  render: (c: string) => (
                    <AccessorySchematicSvg kind="amulet" color={c} className="w-6 h-6" />
                  ),
                },
                {
                  key: 'ring',
                  label: '戒指',
                  item: equippedRing,
                  render: (c: string) => (
                    <AccessorySchematicSvg kind="ring" color={c} className="w-6 h-6" />
                  ),
                },
              ] as const
            ).map((slotObj) => {
              const color = slotObj.item
                ? RARITY_COLOR[slotObj.item.rarity]
                : '#475569';
              return (
                <button
                  key={slotObj.key}
                  type="button"
                  onClick={() => setSubTab('gear')}
                  title={slotObj.item ? slotObj.item.name : `${slotObj.label}（未裝備）`}
                  className="relative py-2 px-1 bg-[#121821] hover:bg-[#192230] border border-slate-800 flex flex-col items-center gap-1 cursor-pointer transition-colors"
                >
                  {slotObj.item && (
                    <div
                      className="absolute top-0 left-0 right-0 h-[2px]"
                      style={{ backgroundColor: color }}
                    />
                  )}
                  {slotObj.render(color)}
                  <span className="text-[10px] text-slate-400 truncate max-w-full">
                    {slotObj.label}
                  </span>
                </button>
              );
            })}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2.5">
                {ownedWeaponIds
                  .filter((wid) => rarityFilter === 'all' || WEAPON_MAP[wid]?.rarity === rarityFilter)
                  .map((wid) => {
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
                      className={`relative text-left p-3 border transition-colors cursor-pointer flex items-center gap-3 overflow-hidden ${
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
            </div>
          </div>
        )}

        {/* ==================== 子頁籤 B：護甲與飾品 ==================== */}
        {subTab === 'gear' && (
          <div className="flex flex-col gap-5">
            {/* 護甲區塊 */}
            <section>
              <div className="flex items-baseline justify-between mb-2.5">
                <h3 className="text-sm font-bold text-slate-100">戰術護甲（頭盔 / 胸甲 / 護腿）</h3>
                <span className="text-xs text-slate-400">
                  已持有 {Object.keys(profile.ownedArmors).length} 件
                </span>
              </div>

              {Object.keys(profile.ownedArmors).length === 0 ? (
                <div className="bg-[#10151d] border border-slate-800 p-5 flex items-center justify-between gap-4">
                  <p className="text-xs text-slate-400">
                    尚未持有任何護甲，開啟補給箱即可取得防具組件。
                  </p>
                  <button
                    type="button"
                    onClick={onGoToChests}
                    className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
                  >
                    前往補給箱
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {Object.entries(profile.ownedArmors).map(([aid, d]) => {
                    const def = ARMORS.find((a) => a.id === aid);
                    if (!def) return null;
                    const equipped = profile.equippedArmor[def.slot] === aid;
                    const row = def.levels[Math.min(def.levels.length - 1, d.level - 1)];
                    const nextRowA = d.level < def.levels.length ? def.levels[d.level] : null;
                    const canUpgrade =
                      row.upgradeCR !== null &&
                      row.copies !== null &&
                      nextRowA !== null &&
                      profile.credits >= row.upgradeCR &&
                      d.copies >= row.copies;
                    const rColor = RARITY_COLOR[def.rarity];

                    return (
                      <div
                        key={aid}
                        className={`relative p-3.5 border flex flex-col gap-3 ${
                          equipped
                            ? 'bg-[#17202c] border-amber-500/80'
                            : 'bg-[#111720] border-slate-800'
                        }`}
                      >
                        <div
                          className="absolute top-0 left-0 right-0 h-[2px]"
                          style={{ backgroundColor: rColor }}
                        />
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 bg-[#0b0f14] border border-slate-800 flex items-center justify-center shrink-0">
                              <ArmorSchematicSvg slot={def.slot} color={rColor} className="w-8 h-8" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-[11px]">
                                <span style={{ color: rColor }} className="font-semibold">
                                  {RARITY_LABEL[def.rarity]}
                                </span>
                                <span className="text-slate-600">·</span>
                                <span className="text-slate-400">{ARMOR_SLOT_LABEL[def.slot]}</span>
                                <span className="text-slate-600">·</span>
                                <span className="font-mono text-slate-300">Lv.{d.level}</span>
                              </div>
                              <div className="text-sm font-bold text-slate-100 truncate mt-0.5">
                                {def.name}
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-300 mt-1">
                                +{row.maxHealth} 結構值
                                {nextRowA ? ` → ${nextRowA.maxHealth}` : ''}
                                {row.armor ? ` · +${row.armor}% 鍍層` : ''}
                                {row.evasion ? ` · +${row.evasion}% 規避` : ''}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onEquipArmor(def.slot, aid)}
                            className={`px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                              equipped
                                ? 'bg-slate-700 hover:bg-slate-600 text-slate-100'
                                : 'bg-amber-600 hover:bg-amber-500 text-slate-950'
                            }`}
                          >
                            {equipped ? '卸下' : '穿戴'}
                          </button>
                        </div>

                        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                          {row.upgradeCR !== null && row.copies !== null && nextRowA ? (
                            <>
                              <span className="text-slate-400">
                                份數 {d.copies}/{row.copies} · 費用 {row.upgradeCR} CR
                              </span>
                              <button
                                type="button"
                                disabled={!canUpgrade}
                                onClick={() => onUpgradeArmor(aid)}
                                className="px-2.5 py-1 bg-lime-600 hover:bg-lime-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-sans font-bold text-[11px] cursor-pointer disabled:cursor-not-allowed transition-colors"
                              >
                                強化至 Lv.{d.level + 1}
                              </button>
                            </>
                          ) : (
                            <span className="text-amber-300">已達最高階 Lv.{def.levels.length}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* 護符與戒指區塊 */}
            <section>
              <div className="flex items-baseline justify-between mb-2.5">
                <h3 className="text-sm font-bold text-slate-100">核心護符與作戰戒指</h3>
                <span className="text-xs text-slate-400">
                  已持有 {Object.keys(profile.ownedAccessories).length} 件
                </span>
              </div>

              {Object.keys(profile.ownedAccessories).length === 0 ? (
                <div className="bg-[#10151d] border border-slate-800 p-5 flex items-center justify-between gap-4">
                  <p className="text-xs text-slate-400">
                    尚未持有護符或戒指。開啟補給箱可隨機回收高階輸出飾品。
                  </p>
                  <button
                    type="button"
                    onClick={onGoToChests}
                    className="px-3.5 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
                  >
                    開啟補給箱
                  </button>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {Object.entries(profile.ownedAccessories).map(([id, d]) => {
                    const def = ACCESSORIES.find((a) => a.id === id);
                    if (!def) return null;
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
                    const rColor = RARITY_COLOR[def.rarity];

                    return (
                      <div
                        key={id}
                        className={`relative p-3.5 border flex flex-col gap-3 ${
                          equipped
                            ? 'bg-[#17202c] border-amber-500/80'
                            : 'bg-[#111720] border-slate-800'
                        }`}
                      >
                        <div
                          className="absolute top-0 left-0 right-0 h-[2px]"
                          style={{ backgroundColor: rColor }}
                        />
                        <div className="flex items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 bg-[#0b0f14] border border-slate-800 flex items-center justify-center shrink-0">
                              <AccessorySchematicSvg kind={def.kind} color={rColor} className="w-8 h-8" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-[11px]">
                                <span style={{ color: rColor }} className="font-semibold">
                                  {RARITY_LABEL[def.rarity]}
                                </span>
                                <span className="text-slate-600">·</span>
                                <span className="text-slate-400">
                                  {def.kind === 'amulet' ? '護符' : '戒指'}
                                </span>
                                <span className="text-slate-600">·</span>
                                <span className="font-mono text-slate-300">Lv.{d.level}</span>
                              </div>
                              <div className="text-sm font-bold text-slate-100 truncate mt-0.5">
                                {def.name}
                              </div>
                              <div className="text-[11px] font-mono tabular-nums text-slate-300 mt-1">
                                +{row.damagePct}% 輸出
                                {nextRowAcc ? ` → ${nextRowAcc.damagePct}%` : ''}
                                {row.critChance ? ` · +${row.critChance}% 暴擊` : ''}
                                {row.attackSpeedPct ? ` · +${row.attackSpeedPct}% 射速` : ''}
                                {row.lifesteal ? ` · +${row.lifesteal}% 汲取` : ''}
                              </div>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onEquipAccessory(def.kind, id)}
                            className={`px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                              equipped
                                ? 'bg-slate-700 hover:bg-slate-600 text-slate-100'
                                : 'bg-amber-600 hover:bg-amber-500 text-slate-950'
                            }`}
                          >
                            {equipped ? '卸下' : '裝備'}
                          </button>
                        </div>

                        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                          {row.upgradeCR !== null && row.copies !== null && nextRowAcc ? (
                            <>
                              <span className="text-slate-400">
                                份數 {d.copies}/{row.copies} · 費用 {row.upgradeCR} CR
                              </span>
                              <button
                                type="button"
                                disabled={!canUpgrade}
                                onClick={() => onUpgradeAccessory(id)}
                                className="px-2.5 py-1 bg-lime-600 hover:bg-lime-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-sans font-bold text-[11px] cursor-pointer disabled:cursor-not-allowed transition-colors"
                              >
                                強化至 Lv.{d.level + 1}
                              </button>
                            </>
                          ) : (
                            <span className="text-amber-300">已達最高階 Lv.{def.levels.length}</span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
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
