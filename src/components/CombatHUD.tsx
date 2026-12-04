/**
 * 《潮蝕協議》戰鬥實機 HUD（v0.2.0：>= 85% 中央視場完全淨空，嚴禁 backdrop-filter）
 * 整合：結構值幽靈條、連殺動能徽章、首領狂暴指示、極簡戰鬥浮字、純向量戰術雷達與武器冷卻進度微條
 */
import React, { useEffect, useState } from 'react';
import { CLASS_MAP } from '../game/data/equipment';
import { DIFFICULTIES, REGION_MAP } from '../game/data/regions';
import { ELEMENT_LABEL, RARITY_COLOR, type RunStatsSnapshot } from '../game/data/types';
import type { EnemyArchetype } from '../game/engine/models';
import { WEAPON_MAP } from '../game/data/weapons';
import {
  IconCredit,
  IconEye,
  IconPause,
  IconRadar,
  IconRestart,
  IconStats,
  IconTouch,
  IconVolume,
} from './Icons';
import { TacticalRadar } from './TacticalRadar';

interface CombatHUDProps {
  snapshot: RunStatsSnapshot;
  activeClassId: string;
  weaponLevels: Record<string, number>;
  highDetailVista: boolean;
  showTouchControls: boolean;
  showRadar: boolean;
  showDamageNumbers: boolean;
  onToggleMute: () => void;
  onToggleVistaDetail: () => void;
  onToggleTouchControls: () => void;
  onToggleRadar: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
  onSandboxSpawn?: (archetype: EnemyArchetype, elite?: boolean) => void;
  onSandboxGrantModule?: () => void;
  onSandboxClear?: () => void;
  onSandboxSetWave?: (wave: number) => void;
  onSandboxResetCooldowns?: () => void;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

export const CombatHUD: React.FC<CombatHUDProps> = ({
  snapshot,
  activeClassId,
  weaponLevels,
  highDetailVista,
  showTouchControls,
  showRadar,
  showDamageNumbers,
  onToggleMute,
  onToggleVistaDetail,
  onToggleTouchControls,
  onToggleRadar,
  onTogglePause,
  onRestart,
  onSandboxSpawn,
  onSandboxGrantModule,
  onSandboxClear,
  onSandboxSetWave,
  onSandboxResetCooldowns,
}) => {
  const [ghostHp, setGhostHp] = useState(snapshot.hp);
  const [showStatsDrawer, setShowStatsDrawer] = useState(false);

  // 結構值延遲尾隨傷害幽靈條
  useEffect(() => {
    if (snapshot.hp >= ghostHp) {
      setGhostHp(snapshot.hp);
      return;
    }
    const id = window.setTimeout(() => setGhostHp(snapshot.hp), 320);
    return () => window.clearTimeout(id);
  }, [snapshot.hp, ghostHp]);

  // Tab 切換詳細面板抽屜；N 切換戰術雷達
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (snapshot.phase !== 'playing') return;
      if (e.code === 'Tab') {
        e.preventDefault();
        setShowStatsDrawer((v) => !v);
      } else if (e.code === 'KeyN') {
        e.preventDefault();
        onToggleRadar();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snapshot.phase, onToggleRadar]);

  const hpPct = Math.max(0, Math.min(100, (snapshot.hp / Math.max(1, snapshot.maxHp)) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (ghostHp / Math.max(1, snapshot.maxHp)) * 100));
  const xpPct = Math.max(0, Math.min(100, (snapshot.xp / Math.max(1, snapshot.xpToNext)) * 100));
  const lowHp = hpPct < 30 && snapshot.hp > 0;

  const region = REGION_MAP[snapshot.regionId];
  const diff = DIFFICULTIES[snapshot.difficulty];
  const cls = CLASS_MAP[activeClassId] ?? CLASS_MAP.scavenger;

  const mm = String(Math.floor(snapshot.elapsedSec / 60)).padStart(2, '0');
  const ss = String(snapshot.elapsedSec % 60).padStart(2, '0');

