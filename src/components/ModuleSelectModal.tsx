/**
 * 《潮蝕協議》專業局內數據緩存升級：改造模組三選一彈窗（對齊 GDD 第 4 章與附錄 A）
 * 包含：實時附錄 A 階級權重分布條、精密硬體電路模組卡、已疊加層數顯示與當前作戰面板摘要
 */
import React, { useMemo } from 'react';
import {
  RARITY_COLOR,
  RARITY_LABEL,
  type ModuleCardDef,
  type ModuleRarity,
  type PlayerStats,
} from '../game/data/types';
import { computeTierWeights } from '../game/logic/modulePool';
import { CornerBrackets, ModuleSchematicSvg } from './TacticalGlyphs';

interface ModuleSelectModalProps {
  level: number;
  probeLuck: number;
  choices: ModuleCardDef[];
  currentStats: PlayerStats;
  acquiredModules: { cardId: string; name: string; rarity: ModuleRarity; count: number }[];
  onSelect: (cardId: string) => void;
}

const MODULE_TIERS: ModuleRarity[] = ['common', 'refined', 'advanced', 'elite', 'mythic'];

export const ModuleSelectModal: React.FC<ModuleSelectModalProps> = ({
  level,
  probeLuck,
  choices,
  currentStats,
  acquiredModules,
  onSelect,
}) => {
  // 實時呈現附錄 A 當前等級與偵測度下的稀有度門檻與抽率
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

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="選擇改造模組"
      data-testid="module-select-modal"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#070a0e]/86 p-3 sm:p-5 overflow-y-auto"
    >
      <div className="relative w-full max-w-[960px] bg-[#0f141b] border border-slate-700/90 shadow-2xl overflow-hidden my-auto">
        <CornerBrackets color="rgba(245,158,11,0.55)" />
        <div className="h-[2px] w-full bg-amber-500" />

        {/* 頂部升級標題與附錄 A 抽池概率分布 */}
        <div className="px-5 sm:px-6 pt-5 pb-4 bg-[#0b0f14] border-b border-slate-800">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <div className="flex items-center gap-2.5 text-xs text-slate-400 font-mono tabular-nums">
                <span className="text-amber-400 font-bold">數據緩存等級 Lv.{level}</span>
                <span aria-hidden="true">·</span>
                <span>偵測度 {probeLuck}%</span>
                <span aria-hidden="true">·</span>
                <span>本局臨時裝載</span>
              </div>
              <h2 className="text-xl sm:text-2xl font-black text-slate-100 tracking-wide mt-1">
                選擇一項改造模組
              </h2>
            </div>

            <div className="text-xs text-slate-400">
              按數字鍵 <span className="font-mono text-amber-300">1–3</span> 或點擊卡片即時裝載
            </div>
          </div>

          {/* 附錄 A 當前階級抽率長條 */}
          <div className="mt-3.5">
            <div className="w-full h-1.5 flex overflow-hidden bg-slate-900">
              {tierPercentages.map(({ tier, pct }) => (
                <div
                  key={tier}
                  style={{ width: `${pct}%`, backgroundColor: RARITY_COLOR[tier] }}
                  title={`${RARITY_LABEL[tier]} ${pct.toFixed(1)}%`}
                />
              ))}
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono tabular-nums text-slate-400">
              <span className="text-slate-500">當前檔位機率：</span>
              {tierPercentages.map(({ tier, pct }) => (
                <span key={tier} style={{ color: RARITY_COLOR[tier] }}>
                  {RARITY_LABEL[tier]} {pct.toFixed(1)}%
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* 三選一精密硬體模組卡片 */}
        <div className="p-5 sm:p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          {choices.map((card, idx) => {
            const color = RARITY_COLOR[card.rarity];
            const ownedStacks = stackMap[card.id] ?? 0;

            return (
              <button
                key={card.id}
                type="button"
                data-testid={`module-choice-${idx}`}
                onClick={() => onSelect(card.id)}
                className="relative text-left bg-[#131922] hover:bg-[#192330] border border-slate-700/80 hover:border-amber-400 p-4 sm:p-5 flex flex-col justify-between gap-4 transition-colors cursor-pointer group overflow-hidden"
              >
                <div
                  className="absolute top-0 left-0 right-0 h-[3px]"
                  style={{ backgroundColor: color }}
                />

                <div>
                  {/* 頂列：稀有度純文字 + 快捷鍵位 */}
                  <div className="flex items-center justify-between text-xs mb-3.5">
                    <span
                      className="font-bold tracking-wider"
                      style={{ color }}
                    >
                      {RARITY_LABEL[card.rarity]}模組
                    </span>
                    <span className="font-mono text-xs px-1.5 py-0.5 bg-[#0a0e13] border border-slate-700 text-slate-300 group-hover:border-amber-400 group-hover:text-amber-300 transition-colors">
                      {idx + 1}
                    </span>
                  </div>

                  {/* 中央晶片電路圖解 + 名稱 */}
                  <div className="flex items-center gap-3.5">
                    <div
                      className="w-14 h-14 bg-[#0b0f14] border flex items-center justify-center shrink-0"
                      style={{ borderColor: `${color}66` }}
                    >
                      <ModuleSchematicSvg
                        effectKey={card.key}
                        color={color}
                        className="w-11 h-11"
                      />
                    </div>
                    <div className="min-w-0">
                      <h3 className="text-base font-bold text-slate-100 leading-snug">
                        {card.name}
                      </h3>
                      <p className="text-[11px] font-mono text-slate-400 truncate mt-0.5">
                        {card.codeName}
                      </p>
                    </div>
                  </div>

                  {/* 顯著數值增幅 */}
                  <div className="mt-4 py-2.5 px-3 bg-[#0b0f14] border border-slate-800/90">
                    <div
                      className="text-base font-black font-mono tabular-nums tracking-tight"
                      style={{ color }}
                    >
                      {card.valueLabel}
                    </div>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed mt-3">
                    {card.description}
                  </p>
                </div>

                {/* 底部疊加資訊與確認提示 */}
                <div className="pt-3 border-t border-slate-800 flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">
                    {card.stackable
                      ? ownedStacks > 0
                        ? `已裝載 ${ownedStacks} 層 · 可疊加`
                        : '可疊加模組'
                      : '單局唯一模組'}
                    {card.pending ? ' · 數值待補' : ''}
                  </span>
                  <span className="font-semibold text-amber-400 opacity-80 group-hover:opacity-100 transition-opacity">
                    裝載 →
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* 底部當前作戰數值條（輔助決策） */}
        <div className="px-5 sm:px-6 py-3 bg-[#0a0e13] border-t border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs font-mono tabular-nums text-slate-300">
          <span className="text-slate-500 font-sans">目前作戰面板：</span>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>結構值 {currentStats.maxHealth}</span>
            <span>輸出 x{currentStats.damageMult.toFixed(2)}</span>
            <span>暴擊 {currentStats.critChance}%</span>
            <span>射速 {currentStats.attackSpeedPct}%</span>
            <span>鍍層 {currentStats.armor}%</span>
            <span>機動 x{currentStats.moveSpeedMult.toFixed(2)}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
