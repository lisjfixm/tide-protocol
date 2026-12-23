/**
 * 《潮蝕協議》主標題畫面（v0.2.0）
 * 左三分之一平靜負空間承載徽章、部署與元進度入口，右側三分之二完整展示 3D 恐怖廢墟實景巡航
 */
import React, { useEffect, useMemo } from 'react';
import { CLASS_MAP } from '../game/data/equipment';
import { countClaimableMilestones, evaluateMilestones } from '../game/data/milestones';
import { DIFFICULTIES, REGION_MAP } from '../game/data/regions';
import type { MetaProfile } from '../game/logic/metaStore';
import {
  IconChest,
  IconDossier,
  IconEye,
  IconMap,
  IconTree,
  IconWeapon,
  TitleEmblemSvg,
} from './Icons';

export type MetaTab = 'regions' | 'arsenal' | 'tree' | 'chests' | 'dossier';

interface TitleOverlayProps {
  profile: MetaProfile;
  isMetaOpen: boolean;
  onStart: () => void;
  onStartSandbox: () => void;
  onOpenMeta: (tab: MetaTab) => void;
  onToggleVistaDetail: () => void;
}

export const TitleOverlay: React.FC<TitleOverlayProps> = ({
  profile,
  isMetaOpen,
  onStart,
  onStartSandbox,
  onOpenMeta,
  onToggleVistaDetail,
}) => {
  const sandboxUnlocked = profile.unlockedSkillIds.includes('sys_sandbox');
  const region = REGION_MAP[profile.selectedRegionId] ?? Object.values(REGION_MAP)[0];
  const difficulty = DIFFICULTIES[profile.selectedDifficulty] ?? DIFFICULTIES.normal;
  const cls = CLASS_MAP[profile.activeClassId] ?? CLASS_MAP.scavenger;
  const totalChests = Object.values(profile.ownedChests).reduce((s, n) => s + n, 0);
  const claimableCount = useMemo(() => countClaimableMilestones(profile), [profile]);
  const completedMilestones = useMemo(() => evaluateMilestones(profile).filter((m) => m.completed).length, [profile]);

  useEffect(() => {
    if (isMetaOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Enter' || e.code === 'Space') {
        const target = e.target as HTMLElement | null;
        if (target && target.closest('button, a, [role="button"]')) return;
        e.preventDefault();
        onStart();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isMetaOpen, onStart]);

  return (
    <div className="fixed inset-0 z-10 pointer-events-none flex flex-col justify-between">
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, rgba(11,14,18,0.92) 0%, rgba(11,14,18,0.72) 34%, rgba(11,14,18,0.14) 64%, rgba(11,14,18,0.0) 100%)',
        }}
      />

      <div className="relative z-10 flex-1 flex items-center px-5 sm:px-8 md:px-14 lg:px-16 overflow-y-auto py-4">
        <div className="ui-stagger w-full max-w-[390px] sm:max-w-[430px] pointer-events-auto flex flex-col gap-4 sm:gap-5">
          <TitleEmblemSvg className="title-emblem-glow w-[260px] sm:w-[340px] max-w-full h-auto" />

          <div className="flex flex-col gap-2 border-y border-slate-700/60 py-3 sm:py-3.5">
            <div className="flex items-baseline justify-between text-xs sm:text-sm">
              <span className="text-slate-400">目標區域</span>
              <span className="font-semibold text-slate-100">
                {region.name}
                <span className="text-slate-500 mx-2">·</span>
                <span className="text-amber-400">{difficulty.name}（{difficulty.multiplier}x）</span>
              </span>
            </div>
            <div className="flex items-baseline justify-between text-xs sm:text-sm">
              <span className="text-slate-400">行動職業</span>
              <span className="text-slate-200">
                {cls.name}
                <span className="text-slate-500 mx-2">/</span>
                武器 {profile.equippedWeaponIds.length} 把
              </span>
            </div>
            <div className="flex items-baseline justify-between text-xs sm:text-sm">
              <span className="text-slate-400">可用資產</span>
              <span className="font-mono tabular-nums text-amber-300 font-semibold">
                {profile.credits.toLocaleString()} CR
                <span className="text-slate-500 mx-2">·</span>
                <span className="text-slate-200 font-sans font-normal">補給箱 {totalChests} 個</span>
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-2.5">
            <button
              type="button"
              data-start="true"
              onClick={onStart}
              className="btn-tactile tactical-cut w-full py-3 sm:py-3.5 px-6 bg-[#d97706] hover:bg-[#ea8c1a] active:bg-[#b45309] text-[#0d1014] font-bold text-sm sm:text-base tracking-widest transition-colors cursor-pointer flex items-center justify-center gap-3 shadow-[0_6px_24px_rgba(217,119,6,0.28)]"
            >
              <span>開始部署</span>
              <span className="hidden sm:inline font-mono text-xs opacity-75">[ENTER]</span>
            </button>
            {sandboxUnlocked && (
              <button
                type="button"
                data-testid="start-sandbox-btn"
                onClick={onStartSandbox}
                className="btn-tactile w-full py-2 px-4 bg-[#10202b]/95 hover:bg-[#173040] border border-cyan-500/70 text-cyan-200 font-semibold text-xs tracking-wider transition-colors cursor-pointer"
              >
                進入戰術模擬場（自由刷怪與 DPS 實測）
              </button>
            )}

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onOpenMeta('regions')}
                className="btn-tactile py-2.5 px-3 sm:px-4 bg-[#151a21]/95 hover:bg-[#1e2630] border border-slate-700/80 text-slate-200 text-xs sm:text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <IconMap className="w-4 h-4 text-amber-400 shrink-0" />
                <span>區域與難度</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenMeta('arsenal')}
                className="btn-tactile py-2.5 px-3 sm:px-4 bg-[#151a21]/95 hover:bg-[#1e2630] border border-slate-700/80 text-slate-200 text-xs sm:text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <IconWeapon className="w-4 h-4 text-sky-400 shrink-0" />
                <span>軍械與裝備</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenMeta('tree')}
                className="btn-tactile py-2.5 px-3 sm:px-4 bg-[#151a21]/95 hover:bg-[#1e2630] border border-slate-700/80 text-slate-200 text-xs sm:text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <IconTree className="w-4 h-4 text-lime-400 shrink-0" />
                <span>長期強化樹</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenMeta('chests')}
                className="btn-tactile py-2.5 px-3 sm:px-4 bg-[#151a21]/95 hover:bg-[#1e2630] border border-slate-700/80 text-slate-200 text-xs sm:text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <IconChest className="w-4 h-4 text-amber-300 shrink-0" />
                <span>補給箱 ({totalChests})</span>
              </button>
              <button
                type="button"
                onClick={() => onOpenMeta('dossier')}
                className="btn-tactile col-span-2 py-2.5 px-3 sm:px-4 bg-[#151a21]/95 hover:bg-[#1e2630] border border-slate-700/80 text-slate-200 text-xs sm:text-sm font-medium transition-colors cursor-pointer flex items-center justify-center gap-2 whitespace-nowrap"
              >
                <IconDossier className="w-4 h-4 text-violet-400 shrink-0" />
                <span>戰術檔案與里程碑</span>
                {claimableCount > 0 && (
                  <span className="px-1.5 py-0.5 bg-amber-500 text-slate-950 font-mono text-[10px] font-bold">
                    +{claimableCount}
                  </span>
                )}
              </button>
            </div>

            <button
              type="button"
              data-testid="toggle-vista-detail"
              onClick={onToggleVistaDetail}
              className={`btn-tactile w-full py-2 px-3.5 border text-xs font-medium transition-colors cursor-pointer flex items-center justify-between ${
                profile.highDetailVista
                  ? 'bg-[#1a1518]/92 hover:bg-[#251b1f] border-red-700/70 text-slate-100'
                  : 'bg-[#12161c]/90 hover:bg-[#1a2029] border-slate-700/70 text-slate-400'
              }`}
            >
              <span className="flex items-center gap-2">
                <IconEye active={profile.highDetailVista} className={`w-4 h-4 ${profile.highDetailVista ? 'text-red-400' : 'text-slate-500'}`} />
                <span>
                  {region.palette.indoor
                    ? '遠景細節（地下結構與光暈氛圍）'
                    : '遠景細節（遠距高樓窗景剪影）'}
                </span>
              </span>
              <span className={`font-mono text-[11px] font-bold ${profile.highDetailVista ? 'text-amber-400' : 'text-slate-500'}`}>
                {profile.highDetailVista ? '開啟' : '關閉'}
              </span>
            </button>
          </div>
        </div>
      </div>

      <div className="relative z-10 px-5 sm:px-8 md:px-14 lg:px-16 pb-4 sm:pb-6 flex items-center justify-between text-[11px] sm:text-xs text-slate-300 hud-text-shadow">
        <p className="tracking-wide">
          拖曳旋轉視角 · C 回正 · V 鏡頭距離 · G 提前召潮 · WASD 移動 · Space 跳躍 · Shift/Q 技能 · N 雷達 · Tab 面板 · 武器自動鎖敵
        </p>
        <p className="hidden md:block font-mono tabular-nums text-slate-200">
          已壓制 {profile.clearedRegions.length}/8 戰區 · 里程碑 {completedMilestones}/96 · 最高 W{profile.lifetimeStats.highestWave}
        </p>
      </div>
    </div>
  );
};
