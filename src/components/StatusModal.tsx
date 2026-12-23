/**
 * 《潮蝕協議》專業戰術暫停／勝利／行動失敗結算報告彈窗（v0.2.0）
 * 呈現本局完整作戰數據、武器傷害占比分析、連殺與精英統計、已裝載模組清單與即時設定
 */
import React, { useEffect } from 'react';
import { SUPPLY_CHESTS } from '../game/data/equipment';
import { DIFFICULTIES, REGION_MAP } from '../game/data/regions';
import { RARITY_COLOR, type ChestTier, type RunStatsSnapshot } from '../game/data/types';
import { WEAPON_MAP } from '../game/data/weapons';
import { IconCredit, IconEye, IconRadar, IconStats, IconTouch } from './Icons';
import { CornerBrackets } from './TacticalGlyphs';
import { useDialogFocusTrap } from './useDialogFocusTrap';

interface StatusModalProps {
  snapshot: RunStatsSnapshot;
  highDetailVista: boolean;
  showTouchControls: boolean;
  showRadar: boolean;
  showDamageNumbers: boolean;
  fieldOfView: number;
  masterVolume: number;
  onToggleVistaDetail: () => void;
  onToggleTouchControls: () => void;
  onToggleRadar: () => void;
  onToggleDamageNumbers: () => void;
  onFieldOfViewChange: (value: number) => void;
  onMasterVolumeChange: (value: number) => void;
  onResume: () => void;
  onRestart: () => void;
  onReturnTitle: () => void;
  onContinueEndless?: () => void;
}

