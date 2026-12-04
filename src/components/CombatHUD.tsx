/**
 * 《潮蝕協議》戰鬥實機 HUD（>= 85% 中央視場完全淨空，嚴禁 backdrop-filter）
 */
import React, { useEffect, useState } from 'react';
import { CLASS_MAP } from '../game/data/equipment';
import { DIFFICULTIES, REGION_MAP } from '../game/data/regions';
import { ELEMENT_LABEL, RARITY_COLOR, type RunStatsSnapshot } from '../game/data/types';
import { WEAPON_MAP } from '../game/data/weapons';
import {
  IconCredit,
  IconEye,
  IconPause,
  IconRestart,
  IconStats,
  IconTouch,
  IconVolume,
} from './Icons';

interface CombatHUDProps {
  snapshot: RunStatsSnapshot;
  activeClassId: string;
  weaponLevels: Record<string, number>;
  muted: boolean;
  highDetailVista: boolean;
  showTouchControls: boolean;
  onToggleMute: () => void;
  onToggleVistaDetail: () => void;
  onToggleTouchControls: () => void;
  onTogglePause: () => void;
  onRestart: () => void;
}

const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];

export const CombatHUD: React.FC<CombatHUDProps> = ({
  snapshot,
  activeClassId,
  weaponLevels,
  muted,
  highDetailVista,
  showTouchControls,
  onToggleMute,
  onToggleVistaDetail,
  onToggleTouchControls,
  onTogglePause,
  onRestart,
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

  // Tab 切換詳細面板抽屜
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Tab' && snapshot.phase === 'playing') {
        e.preventDefault();
        setShowStatsDrawer((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [snapshot.phase]);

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
      {/* 低結構值周圍紅色警訊暗角 */}
      {lowHp && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 95px rgba(220, 38, 38, 0.55)',
          }}
        />
      )}

      {/* 左上角：結構值條、數據緩存條與職業技能（手機端自動縮窄不擠壓中央） */}
      <div className="fixed top-3 left-3 sm:top-4 sm:left-4 w-[184px] sm:w-[274px] flex flex-col gap-1.5 sm:gap-2">
        <div className="bg-[#0e1217]/88 border border-slate-700/75 px-2.5 py-2 sm:px-3.5 sm:py-2.5 shadow-lg">
          <div className="flex items-baseline justify-between mb-1">
            <span className="text-[10px] sm:text-[11px] font-medium tracking-wider text-slate-400">結構值</span>
            <span className="font-mono tabular-nums text-sm sm:text-lg font-bold text-slate-100 leading-none">
              {snapshot.hp}
              <span className="text-[10px] sm:text-xs text-slate-400 font-normal"> / {snapshot.maxHp}</span>
            </span>
          </div>
          {/* 結構值軌道 + 延遲尾隨傷害條 */}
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

          {/* 數據緩存等級條 */}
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

        {/* 職業主動技能（桌機端顯示；行動端已於右下技能鈕即時呈現） */}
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
      </div>

      {/* 上方中央：尸潮進度與首領血條（手機直屏下自動置於左上狀態列下方，徹底避免重疊） */}
      <div className="fixed top-[116px] sm:top-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-1.5 sm:gap-2 max-w-[440px] w-[92%] sm:w-auto px-2">
        <div className="bg-[#0e1217]/88 border border-slate-700/75 px-3 py-1 sm:px-4 sm:py-1.5 flex items-center gap-2.5 sm:gap-4 text-[11px] sm:text-xs shadow-lg">
          <span className="hidden md:inline text-slate-300 font-medium whitespace-nowrap">
            {region?.name} · {diff.name}
          </span>
          <span className="hidden md:inline text-slate-600">|</span>
          <span className="font-mono tabular-nums text-amber-400 font-bold text-xs sm:text-sm whitespace-nowrap">
            第 {snapshot.wave}/{snapshot.targetWaves} 尸潮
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

        {/* 區域首領血條 */}
        {snapshot.bossActive && (
          <div className="w-full min-w-[240px] bg-[#160d0f]/92 border border-red-700/80 px-3.5 py-2 shadow-lg">
            <div className="flex items-baseline justify-between mb-1">
              <span className="text-xs font-bold tracking-wider text-red-300">
                首領 · {snapshot.bossActive.name}
              </span>
              <span className="font-mono tabular-nums text-xs text-red-200">
                {snapshot.bossActive.hp} / {snapshot.bossActive.maxHp}
              </span>
            </div>
            <div className="h-2 bg-slate-950 overflow-hidden">
              <div
                className="h-full bg-red-600 transition-[width] duration-100"
                style={{
                  width: `${Math.max(0, Math.min(100, (snapshot.bossActive.hp / Math.max(1, snapshot.bossActive.maxHp)) * 100))}%`,
                }}
              />
            </div>
          </div>
        )}

        {/* 邊界軟危險區提示 */}
        {snapshot.hazardWarning && (
          <div className="bg-red-950/92 border border-red-500/80 px-3.5 py-1.5 text-xs font-semibold text-red-200 text-center">
            {snapshot.hazardWarning}
          </div>
        )}

        {/* 尸潮橫幅 */}
        {snapshot.waveBanner && !snapshot.hazardWarning && (
          <div className="bg-[#12171e]/90 border border-amber-500/60 px-3.5 py-1 text-xs font-semibold text-amber-300 tracking-wide">
            {snapshot.waveBanner}
          </div>
        )}
      </div>

      {/* 右上角：精簡方形功能鈕（恐怖遠景細節、觸控搖桿、靜音、面板、重來、暫停） */}
      <div className="fixed top-3 right-3 sm:top-4 sm:right-4 pointer-events-auto flex items-center gap-1 sm:gap-1.5">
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
          aria-label={muted ? '開啟音效' : '靜音'}
          title="靜音 [M]"
          onClick={(e) => {
            e.currentTarget.blur();
            onToggleMute();
          }}
          className="w-8 h-8 sm:w-9 sm:h-9 bg-[#0e1217]/88 hover:bg-[#1b222c] border border-slate-700/80 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
        >
          <IconVolume muted={muted} />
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

      {/* 右側可收合 GDD 2.1.1.1 面板屬性表（僅作戰中按下 Tab 或面板鈕時展開，暫停時自動收合） */}
      {showStatsDrawer && snapshot.phase === 'playing' && (
        <div className="fixed top-16 right-3 sm:right-4 w-[256px] sm:w-[272px] bg-[#0e1217]/94 border border-slate-700/85 p-3.5 text-xs pointer-events-auto shadow-xl">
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
        </div>
      )}

      {/* 已裝備自動武器列（開啟觸控搖桿時自動移至底部中央，絕不遮擋左下搖桿與右下按鈕） */}
      <div
        className={`fixed bottom-2.5 sm:bottom-4 flex items-center gap-1.5 sm:gap-2 ${
          showTouchControls ? 'left-1/2 -translate-x-1/2' : 'left-4'
        }`}
      >
        {snapshot.activeWeaponIds.map((wid) => {
          const w = WEAPON_MAP[wid];
          if (!w) return null;
          const lvl = weaponLevels[wid] ?? 1;
          return (
            <div
              key={wid}
              className="bg-[#0e1217]/88 border border-slate-700/75 px-2 py-1 sm:px-3 sm:py-1.5 flex flex-col gap-0.5 min-w-[66px] sm:min-w-[104px]"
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
