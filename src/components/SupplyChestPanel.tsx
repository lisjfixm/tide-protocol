/**
 * 《潮蝕協議》專業補給箱解碼艙（GDD 第 9 章五階常規補給箱）
 * 包含：主解碼展示艙、視覺化掉率分布長條、開箱解碼脈衝與戰利品詳情卡片、五階選擇列與本次開箱紀錄
 */
import React, { useEffect, useRef, useState } from 'react';
import {
  ACCESSORY_MAP,
  ARMOR_MAP,
  CHEST_ORDER,
  SUPPLY_CHESTS,
} from '../game/data/equipment';
import {
  ELEMENT_LABEL,
  RARITY_COLOR,
  RARITY_LABEL,
  RARITY_ORDER_RANK,
  type ChestTier,
  type Rarity,
} from '../game/data/types';
import { getWeaponLevelStats, WEAPON_MAP } from '../game/data/weapons';
import type { ChestDropResult } from '../game/logic/chestLoot';
import type { MetaProfile } from '../game/logic/metaStore';
import { SoundSynth } from '../game/engine/audio';
import {
  AccessorySchematicSvg,
  ArmorSchematicSvg,
  CornerBrackets,
  SupplyCrateSvg,
  WeaponSchematicSvg,
} from './TacticalGlyphs';

interface SupplyChestPanelProps {
  profile: MetaProfile;
  onOpenChest: (tier: ChestTier, buy: boolean) => ChestDropResult | null;
  onOpenChestBatch: (tier: ChestTier, count: number) => ChestDropResult[];
  onGoToArsenal: () => void;
}

interface DropLogEntry {
  key: number;
  drop: ChestDropResult;
  isNew: boolean;
  tier: ChestTier;
}

const KIND_LABEL: Record<ChestDropResult['kind'], string> = {
  weapon: '武器',
  armor: '戰術護甲',
  amulet: '核心護符',
  ring: '作戰戒指',
};


function getChestRadialWash(rarity: Rarity, color: string): string | undefined {
  if (rarity === 'advanced' || rarity === 'elite' || rarity === 'mythic') {
    return `radial-gradient(ellipse 80% 60% at 50% 0%, ${color}28 0%, transparent 72%)`;
  }
  return undefined;
}

function describeDropStats(drop: ChestDropResult): string {
  if (drop.kind === 'weapon') {
    const def = WEAPON_MAP[drop.id];
    if (!def) return '';
    const lv1 = getWeaponLevelStats(drop.id, 1);
    return `${ELEMENT_LABEL[def.element]}屬 · 基礎傷害 ${lv1.damage} · 攻速 ${lv1.cooldown === null ? '〔待補〕' : `${lv1.cooldown}s`}`;
  }
  if (drop.kind === 'armor') {
    const def = ARMOR_MAP[drop.id];
    if (!def) return '';
    const lv1 = def.levels[0];
    return `結構值 +${lv1.maxHealth}${lv1.armor ? ` · 鍍層 +${lv1.armor}%` : ''}`;
  }
  const acc = ACCESSORY_MAP[drop.id];
  if (!acc) return '';
  const lv1 = acc.levels[0];
  return `輸出 +${lv1.damagePct}%${lv1.critChance ? ` · 暴擊 +${lv1.critChance}%` : ''}`;
}