export const StatusModal: React.FC<StatusModalProps> = ({
  snapshot,
  highDetailVista,
  showTouchControls,
  showRadar,
  showDamageNumbers,
  fieldOfView,
  masterVolume,
  onToggleVistaDetail,
  onToggleTouchControls,
  onToggleRadar,
  onToggleDamageNumbers,
  onFieldOfViewChange,
  onMasterVolumeChange,
  onResume,
  onRestart,
  onReturnTitle,
  onContinueEndless,
}) => {
  const panelRef = useDialogFocusTrap<HTMLDivElement>();
  const isPause = snapshot.phase === 'paused';
  const isVictory = snapshot.phase === 'victory';
  const region = REGION_MAP[snapshot.regionId];

  // Escape：暫停對應繼續行動，勝利／失敗結算返回整備主畫面
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code !== 'Escape') return;
      e.preventDefault();
      if (isPause) onResume();
      else onReturnTitle();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isPause, onResume, onReturnTitle]);
  const diff = DIFFICULTIES[snapshot.difficulty] ?? DIFFICULTIES.normal;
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
  const sortedWeaponTelemetry = [...snapshot.weaponTelemetry].sort((a, b) => b.damage - a.damage);
  const totalWeaponDmg = Math.max(
    1,
    sortedWeaponTelemetry.reduce((sum, w) => sum + w.damage, 0),
  );
  const avgDps = Math.round(snapshot.damageDealt / Math.max(1, snapshot.elapsedSec));
  const killsPerMin = (snapshot.kills / Math.max(1 / 60, snapshot.elapsedSec / 60)).toFixed(1);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="overlay-fade fixed inset-0 z-30 flex items-center justify-center bg-[#070a0e]/86 p-3 sm:p-4"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="panel-enter relative w-full max-w-[560px] bg-[#0f141c] border border-slate-700/90 p-5 sm:p-6 shadow-2xl flex flex-col gap-4 max-h-[92vh] overflow-y-auto tactical-scroll outline-none"
      >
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

        {/* 本局戰術遙測指標 */}
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 bg-[#0a0e14] border border-slate-800 p-3.5">
          <MetricTile label="到達尸潮" value={`${snapshot.wave}/${snapshot.targetWaves}`} delay={0} />
          <MetricTile label="擊殺感染者" value={snapshot.kills.toLocaleString()} delay={1} />
          <MetricTile label="最高連殺" value={`${snapshot.maxKillStreak}`} delay={2} />
          <MetricTile label="造成傷害" value={snapshot.damageDealt.toLocaleString()} delay={3} />
          <MetricTile label="承受傷害" value={snapshot.damageTaken.toLocaleString()} delay={4} />
          <MetricTile label="精英／首領" value={`${snapshot.elitesKilled} / ${snapshot.bossesKilled}`} delay={5} />
          <div className="col-span-2 sm:col-span-3 pt-2 mt-0.5 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400">
            <span>平均輸出 <b className="text-amber-300">{avgDps.toLocaleString()} DPS</b></span>
            <span>殲滅效率 <b className="text-slate-200">{killsPerMin} 殺/分</b></span>
            <span>淨傷比 <b className="text-lime-300">{(snapshot.damageDealt / Math.max(1, snapshot.damageTaken)).toFixed(1)}x</b></span>
          </div>
        </div>

        {/* 武器傷害占比分析條 */}
        {(snapshot.weaponTelemetry.some((w) => w.damage > 0) || (snapshot.passiveTelemetry?.damage ?? 0) > 0) && (
          <div className="bg-[#0a0e14] border border-slate-800 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400 font-semibold">各武器傷害貢獻分析</span>
              <span className="font-mono tabular-nums text-slate-500">傷害 / 占比 / 擊殺</span>
            </div>
            <div className="flex flex-col gap-2">
              {sortedWeaponTelemetry.map((item, idx) => {
                const def = WEAPON_MAP[item.weaponId];
                if (!def) return null;
                const pct = Math.min(100, (item.damage / totalWeaponDmg) * 100);
                const color = RARITY_COLOR[def.rarity];
                return (
                  <div key={item.weaponId} className="flex flex-col gap-1">
                    <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                      <span className="inline-flex items-center gap-1.5 font-sans font-semibold" style={{ color }}>
                        <span>{def.name}</span>
                        {idx === 0 && item.damage > 0 && (
                          <span className="px-1 py-0.2 text-[9px] font-mono font-bold bg-amber-500/20 border border-amber-500/50 text-amber-300">
                            MVP
                          </span>
                        )}
                      </span>
                      <span className="text-slate-300">
                        {item.damage.toLocaleString()} ({pct.toFixed(0)}%) · {item.kills} 殺
                      </span>
                    </div>
                    <div className="h-1.5 bg-slate-900 overflow-hidden">
                      <div
                        className="h-full"
                        style={{ width: `${pct}%`, backgroundColor: color }}
                      />
                    </div>
                  </div>
                );
              })}
              {(snapshot.passiveTelemetry?.damage ?? 0) > 0 && (
                <div className="flex flex-col gap-1">
                  <div className="flex items-center justify-between text-[11px] font-mono tabular-nums">
                    <span className="font-sans font-semibold text-violet-300">被動反蝕（模組來源）</span>
                    <span className="text-slate-300">
                      {snapshot.passiveTelemetry.damage.toLocaleString()} · {snapshot.passiveTelemetry.kills} 殺
                    </span>
                  </div>
                  <div className="h-1.5 bg-slate-900 overflow-hidden">
                    <div
                      className="h-full bg-violet-400/80"
                      style={{
                        width: `${Math.min(100, (snapshot.passiveTelemetry.damage / totalWeaponDmg) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* 已裝載局內改造模組摘要 */}
        {snapshot.acquiredModules.length > 0 && (
          <div className="bg-[#0a0e14] border border-slate-800 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-slate-400 font-semibold">本局已裝載模組</span>
              <span className="font-mono tabular-nums text-slate-400">共 {totalModStacks} 層</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {snapshot.acquiredModules.slice(0, 12).map((m) => (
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
              {snapshot.acquiredModules.length > 12 && (
                <span className="px-2 py-0.5 text-[11px] text-slate-500 font-mono">
                  +{snapshot.acquiredModules.length - 12} 項
                </span>
              )}
            </div>
          </div>
        )}

        {/* 暫停快速設定 */}
        {isPause && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <SettingToggle
              icon={<IconEye active={highDetailVista} className={`w-4 h-4 ${highDetailVista ? 'text-red-400' : 'text-slate-500'}`} />}
              label={isUrban ? '遠景高樓細節' : '地下氛圍細節'}
              active={highDetailVista}
              onClick={onToggleVistaDetail}
            />
            <SettingToggle
              icon={<IconRadar className={`w-4 h-4 ${showRadar ? 'text-sky-400' : 'text-slate-500'}`} />}
              label="戰術雷達 [N]"
              active={showRadar}
              onClick={onToggleRadar}
            />
            <SettingToggle
              icon={<IconStats className={`w-4 h-4 ${showDamageNumbers ? 'text-amber-400' : 'text-slate-500'}`} />}
              label="戰鬥浮字回饋"
              active={showDamageNumbers}
              onClick={onToggleDamageNumbers}
            />
            <SettingToggle
              icon={<IconTouch className={`w-4 h-4 ${showTouchControls ? 'text-sky-400' : 'text-slate-500'}`} />}
              label="觸控搖桿介面"
              active={showTouchControls}
              onClick={onToggleTouchControls}
            />
            <label className="sm:col-span-2 bg-[#0a0e14] border border-slate-800/90 px-3 py-2 flex items-center gap-3 text-[11px] text-slate-300">
              <span className="font-semibold whitespace-nowrap">鏡頭視野 FOV</span>
              <input
                type="range"
                min={50}
                max={110}
                step={1}
                value={Math.max(50, Math.min(110, fieldOfView))}
                onChange={(e) => onFieldOfViewChange(Number(e.target.value))}
                aria-label="鏡頭視野 FOV（50 至 110）"
                className="flex-1 accent-amber-500 cursor-pointer"
              />
              <span className="font-mono tabular-nums text-amber-300 w-9 text-right">
                {Math.max(50, Math.min(110, fieldOfView))}°
              </span>
            </label>
            <label className="sm:col-span-2 bg-[#0a0e14] border border-slate-800/90 px-3 py-2 flex items-center gap-3 text-[11px] text-slate-300">
              <span className="font-semibold whitespace-nowrap">主音量</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={Math.max(0, Math.min(1, masterVolume))}
                onChange={(e) => onMasterVolumeChange(Number(e.target.value))}
                aria-label="主音量（0 至 1）"
                className="flex-1 accent-sky-500 cursor-pointer"
              />
              <span className="font-mono tabular-nums text-sky-300 w-9 text-right">
                {Math.round(Math.max(0, Math.min(1, masterVolume)) * 100)}%
              </span>
            </label>
            <div className="sm:col-span-2 bg-[#0a0e14] border border-slate-800/90 px-3 py-2 text-[10px] font-mono text-slate-400 flex flex-wrap gap-x-3 gap-y-1">
              <span><b className="text-slate-200">WASD</b> 移動</span>
              <span><b className="text-slate-200">Space</b> 跳躍</span>
              <span><b className="text-slate-200">Shift/Q</b> 職業技能</span>
              <span><b className="text-slate-200">Tab</b> 屬性面板</span>
              <span><b className="text-slate-200">N</b> 戰術雷達</span>
              <span><b className="text-slate-200">C</b> 回正視角</span>
              <span><b className="text-slate-200">M</b> 靜音</span>
              <span><b className="text-slate-200">R</b> 重開／重骰</span>
              <span><b className="text-slate-200">P / Esc</b> 暫停</span>
              <span><b className="text-slate-200">G</b> 提前召潮</span>
              <span><b className="text-slate-200">V</b> 鏡頭距離</span>
              <span><b className="text-slate-200">F3</b> 效能遙測</span>
            </div>
          </div>
        )}

        {/* 結算獎勵 */}
        {!isPause && snapshot.rewardSummary && (
          <div className="bg-[#141b25] border border-amber-500/45 p-3.5 flex flex-col gap-2 text-xs">
            <div className="flex items-center justify-between text-slate-400">
              <span className="font-semibold text-slate-300">本次回收結算</span>
              <span className="font-mono text-[11px] text-slate-400">
                含局內拾取 +{snapshot.runCredits} CR
              </span>
            </div>
            {snapshot.rewardSummary.challengeMultiplier !== undefined &&
              Math.abs(snapshot.rewardSummary.challengeMultiplier - 1) > 1e-6 && (
                <div className="text-[11px] font-mono text-amber-300/90">
                  挑戰修飾符總掉落倍率 ×{snapshot.rewardSummary.challengeMultiplier.toFixed(2)} 已計入上方結算
                </div>
              )}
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
              className="btn-tactile tactical-cut w-full py-3 bg-[#d97706] hover:bg-[#ea8c1a] text-slate-950 font-bold text-sm tracking-wider cursor-pointer transition-colors"
            >
              繼續行動
            </button>
          ) : (
            <>
              {isVictory && !snapshot.isEndless && onContinueEndless && (
                <button
                  type="button"
                  data-testid="continue-endless-btn"
                  onClick={onContinueEndless}
                  className="btn-tactile tactical-cut w-full py-3 bg-cyan-600 hover:bg-cyan-500 text-slate-950 font-bold text-sm tracking-wider cursor-pointer transition-colors"
                >
                  進入無盡超載尸潮（保留獎勵繼續挑戰）
                </button>
              )}
              <button
                type="button"
                data-start="true"
                onClick={onRestart}
                className="btn-tactile tactical-cut w-full py-3 bg-[#d97706] hover:bg-[#ea8c1a] text-slate-950 font-bold text-sm tracking-wider cursor-pointer transition-colors"
              >
                再次部署
              </button>
            </>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {isPause && (
              <button
                type="button"
                onClick={onRestart}
                className="btn-tactile py-2.5 bg-[#161e29] hover:bg-[#202b3a] border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer transition-colors"
              >
                再次部署
              </button>
            )}
            <button
              type="button"
              onClick={onReturnTitle}
              className={`btn-tactile py-2.5 bg-[#161e29] hover:bg-[#202b3a] border border-slate-700 text-slate-200 text-xs font-semibold cursor-pointer transition-colors ${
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

function MetricTile({ label, value, delay = 0 }: { label: string; value: string; delay?: number }) {
  return (
    <div
      className="metric-tile-rise flex flex-col"
      style={{ animationDelay: `${delay * 45}ms` }}
    >
      <span className="text-[11px] text-slate-400">{label}</span>
      <span className="font-mono tabular-nums text-base font-bold text-slate-100 mt-0.5">
        {value}
      </span>
    </div>
  );
}

function SettingToggle({
  icon,
  label,
  active,
  onClick,
}: {
  icon: React.ReactNode;
  label: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className="w-full px-3 py-2 bg-[#0b1016] hover:bg-[#141c27] border border-slate-800 flex items-center justify-between text-xs cursor-pointer transition-colors"
    >
      <span className="flex items-center gap-2 text-slate-200 truncate">
        {icon}
        <span className="truncate">{label}</span>
      </span>
      <span className={`font-mono font-bold shrink-0 ml-2 ${active ? 'text-amber-400' : 'text-slate-500'}`}>
        {active ? '開' : '關'}
      </span>
    </button>
  );
}
