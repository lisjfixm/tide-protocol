/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * 《潮蝕協議》（Tide Erosion Protocol）主應用程式外殼（v0.2.0）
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
  applyLoadoutPreset,
  autoEquipBestLoadout,
  claimAllMilestones,
  claimMilestone,
  importProfileJson,
  loadProfile,
  openSupplyChest,
  openSupplyChestsBatch,
  resetProfile,
  saveLoadoutPreset,
  saveProfile,
  selectOrUnlockClass,
  toggleEquipWeapon,
  unlockSkillNode,
  upgradeAccessoryLevel,
  upgradeArmorLevel,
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
          const cleared =
            res.victory && !prev.clearedRegions.includes(res.regionId)
              ? [...prev.clearedRegions, res.regionId]
              : prev.clearedRegions;
          const prevNightmare = prev.lifetimeStats.clearedNightmareRegions ?? [];
          const nextNightmare =
            res.victory && res.difficulty === 'nightmare' && !prevNightmare.includes(res.regionId)
              ? [...prevNightmare, res.regionId]
              : prevNightmare;

          const runEntry = {
            regionId: res.regionId,
            difficulty: res.difficulty,
            wave: res.wave,
            kills: res.kills,
            damageDealt: res.damageDealt,
            elapsedSec: res.elapsedSec,
            victory: res.victory,
            isEndless: Boolean(res.isEndless),
            timestamp: new Date().toISOString().slice(0, 16).replace('T', ' '),
          };
          return {
            ...prev,
            credits: prev.credits + res.creditsEarned,
            ownedChests: nextChests,
            clearedRegions: cleared,
            recentRuns: [runEntry, ...(prev.recentRuns ?? [])].slice(0, 10),
            lifetimeStats: {
              ...prev.lifetimeStats,
              runs: prev.lifetimeStats.runs + 1,
              victories: prev.lifetimeStats.victories + (res.victory ? 1 : 0),
              totalKills: prev.lifetimeStats.totalKills + res.kills,
              elitesKilled: (prev.lifetimeStats.elitesKilled ?? 0) + res.elitesKilled,
              bossesKilled: (prev.lifetimeStats.bossesKilled ?? 0) + res.bossesKilled,
              maxKillStreak: Math.max(prev.lifetimeStats.maxKillStreak ?? 0, res.maxKillStreak),
              totalDamageDealt: (prev.lifetimeStats.totalDamageDealt ?? 0) + res.damageDealt,
              highestWave: Math.max(prev.lifetimeStats.highestWave, res.wave),
              totalCredits: prev.lifetimeStats.totalCredits + res.creditsEarned,
              clearedNightmareRegions: nextNightmare,
            },
          };
        });
      },
    );
    engineRef.current = engine;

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
    engineRef.current?.startRun(false);
  }, []);

  const handleStartSandbox = useCallback(() => {
    setMetaTab(null);
    engineRef.current?.startSandboxRun();
  }, []);

  const handleToggleMute = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    const next = !engine.sound.isMuted();
    engine.sound.setMuted(next);
    setSnapshot((prev) => (prev ? { ...prev, muted: next } : prev));
  }, []);

  const handleToggleVistaDetail = useCallback(() => {
    commitProfile((prev) => {
      const nextVal = !prev.highDetailVista;
      engineRef.current?.setHighDetailVista(nextVal);
      return { ...prev, highDetailVista: nextVal };
    });
  }, [commitProfile]);

  const handleToggleRadar = useCallback(() => {
    commitProfile((prev) => ({ ...prev, showRadar: !prev.showRadar }));
  }, [commitProfile]);

  const handleToggleDamageNumbers = useCallback(() => {
    commitProfile((prev) => ({ ...prev, showDamageNumbers: !prev.showDamageNumbers }));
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

  const handleUpgradeArmor = useCallback(
    (armorId: string) => {
      commitProfile((prev) => {
        const res = upgradeArmorLevel(prev, armorId);
        return res.ok ? res.profile : prev;
      });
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

  const handleUpgradeAccessory = useCallback(
    (accessoryId: string) => {
      commitProfile((prev) => {
        const res = upgradeAccessoryLevel(prev, accessoryId);
        return res.ok ? res.profile : prev;
      });
    },
    [commitProfile],
  );

  const handleSavePreset = useCallback(
    (slotIndex: number) => {
      commitProfile((prev) => saveLoadoutPreset(prev, slotIndex));
    },
    [commitProfile],
  );

  const handleAutoEquipBest = useCallback(() => {
    commitProfile((prev) => autoEquipBestLoadout(prev));
  }, [commitProfile]);

  const handleApplyPreset = useCallback(
    (slotIndex: number) => {
      commitProfile((prev) => applyLoadoutPreset(prev, slotIndex));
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
    engineRef.current?.sound.playChestOpen();
    setProfile(res.profile);
    return res.drop;
  }, []);

  const handleOpenChestBatch = useCallback((tier: ChestTier, count: number): ChestDropResult[] => {
    const res = openSupplyChestsBatch(profileRef.current, tier, count);
    if (!res.ok || res.drops.length === 0) return [];
    profileRef.current = res.profile;
    saveProfile(res.profile);
    engineRef.current?.updateProfile(res.profile);
    engineRef.current?.sound.playChestOpen();
    setProfile(res.profile);
    return res.drops;
  }, []);

  const handleClaimMilestone = useCallback(
    (milestoneId: string) => {
      commitProfile((prev) => {
        const res = claimMilestone(prev, milestoneId);
        return res.ok ? res.profile : prev;
      });
    },
    [commitProfile],
  );

  const handleClaimAllMilestones = useCallback(() => {
    commitProfile((prev) => {
      const res = claimAllMilestones(prev);
      return res.ok ? res.profile : prev;
    });
  }, [commitProfile]);

  const handleImportProfile = useCallback(
    (rawJson: string): { ok: boolean; reason?: string } => {
      const res = importProfileJson(rawJson);
      if (!res.ok || !res.profile) {
        return { ok: false, reason: res.reason };
      }
      const next = res.profile;
      commitProfile(() => next);
      return { ok: true };
    },
    [commitProfile],
  );

  const handleResetProfile = useCallback(() => {
    const fresh = resetProfile();
    commitProfile(() => fresh);
  }, [commitProfile]);

  const weaponLevels = Object.fromEntries(
    Object.entries(profile.ownedWeapons).map(([id, d]) => [id, d.level]),
  );

  const phase = snapshot?.phase ?? 'title';

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0d1014]">
      <div
        ref={canvasMountRef}
        data-testid="game-canvas-mount"
        className="fixed inset-0 w-full h-full"
      />

      {phase === 'title' && metaTab === null && (
        <TitleOverlay
          profile={profile}
          isMetaOpen={false}
          onStart={handleStart}
          onStartSandbox={handleStartSandbox}
          onOpenMeta={(t) => setMetaTab(t)}
          onToggleVistaDetail={handleToggleVistaDetail}
        />
      )}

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
          onUpgradeArmor={handleUpgradeArmor}
          onEquipAccessory={handleEquipAccessory}
          onUpgradeAccessory={handleUpgradeAccessory}
          onSelectClass={handleSelectClass}
          onSavePreset={handleSavePreset}
          onApplyPreset={handleApplyPreset}
          onAutoEquipBest={handleAutoEquipBest}
          onUnlockSkill={handleUnlockSkill}
          onOpenChest={handleOpenChest}
          onOpenChestBatch={handleOpenChestBatch}
          onClaimMilestone={handleClaimMilestone}
          onClaimAllMilestones={handleClaimAllMilestones}
          onImportProfile={handleImportProfile}
          onResetProfile={handleResetProfile}
        />
      )}

      {snapshot && (phase === 'playing' || phase === 'levelup' || phase === 'paused') && (
        <CombatHUD
          snapshot={snapshot}
          activeClassId={profile.activeClassId}
          weaponLevels={weaponLevels}
          highDetailVista={profile.highDetailVista}
          showTouchControls={showTouchControls}
          showRadar={profile.showRadar}
          showDamageNumbers={profile.showDamageNumbers}
          onToggleMute={handleToggleMute}
          onToggleVistaDetail={handleToggleVistaDetail}
          onToggleTouchControls={handleToggleTouchControls}
          onToggleRadar={handleToggleRadar}
          onTogglePause={() => engineRef.current?.togglePause()}
          onRestart={handleStart}
          onSandboxSpawn={(arch, elite) => engineRef.current?.sandboxSpawnUnit(arch, elite)}
          onSandboxGrantModule={() => engineRef.current?.sandboxGrantModule()}
          onSandboxClear={() => engineRef.current?.sandboxClearField()}
          onSandboxSetWave={(w) => engineRef.current?.sandboxSetWave(w)}
          onSandboxResetCooldowns={() => engineRef.current?.sandboxResetCooldowns()}
        />
      )}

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

      {snapshot && phase === 'levelup' && snapshot.pendingChoices && (
        <ModuleSelectModal
          level={snapshot.level}
          probeLuck={snapshot.currentStats.probeLuck}
          choices={snapshot.pendingChoices}
          currentStats={snapshot.currentStats}
          activeWeaponIds={snapshot.activeWeaponIds}
          acquiredModules={snapshot.acquiredModules}
          rerollsLeft={snapshot.rerollsLeft}
          banishesLeft={snapshot.banishesLeft}
          onSelect={(cardId) => engineRef.current?.selectModuleChoice(cardId)}
          onReroll={() => engineRef.current?.rerollModuleChoices()}
          onBanish={(cardId) => engineRef.current?.banishModuleChoice(cardId)}
        />
      )}

      {snapshot && (phase === 'paused' || phase === 'victory' || phase === 'gameover') && (
        <StatusModal
          snapshot={snapshot}
          highDetailVista={profile.highDetailVista}
          showTouchControls={showTouchControls}
          showRadar={profile.showRadar}
          showDamageNumbers={profile.showDamageNumbers}
          onToggleVistaDetail={handleToggleVistaDetail}
          onToggleTouchControls={handleToggleTouchControls}
          onToggleRadar={handleToggleRadar}
          onToggleDamageNumbers={handleToggleDamageNumbers}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={handleStart}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
          onContinueEndless={() => engineRef.current?.continueEndlessRun()}
        />
      )}
    </main>
  );
}
