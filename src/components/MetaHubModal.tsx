/**
 * 《潮蝕協議》元進度整備中樞彈窗（v0.2.0）
 * 統籌五大專業戰術整備子介面：區域與難度 / 軍械與裝備 / 長期強化樹 / 補給箱 / 戰術檔案
 */
import React, { useEffect, useMemo, useState } from 'react';
import { countClaimableMilestones } from '../game/data/milestones';
import type { ArmorSlot, ChestTier, DifficultyId } from '../game/data/types';
import type { ChestDropResult } from '../game/logic/chestLoot';
import type { MetaProfile } from '../game/logic/metaStore';
import { ArsenalPanel } from './ArsenalPanel';
import { DossierPanel } from './DossierPanel';
import {
  IconChest,
  IconClose,
  IconCredit,
  IconDossier,
  IconMap,
  IconTree,
  IconWeapon,
} from './Icons';
import { RegionSelectPanel } from './RegionSelectPanel';
import { useDialogFocusTrap } from './useDialogFocusTrap';
import { SkillTreePanel } from './SkillTreePanel';
import { SupplyChestPanel } from './SupplyChestPanel';
import type { MetaTab } from './TitleOverlay';

interface MetaHubModalProps {
  initialTab: MetaTab;
  profile: MetaProfile;
  toastMessage?: string | null;
  toastSeverity?: 'ok' | 'neutral';
  onClose: () => void;
  onDeploy: () => void;
  onSelectRegion: (regionId: string, difficulty: DifficultyId) => void;
  onToggleChallenge: (challengeId: string) => void;
  onToggleWeapon: (weaponId: string) => void;
  onToggleWeaponPool: (weaponId: string) => void;
  onUpgradeWeapon: (weaponId: string) => void;
  onEquipArmor: (slot: ArmorSlot, armorId: string) => void;
  onUpgradeArmor: (armorId: string) => void;
  onEquipAccessory: (kind: 'amulet' | 'ring', id: string) => void;
  onUpgradeAccessory: (accessoryId: string) => void;
  onUpgradeAllGear: () => void;
  onSelectClass: (classId: string) => void;
  onSavePreset: (slotIndex: number) => void;
  onApplyPreset: (slotIndex: number) => void;
  onAutoEquipBest: () => void;
  onUnlockSkill: (nodeId: string) => void;
  onOpenChest: (tier: ChestTier, buy: boolean) => ChestDropResult | null;
  onOpenChestBatch: (tier: ChestTier, count: number) => ChestDropResult[];
  onClaimMilestone: (milestoneId: string) => void;
  onClaimAllMilestones: () => void;
  onClaimDailyContract: (contractId: string) => void;
  onUpdatePrefs: (patch: { screenShakeScale?: number; colorblindMode?: boolean; floatingJoystick?: boolean }) => void;
  onToggleModulePool?: (cardId: string) => void;
  onImportProfile: (rawJson: string) => { ok: boolean; reason?: string };
  onResetProfile: () => void;
}

