/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 《潮蝕協議》（Tide Erosion Protocol）主應用程式外殼
 * 隔離 WebGL 掛載容器與 React HUD／整備層，確保 UI 更新絕不重建渲染器或重置角色位置
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { CombatHUD } from './components/CombatHUD';
import { MetaHubModal } from './components/MetaHubModal';
import { MobileControls } from './components/MobileControls';
import { ModuleSelectModal } from './components/ModuleSelectModal';
import { StatusModal } from './components/StatusModal';
import { TitleOverlay, type MetaTab } from './components/TitleOverlay';
import { CLASS_MAP } from './game/data/equipment';
import type { ArmorSlot, ChestTier, DifficultyId, RunStatsSnapshot } from './game/data/types';
import { TideGameEngine } from './game/engine/gameEngine';
import type { ChestDropResult } from './game/logic/chestLoot';
import {
  loadProfile,
  openSupplyChest,
  saveProfile,
  selectOrUnlockClass,
  toggleEquipWeapon,
  unlockSkillNode,
  upgradeWeaponLevel,
  type MetaProfile,
} from './game/logic/metaStore';

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<TideGameEngine | null>(null);

  const [profile, setProfile] = useState<MetaProfile>(() => loadProfile());
  const profileRef = useRef<MetaProfile>(profile);
  const [snapshot, setSnapshot] = useState<RunStatsSnapshot | null>(null);
  const [metaTab, setMetaTab] = useState<MetaTab | null>(null);
  const [muted, setMuted] = useState(false);
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    return coarse || window.innerWidth < 900 || (navigator.maxTouchPoints ?? 0) > 0;
  });

  const commitProfile = useCallback((updater: (prev: MetaProfile) => MetaProfile) => {
    setProfile((prev) => {
      const next = updater(prev);
      profileRef.current = next;
      saveProfile(next);
      engineRef.current?.updateProfile(next);
      return next;
    });
  }, []);

  // 僅於掛載時初始化一次 3D 引擎，絕不因 HUD 狀態變動而重建 Canvas
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new TideGameEngine(
      mount,
      profileRef.current,
      (snap) => setSnapshot(snap),
      (res) => {
        commitProfile((prev) => {
          const nextChests = { ...prev.ownedChests };
          for (const [tier, amt] of Object.entries(res.chestsEarned) as [ChestTier, number][]) {
            nextChests[tier] = (nextChests[tier] ?? 0) + amt;
          }
          const cleared = res.victory && !prev.clearedRegions.includes(res.regionId)
            ? [...prev.clearedRegions, res.regionId]
            : prev.clearedRegions;

          return {
            ...prev,
            credits: prev.credits + res.creditsEarned,
            ownedChests: nextChests,
            clearedRegions: cleared,
            lifetimeStats: {
              runs: prev.lifetimeStats.runs + 1,
              victories: prev.lifetimeStats.victories + (res.victory ? 1 : 0),
              totalKills: prev.lifetimeStats.totalKills + res.kills,
              highestWave: Math.max(prev.lifetimeStats.highestWave, res.wave),
              totalCredits: prev.lifetimeStats.totalCredits + res.creditsEarned,
            },
          };
        });
      },
    );
    engineRef.current = engine;

    // 支援 ?autostart=1 直接跳過標題進場（方便自動化驗證與快速實測）
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      engine.startRun();
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, [commitProfile]);

  const handleStart = useCallback(() => {
    setMetaTab(null);
    engineRef.current?.startRun();
  }, []);

  const handleToggleMute = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = !engine.sound.isMuted();
    engine.sound.setMuted(next);
    setMuted(next);
  }, []);

  const handleToggleVistaDetail = useCallback(() => {
    commitProfile((prev) => {
      const nextVal = !prev.highDetailVista;
      engineRef.current?.setHighDetailVista(nextVal);
      return { ...prev, highDetailVista: nextVal };
    });
  }, [commitProfile]);

  const handleToggleTouchControls = useCallback(() => {
    setShowTouchControls((v) => !v);
  }, []);

  const handleSelectRegion = useCallback(
    (regionId: string, difficulty: DifficultyId) => {
      commitProfile((prev) => ({
        ...prev,
        selectedRegionId: regionId,
        selectedDifficulty: difficulty,
      }));
    },
    [commitProfile],
  );

  const handleToggleWeapon = useCallback(
    (weaponId: string) => {
      commitProfile((prev) => toggleEquipWeapon(prev, weaponId));
    },
    [commitProfile],
  );

  const handleUpgradeWeapon = useCallback(
    (weaponId: string) => {
      commitProfile((prev) => {
        const res = upgradeWeaponLevel(prev, weaponId);
        return res.ok ? res.profile : prev;
      });
    },
    [commitProfile],
  );

  const handleEquipArmor = useCallback(
    (slot: ArmorSlot, armorId: string) => {
      commitProfile((prev) => ({
        ...prev,
        equippedArmor: {
          ...prev.equippedArmor,
          [slot]: prev.equippedArmor[slot] === armorId ? undefined : armorId,
        },
      }));
    },
    [commitProfile],
  );

  const handleEquipAccessory = useCallback(
    (kind: 'amulet' | 'ring', id: string) => {
      commitProfile((prev) =>
        kind === 'amulet'
          ? { ...prev, equippedAmuletId: prev.equippedAmuletId === id ? null : id }
          : { ...prev, equippedRingId: prev.equippedRingId === id ? null : id },
      );
    },
    [commitProfile],
  );

  const handleSelectClass = useCallback(
    (classId: string) => {
      commitProfile((prev) => {
        const res = selectOrUnlockClass(prev, classId);
        return res.ok ? res.profile : prev;
      });
    },
    [commitProfile],
  );

  const handleUnlockSkill = useCallback(
    (nodeId: string) => {
      commitProfile((prev) => {
        const res = unlockSkillNode(prev, nodeId);
        return res.ok ? res.profile : prev;
      });
    },
    [commitProfile],
  );

  const handleOpenChest = useCallback((tier: ChestTier, buy: boolean): ChestDropResult | null => {
    const res = openSupplyChest(profileRef.current, tier, buy);
    if (!res.ok || !res.drop) return null;
    profileRef.current = res.profile;
    saveProfile(res.profile);
    engineRef.current?.updateProfile(res.profile);
    setProfile(res.profile);
    return res.drop;
  }, []);

  const weaponLevels = Object.fromEntries(
    Object.entries(profile.ownedWeapons).map(([id, d]) => [id, d.level]),
  );

  const phase = snapshot?.phase ?? 'title';

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0d1014]">
      {/* 獨立 WebGL 畫布容器 */}
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-mount"
        className="fixed inset-0 w-full h-full"
      />

      {/* 主標題層（整備彈窗開啟時暫時隱去以保持焦點與視覺乾淨） */}
      {phase === 'title' && metaTab === null && (
        <TitleOverlay
          profile={profile}
          isMetaOpen={false}
          onStart={handleStart}
          onOpenMeta={(t) => setMetaTab(t)}
          onToggleVistaDetail={handleToggleVistaDetail}
        />
      )}

      {/* 元進度整備中樞彈窗 */}
      {phase === 'title' && metaTab !== null && (
        <MetaHubModal
          initialTab={metaTab}
          profile={profile}
          onClose={() => setMetaTab(null)}
          onDeploy={handleStart}
          onSelectRegion={handleSelectRegion}
          onToggleWeapon={handleToggleWeapon}
          onUpgradeWeapon={handleUpgradeWeapon}
          onEquipArmor={handleEquipArmor}
          onEquipAccessory={handleEquipAccessory}
          onSelectClass={handleSelectClass}
          onUnlockSkill={handleUnlockSkill}
          onOpenChest={handleOpenChest}
        />
      )}

      {/* 戰鬥 HUD */}
      {snapshot && (phase === 'playing' || phase === 'levelup' || phase === 'paused') && (
        <CombatHUD
          snapshot={snapshot}
          activeClassId={profile.activeClassId}
          weaponLevels={weaponLevels}
          muted={muted}
          highDetailVista={profile.highDetailVista}
          showTouchControls={showTouchControls}
          onToggleMute={handleToggleMute}
          onToggleVistaDetail={handleToggleVistaDetail}
          onToggleTouchControls={handleToggleTouchControls}
          onTogglePause={() => engineRef.current?.togglePause()}
          onRestart={handleStart}
        />
      )}

      {/* 行動端虛擬搖桿與動作觸控層（僅作戰中顯示） */}
      {snapshot && phase === 'playing' && showTouchControls && (
        <MobileControls
          skillName={(CLASS_MAP[profile.activeClassId] ?? CLASS_MAP.scavenger).skillName}
          skillCooldown={snapshot.classSkillCooldown}
          onMove={(x, z) => engineRef.current?.setVirtualMove(x, z)}
          onJumpDown={() => engineRef.current?.triggerVirtualJump()}
          onJumpUp={() => engineRef.current?.releaseVirtualJump()}
          onSkill={() => engineRef.current?.triggerVirtualSkill()}
        />
      )}

      {/* 升級改造模組三選一彈窗 */}
      {snapshot && phase === 'levelup' && snapshot.pendingChoices && (
        <ModuleSelectModal
          level={snapshot.level}
          probeLuck={snapshot.currentStats.probeLuck}
          choices={snapshot.pendingChoices}
          currentStats={snapshot.currentStats}
          acquiredModules={snapshot.acquiredModules}
          onSelect={(cardId) => engineRef.current?.selectModuleChoice(cardId)}
        />
      )}

      {/* 暫停 / 勝利 / 失敗狀態彈窗 */}
      {snapshot && (phase === 'paused' || phase === 'victory' || phase === 'gameover') && (
        <StatusModal
          snapshot={snapshot}
          highDetailVista={profile.highDetailVista}
          showTouchControls={showTouchControls}
          onToggleVistaDetail={handleToggleVistaDetail}
          onToggleTouchControls={handleToggleTouchControls}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={handleStart}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
        />
      )}
    </main>
  );
}