export const SupplyChestPanel: React.FC<SupplyChestPanelProps> = ({
  profile,
  onOpenChest,
  onOpenChestBatch,
  onGoToArsenal,
}) => {
  const [selectedTier, setSelectedTier] = useState<ChestTier>(() => {
    const firstOwned = CHEST_ORDER.find((t) => (profile.ownedChests[t] ?? 0) > 0);
    return firstOwned ?? 'common';
  });
  const [decrypting, setDecrypting] = useState(false);
  const [latestEntry, setLatestEntry] = useState<DropLogEntry | null>(null);
  const [batchEntries, setBatchEntries] = useState<DropLogEntry[]>([]);
  const [history, setHistory] = useState<DropLogEntry[]>([]);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const seqRef = useRef(0);
  const synthRef = useRef<SoundSynth | null>(null);
  /** 解碼進行中重入鎖：state 更新為非同步，快速連點需以 ref 兜底，避免重複扣箱／扣 CR */
  const busyRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) window.clearTimeout(timerRef.current);
      synthRef.current?.dispose();
    };
  }, []);

  const playRevealChime = (rarity: Rarity) => {
    if (profile.mutedPref) return;
    if (!synthRef.current) synthRef.current = new SoundSynth();
    synthRef.current.setMuted(Boolean(profile.mutedPref));
    synthRef.current.playRarityReveal(rarity);
  };

  const chestDef = SUPPLY_CHESTS[selectedTier] ?? SUPPLY_CHESTS.common;
  const ownedCount = profile.ownedChests[selectedTier] ?? 0;
  const tierColor = RARITY_COLOR[selectedTier];

  const triggerBatchOpen = (openAll = false) => {
    setFeedbackMsg(null);
    if (busyRef.current) return;
    const batchCount = openAll ? Math.min(50, ownedCount) : Math.min(5, ownedCount);
    if (batchCount <= 0) {
      setFeedbackMsg('目前沒有此階補給箱庫存。');
      return;
    }
    busyRef.current = true;
    const prevOwnedWeapons = { ...profile.ownedWeapons };
    const prevOwnedArmors = { ...profile.ownedArmors };
    const prevOwnedAcc = { ...profile.ownedAccessories };

    const drops = onOpenChestBatch(selectedTier, batchCount);
    if (drops.length === 0) {
      busyRef.current = false;
      return;
    }

    const entries: DropLogEntry[] = drops.map((drop) => {
      const wasOwned =
        drop.kind === 'weapon'
          ? Boolean(prevOwnedWeapons[drop.id])
          : drop.kind === 'armor'
            ? Boolean(prevOwnedArmors[drop.id])
            : Boolean(prevOwnedAcc[drop.id]);
      if (drop.kind === 'weapon') prevOwnedWeapons[drop.id] = { level: 1, copies: 1 };
      else if (drop.kind === 'armor') prevOwnedArmors[drop.id] = { level: 1, copies: 1 };
      else prevOwnedAcc[drop.id] = { level: 1, copies: 1 };
      seqRef.current += 1;
      return {
        key: seqRef.current,
        drop,
        isNew: !wasOwned,
        tier: selectedTier,
      };
    });

    const ranked = [...entries].sort(
      (a, b) => RARITY_ORDER_RANK[b.drop.rarity] - RARITY_ORDER_RANK[a.drop.rarity],
    );

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setDecrypting(true);
    setLatestEntry(null);
    setBatchEntries([]);
    timerRef.current = window.setTimeout(() => {
      setDecrypting(false);
      const topEntry = ranked[0] ?? null;
      setLatestEntry(topEntry);
      setBatchEntries(ranked.slice(0, 6));
      if (topEntry) playRevealChime(topEntry.drop.rarity);
      setHistory((prev) => [...entries.reverse(), ...prev].slice(0, 12));
      busyRef.current = false;
      timerRef.current = null;
    }, 260);
  };

  const triggerOpen = (buy: boolean) => {
    setFeedbackMsg(null);
    if (busyRef.current) return;
    if (!buy && ownedCount <= 0) {
      setFeedbackMsg('目前沒有此階補給箱庫存。');
      return;
    }
    if (buy && profile.credits < chestDef.costCR) {
      setFeedbackMsg('信用點不足，無法購買此補給箱。');
      return;
    }
    busyRef.current = true;

    // 記錄開箱前持有狀態以判定是否為「全新解鎖」
    const prevOwnedWeapons = { ...profile.ownedWeapons };
    const prevOwnedArmors = { ...profile.ownedArmors };
    const prevOwnedAcc = { ...profile.ownedAccessories };

    const drop = onOpenChest(selectedTier, buy);
    if (!drop) {
      busyRef.current = false;
      setFeedbackMsg(buy ? '信用點不足，無法購買此補給箱。' : '目前沒有庫存補給箱。');
      return;
    }

    const wasOwned =
      drop.kind === 'weapon'
        ? Boolean(prevOwnedWeapons[drop.id])
        : drop.kind === 'armor'
          ? Boolean(prevOwnedArmors[drop.id])
          : Boolean(prevOwnedAcc[drop.id]);

    seqRef.current += 1;
    const entry: DropLogEntry = {
      key: seqRef.current,
      drop,
      isNew: !wasOwned,
      tier: selectedTier,
    };

    if (timerRef.current !== null) window.clearTimeout(timerRef.current);
    setDecrypting(true);
    setLatestEntry(null);
    setBatchEntries([]);

    // 260ms 精密解碼脈衝後揭曉戰利品（節奏俐落，兼具開箱儀式感）
    timerRef.current = window.setTimeout(() => {
      setDecrypting(false);
      setLatestEntry(entry);
      playRevealChime(entry.drop.rarity);
      setHistory((prev) => [entry, ...prev].slice(0, 12));
      busyRef.current = false;
      timerRef.current = null;
    }, 260);
  };

  const renderDropGraphic = (drop: ChestDropResult) => {
    const color = RARITY_COLOR[drop.rarity];
    if (drop.kind === 'weapon') {
      const w = WEAPON_MAP[drop.id];
      return (
        <WeaponSchematicSvg
          archetype={w?.archetype ?? 'melee_orbit'}
          color={color}
          className="w-16 h-16"
        />
      );
    }
    if (drop.kind === 'armor') {
      const a = ARMOR_MAP[drop.id];
      return (
        <ArmorSchematicSvg
          slot={a?.slot ?? 'chest'}
          color={color}
          className="w-16 h-16"
        />
      );
    }
    return (
      <AccessorySchematicSvg
        kind={drop.kind === 'amulet' ? 'amulet' : 'ring'}
        color={color}
        className="w-16 h-16"
      />
    );
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        return;
      }
      // 解碼 260ms 期間鎖定階層切換，避免階層標題與待揭示條目錯位
      if (e.key >= '1' && e.key <= '5' && !decrypting) {
        const idx = Number(e.key) - 1;
        const tier = CHEST_ORDER[idx];
        if (tier) {
          setSelectedTier(tier);
          setLatestEntry(null);
          setBatchEntries([]);
          setFeedbackMsg(null);
        }
        return;
      }
      if ((e.key === ' ' || e.key === 'Enter') && !decrypting && ownedCount > 0 && !target?.closest('button, a, [role="button"]')) {
        e.preventDefault();
        triggerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [decrypting, ownedCount, selectedTier, profile]);

  const dropRateEntries = Object.entries(chestDef.dropRates) as [Rarity, number][];

  return (
    <div className="panel-enter flex flex-col gap-5">
      {/* ==================== 主解碼艙：左視覺舞台 / 右掉率與開箱操作 ==================== */}
      <div className="relative bg-[#0e131a] border border-slate-700/90 p-5 overflow-hidden">
        <CornerBrackets color={latestEntry ? RARITY_COLOR[latestEntry.drop.rarity] : tierColor} />
        <div
          className="absolute top-0 left-0 right-0 h-[2px]"
          style={{
            backgroundColor: latestEntry
              ? RARITY_COLOR[latestEntry.drop.rarity]
              : tierColor,
          }}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
          {/* 左側：補給箱解碼舞台 / 戰利品揭曉卡 */}
          <div
            className="lg:col-span-7 flex flex-col items-center justify-center min-h-[220px] bg-[#0a0e13] border border-slate-800/90 p-5 relative overflow-hidden"
            style={
              latestEntry && !decrypting
                ? {
                    backgroundImage: getChestRadialWash(
                      latestEntry.drop.rarity,
                      RARITY_COLOR[latestEntry.drop.rarity],
                    ),
                  }
                : undefined
            }
          >
            {latestEntry &&
              !decrypting &&
              (latestEntry.drop.rarity === 'advanced' ||
                latestEntry.drop.rarity === 'elite' ||
                latestEntry.drop.rarity === 'mythic') && (
                <div
                  key={`sheen-${latestEntry.key}`}
                  aria-hidden="true"
                  className="rarity-sheen-once pointer-events-none absolute inset-y-0 w-1/3"
                  style={{
                    background: `linear-gradient(90deg, transparent, ${RARITY_COLOR[latestEntry.drop.rarity]}33, transparent)`,
                  }}
                />
              )}
            {latestEntry && !decrypting ? (
              <div className="w-full flex flex-col gap-4">
              <div
                key={latestEntry.key}
                data-testid="chest-reveal-card"
                className="w-full animate-loot-reveal flex flex-col sm:flex-row items-center gap-5"
              >
                <div
                  className="w-24 h-24 bg-[#111720] border flex items-center justify-center shrink-0 relative"
                  style={{
                    borderColor: RARITY_COLOR[latestEntry.drop.rarity],
                    boxShadow: `0 0 28px ${RARITY_COLOR[latestEntry.drop.rarity]}28`,
                  }}
                >
                  {renderDropGraphic(latestEntry.drop)}
                </div>

                <div className="flex-1 min-w-0 text-center sm:text-left">
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2 text-xs">
                    <span
                      className="font-bold tracking-wider"
                      style={{ color: RARITY_COLOR[latestEntry.drop.rarity] }}
                    >
                      {RARITY_LABEL[latestEntry.drop.rarity]}
                    </span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span className="text-slate-300">{KIND_LABEL[latestEntry.drop.kind]}</span>
                    <span className="text-slate-600" aria-hidden="true">·</span>
                    <span
                      className={`font-semibold ${
                        latestEntry.isNew ? 'text-lime-400' : 'text-sky-400'
                      }`}
                    >
                      {latestEntry.isNew ? '全新解鎖' : '回收副本 +1'}
                    </span>
                  </div>

                  <h3 className="text-xl font-black text-slate-100 mt-1 tracking-wide">
                    {latestEntry.drop.name}
                  </h3>
                  <p className="text-xs font-mono tabular-nums text-slate-300 mt-1.5">
                    {describeDropStats(latestEntry.drop)}
                  </p>

                  <div className="mt-4 flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                    <button
                      type="button"
                      onClick={onGoToArsenal}
                      className="tactical-cut px-4 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer transition-colors"
                    >
                      前往軍械整備裝備
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLatestEntry(null);
                        setBatchEntries([]);
                      }}
                      className="px-3.5 py-2 bg-[#161e29] hover:bg-[#1f2a39] border border-slate-700 text-slate-200 text-xs cursor-pointer transition-colors"
                    >
                      返回檢視箱體
                    </button>
                  </div>
                </div>
              </div>
              {batchEntries.length > 1 && (
                <div className="pt-3 border-t border-slate-800/80">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400 mb-2">
                    <span>本次連開精選（按最高稀有度排序，點擊檢視）</span>
                    <span>TOP {batchEntries.length}</span>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {batchEntries.map((item, idx) => {
                      const c = RARITY_COLOR[item.drop.rarity];
                      const active = latestEntry.key === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => setLatestEntry(item)}
                          style={{ animationDelay: `${idx * 45}ms` }}
                          className={`animate-card-deal relative px-2 py-1.5 text-left border cursor-pointer transition-colors ${
                            active
                              ? 'bg-[#17212e] border-amber-400'
                              : 'bg-[#101620] border-slate-800 hover:border-slate-600'
                          }`}
                        >
                          <div
                            className="absolute top-0 left-0 right-0 h-[2px]"
                            style={{ backgroundColor: c }}
                          />
                          <div className="flex items-center justify-between gap-1 text-[10px]">
                            <span style={{ color: c }} className="font-bold">
                              {RARITY_LABEL[item.drop.rarity]}
                            </span>
                            {item.isNew && (
                              <span className="text-lime-400 font-semibold">NEW</span>
                            )}
                          </div>
                          <div className="text-[11px] font-semibold text-slate-100 truncate mt-0.5">
                            {item.drop.name}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
              </div>
            ) : (
              <div className="flex flex-col items-center text-center">
                <div className={decrypting ? 'animate-crate-decrypt' : ''}>
                  <SupplyCrateSvg
                    tier={selectedTier}
                    color={tierColor}
                    opening={decrypting}
                    className="w-36 h-28"
                  />
                </div>
                <div className="mt-2 text-xs font-mono tracking-wider" style={{ color: tierColor }}>
                  {decrypting ? '正在解鎖封條並回收裝備...' : `${chestDef.name} · 準備開啟`}
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  內含武器、戰術護甲、核心護符與作戰戒指
                </p>
              </div>
            )}
          </div>

          {/* 右側：選定補給箱參數、視覺化掉率條與雙開啟按鈕 */}
          <div className="lg:col-span-5 flex flex-col gap-4">
            <div>
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-lg font-black tracking-wide" style={{ color: tierColor }}>
                  {chestDef.name}
                </h2>
                <span className="font-mono text-xs text-slate-400">
                  {chestDef.codeName}
                </span>
              </div>
              <div className="flex items-center gap-3 text-xs text-slate-300 mt-1.5 font-mono tabular-nums">
                <span>目前庫存 {ownedCount} 個</span>
                <span className="text-slate-600" aria-hidden="true">/</span>
                <span className="text-amber-300">
                  單購價格 {chestDef.costCR.toLocaleString()} CR
                </span>
              </div>
            </div>

            {/* 視覺化堆疊掉率分布長條（嚴格依 GDD 9.1.2 掉率） */}
            <div className="bg-[#0b0f14] border border-slate-800 p-3.5">
              <div className="flex items-baseline justify-between text-[11px] mb-2">
                <span className="text-slate-300 font-semibold">稀有度掉率分布</span>
                <span className="text-slate-500 font-mono">GDD 9.1.2</span>
              </div>
              <div className="w-full h-2.5 flex overflow-hidden bg-slate-900">
                {dropRateEntries.map(([rar, pct]) => (
                  <div
                    key={rar}
                    style={{
                      width: `${pct}%`,
                      backgroundColor: RARITY_COLOR[rar],
                    }}
                    title={`${RARITY_LABEL[rar]} ${pct}%`}
                  />
                ))}
              </div>
              <div className="mt-2.5 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums">
                {dropRateEntries.map(([rar, pct]) => (
                  <span key={rar} style={{ color: RARITY_COLOR[rar] }}>
                    {RARITY_LABEL[rar]} {pct}%
                  </span>
                ))}
              </div>
            </div>

            {feedbackMsg && (
              <p className="text-xs text-red-300 bg-red-950/60 border border-red-800 px-3 py-2">
                {feedbackMsg}
              </p>
            )}

            {/* 主開箱按鈕組 */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <button
                type="button"
                data-testid="open-owned-chest"
                disabled={ownedCount <= 0 || decrypting}
                onClick={() => triggerOpen(false)}
                className="btn-tactile tactical-cut py-3 px-4 text-xs font-bold bg-sky-600 hover:bg-sky-500 disabled:bg-slate-800 disabled:text-slate-500 text-white cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                開啟庫存 ({ownedCount})
              </button>
              <button
                type="button"
                data-testid="buy-open-chest"
                disabled={profile.credits < chestDef.costCR || decrypting}
                onClick={() => triggerOpen(true)}
                className="btn-tactile tactical-cut py-3 px-4 text-xs font-bold font-mono tabular-nums bg-amber-600 hover:bg-amber-500 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap"
              >
                {chestDef.costCR.toLocaleString()} CR 購買並開啟
              </button>
              {ownedCount >= 2 && (
                <div className="sm:col-span-2 flex gap-2">
                  <button
                    type="button"
                    data-testid="open-batch-chest"
                    disabled={decrypting}
                    onClick={() => triggerBatchOpen(false)}
                    className="btn-tactile flex-1 py-2.5 px-4 text-xs font-bold bg-[#142334] hover:bg-[#1c324a] border border-sky-500/70 text-sky-200 cursor-pointer disabled:opacity-50 transition-colors"
                  >
                    一鍵連開庫存 ×{Math.min(5, ownedCount)}
                  </button>
                  {ownedCount > 5 && (
                    <button
                      type="button"
                      disabled={decrypting}
                      onClick={() => triggerBatchOpen(true)}
                      className="btn-tactile px-4 py-2.5 text-xs font-bold bg-[#1f2937] hover:bg-[#2c3b4f] border border-amber-500/70 text-amber-300 cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap"
                    >
                      開啟全部 ({Math.min(50, ownedCount)})
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* ==================== 五階常規補給箱選擇列 ==================== */}
      <div>
        <div className="flex items-baseline justify-between mb-2.5">
          <h3 className="text-xs font-semibold text-slate-300">選擇補給箱階級</h3>
          <span className="text-[11px] text-slate-500">點擊切換上方解碼艙目標</span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          {CHEST_ORDER.map((tier, idx) => {
            const c = SUPPLY_CHESTS[tier] ?? SUPPLY_CHESTS.common;
            const owned = profile.ownedChests[tier] ?? 0;
            const active = tier === selectedTier;
            const col = RARITY_COLOR[tier];

            return (
              <button
                key={tier}
                type="button"
                aria-pressed={active}
                disabled={decrypting}
                onClick={() => {
                  if (decrypting) return;
                  setSelectedTier(tier);
                  setLatestEntry(null);
                  setFeedbackMsg(null);
                }}
                style={{ animationDelay: `${idx * 45}ms` }}
                className={`card-deal-in card-lift relative p-3 border text-left flex flex-col items-center gap-2 transition-colors ${
                  decrypting ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                } ${
                  active
                    ? 'bg-[#17212e] border-amber-400'
                    : 'bg-[#111720] border-slate-800 hover:border-slate-600'
                }`}
              >
                <div
                  className="absolute top-0 left-0 right-0 h-[2px]"
                  style={{ backgroundColor: col }}
                />
                <SupplyCrateSvg tier={tier} color={col} className="w-16 h-12" />
                <div className="w-full text-center">
                  <div className="text-xs font-bold" style={{ color: col }}>
                    {c.name}
                  </div>
                  <div className="mt-1 flex items-center justify-between text-[11px] font-mono tabular-nums text-slate-400 pt-1.5 border-t border-slate-800/80">
                    <span className={owned > 0 ? 'text-sky-300 font-semibold' : ''}>
                      庫存 {owned}
                    </span>
                    <span className="text-amber-300">{c.costCR.toLocaleString()}</span>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* ==================== 本次開箱回收紀錄 ==================== */}
      {history.length > 0 && (
        <div className="pt-3 border-t border-slate-800">
          <div className="text-xs font-semibold text-slate-400 mb-2">
            本次會話回收紀錄（最近 {history.length} 件）
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {history.map((item) => {
              const col = RARITY_COLOR[item.drop.rarity];
              return (
                <div
                  key={item.key}
                  className="toast-rise relative bg-[#10161e] border border-slate-800 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-[2px]"
                    style={{ backgroundColor: col }}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-slate-100 truncate">
                      {item.drop.name}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5">
                      <span style={{ color: col }}>{RARITY_LABEL[item.drop.rarity]}</span>
                      <span className="mx-1">·</span>
                      <span>{item.isNew ? '新解鎖' : '副本+1'}</span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