export const MetaHubModal: React.FC<MetaHubModalProps> = ({
  initialTab,
  profile,
  toastMessage,
  toastSeverity = 'ok',
  onClose,
  onDeploy,
  onSelectRegion,
  onToggleChallenge,
  onToggleWeapon,
  onToggleWeaponPool,
  onUpgradeWeapon,
  onEquipArmor,
  onUpgradeArmor,
  onEquipAccessory,
  onUpgradeAccessory,
  onUpgradeAllGear,
  onSelectClass,
  onSavePreset,
  onApplyPreset,
  onAutoEquipBest,
  onUnlockSkill,
  onOpenChest,
  onOpenChestBatch,
  onClaimMilestone,
  onClaimAllMilestones,
  onClaimDailyContract,
  onUpdatePrefs,
  onToggleModulePool,
  onImportProfile,
  onResetProfile,
}) => {
  const [tab, setTab] = useState<MetaTab>(initialTab);
  const panelRef = useDialogFocusTrap<HTMLDivElement>();

  // 彈窗以不同入口重開時，同步到對應分頁
  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const totalChests = Object.values(profile.ownedChests).reduce((s, n) => s + n, 0);
  const claimableCount = useMemo(() => countClaimableMilestones(profile), [profile]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="作戰整備與元進度中心"
      className="overlay-fade fixed inset-0 z-30 flex items-center justify-center bg-[#070a0e]/88 p-2 sm:p-4 md:p-6"
    >
      <div
        ref={panelRef}
        tabIndex={-1}
        className="panel-enter relative w-full max-w-[1180px] h-[min(820px,94vh)] bg-[#0f141b] border border-slate-700/90 flex flex-col shadow-2xl overflow-hidden outline-none"
      >
        {/* 頂部戰術導覽與資產列 */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#0a0e13]">
          <div role="tablist" className="flex items-center gap-1.5 overflow-x-auto">
            <TabButton active={tab === 'regions'} onClick={() => setTab('regions')}>
              <IconMap className="w-4 h-4 shrink-0" />
              <span>區域與難度</span>
            </TabButton>
            <TabButton active={tab === 'arsenal'} onClick={() => setTab('arsenal')}>
              <IconWeapon className="w-4 h-4 shrink-0" />
              <span>軍械與裝備</span>
            </TabButton>
            <TabButton active={tab === 'tree'} onClick={() => setTab('tree')}>
              <IconTree className="w-4 h-4 shrink-0" />
              <span>長期強化樹</span>
            </TabButton>
            <TabButton active={tab === 'chests'} onClick={() => setTab('chests')}>
              <IconChest className="w-4 h-4 shrink-0" />
              <span>補給箱 ({totalChests})</span>
            </TabButton>
            <TabButton active={tab === 'dossier'} onClick={() => setTab('dossier')}>
              <IconDossier className="w-4 h-4 shrink-0" />
              <span>戰術檔案</span>
              {claimableCount > 0 && (
                <span className="px-1.5 py-0.5 bg-amber-400 text-slate-950 font-mono text-[10px] font-black leading-none">
                  {claimableCount}
                </span>
              )}
            </TabButton>
          </div>

          <div className="flex items-center gap-4 ml-auto">
            <div className="flex items-center gap-2 px-3 py-1.5 bg-[#121821] border border-slate-800 font-mono tabular-nums text-xs sm:text-sm font-bold text-amber-300">
              <IconCredit className="w-4 h-4 shrink-0" />
              <span data-testid="meta-credits">{profile.credits.toLocaleString()} CR</span>
            </div>
            <button
              type="button"
              aria-label="關閉整備介面"
              onClick={onClose}
              className="w-9 h-9 bg-[#161e29] hover:bg-slate-700 border border-slate-700 text-slate-200 flex items-center justify-center cursor-pointer transition-colors"
            >
              <IconClose />
            </button>
          </div>
        </div>

        {/* 全域戰術操作回饋 Toast */}
        {toastMessage && (
          <div
            className={`toast-rise px-4 py-2 border-b text-xs font-semibold flex items-center justify-between ${
              toastSeverity === 'neutral'
                ? 'bg-[#13181f] border-slate-700/70 text-slate-300'
                : 'bg-[#132018] border-lime-600/70 text-lime-300'
            }`}
          >
            <span>{toastMessage}</span>
            {toastSeverity !== 'neutral' && (
              <span className="font-mono text-[10px] text-lime-400/80">SYNCED</span>
            )}
          </div>
        )}

        {/* 主內容捲動工作區 */}
        <div key={tab} className="tab-content-enter flex-1 overflow-y-auto tactical-scroll p-4 sm:p-5">
          {tab === 'regions' && (
            <RegionSelectPanel
              profile={profile}
              onSelectRegion={onSelectRegion}
              onToggleChallenge={onToggleChallenge}
              onDeploy={onDeploy}
              onGoToTree={() => setTab('tree')}
            />
          )}

          {tab === 'arsenal' && (
            <ArsenalPanel
              profile={profile}
              onToggleWeapon={onToggleWeapon}
              onToggleWeaponPool={onToggleWeaponPool}
              onUpgradeWeapon={onUpgradeWeapon}
              onEquipArmor={onEquipArmor}
              onUpgradeArmor={onUpgradeArmor}
              onEquipAccessory={onEquipAccessory}
              onUpgradeAccessory={onUpgradeAccessory}
              onUpgradeAllGear={onUpgradeAllGear}
              onSelectClass={onSelectClass}
              onSavePreset={onSavePreset}
              onApplyPreset={onApplyPreset}
              onAutoEquipBest={onAutoEquipBest}
              onGoToChests={() => setTab('chests')}
              onGoToTree={() => setTab('tree')}
            />
          )}

          {tab === 'tree' && (
            <SkillTreePanel
              profile={profile}
              onUnlockSkill={onUnlockSkill}
            />
          )}

          {tab === 'chests' && (
            <SupplyChestPanel
              profile={profile}
              onOpenChest={onOpenChest}
              onOpenChestBatch={onOpenChestBatch}
              onGoToArsenal={() => setTab('arsenal')}
            />
          )}

          {tab === 'dossier' && (
            <DossierPanel
              profile={profile}
              onClaimMilestone={onClaimMilestone}
              onClaimAllMilestones={onClaimAllMilestones}
              onClaimDailyContract={onClaimDailyContract}
              onUpdatePrefs={onUpdatePrefs}
              onToggleModulePool={onToggleModulePool}
              onImportProfile={onImportProfile}
              onResetProfile={onResetProfile}
            />
          )}
        </div>
      </div>
    </div>
  );
};

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={`px-3.5 py-2 text-xs font-bold flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0 border ${
        active
          ? 'bg-amber-600 border-amber-500 text-slate-950'
          : 'bg-[#131922] border-slate-800 text-slate-300 hover:text-white hover:border-slate-600'
      }`}
    >
      {children}
    </button>
  );
}