  return (
    <div className="fixed inset-0 z-10 pointer-events-none select-none">
      {/* 極簡戰鬥浮字覆蓋層（零遮擋、自動上浮淡出） */}
      {showDamageNumbers && snapshot.phase === 'playing' && snapshot.combatPopups.length > 0 && (
        <div className="fixed inset-0 pointer-events-none overflow-hidden">
          {snapshot.combatPopups.map((p) => {
            const alpha = Math.max(0, 1 - p.age / 0.85);
            const rise = p.age * 26;
            const color =
              p.kind === 'crit'
                ? '#fbbf24'
                : p.kind === 'evade'
                  ? '#38bdf8'
                  : p.kind === 'heal'
                    ? '#4ade80'
                    : p.kind === 'thorns'
                      ? '#c084fc'
                      : p.kind === 'revive' || p.kind === 'elite'
                        ? '#f59e0b'
                        : '#e2e8f0';
            const fontSize =
              p.kind === 'crit' || p.kind === 'revive' || p.kind === 'elite'
                ? 'text-xs sm:text-sm font-black'
                : 'text-[11px] font-bold';
            return (
              <span
                key={p.id}
                className={`absolute -translate-x-1/2 font-mono tabular-nums hud-text-shadow ${fontSize}`}
                style={{
                  left: `${p.sx}%`,
                  top: `calc(${p.sy}% - ${rise}px)`,
                  color,
                  opacity: alpha,
                }}
              >
                {p.text}
              </span>
            );
          })}
        </div>
      )}

      {/* 方向性受擊邊緣微光指示（僅受擊 0.42s 閃現，零遮擋） */}
      {snapshot.hitEdgeSide && snapshot.phase === 'playing' && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow:
              snapshot.hitEdgeSide === 'top'
                ? 'inset 0 28px 42px -18px rgba(239, 68, 68, 0.72)'
                : snapshot.hitEdgeSide === 'bottom'
                  ? 'inset 0 -28px 42px -18px rgba(239, 68, 68, 0.72)'
                  : snapshot.hitEdgeSide === 'left'
                    ? 'inset 28px 0 42px -18px rgba(239, 68, 68, 0.72)'
                    : 'inset -28px 0 42px -18px rgba(239, 68, 68, 0.72)',
          }}
        />
      )}

      {/* 低結構值周圍紅色警訊暗角 */}
      {lowHp && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 95px rgba(220, 38, 38, 0.55)',
          }}
        />
      )}

      {/* 左上角：結構值條、數據緩存條與職業技能 */}
      <div className="fixed top-3 left-3 sm:top-4 sm:left-4 w-[184px] sm:w-[274px] flex flex-col gap-1.5 sm:gap-2">
        <div className="bg-[#0e1217]/88 border border-slate-700/75 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-lg">
          <div className="flex items-baseline justify-between mb-1">
            <span className="text-[10px] sm:text-[11px] font-medium tracking-wider text-slate-400">結構值</span>
            <span className="font-mono tabular-nums text-sm sm:text-lg font-bold text-slate-100 leading-none">
              {snapshot.hp}
              <span className="text-[10px] sm:text-xs text-slate-400 font-normal"> / {snapshot.maxHp}</span>
            </span>
          </div>
          <div className="relative h-2 sm:h-2.5 bg-slate-900 overflow-hidden border border-slate-800">
            <div
              className="absolute inset-y-0 left-0 bg-amber-500/70 transition-[width] duration-300"
              style={{ width: `${ghostPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0 transition-[width] duration-100"
              style={{
                width: `${hpPct}%`,
                backgroundColor: hpPct < 30 ? '#dc2626' : '#84cc16',
              }}
            />
          </div>

          <div className="mt-2 flex items-baseline justify-between text-[10px] sm:text-[11px] text-slate-400">
            <span>Lv.{snapshot.level}</span>
            <span className="font-mono tabular-nums">
              {snapshot.xp}/{snapshot.xpToNext}
            </span>
          </div>
          <div className="mt-1 h-1.5 bg-slate-900 overflow-hidden">
            <div
              className="h-full bg-sky-400 transition-[width] duration-150"
              style={{ width: `${xpPct}%` }}
            />
          </div>
        </div>

        {/* 職業主動技能（桌機端顯示） */}
        {!showTouchControls && (
          <div className="flex items-center justify-between bg-[#0e1217]/85 border border-slate-700/70 px-3 py-1.5 text-xs">
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] px-1.5 py-0.5 bg-slate-800 text-amber-400">SHIFT</span>
              <span className="text-slate-200 font-medium">{cls.skillName}</span>
            </div>
            <span className="font-mono tabular-nums text-slate-300">
              {snapshot.classSkillCooldown > 0 ? `${snapshot.classSkillCooldown.toFixed(1)}s` : '就緒'}
            </span>
          </div>
        )}

        <div className="flex items-center gap-2 sm:gap-3 px-1 text-[11px] sm:text-xs text-slate-200 hud-text-shadow font-mono tabular-nums">
          <span className="flex items-center gap-1 text-amber-300">
            <IconCredit className="w-3.5 h-3.5" />+{snapshot.runCredits}
          </span>
          <span className="text-slate-500">·</span>
          <span>殺 {snapshot.kills}</span>
          <span className="hidden sm:inline text-slate-500">·</span>
          <span className="hidden sm:inline">模組 {snapshot.acquiredModules.reduce((s, m) => s + m.count, 0)}</span>
        </div>

        {/* 連殺動能微徽章（僅 >= 5 連殺時淡入） */}
        {snapshot.killStreak >= 5 && (
          <div className="self-start bg-[#1b140c]/90 border border-amber-500/70 px-2.5 py-0.5 text-[11px] font-mono tabular-nums text-amber-300 font-bold">
            {snapshot.killStreak} 連殺動能
          </div>
        )}
      </div>

      {/* 上方中央：尸潮進度與首領血條 */}
      <div className="fixed top-[116px] sm:top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 sm:gap-2 max-w-[440px] w-[92%] sm:w-auto px-2">
        <div className="bg-[#0e1217]/88 border border-slate-700/75 px-3 py-1 sm:px-4 sm:py-1.5 flex items-center gap-2.5 sm:gap-4 text-[11px] sm:text-xs shadow-lg">
          <span className="hidden md:inline text-slate-300 font-medium whitespace-nowrap">
            {region?.name} · {diff.name}
          </span>
          <span className="hidden md:inline text-slate-600">|</span>
          <span className="font-mono tabular-nums text-amber-400 font-bold text-xs sm:text-sm whitespace-nowrap">
            {snapshot.isEndless ? `無盡第 ${snapshot.wave} 尸潮` : `第 ${snapshot.wave}/${snapshot.targetWaves} 尸潮`}
          </span>
          <span className="text-slate-600">|</span>
          <span className="font-mono tabular-nums text-slate-300 whitespace-nowrap">
            餘 {snapshot.waveEnemiesLeft}
          </span>
          <span className="text-slate-600">|</span>
          <span className="font-mono tabular-nums text-slate-400 whitespace-nowrap">
            {mm}:{ss}
          </span>
        </div>

        {/* 區域首領血條（含狂暴階段與多體聚合標記） */}
        {snapshot.bossActive && (
          <div
            className={`w-full min-w-[240px] bg-[#160d0f]/92 border px-3.5 py-2 shadow-lg ${
              snapshot.bossActive.enraged ? 'border-red-500' : 'border-red-700/80'
            }`}
          >
            <div className="flex items-baseline justify-between mb-1 gap-2">
              <span className="text-xs font-bold tracking-wider text-red-300 truncate">
                首領 · {snapshot.bossActive.name}
                {(snapshot.bossActive.count ?? 1) > 1 ? ` ×${snapshot.bossActive.count}` : ''}
                {snapshot.bossActive.enraged ? ' [狂暴]' : ''}
              </span>
              <span className="font-mono tabular-nums text-xs text-red-200 shrink-0">
                {snapshot.bossActive.hp} / {snapshot.bossActive.maxHp}
              </span>
            </div>
            <div className="h-2 bg-slate-950 overflow-hidden">
              <div
                className="h-full transition-[width] duration-100"
                style={{
                  width: `${Math.max(0, Math.min(100, (snapshot.bossActive.hp / Math.max(1, snapshot.bossActive.maxHp)) * 100))}%`,
                  backgroundColor: snapshot.bossActive.enraged ? '#f97316' : '#dc2626',
                }}
              />
            </div>
          </div>
        )}

        {snapshot.hazardWarning && (
          <div className="bg-red-950/92 border border-red-500/80 px-3.5 py-1.5 text-xs font-semibold text-red-200 text-center">
            {snapshot.hazardWarning}
          </div>
        )}

        {snapshot.waveBanner && !snapshot.hazardWarning && (
          <div className="bg-[#12171e]/90 border border-amber-500/60 px-3.5 py-1 text-xs font-semibold text-amber-300 tracking-wide">
            {snapshot.waveBanner}
          </div>
        )}

        {snapshot.activeSupplyPod && snapshot.activeSupplyPod.progress > 0 && (
          <div className="w-full min-w-[200px] max-w-[260px] bg-[#0c161e]/92 border border-cyan-500/80 px-3 py-1.5 shadow-lg">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-cyan-200 mb-1">
              <span className="font-sans font-semibold">佔領空投 · {snapshot.activeSupplyPod.kindLabel}</span>
              <span>{Math.round(snapshot.activeSupplyPod.progress * 100)}%</span>
            </div>
            <div className="h-1.5 bg-slate-950 overflow-hidden">
              <div
                className="h-full bg-cyan-400 transition-[width] duration-75"
                style={{ width: `${Math.min(100, snapshot.activeSupplyPod.progress * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* 右上角：精簡方形功能鈕 */}
      <div className="fixed top-3 right-3 sm:top-4 sm:right-4 pointer-events-auto flex items-center gap-1 sm:gap-1.5">
        <button
          type="button"
          tabIndex={-1}
          aria-label={showRadar ? '隱藏戰術雷達' : '顯示戰術雷達'}
          title="戰術雷達 [N]"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleRadar();
          }}
          className={`hidden sm:flex w-9 h-9 border items-center justify-center cursor-pointer transition-colors ${
            showRadar
              ? 'bg-[#12202b]/92 border-sky-500/80 text-sky-300 hover:bg-[#192c3b]'
              : 'bg-[#0e1217]/88 border-slate-700/80 text-slate-400 hover:bg-[#1b222c]'
          }`}
        >
          <IconRadar />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label={highDetailVista ? '關閉恐怖遠景細節' : '開啟恐怖遠景細節'}
          title={highDetailVista ? '恐怖遠景細節：開' : '恐怖遠景細節：關'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleVistaDetail();
          }}
          className={`w-8 h-8 sm:w-9 sm:h-9 border flex items-center justify-center cursor-pointer transition-colors ${
            highDetailVista
              ? 'bg-[#211518]/92 border-red-600/80 text-red-300 hover:bg-[#2d1a1f]'
              : 'bg-[#0e1217]/88 border-slate-700/80 text-slate-400 hover:bg-[#1b222c]'
          }`}
        >
          <IconEye active={highDetailVista} />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label={showTouchControls ? '隱藏行動端觸控操作' : '顯示行動端觸控操作'}
          title={showTouchControls ? '觸控搖桿：開' : '觸控搖桿：關'}
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleTouchControls();
          }}
          className={`w-8 h-8 sm:w-9 sm:h-9 border flex items-center justify-center cursor-pointer transition-colors ${
            showTouchControls
              ? 'bg-sky-600/90 border-sky-400 text-slate-950'
              : 'bg-[#0e1217]/88 hover:bg-[#1b222c] border-slate-700/80 text-slate-200'
          }`}
        >
          <IconTouch />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label={snapshot.muted ? '開啟音效' : '靜音'}
          title="靜音 [M]"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="w-8 h-8 sm:w-9 sm:h-9 bg-[#0e1217]/88 hover:bg-[#1b222c] border border-slate-700/80 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
        >
          <IconVolume muted={snapshot.muted} />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="顯示或隱藏面板屬性"
          title="面板屬性 [Tab]"
          onClick={(e) => {
            e.currentTarget.blur();
            setShowStatsDrawer((v) => !v);
          }}
          className={`w-8 h-8 sm:w-9 sm:h-9 border flex items-center justify-center cursor-pointer transition-colors ${
            showStatsDrawer
              ? 'bg-amber-600 border-amber-400 text-slate-950'
              : 'bg-[#0e1217]/88 hover:bg-[#1b222c] border-slate-700/80 text-slate-200'
          }`}
        >
          <IconStats />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="重新部署"
          title="重新部署 [R]"
          onClick={(e) => {
            e.currentTarget.blur();
            onRestart();
          }}
          className="hidden sm:flex w-9 h-9 bg-[#0e1217]/88 hover:bg-[#1b222c] border border-slate-700/80 text-slate-200 items-center justify-center cursor-pointer transition-colors"
        >
          <IconRestart />
        </button>
        <button
          type="button"
          tabIndex={-1}
          aria-label="暫停行動"
          title="暫停 [P]"
          onClick={(e) => {
            e.currentTarget.blur();
            onTogglePause();
          }}
          className="w-8 h-8 sm:w-9 sm:h-9 bg-[#0e1217]/88 hover:bg-[#1b222c] border border-slate-700/80 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
        >
          <IconPause />
        </button>
      </div>

      {/* 右側可收合 GDD 2.1.1.1 面板屬性與模組摘要抽屜 */}
      {showStatsDrawer && snapshot.phase === 'playing' && (
        <div className="fixed top-16 right-3 sm:right-4 w-[264px] sm:w-[284px] max-h-[72vh] overflow-y-auto tactical-scroll bg-[#0e1217]/94 border border-slate-700/85 p-3.5 text-xs pointer-events-auto shadow-xl">
          <div className="flex items-center justify-between pb-2 mb-2 border-b border-slate-800">
            <span className="font-bold text-slate-100">即時作戰面板</span>
            <span className="text-[11px] text-slate-400">按 Tab 收合</span>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 font-mono tabular-nums">
            <StatRow label="結構值" value={`${snapshot.currentStats.maxHealth}`} />
            <StatRow label="自癒速率" value={`${snapshot.currentStats.healthRegen}〔待補〕`} />
            <StatRow label="鍍層" value={`${snapshot.currentStats.armor}%`} />
            <StatRow label="規避" value={`${snapshot.currentStats.evasion}%`} />
            <StatRow label="反蝕" value={`${snapshot.currentStats.thorns}%`} />
            <StatRow label="抗衝擊" value={`${snapshot.currentStats.knockbackResist}%`} />
            <StatRow label="輸出倍率" value={`x${snapshot.currentStats.damageMult}`} />
            <StatRow label="暴擊率" value={`${snapshot.currentStats.critChance}%`} />
            <StatRow label="暴擊傷害" value={`x${snapshot.currentStats.critDamage}`} />
            <StatRow label="射速" value={`${snapshot.currentStats.attackSpeedPct}%`} />
            <StatRow label="額外彈道" value={`+${snapshot.currentStats.bonusProjectiles}`} />
            <StatRow label="彈道速度" value={`x${snapshot.currentStats.projectileSpeedMult}`} />
            <StatRow label="體積" value={`x${snapshot.currentStats.payloadSize}`} />
            <StatRow label="偵測度" value={`${snapshot.currentStats.probeLuck}%`} />
            <StatRow label="掉落偵測" value={`x${snapshot.currentStats.dropLuck}`} />
            <StatRow label="機動速度" value={`x${snapshot.currentStats.moveSpeedMult}`} />
            <StatRow label="跳躍力" value={`${snapshot.currentStats.jumpHeight}`} />
            <StatRow label="拾取範圍" value="〔待補〕" />
          </div>

          {snapshot.acquiredModules.length > 0 && (
            <div className="mt-3 pt-2.5 border-t border-slate-800">
              <div className="text-[11px] font-semibold text-slate-300 mb-1.5">
                本局已裝載模組 ({snapshot.acquiredModules.reduce((s, m) => s + m.count, 0)})
              </div>
              <div className="flex flex-wrap gap-1">
                {snapshot.acquiredModules.map((m) => (
                  <span
                    key={m.cardId}
                    className="px-1.5 py-0.5 bg-[#121822] border text-[10px]"
                    style={{ borderColor: `${RARITY_COLOR[m.rarity]}77`, color: RARITY_COLOR[m.rarity] }}
                  >
                    {m.name}
                    {m.count > 1 ? ` ×${m.count}` : ''}
                  </span>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 戰術模擬場專屬控制台（僅於 sys_sandbox 模擬模式顯示，零干擾一般作戰） */}
      {snapshot.isSandbox && snapshot.phase === 'playing' && (
        <div className="fixed left-3 sm:left-4 top-[192px] sm:top-[206px] w-[212px] bg-[#0c131d]/92 border border-cyan-500/70 p-2.5 text-[11px] pointer-events-auto shadow-xl flex flex-col gap-2">
          <div className="flex items-center justify-between border-b border-slate-800 pb-1.5">
            <span className="font-bold text-cyan-300">戰術模擬控制台</span>
            <span className="font-mono tabular-nums text-amber-300 font-bold">
              {snapshot.recentDps.toLocaleString()} DPS
            </span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => onSandboxSpawn?.('swarmer', false)}
              className="px-2 py-1 bg-[#141e2b] hover:bg-[#1e2d40] border border-slate-700 text-slate-200 cursor-pointer"
            >
              + 遊蕩者
            </button>
            <button
              type="button"
              onClick={() => onSandboxSpawn?.('charger', false)}
              className="px-2 py-1 bg-[#141e2b] hover:bg-[#1e2d40] border border-slate-700 text-slate-200 cursor-pointer"
            >
              + 疾衝者
            </button>
            <button
              type="button"
              onClick={() => onSandboxSpawn?.('spitter', false)}
              className="px-2 py-1 bg-[#141e2b] hover:bg-[#1e2d40] border border-slate-700 text-slate-200 cursor-pointer"
            >
              + 噴吐者
            </button>
            <button
              type="button"
              onClick={() => onSandboxSpawn?.('brute', true)}
              className="px-2 py-1 bg-[#211810] hover:bg-[#302215] border border-amber-600/70 text-amber-300 cursor-pointer"
            >
              + 精英重裝
            </button>
            <button
              type="button"
              onClick={() => onSandboxSpawn?.('boss', false)}
              className="col-span-2 px-2 py-1 bg-[#261215] hover:bg-[#36181c] border border-red-600/70 text-red-300 font-semibold cursor-pointer"
            >
              + 生成當前戰區首領
            </button>
            <button
              type="button"
              onClick={() => onSandboxGrantModule?.()}
              className="px-2 py-1 bg-[#13221a] hover:bg-[#1c3327] border border-lime-600/70 text-lime-300 cursor-pointer"
            >
              抽改造模組
            </button>
            <button
              type="button"
              onClick={() => onSandboxClear?.()}
              className="px-2 py-1 bg-[#181e27] hover:bg-slate-700 border border-slate-700 text-slate-300 cursor-pointer"
            >
              清空目標
            </button>
            <button
              type="button"
              onClick={() => onSandboxResetCooldowns?.()}
              className="col-span-2 px-2 py-1 bg-[#11202c] hover:bg-[#183042] border border-sky-600/70 text-sky-200 cursor-pointer"
            >
              重置冷卻與滿血
            </button>
          </div>
          <div className="flex items-center justify-between gap-1 pt-1.5 border-t border-slate-800">
            <span className="text-[10px] text-slate-400">波次強度</span>
            <div className="flex gap-1">
              {[1, 5, 10, 15].map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => onSandboxSetWave?.(w)}
                  className={`px-1.5 py-0.5 text-[10px] font-mono border cursor-pointer ${
                    snapshot.wave === w
                      ? 'bg-cyan-500 border-cyan-400 text-slate-950 font-bold'
                      : 'bg-[#121924] border-slate-700 text-slate-300'
                  }`}
                >
                  W{w}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* 右下角：純向量 SVG 戰術雷達 */}
      {showRadar && snapshot.phase === 'playing' && snapshot.radar && (
        <TacticalRadar radar={snapshot.radar} showTouchControls={showTouchControls} />
      )}

      {/* 已裝備自動武器列（附底部 2px 冷卻進度微條） */}
      <div
        className={`fixed bottom-2.5 sm:bottom-4 flex items-center gap-1.5 sm:gap-2 ${
          showTouchControls ? 'left-1/2 -translate-x-1/2' : 'left-4'
        }`}
      >
        {snapshot.activeWeaponIds.map((wid) => {
          const w = WEAPON_MAP[wid];
          if (!w) return null;
          const lvl = weaponLevels[wid] ?? 1;
          const cdPct = Math.round((snapshot.weaponCooldownProgress[wid] ?? 1) * 100);
          return (
            <div
              key={wid}
              className="relative bg-[#0e1217]/88 border border-slate-700/75 px-2 py-1 sm:px-3 sm:py-1.5 flex flex-col gap-0.5 min-w-[66px] sm:min-w-[104px] overflow-hidden"
            >
              <div className="flex items-center justify-between gap-1.5 text-[11px] sm:text-xs">
                <span className="font-semibold truncate" style={{ color: RARITY_COLOR[w.rarity] }}>
                  {w.name}
                </span>
                <span className="font-mono text-[10px] sm:text-[11px] text-slate-400">{ROMAN[lvl - 1] ?? lvl}</span>
              </div>
              <span className="hidden sm:inline text-[10px] text-slate-400">
                {ELEMENT_LABEL[w.element]}屬 · 自動攻擊
              </span>
              <div className="absolute bottom-0 left-0 right-0 h-[2px] bg-slate-900">
                <div
                  className="h-full transition-[width] duration-75"
                  style={{ width: `${cdPct}%`, backgroundColor: RARITY_COLOR[w.rarity] }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

function StatRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-1">
      <span className="font-sans text-slate-400 text-[11px]">{label}</span>
      <span className="text-slate-100 text-[11px]">{value}</span>
    </div>
  );
}
