/**
 * 《潮蝕協議》v1.8.0 升級改造模組三選一畫面（對齊 GDD 第 4 章與附錄 A）
 * - 三卡階梯進場與高稀有度（突入／菁英／永續）專屬氣場掃光
 * - 懸停／方向鍵選中即時「裝載後數值預覽（Before → After）」與 GDD 硬上限提示
 * - 220ms 進場防誤觸鎖定、←/→ 鍵盤預覽與 Enter 確認裝載
 * - 武器元素聯組契合標記、戰術重骰 [R] 與本局放逐操作
 */
import React, { useEffect, useMemo, useState } from 'react';
import {
  PAIR_ELEMENTS,
  RARITY_COLOR,
  RARITY_LABEL,
  STAT_CAPS,
  STAT_FLOORS,
  type ElementType,
  type ModuleCardDef,
  type ModuleRarity,
  type PlayerStats,
} from '../game/data/types';
import { WEAPON_MAP } from '../game/data/weapons';
import { computeTierWeights } from '../game/logic/modulePool';
import { IconReroll } from './Icons';
import { CornerBrackets, ModuleSchematicSvg } from './TacticalGlyphs';
import { useDialogFocusTrap } from './useDialogFocusTrap';

interface ModuleSelectModalProps {
  level: number;
  probeLuck: number;
  choices: ModuleCardDef[];
  currentStats: PlayerStats;
  activeWeaponIds: string[];
  acquiredModules: { cardId: string; name: string; rarity: ModuleRarity; count: number }[];
  rerollsLeft: number;
  banishesLeft: number;
  onSelect: (cardId: string) => void;
  onReroll: () => void;
  onBanish: (cardId: string) => void;
}

const MODULE_TIERS: ModuleRarity[] = ['common', 'refined', 'advanced', 'elite', 'mythic'];

export function previewStatsWithCard(base: PlayerStats, card: ModuleCardDef | null): PlayerStats {
  if (!card) return base;
  const d = card.delta;
  const capped = (cap: number | undefined, value: number) =>
    cap === undefined ? Math.max(0, value) : Math.min(cap, Math.max(0, value));
  return {
    ...base,
    maxHealth: d.maxHealthMult ? Math.round(base.maxHealth * (1 + d.maxHealthMult)) : base.maxHealth,
    damageMult: d.damageMult ? Number((base.damageMult + d.damageMult).toFixed(2)) : base.damageMult,
    critChance: d.critChance ? Math.min(100, base.critChance + d.critChance) : base.critChance,
    critDamage: d.critDamage ? Number((base.critDamage + d.critDamage).toFixed(2)) : base.critDamage,
    attackSpeedPct: d.attackSpeedPct ? base.attackSpeedPct + d.attackSpeedPct : base.attackSpeedPct,
    armor: d.armor ? capped(STAT_CAPS.armor, base.armor + d.armor) : base.armor,
    evasion: d.evasion ? capped(STAT_CAPS.evasion, base.evasion + d.evasion) : base.evasion,
    thorns: d.thorns ? capped(STAT_CAPS.thorns, base.thorns + d.thorns) : base.thorns,
    knockbackResist: d.knockbackResist
      ? capped(STAT_CAPS.knockbackResist, base.knockbackResist + d.knockbackResist)
      : base.knockbackResist,
    lifesteal: d.lifesteal ? base.lifesteal + d.lifesteal : base.lifesteal,
    moveSpeedMult: d.moveSpeedMult
      ? Math.max(STAT_FLOORS.moveSpeedMult, Number((base.moveSpeedMult + d.moveSpeedMult).toFixed(2)))
      : base.moveSpeedMult,
    projectileSpeedMult: d.projectileSpeedMult
      ? Number((base.projectileSpeedMult + d.projectileSpeedMult).toFixed(2))
      : base.projectileSpeedMult,
    healthRegenPct: d.regenPct ? base.healthRegenPct + d.regenPct : base.healthRegenPct,
    payloadSize: d.payloadSize ? Math.max(STAT_FLOORS.payloadSize, base.payloadSize + d.payloadSize) : base.payloadSize,
    elementPairBonus: d.elementPair
      ? {
          ...base.elementPairBonus,
          [d.elementPair.pair]: (base.elementPairBonus[d.elementPair.pair] ?? 0) + d.elementPair.pct,
        }
      : base.elementPairBonus,
    multiSpectrumPerElPct: d.multiSpectrumPct
      ? base.multiSpectrumPerElPct + d.multiSpectrumPct
      : base.multiSpectrumPerElPct,
    singleSourceBonusPct: d.singleSourcePct
      ? base.singleSourceBonusPct + d.singleSourcePct
      : base.singleSourceBonusPct,
    probeLuck: d.probeLuck
      ? capped(STAT_CAPS.probeLuck, base.probeLuck + d.probeLuck)
      : base.probeLuck,
    pierceBonus: d.pierce ? base.pierceBonus + d.pierce : base.pierceBonus,
    ricochetBonus: d.ricochet ? base.ricochetBonus + d.ricochet : base.ricochetBonus,
    bonusProjectiles: d.bonusProjectiles
      ? base.bonusProjectiles + d.bonusProjectiles
      : base.bonusProjectiles,
    extraJumps: d.extraJumps ? base.extraJumps + d.extraJumps : base.extraJumps,
    bossDamagePct: d.bossDamagePct ? base.bossDamagePct + d.bossDamagePct : base.bossDamagePct,
    cacheRecoveryPct: d.cacheRecoveryPct
      ? base.cacheRecoveryPct + d.cacheRecoveryPct
      : base.cacheRecoveryPct,
    arcChainChance: d.arcChainChance ? base.arcChainChance + d.arcChainChance : base.arcChainChance,
    arcChainTargets: d.arcChainTargets
      ? base.arcChainTargets + d.arcChainTargets
      : base.arcChainTargets,
    igniteChance: d.igniteChance ? base.igniteChance + d.igniteChance : base.igniteChance,
    igniteDamagePct: d.igniteDamagePct
      ? base.igniteDamagePct + d.igniteDamagePct
      : base.igniteDamagePct,
    freezeChance: d.freezeChance ? base.freezeChance + d.freezeChance : base.freezeChance,
  };
}

