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
import { getActiveChallenges, toggleChallengeId } from './game/data/challenges';
import { toggleDisabledModuleId } from './game/logic/modulePool';
import { CLASS_MAP } from './game/data/equipment';
import type { ArmorSlot, ChestTier, DifficultyId, RunStatsSnapshot } from './game/data/types';
import { TideGameEngine } from './game/engine/gameEngine';
import type { ChestDropResult } from './game/logic/chestLoot';
import {
  accumulateLifetimeStats,
  applyLoadoutPreset,
  autoEquipBestLoadout,
  claimAllMilestones,
  claimDailyContract,
  claimMilestone,
  importProfileJson,
  loadProfile,
  openSupplyChest,
  openSupplyChestsBatch,
  recordRunMasteryAndContracts,
  resetProfile,
  saveLoadoutPreset,
  saveProfile,
  selectOrUnlockClass,
  toggleEquipWeapon,
  toggleWeaponPoolId,
  unlockSkillNode,
  upgradeAccessoryLevel,
  upgradeAllAffordableGear,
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
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [toastSeverity, setToastSeverity] = useState<'ok' | 'neutral'>('ok');
  const toastTimerRef = useRef<number | null>(null);

  const pushToast = useCallback((msg: string, severity: 'ok' | 'neutral' = 'ok') => {
    setToastMessage(msg);
    setToastSeverity(severity);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);
  const detectTouchControls = () => {
    if (typeof window === 'undefined') return false;
    const coarse = window.matchMedia?.('(pointer: coarse)').matches ?? false;
    return coarse || window.innerWidth < 900 || (navigator.maxTouchPoints ?? 0) > 0;
  };
  const [showTouchControls, setShowTouchControls] = useState<boolean>(() => {
    if (typeof profile.touchControls === 'boolean') return profile.touchControls;
    return detectTouchControls();
  });

  // 存檔偏好變更（匯入／重置）時同步觸控介面；null 回到裝置能力自動偵測
  useEffect(() => {
    if (typeof profile.touchControls === 'boolean') {
      setShowTouchControls(profile.touchControls);
    } else {
      setShowTouchControls(detectTouchControls());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile.touchControls]);

  const commitProfile = useCallback((updater: (prev: MetaProfile) => MetaProfile) => {
    // 不在 setState updater 內執行持久化／引擎同步副作用，避免 React 重放 updater 時重複寫檔
    const next = updater(profileRef.current);
    profileRef.current = next;
    setProfile(next);
    saveProfile(next);
    engineRef.current?.updateProfile(next);
  }, []);

  // 卸載時清理 toast 計時器
  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    };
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
          const countsAsRun = res.countsAsRun !== false;
          const baseUpdated: MetaProfile = {
            ...prev,
            credits: prev.credits + res.creditsEarned,
            ownedChests: nextChests,
            clearedRegions: cleared,
            regionBestWave: {
              ...(prev.regionBestWave ?? {}),
              [res.regionId]: Math.max(prev.regionBestWave?.[res.regionId] ?? 0, res.wave),
            },
            regionBestClearSec:
              res.victory && !res.isEndless
                ? {
                    ...(prev.regionBestClearSec ?? {}),
                    [res.regionId]: Math.min(
                      prev.regionBestClearSec?.[res.regionId] ?? Number.POSITIVE_INFINITY,
                      res.elapsedSec,
                    ),
                  }
                : (prev.regionBestClearSec ?? {}),
            recentRuns: countsAsRun ? [runEntry, ...(prev.recentRuns ?? [])].slice(0, 10) : (prev.recentRuns ?? []),
            lifetimeStats: accumulateLifetimeStats(
              {
                ...prev.lifetimeStats,
                runs: prev.lifetimeStats.runs + (countsAsRun ? 1 : 0),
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
              {
                playTimeSec: res.playTimeSec,
                damageTaken: res.damageTaken,
                wavesCleared: res.wavesCleared,
                died: !res.victory,
              },
            ),
          };
          return recordRunMasteryAndContracts(baseUpdated, {
            kills: res.kills,
            elitesKilled: res.elitesKilled,
            bossesKilled: res.bossesKilled,
            maxKillStreak: res.maxKillStreak,
            damageDealt: res.damageDealt,
            victory: res.victory,
            weaponTelemetry: res.weaponTelemetry ?? [],
            playTimeSec: res.playTimeSec,
            countsAsRun,
          });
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
    commitProfile((prev) => ({ ...prev, mutedPref: next }));
  }, [commitProfile]);

  // 引擎內按 M 切靜音後，把即時音訊狀態回寫存檔偏好，避免重啟後分叉
  useEffect(() => {
    if (!snapshot) return;
    if (snapshot.muted !== profileRef.current.mutedPref) {
      commitProfile((prev) => ({ ...prev, mutedPref: snapshot.muted }));
    }
  }, [snapshot?.muted, commitProfile]);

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
    const next = !showTouchControls;
    setShowTouchControls(next);
    commitProfile((p) => ({ ...p, touchControls: next }));
  }, [showTouchControls, commitProfile]);

  const handleFieldOfViewChange = useCallback(
    (value: number) => {
      commitProfile((prev) => ({
        ...prev,
        fieldOfView: Math.max(50, Math.min(110, Math.round(value))),
      }));
    },
    [commitProfile],
  );

  const handleMasterVolumeChange = useCallback(
    (value: number) => {
      commitProfile((prev) => ({
        ...prev,
        masterVolume: Math.max(0, Math.min(1, value)),
      }));
    },
    [commitProfile],
  );

  const handleToggleWeaponPool = useCallback(
    (weaponId: string) => {
      commitProfile((prev) => {
        const res = toggleWeaponPoolId(prev, weaponId);
        if (!res.ok) {
          pushToast(res.reason ?? '無法變更武器掉落池', 'neutral');
          return prev;
        }
        const isDisabled = res.profile.disabledWeaponIds.includes(weaponId);
        pushToast(isDisabled ? '已停用此武器的補給箱掉落。' : '已恢復此武器的補給箱掉落。');
        return res.profile;
      });
    },
    [commitProfile, pushToast],
  );

  const handleSelectRegion = useCallback(
    (regionId: string, difficulty: DifficultyId) => {
      commitProfile((prev) => ({
        ...prev,
        selectedRegionId: regionId,
        selectedDifficulty: difficulty,
        activeChallengeIds: getActiveChallenges(prev.activeChallengeIds, regionId).map((c) => c.id),
      }));
    },
    [commitProfile],
  );

  const handleToggleChallenge = useCallback(
    (challengeId: string) => {
      commitProfile((prev) => ({
        ...prev,
        activeChallengeIds: toggleChallengeId(
          prev.activeChallengeIds,
          challengeId,
          prev.selectedRegionId,
        ),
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

  const handleUpgradeAllGear = useCallback(() => {
    commitProfile((prev) => {
      const res = upgradeAllAffordableGear(prev);
      if (res.ok) {
        pushToast(`一鍵強化完成：升級 ${res.upgradedCount} 件裝備（消耗 ${res.totalSpentCR.toLocaleString()} CR）`);
        return res.profile;
      }
      pushToast('目前沒有滿足信用點與份數條件的可升級護甲或飾品。', 'neutral');
      return prev;
    });
  }, [commitProfile, pushToast]);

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
      pushToast(`已儲存目前配置至預設方案 #${slotIndex + 1}。`);
    },
    [commitProfile, pushToast],
  );

  const handleAutoEquipBest = useCallback(() => {
    commitProfile((prev) => autoEquipBestLoadout(prev));
    pushToast('已自動套用當前最高戰力武器、護甲與飾品配置。');
  }, [commitProfile, pushToast]);

  const handleApplyPreset = useCallback(
    (slotIndex: number) => {
      commitProfile((prev) => applyLoadoutPreset(prev, slotIndex));
      pushToast(`已切換至預設方案 #${slotIndex + 1}。`);
    },
    [commitProfile, pushToast],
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

  const handleClaimDailyContract = useCallback(
    (contractId: string) => {
      commitProfile((prev) => {
        const res = claimDailyContract(prev, contractId);
        return res.ok ? res.profile : prev;
      });
    },
    [commitProfile],
  );

  const handleUpdatePrefs = useCallback(
    (patch: { screenShakeScale?: number; colorblindMode?: boolean; floatingJoystick?: boolean }) => {
      commitProfile((prev) => ({ ...prev, ...patch }));
    },
    [commitProfile],
  );

  const handleClaimAllMilestones = useCallback(() => {
    commitProfile((prev) => {
      const res = claimAllMilestones(prev);
      if (res.ok) {
        pushToast(`已領取 ${res.count} 項里程碑獎勵，共入帳 +${res.totalCR.toLocaleString()} CR。`);
        return res.profile;
      }
      return prev;
    });
  }, [commitProfile, pushToast]);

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

  const handleToggleModulePool = useCallback(
    (cardId: string) => {
      commitProfile((prev) => {
        const res = toggleDisabledModuleId(prev.disabledModuleIds, cardId);
        return res.ok ? { ...prev, disabledModuleIds: res.ids } : prev;
      });
    },
    [commitProfile],
  );

  const handleDismissFieldTips = useCallback(() => {
    commitProfile((prev) => ({ ...prev, seenFieldTips: true }));
  }, [commitProfile]);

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
          toastMessage={toastMessage}
          toastSeverity={toastSeverity}
          onClose={() => setMetaTab(null)}
          onDeploy={handleStart}
          onSelectRegion={handleSelectRegion}
          onToggleChallenge={handleToggleChallenge}
          onToggleWeapon={handleToggleWeapon}
          onToggleWeaponPool={handleToggleWeaponPool}
          onUpgradeWeapon={handleUpgradeWeapon}
          onEquipArmor={handleEquipArmor}
          onUpgradeArmor={handleUpgradeArmor}
          onEquipAccessory={handleEquipAccessory}
          onUpgradeAccessory={handleUpgradeAccessory}
          onUpgradeAllGear={handleUpgradeAllGear}
          onSelectClass={handleSelectClass}
          onSavePreset={handleSavePreset}
          onApplyPreset={handleApplyPreset}
          onAutoEquipBest={handleAutoEquipBest}
          onUnlockSkill={handleUnlockSkill}
          onOpenChest={handleOpenChest}
          onOpenChestBatch={handleOpenChestBatch}
          onClaimMilestone={handleClaimMilestone}
          onClaimAllMilestones={handleClaimAllMilestones}
          onClaimDailyContract={handleClaimDailyContract}
          onUpdatePrefs={handleUpdatePrefs}
          onToggleModulePool={handleToggleModulePool}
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
          colorblindMode={profile.colorblindMode}
          onToggleMute={handleToggleMute}
          onToggleVistaDetail={handleToggleVistaDetail}
          onToggleTouchControls={handleToggleTouchControls}
          onToggleRadar={handleToggleRadar}
          showFieldTips={profile.seenFieldTips === false}
          onDismissFieldTips={handleDismissFieldTips}
          onTogglePause={() => engineRef.current?.togglePause()}
          onRestart={handleStart}
          onSandboxSpawn={(arch, elite) => engineRef.current?.sandboxSpawnUnit(arch, elite)}
          onSandboxGrantModule={() => engineRef.current?.sandboxGrantModule()}
          onSandboxClear={() => engineRef.current?.sandboxClearField()}
          onSandboxSetWave={(w) => engineRef.current?.sandboxSetWave(w)}
          onSandboxResetCooldowns={() => engineRef.current?.sandboxResetCooldowns()}
          onSandboxBossRush={() => engineRef.current?.sandboxSpawnBossRush()}
          onCallWaveEarly={() => engineRef.current?.callNextWaveEarly()}
          onFieldTerminalBuy={(kind) => engineRef.current?.purchaseFieldTerminal(kind)}
          onFieldTerminalClose={() => engineRef.current?.closeFieldTerminal()}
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
          floatingJoystick={profile.floatingJoystick}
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
          fieldOfView={profile.fieldOfView ?? 52}
          masterVolume={profile.masterVolume ?? 1}
          onToggleVistaDetail={handleToggleVistaDetail}
          onToggleTouchControls={handleToggleTouchControls}
          onToggleRadar={handleToggleRadar}
          onToggleDamageNumbers={handleToggleDamageNumbers}
          onFieldOfViewChange={handleFieldOfViewChange}
          onMasterVolumeChange={handleMasterVolumeChange}
          onResume={() => engineRef.current?.togglePause()}
          onRestart={handleStart}
          onReturnTitle={() => engineRef.current?.returnToTitle()}
          onContinueEndless={() => engineRef.current?.continueEndlessRun()}
        />
      )}
    </main>
  );
}
