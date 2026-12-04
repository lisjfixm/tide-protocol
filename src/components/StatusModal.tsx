/**
 * 《潮蝕協議》專業戰術暫停／勝利／行動失敗結算報告彈窗
 * 呈現本局完整作戰數據、已裝載改造模組清單、即時視覺與觸控設定及回收收益結算
 */
import React from 'react';
import { SUPPLY_CHESTS } from '../game/data/equipment';
import { DIFFICULTIES, REGION_MAP } from '../game/data/regions';
import { RARITY_COLOR, type ChestTier, type RunStatsSnapshot } from '../game/data/types';
import { IconCredit, IconEye, IconTouch } from './Icons';
import { CornerBrackets } from './TacticalGlyphs';

interface StatusModalProps {
  snapshot: RunStatsSnapshot;
  highDetailVista: boolean;
  showTouchControls: boolean;
  onToggleVistaDetail: () => void;
  onToggleTouchControls: () => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  snapshot,
  highDetailVista,
  showTouchControls,
  onToggleVistaDetail,
  onToggleTouchControls,
  onResume,
  onRestart,
  onReturnTitle,
}) => {
  const isPause = snapshot.phase === 'paused';
  const isVictory = snapshot.phase === 'victory';
  const region = REGION_MAP[snapshot.regionId];
  const diff = DIFFICULTIES[snapshot.difficulty];
  const isUrban = !(region?.palette.indoor ?? false);

  const title = isPause ? '行動已暫停' : isVictory ? '防線壓制完成' : '結構值歸零';
  const accentColor = isVictory ? '#84cc16' : isPause ? '#f59e0b' : '#ef4444';
  const statusCode = isVictory ? 'PROTOCOL CLEARED' : isPause ? 'TACTICAL PAUSE' : 'EXTRACTION REQUIRED';
  const subtitle = isPause
    ? `${region?.name ?? ''} · ${diff.name}（${diff.multiplier}x） · 第 ${snapshot.wave} / ${snapshot.targetWaves} 尸潮`
    : isVictory
      ? `成功肅清 ${region?.name ?? ''} 全部 ${snapshot.targetWaves} 波尸潮並擊潰區域首領`
      : `於 ${region?.name ?? ''} 第 ${snapshot.wave} / ${snapshot.targetWaves} 尸潮撤離`;

  const mm = String(Math.floor(snapshot.elapsedSec / 60)).padStart(2, '0');
  const ss = String(snapshot.elapsedSec % 60).padStart(2, '0');
  const totalModStacks = snapshot.acquiredModules.reduce((s, m) => s + m.count, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#070a0e]/86 p-3 sm:p-4"
    >
      <div className="relative w-full max-w-[540px] bg-[#0f141c] border border-slate-700/90 p-5 sm:p-6 shadow-2xl flex flex-col gap-4 max-h-[92vh] overflow-y-auto tactical-scroll">
        <CornerBrackets color={accentColor} />
        <div
          className="absolute top-0 left-0 right-0 h-[2px]"
          style={{ backgroundColor: accentColor }}
        />

        {/* 標題與行動狀態 */}
        <div className="border-b border-slate-800 pb-3.5">
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono text-[10px] tracking-[0.2em] text-slate-400">
              {statusCode}
            </span>
            <span className="font-mono tabular-nums text-xs text-slate-400">
              Lv.{snapshot.level} · {mm}:{ss}
            </span>
          </div>
          <h2
            className="text-2xl font-black tracking-wider mt-1"
            style={{ color: isPause ? '#f1f5f9' : accentColor }}
          >
            {title}
          </h2>
          <p className="text-xs text-slate-400 mt-1">{subtitle}</p>
        </div>

        {/* 本局戰術遙測指標（GDD 2.1.1.2） */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-[#0a0e14] border border-slate-800 p-3.5">
          <MetricTile label="到達尸潮" value={`${snapshot.wave}/${snapshot.targetWaves}`} />
          <MetricTile label="擊殺感染者" value={snapshot.kills.toLocaleString()} />
          <MetricTile label="造成傷害" value={snapshot.damageDealt.toLocaleString()} />
          <MetricTile label="承受傷害" value={snapshot.damageTaken.toLocaleString()} />
        </div>

        {/* 已裝載局內改造模組摘要 */}
        {snapshot.acquiredModules.length > 0 && (
          <div className="bg-[#0a0e14] border border-slate-800 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400 font-semibold">本局已裝載模組</span>
              <span className="font-mono tabular-nums text-slate-400">共 {totalModStacks} 層</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {snapshot.acquiredModules.slice(0, 10).map((m) => (
                <span
                  key={m.cardId}
                  className="px-2 py-0.5 bg-[#121822] border text-[11px] font-medium text-slate-200 font-mono"
                  style={{ borderColor: `${RARITY_COLOR[m.rarity]}77` }}
                >
                  <span className="font-sans" style={{ color: RARITY_COLOR[m.rarity] }}>
                    {m.name}
                  </span>
                  {m.count > 1 && <span className="text-slate-400 ml-1">×{m.count}</span>}
                </span>
              ))}
              {snapshot.acquiredModules.length > 10 && (
                <span className="px-2 py-0.5 text-[11px] text-slate-500 font-mono">
                  +{snapshot.acquiredModules.length - 10} 項
                </span>
              )}
            </div>
          </div>
        )}

        {/* 暫停快速設定：遠景細節與觸控操作開關 */}
        {isPause && (
          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={onToggleVistaDetail}
              className="w-full px-3.5 py-2.5 bg-[#0b1016] hover:bg-[#141c27] border border-slate-800 flex items-center justify-between text-xs cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-2 text-slate-200">
                <IconEye
                  active={highDetailVista}
                  className={`w-4 h-4 ${highDetailVista ? 'text-red-400' : 'text-slate-500'}`}
                />
                <span>
                  {isUrban ? '遠景細節（高樓窗景剪影／灰霧氛圍）' : '遠景細節（地下結構與光暈氛圍）'}
                </span>
              </span>
              <span className={`font-mono font-bold ${highDetailVista ? 'text-amber-400' : 'text-slate-500'}`}>
                {highDetailVista ? '開啟' : '關閉'}
              </span>
            </button>
            <button
              type="button"
              onClick={onToggleTouchControls}
              className="w-full px-3.5 py-2.5 bg-[#0b1016] hover:bg-[#141c27] border border-slate-800 flex items-center justify-between text-xs cursor-pointer transition-colors"
            >
              <span className="flex items-center gap-2 text-slate-200">
                <IconTouch className={`w-4 h-4 ${showTouchControls ? 'text-sky-400' : 'text-slate-500'}`} />
                <span>行動端虛擬搖桿與觸控按鈕</span>
              </span>
              <span className={`font-mono font-bold ${showTouchControls ? 'text-sky-400' : 'text-slate-500'}`}>
                {showTouchControls ? '開啟' : '關閉'}
              </span>
            </button>
          </div>
        )}

        {/* 結算獎勵（勝利或撤離時顯示） */}
        {!isPause && snapshot.rewardSummary && (
          <div className="bg-[#141b25] border border-amber-500/45 p-3.5 flex flex-col gap-2 text-xs">
            <div className="flex items-center justify-between text-slate-400">
              <span className="font-semibold text-slate-300">本次回收結算</span>
              <span className="font-mono text-[11px] text-slate-400">
                含局內拾取 +{snapshot.runCredits} CR
              </span>
            </div>
            <div className="flex flex-wrap items-baseline justify-between gap-2 font-mono tabular-nums">
              <span className="inline-flex items-center gap-1.5 text-amber-300 font-bold text-base">
                <IconCredit className="w-4 h-4" />
                +{snapshot.rewardSummary.creditsEarned.toLocaleString()} CR
              </span>
              <span className="text-slate-200">
                {Object.entries(snapshot.rewardSummary.chestsEarned).length > 0
                  ? Object.entries(snapshot.rewardSummary.chestsEarned)
                      .map(([tier, n]) => `${SUPPLY_CHESTS[tier as ChestTier].name} ×${n}`)
                      .join(' · ')
                  : '無額外補給箱'}
              </span>
            </div>
          </div>
        )}

        {/* 操作按鈕 */}
        <div className="flex flex-col gap-2.5 pt-1">
          {isPause ? (
            <button
              type="button"
              onClick={onResume}
              className="w-full py-3 bg-[#d97706] hover:bg-[#ea8c1a] text-slate-950 font-bold text-sm tracking-wider cursor-pointer transition-colors"
            >
              繼續行動
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="w-full py-3 bg-[#d97706] hover:bg-[#ea8c1a] text-slate-950 font-bold text-sm tracking-wider cursor-pointer transition-colors"
            >
              再次部署
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {isPause && (
              <button
                type="button"
                onClick={onRestart}
                className="py-2.5 bg-[#161e29] hover:bg-[#202b3a] border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
              >
                重新部署
              </button>
            )}
            <button
              type="button"
              onClick={onReturnTitle}
              className={`py-2.5 bg-[#161e29] hover:bg-[#202b3a] border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer transition-colors ${
                isPause ? '' : 'col-span-2'
              }`}
            >
              返回整備主畫面
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

function MetricTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col">
      <span className="text-[11px] text-slate-400">{label}</span>
      <span className="font-mono tabular-nums text-base sm:text-lg font-bold text-slate-100 mt-0.5">
        {value}
      </span>
    </div>
  );
}