export const ModuleSelectModal: React.FC<ModuleSelectModalProps> = ({
  level,
  probeLuck,
  choices,
  currentStats,
  activeWeaponIds,
  acquiredModules,
  rerollsLeft,
  banishesLeft,
  onSelect,
  onReroll,
  onBanish,
}) => {
  const [focusedIdx, setFocusedIdx] = useState<number>(0);
  const [inputReady, setInputReady] = useState<boolean>(false);
  const panelRef = useDialogFocusTrap<HTMLDivElement>();

  // 220ms 進場防誤觸鎖定（避免戰鬥中切換升級瞬間誤按）
  useEffect(() => {
    setInputReady(false);
    setFocusedIdx(0);
    const id = window.setTimeout(() => setInputReady(true), 220);
    return () => window.clearTimeout(id);
  }, [level, choices]);

  // 鍵盤左右鍵切換數值預覽、Enter 確認裝載
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!inputReady || choices.length === 0) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        setFocusedIdx((prev) => (prev - 1 + choices.length) % choices.length);
      } else if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        setFocusedIdx((prev) => (prev + 1) % choices.length);
      } else if (e.code === 'Enter') {
        e.preventDefault();
        const picked = choices[focusedIdx];
        if (picked) onSelect(picked.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [inputReady, choices, focusedIdx, onSelect]);

  const tierPercentages = useMemo(() => {
    const weights = computeTierWeights({
      level,
      stats: { ...currentStats, probeLuck },
      acquiredModules: {},
      missesSinceAdvanced: 0,
      missesSinceElite: 0,
    });
    const total = MODULE_TIERS.reduce((sum, t) => sum + weights[t], 0) || 1;
    return MODULE_TIERS.map((t) => ({
      tier: t,
      pct: (weights[t] / total) * 100,
    })).filter((x) => x.pct > 0);
  }, [level, probeLuck, currentStats]);

  const stackMap = useMemo(() => {
    const m: Record<string, number> = {};
    for (const item of acquiredModules) {
      m[item.cardId] = item.count;
    }
    return m;
  }, [acquiredModules]);

  const equippedElementInfo = useMemo(() => {
    const counts = new Map<ElementType, number>();
    for (const wid of activeWeaponIds) {
      const w = WEAPON_MAP[wid];
      if (!w) continue;
      counts.set(w.element, (counts.get(w.element) ?? 0) + 1);
    }
    const hasSamePair = Array.from(counts.values()).some((c) => c >= 2);
    return { counts, distinct: counts.size, hasSamePair };
  }, [activeWeaponIds]);

  const getSynergyBadge = (card: ModuleCardDef): string | null => {
    if (card.delta.elementPair) {
      const els = PAIR_ELEMENTS[card.delta.elementPair.pair] ?? [];
      const matched = els.reduce((sum, el) => sum + (equippedElementInfo.counts.get(el) ?? 0), 0);
      return matched > 0 ? `契合當前 ${matched} 把武器` : null;
    }
    if (card.delta.multiSpectrumPct) {
      return `當前 ${equippedElementInfo.distinct} 種元素 (+${equippedElementInfo.distinct * card.delta.multiSpectrumPct}%)`;
    }
    if (card.delta.singleSourcePct && equippedElementInfo.hasSamePair) {
      return '已滿足同源觸發條件';
    }
    return null;
  };

  const focusedCard = choices[focusedIdx] ?? null;
  const previewStats = useMemo(
    () => previewStatsWithCard(currentStats, focusedCard),
    [currentStats, focusedCard],
  );

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="選擇改造模組"
      data-testid="module-select-modal"
      className="overlay-fade fixed inset-0 z-30 flex items-center justify-center bg-[#070a0e]/88 p-3 sm:p-5 overflow-y-auto"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="panel-enter relative w-full max-w-[980px] bg-[#0f141b] border border-slate-700/90 shadow-2xl overflow-hidden my-auto outline-none"
      >
        <CornerBrackets color="rgba(245,158,11,0.6)" />
        <div className="h-[2px] w-full bg-amber-500" />

        {/* 頂部升級標題、精簡附錄 A 比例條與重骰 */}
        <div className="px-5 sm:px-6 pt-4 pb-3.5 bg-[#0b0f14] border-b border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-xs text-slate-400 font-mono tabular-nums">
                <span className="px-1.5 py-0.5 bg-amber-500/15 border border-amber-500/50 text-amber-300 font-bold">
                  Lv.{level}
                </span>
                <span>偵測度 {probeLuck}%</span>
                <span aria-hidden="true">·</span>
                <span className="text-slate-400">方向鍵預覽 · 1–3 或 Enter 裝載</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-100 tracking-wide mt-1">
                選擇改造模組
              </h2>
            </div>

            <button
              type="button"
              data-testid="reroll-modules-btn"
              disabled={rerollsLeft <= 0 || !inputReady}
              onClick={() => {
                if (inputReady) onReroll();
              }}
              className="btn-tactile px-3.5 py-2 bg-[#161f2b] hover:bg-[#1f2b3c] disabled:bg-[#11151c] border border-slate-700 disabled:border-slate-800 text-amber-300 disabled:text-slate-500 text-xs font-semibold cursor-pointer disabled:cursor-not-allowed flex items-center gap-1.5 transition-colors"
            >
              <IconReroll className="w-3.5 h-3.5" />
              <span>戰術重骰 ({rerollsLeft})</span>
              <span className="hidden sm:inline font-mono text-[10px] opacity-80">[R]</span>
            </button>
          </div>

          {/* 精簡附錄 A 階級抽率微條 */}
          <div className="mt-3 flex flex-col gap-1">
            <div className="w-full h-1 flex overflow-hidden bg-slate-900">
              {tierPercentages.map(({ tier, pct }) => (
                <div
                  key={tier}
                  style={{ width: `${pct}%`, backgroundColor: RARITY_COLOR[tier] }}
                  title={`${RARITY_LABEL[tier]} ${pct.toFixed(1)}%`}
                />
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] font-mono tabular-nums text-slate-400">
              {tierPercentages.map(({ tier, pct }) => (
                <span key={tier} style={{ color: RARITY_COLOR[tier] }}>
                  {RARITY_LABEL[tier]} {pct.toFixed(1)}%
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* 三選一階梯進場模組卡片 */}
        <div className="p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-4 items-stretch">
          {choices.map((card, idx) => {
            const color = RARITY_COLOR[card.rarity];
            const ownedStacks = stackMap[card.id] ?? 0;
            const synergy = getSynergyBadge(card);
            const isFocused = idx === focusedIdx;
            const isHighRarity =
              card.rarity === 'advanced' || card.rarity === 'elite' || card.rarity === 'mythic';

            return (
              <div
                key={`${card.id}-${idx}`}
                role="button"
                tabIndex={0}
                data-testid={`module-choice-${idx}`}
                onMouseEnter={() => setFocusedIdx(idx)}
                onFocus={() => setFocusedIdx(idx)}
                onClick={() => {
                  if (inputReady) onSelect(card.id);
                }}
                onKeyDown={(e) => {
                  if ((e.key === 'Enter' || e.key === ' ') && inputReady) {
                    e.preventDefault();
                    // 阻止冒泡至視窗層避免同一次 Enter 觸發兩次選擇
                    e.stopPropagation();
                    onSelect(card.id);
                  }
                }}
                style={{
                  animationDelay: `${idx * 60}ms`,
                  borderColor: isFocused ? color : isHighRarity ? `${color}66` : undefined,
                  boxShadow: isFocused
                    ? `0 0 24px ${color}2e, inset 0 0 18px ${color}18`
                    : isHighRarity
                      ? `inset 0 0 16px ${color}14`
                      : undefined,
                }}
                className="card-flip-in relative text-left bg-[#131922] hover:bg-[#182230] border border-slate-700/80 p-3 sm:p-5 flex flex-col justify-between gap-3 sm:gap-4 h-full min-w-0 transition-[background-color,border-color] duration-150 cursor-pointer group overflow-hidden"
              >
                <div
                  className="absolute top-0 left-0 right-0 h-[3px]"
                  style={{ backgroundColor: color }}
                />

                {/* 高稀有度專屬純 CSS 斜向掃光 */}
                {isHighRarity && (
                  <div
                    className="rarity-sheen-bar pointer-events-none absolute inset-y-0 left-0 w-16 opacity-15"
                    style={{
                      background: `linear-gradient(90deg, transparent, ${color}, transparent)`,
                    }}
                  />
                )}

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between text-xs mb-3">
                    <span className="font-bold tracking-wider" style={{ color }}>
                      {RARITY_LABEL[card.rarity]}模組
                    </span>
                    <span
                      className={`font-mono text-xs px-1.5 py-0.5 bg-[#0a0e13] border transition-colors ${
                        isFocused
                          ? 'border-amber-400 text-amber-300'
                          : 'border-slate-700 text-slate-300'
                      }`}
                    >
                      {idx + 1}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 sm:gap-3.5">
                    <div
                      className="w-10 h-10 sm:w-14 sm:h-14 bg-[#0b0f14] border flex items-center justify-center shrink-0"
                      style={{ borderColor: `${color}77` }}
                    >
                      <ModuleSchematicSvg
                        effectKey={card.key}
                        color={color}
                        className="w-8 h-8 sm:w-11 sm:h-11"
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-sm sm:text-base font-bold text-slate-100 leading-snug">
                        {card.name}
                      </h3>
                      <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                        {card.codeName}
                      </p>
                    </div>
                  </div>

                  <div className="mt-3 sm:mt-4 py-2 px-2.5 sm:px-3 bg-[#0b0f14] border border-slate-800/90">
                    <div
                      className="text-sm sm:text-base font-black font-mono tabular-nums tracking-tight"
                      style={{ color }}
                    >
                      {card.valueLabel}
                    </div>
                  </div>

                  {synergy && (
                    <div className="mt-2 px-2.5 py-1 bg-lime-950/45 border border-lime-700/60 text-[11px] font-semibold text-lime-300">
                      聯組契合 · {synergy}
                    </div>
                  )}

                  <p className="text-[11px] sm:text-xs text-slate-300 leading-relaxed mt-3">
                    {card.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-slate-800 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between text-[11px]">
                  <span className="text-slate-400 min-w-0">
                    {card.stackable
                      ? ownedStacks > 0
                        ? `已裝載 ${ownedStacks} 層`
                        : '可疊加'
                      : '單局唯一'}
                    {card.pending ? ' · 待補' : ''}
                  </span>
                  <div className="flex items-center gap-2">
                    {banishesLeft > 0 && inputReady && (
                      <span
                        role="button"
                        tabIndex={0}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (inputReady) onBanish(card.id);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            e.stopPropagation();
                            if (inputReady) onBanish(card.id);
                          }
                        }}
                        className="px-2 py-0.5 bg-[#241317] hover:bg-red-900/80 border border-red-700/70 text-red-300 text-[10px] font-semibold cursor-pointer transition-colors"
                        title="本局永久放逐此模組並補抽新卡"
                      >
                        放逐 ({banishesLeft})
                      </span>
                    )}
                    <span className="font-semibold text-amber-400">
                      裝載 →
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="px-5 sm:px-6 pt-2 text-[11px] text-slate-400 font-sans">
          選取一張模組後立即於本局生效，其餘兩張本次不再出現；按 ←／→ 切換預覽、Enter 直接裝載。
        </div>

        {/* 底部即時「裝載前 → 裝載後」數值變化預覽列 */}
        <div className="px-5 sm:px-6 py-3 bg-[#0a0e13] border-t border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-300">
          <span className="text-slate-400 font-sans text-[11px]">
            裝載預覽（{focusedCard?.name ?? '—'}）：
          </span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <PreviewStat label="結構" before={currentStats.maxHealth} after={previewStats.maxHealth} />
            <PreviewStat label="輸出" before={currentStats.damageMult} after={previewStats.damageMult} prefix="x" fixed={2} />
            <PreviewStat label="暴擊" before={currentStats.critChance} after={previewStats.critChance} suffix="%" />
            <PreviewStat label="暴擊傷害" before={currentStats.critDamage} after={previewStats.critDamage} prefix="x" fixed={2} />
            <PreviewStat label="射速" before={currentStats.attackSpeedPct} after={previewStats.attackSpeedPct} suffix="%" />
            <PreviewStat label="鍍層" before={currentStats.armor} after={previewStats.armor} suffix="%" cap={STAT_CAPS.armor} />
            <PreviewStat label="規避" before={currentStats.evasion} after={previewStats.evasion} suffix="%" cap={STAT_CAPS.evasion} />
            <PreviewStat label="反蝕" before={currentStats.thorns} after={previewStats.thorns} suffix="%" cap={STAT_CAPS.thorns} />
            <PreviewStat label="抗衝擊" before={currentStats.knockbackResist} after={previewStats.knockbackResist} suffix="%" cap={STAT_CAPS.knockbackResist} />
            <PreviewStat label="汲取" before={currentStats.lifesteal} after={previewStats.lifesteal} suffix="%" />
            <PreviewStat label="機動" before={currentStats.moveSpeedMult} after={previewStats.moveSpeedMult} prefix="x" fixed={2} />
            <PreviewStat label="彈速" before={currentStats.projectileSpeedMult} after={previewStats.projectileSpeedMult} prefix="x" fixed={2} />
            <PreviewStat label="自癒" before={currentStats.healthRegenPct} after={previewStats.healthRegenPct} suffix="%" />
            <PreviewStat label="載荷" before={currentStats.payloadSize} after={previewStats.payloadSize} prefix="x" fixed={1} />
            <PreviewStat label="貫穿" before={currentStats.pierceBonus} after={previewStats.pierceBonus} />
            <PreviewStat label="彈跳" before={currentStats.ricochetBonus} after={previewStats.ricochetBonus} />
            <PreviewStat label="額外彈道" before={currentStats.bonusProjectiles} after={previewStats.bonusProjectiles} />
            <PreviewStat label="跳躍" before={currentStats.extraJumps} after={previewStats.extraJumps} />
            <PreviewStat label="首領傷害" before={currentStats.bossDamagePct} after={previewStats.bossDamagePct} suffix="%" />
            <PreviewStat label="回收" before={currentStats.cacheRecoveryPct} after={previewStats.cacheRecoveryPct} suffix="%" />
            <PreviewStat label="鏈電機率" before={currentStats.arcChainChance} after={previewStats.arcChainChance} suffix="%" />
            <PreviewStat label="鏈電目標" before={currentStats.arcChainTargets} after={previewStats.arcChainTargets} />
            <PreviewStat label="引燃機率" before={currentStats.igniteChance} after={previewStats.igniteChance} suffix="%" />
            <PreviewStat label="引燃傷害" before={currentStats.igniteDamagePct} after={previewStats.igniteDamagePct} suffix="%" />
            <PreviewStat label="冰凍機率" before={currentStats.freezeChance} after={previewStats.freezeChance} suffix="%" />
            <PreviewStat label="偵測" before={currentStats.probeLuck} after={previewStats.probeLuck} suffix="%" cap={STAT_CAPS.probeLuck} />
          </div>
        </div>
      </div>
    </div>
  );
};

function PreviewStat({
  label,
  before,
  after,
  prefix = '',
  suffix = '',
  fixed = 0,
  cap,
}: {
  label: string;
  before: number;
  after: number;
  prefix?: string;
  suffix?: string;
  fixed?: number;
  cap?: number;
}) {
  const changed = Math.abs(after - before) > 1e-4;
  const hitCap = cap !== undefined && after >= cap && changed;
  const fmt = (v: number) => `${prefix}${fixed > 0 ? v.toFixed(fixed) : v}${suffix}`;
  return (
    <span className={changed ? 'text-lime-300 font-bold' : 'text-slate-400'}>
      {label} {fmt(before)}
      {changed && (
        <span className="text-amber-300">
          {' '}→ {fmt(after)}
          {hitCap ? ' [上限]' : ''}
        </span>
      )}
    </span>
  );
}
