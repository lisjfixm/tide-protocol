/**
 * 《潮蝕協議》元進度整備中樞彈窗（區域與難度 / 軍械與裝備 / 長期強化樹 / 補給箱）
 * 統籌四個專業戰術整備子介面，不遮擋戰鬥實機視場，全數連結真實持久化存檔
 */
import React, { useState } from 'react';
import type { ArmorSlot, ChestTier, DifficultyId } from '../game/data/types';
import type { ChestDropResult } from '../game/logic/chestLoot';
import type { MetaProfile } from '../game/logic/metaStore';
import { ArsenalPanel } from './ArsenalPanel';
import {
  IconChest,
  IconClose,
  IconCredit,
  IconMap,
  IconTree,
  IconWeapon,
} from './Icons';
import { RegionSelectPanel } from './RegionSelectPanel';
import { SkillTreePanel } from './SkillTreePanel';
import { SupplyChestPanel } from './SupplyChestPanel';
import type { MetaTab } from './TitleOverlay';

interface MetaHubModalProps {
  initialTab: MetaTab;
  profile: MetaProfile;
  onClose: () => void;
  onDeploy: () => void;
  onSelectRegion: (regionId: string, difficulty: DifficultyId) => void;
  onToggleWeapon: (weaponId: string) => void;
  onUpgradeWeapon: (weaponId: string) => void;
  onEquipArmor: (slot: ArmorSlot, armorId: string) => void;
  onEquipAccessory: (kind: 'amulet' | 'ring', id: string) => void;
  onSelectClass: (classId: string) => void;
  onUnlockSkill: (nodeId: string) => void;
  onOpenChest: (tier: ChestTier, buy: boolean) => ChestDropResult | null;
}

export const MetaHubModal: React.FC<MetaHubModalProps> = ({
  initialTab,
  profile,
  onClose,
  onDeploy,
  onSelectRegion,
  onToggleWeapon,
  onUpgradeWeapon,
  onEquipArmor,
  onEquipAccessory,
  onSelectClass,
  onUnlockSkill,
  onOpenChest,
}) => {
  const [tab, setTab] = useState<MetaTab>(initialTab);
  const totalChests = Object.values(profile.ownedChests).reduce((s, n) => s + n, 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="作戰整備與元進度中心"
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#070a0e]/88 p-2 sm:p-4 md:p-6"
    >
      <div className="relative w-full max-w-[1180px] h-[min(820px,94vh)] bg-[#0f141b] border border-slate-700/90 flex flex-col shadow-2xl overflow-hidden">
        {/* 頂部戰術導覽與資產列 */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-slate-800 bg-[#0a0e13]">
          <div className="flex items-center gap-1.5 overflow-x-auto">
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

        {/* 主內容捲動工作區 */}
        <div className="flex-1 overflow-y-auto tactical-scroll p-4 sm:p-5">
          {/* ==================== 頁籤 1：戰區作戰部署簡報 ==================== */}
          {tab === 'regions' && (
            <RegionSelectPanel
              profile={profile}
              onSelectRegion={onSelectRegion}
              onDeploy={onDeploy}
              onGoToTree={() => setTab('tree')}
            />
          )}

          {/* ==================== 頁籤 2：軍械與裝備整備台 ==================== */}
          {tab === 'arsenal' && (
            <ArsenalPanel
              profile={profile}
              onToggleWeapon={onToggleWeapon}
              onUpgradeWeapon={onUpgradeWeapon}
              onEquipArmor={onEquipArmor}
              onEquipAccessory={onEquipAccessory}
              onSelectClass={onSelectClass}
              onGoToChests={() => setTab('chests')}
              onGoToTree={() => setTab('tree')}
            />
          )}

          {/* ==================== 頁籤 3：長期強化樹矩陣 ==================== */}
          {tab === 'tree' && (
            <SkillTreePanel
              profile={profile}
              onUnlockSkill={onUnlockSkill}
            />
          )}

          {/* ==================== 頁籤 4：補給箱解碼艙 ==================== */}
          {tab === 'chests' && (
            <SupplyChestPanel
              profile={profile}
              onOpenChest={onOpenChest}
              onGoToArsenal={() => setTab('arsenal')}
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
