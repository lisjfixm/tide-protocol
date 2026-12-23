/**
 * 《潮蝕協議》戰術檔案中心（MetaHub 第 5 頁籤）
 * 包含：96 項可追蹤戰術里程碑（含一鍵領獎）、感染者與九大首領戰術圖鑑、生涯統計與 JSON 存檔管理
 */
import React, { useMemo, useState } from 'react';
import {
  evaluateMilestones,
  MILESTONE_CATEGORY_LABEL,
  MILESTONE_CATEGORY_ORDER,
} from '../game/data/milestones';
import { generateDailyContracts, getNextStreakTier, getTodayDateKey } from '../game/data/dailyContracts';
import { SUPPLY_CHESTS } from '../game/data/equipment';
import { DIFFICULTIES, REGION_MAP, REGIONS } from '../game/data/regions';
import { WEAPON_MAP } from '../game/data/weapons';
import { MODULE_CARDS } from '../game/data/modules';
import { getModulePoolStatus } from '../game/logic/modulePool';
import {
  buildRegionRecords,
  buildWeaponKillBoard,
  formatRecordDuration,
  getFastestClear,
} from '../game/logic/leaderboard';
import { GUIDE_SOURCE_NOTE, RECOMMENDED_SKILL_TREE_ORDER, UPGRADE_GUIDE_TIERS } from '../game/data/guides';
import { RARITY_COLOR, RARITY_LABEL, type MilestoneCategory, type ModuleRarity } from '../game/data/types';
import { exportProfileJson, type MetaProfile } from '../game/logic/metaStore';
import { IconCredit, IconDownload, IconTrophy, IconUpload } from './Icons';

type DossierSubTab = 'milestones' | 'codex' | 'records' | 'guide' | 'saves';
type MilestoneFilter = 'all' | 'claimable' | 'active' | 'claimed';

interface DossierPanelProps {
  profile: MetaProfile;
  onClaimMilestone: (milestoneId: string) => void;
  onClaimAllMilestones: () => void;
  onClaimDailyContract: (contractId: string) => void;
  onUpdatePrefs: (patch: { screenShakeScale?: number; colorblindMode?: boolean; floatingJoystick?: boolean }) => void;
  onToggleModulePool?: (cardId: string) => void;
  onImportProfile: (rawJson: string) => { ok: boolean; reason?: string };
  onResetProfile: () => void;
}

const INFECTED_CODEX = [
  {
    id: 'swarmer',
    name: '遊蕩感染者',
    code: 'Swarmer',
    role: '側翼圍攻 · 基礎尸潮單位',
    traits: '成群包抄並沿掩體切向繞行，貼身發起快速撕咬，需保持移動避免被合圍。',
    color: '#84cc16',
  },
  {
    id: 'charger',
    name: '疾衝者',
    code: 'Charger',
    role: '視線突刺 · 爆發突進單位',
    traits: '中距蓄力 0.45s 顯示橙色預警地圈後高速直線撲殺；可利用掩體迫使其撞停或側閃規避。',
    color: '#f97316',
  },
  {
    id: 'spitter',
    name: '酸液噴吐者',
    code: 'Spitter',
    role: '遠程風箏 · 腐蝕彈道單位',
    traits: '維持 7–12m 射距發射酸液彈，前搖期間於落點顯示綠色地圈；善用廢車與牆體可攔截酸彈。',
    color: '#a3e635',
  },
  {
    id: 'brute',
    name: '重裝畸變體',
    code: 'Brute',
    role: '高血量壓迫 · 範圍震地單位',
    traits: '高結構值且具高抗擊退質量，近身施放 0.65s 紅色震地重擊；起跳或拉開距離可完全規避。',
    color: '#ef4444',
  },
  {
    id: 'elite',
    name: '精英變異體（第 4 尸潮+）',
    code: 'Elite Variant',
    role: '琥珀發光輪廓 · 高額賞金單位',
    traits: '2.2x 血量與 1.35x 傷害，擊殺後提供 2.5x 數據緩存並必定掉落高額信用點。',
    color: '#f59e0b',
  },
];

export const DossierPanel: React.FC<DossierPanelProps> = ({
  profile,
  onClaimMilestone,
  onClaimAllMilestones,
  onClaimDailyContract,
  onUpdatePrefs,
  onToggleModulePool,
  onImportProfile,
  onResetProfile,
}) => {
  const todayKey = useMemo(() => getTodayDateKey(), []);
  const dailyContracts = useMemo(() => generateDailyContracts(todayKey), [todayKey]);
  const weaponMasteryList = useMemo(() => {
    const finite = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);
    return Object.entries(profile.weaponMastery ?? {})
      .filter(([, entry]) => Boolean(entry) && typeof entry === 'object')
      .map(([weaponId, entry]) => ({
        weaponId,
        totalDamage: finite(entry.totalDamage),
        totalKills: finite(entry.totalKills),
        runsUsed: finite(entry.runsUsed),
      }))
      .sort((a, b) => b.totalDamage - a.totalDamage);
  }, [profile.weaponMastery]);
  const [subTab, setSubTab] = useState<DossierSubTab>('milestones');
  const [catFilter, setCatFilter] = useState<MilestoneCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<MilestoneFilter>('all');
  const [importText, setImportText] = useState('');
  const [saveMessage, setSaveMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [moduleRarityFilter, setModuleRarityFilter] = useState<ModuleRarity | 'all'>('all');
  const moduleRarityOrder: ModuleRarity[] = ['common', 'refined', 'advanced', 'elite', 'mythic'];
  const filteredModules = useMemo(
    () => MODULE_CARDS.filter((c) => moduleRarityFilter === 'all' || c.rarity === moduleRarityFilter),
    [moduleRarityFilter],
  );
  const disabledModuleSet = useMemo(
    () => new Set(profile.disabledModuleIds ?? []),
    [profile.disabledModuleIds],
  );
  const modulePoolStatus = useMemo(
    () => getModulePoolStatus(profile.disabledModuleIds),
    [profile.disabledModuleIds],
  );
  const streak = profile.dailyStreak ?? { days: 0, bestDays: 0, lastDate: '' };
  const nextStreakTier = getNextStreakTier(streak.days);
  const playTimeMin = Math.floor((profile.lifetimeStats.playTimeSec ?? 0) / 60);
  const playTimeLabel =
    playTimeMin >= 60
      ? `${Math.floor(playTimeMin / 60)} 小時 ${playTimeMin % 60} 分`
      : `${playTimeMin} 分 ${(profile.lifetimeStats.playTimeSec ?? 0) % 60} 秒`;

  const regionRecords = useMemo(() => buildRegionRecords(profile), [profile]);
  const weaponKillBoard = useMemo(() => buildWeaponKillBoard(profile, 5), [profile]);
  const fastestClear = useMemo(() => getFastestClear(profile), [profile]);

  const milestones = useMemo(() => evaluateMilestones(profile), [profile]);
  const completedCount = useMemo(() => milestones.filter((m) => m.completed).length, [milestones]);
  const claimableList = useMemo(() => milestones.filter((m) => m.claimable), [milestones]);
  const claimableCR = useMemo(
    () => claimableList.reduce((sum, m) => sum + m.rewardCR, 0),
    [claimableList],
  );

  const filteredMilestones = useMemo(() => {
    return milestones
      .filter((m) => {
        if (catFilter !== 'all' && m.category !== catFilter) return false;
        if (statusFilter === 'claimable' && !m.claimable) return false;
        if (statusFilter === 'active' && (m.completed || m.claimed)) return false;
        if (statusFilter === 'claimed' && !m.claimed) return false;
        return true;
      })
      .sort((a, b) => {
        if (a.claimable !== b.claimable) return a.claimable ? -1 : 1;
        if (a.claimed !== b.claimed) return a.claimed ? 1 : -1;
        const pctA = a.current / Math.max(1, a.target);
        const pctB = b.current / Math.max(1, b.target);
        return pctB - pctA;
      });
  }, [milestones, catFilter, statusFilter]);

  const bossCodex = useMemo(() => {
    const list: { regionId: string; regionName: string; wave: number; bossId: string; name: string; codeName: string; summary: string }[] = [];
    for (const r of REGIONS) {
      for (const b of r.bosses) {
        list.push({
          regionId: r.id,
          regionName: r.name,
          wave: b.wave,
          bossId: b.bossId,
          name: b.name,
          codeName: b.codeName,
          summary: b.summary,
        });
      }
    }
    return list;
  }, []);

  const handleCopyExport = () => {
    const json = exportProfileJson(profile);
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(json).then(
        () => setSaveMessage({ ok: true, text: '存檔 JSON 已複製到剪貼簿，可妥善保存備份。' }),
        () => {
          setImportText(json);
          setSaveMessage({ ok: true, text: '已將存檔 JSON 填入下方文字框，請手動全選複製。' });
        },
      );
    } else {
      setImportText(json);
      setSaveMessage({ ok: true, text: '已將存檔 JSON 填入下方文字框，請手動全選複製。' });
    }
  };

  const handleDownloadExport = () => {
    const json = exportProfileJson(profile);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tide-protocol-save-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setSaveMessage({ ok: true, text: '已下載 JSON 存檔備份檔案。' });
  };

  const handleImportSubmit = () => {
    if (!importText.trim()) {
      setSaveMessage({ ok: false, text: '請先貼上存檔 JSON 字串。' });
      return;
    }
    const res = onImportProfile(importText.trim());
    if (res.ok) {
      setSaveMessage({ ok: true, text: '存檔匯入成功，所有進度與裝備已即時同步。' });
      setImportText('');
    } else {
      setSaveMessage({ ok: false, text: res.reason ?? '存檔格式無效。' });
    }
  };

  return (
    <div className="panel-enter flex flex-col gap-4">
      {/* 頂部子頁籤與總進度摘要 */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-800">
        <div className="flex items-center gap-2">
          <SubTabBtn active={subTab === 'milestones'} onClick={() => setSubTab('milestones')}>
            <IconTrophy className="w-3.5 h-3.5" />
            <span>戰術里程碑 ({completedCount}/{milestones.length})</span>
          </SubTabBtn>
          <SubTabBtn active={subTab === 'codex'} onClick={() => setSubTab('codex')}>
            <span>敵情圖鑑 ({INFECTED_CODEX.length + bossCodex.length})</span>
          </SubTabBtn>
          <SubTabBtn active={subTab === 'records'} onClick={() => setSubTab('records')}>
            <span>本地戰績榜</span>
          </SubTabBtn>
          <SubTabBtn active={subTab === 'guide'} onClick={() => setSubTab('guide')}>
            <span>攻略分檔</span>
          </SubTabBtn>
          <SubTabBtn active={subTab === 'saves'} onClick={() => setSubTab('saves')}>
            <span>生涯與存檔</span>
          </SubTabBtn>
        </div>

        {subTab === 'milestones' && claimableList.length > 0 && (
          <button
            type="button"
            data-testid="claim-all-milestones"
            onClick={onClaimAllMilestones}
            className="tactical-cut px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs font-mono tabular-nums cursor-pointer transition-colors flex items-center gap-1.5"
          >
            <IconCredit className="w-3.5 h-3.5" />
            <span>一鍵領取全部 ({claimableList.length}) · +{claimableCR.toLocaleString()} CR</span>
          </button>
        )}
      </div>

      {/* 子頁籤內容統一淡入上浮（key 切換重掛觸發） */}
      <div key={subTab} className="tab-content-enter flex flex-col gap-3.5">
      {/* ==================== 子頁籤 A：96 項戰術里程碑 ==================== */}
      {subTab === 'milestones' && (
        <div className="flex flex-col gap-3.5">
          {/* Section 35：今日戰術懸賞合約（每日確定性刷新） */}
          <div className="bg-[#0b1118] border border-cyan-800/60 p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-cyan-300">今日戰術懸賞合約（{todayKey}）</span>
              <span className="text-[11px] font-mono text-slate-400">跨日自動刷新</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-mono text-slate-400">
              <span>
                連續簽到 <b className="text-cyan-300">{streak.days}</b> 天（最佳 {streak.bestDays} 天）
              </span>
              <span className="text-slate-600">·</span>
              <span>
                {nextStreakTier
                  ? `下一階段 ${nextStreakTier} 天（獎勵待 GDD）`
                  : '已達 30 天最高階段（獎勵待 GDD）'}
              </span>
              <span className="text-slate-600">·</span>
              <span>今日三項全部領取計 +1 Day</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
              {dailyContracts.map((dc) => {
                const isSameDay = profile.dailyContracts?.dateKey === todayKey;
                const cur = isSameDay ? Math.min(dc.target, profile.dailyContracts.progress[dc.metric] ?? 0) : 0;
                const claimed = isSameDay && profile.dailyContracts.claimedIds.includes(dc.id);
                const done = cur >= dc.target;
                return (
                  <div
                    key={dc.id}
                    className={`p-2.5 border flex flex-col justify-between gap-2 ${
                      done && !claimed
                        ? 'bg-[#171d14] border-amber-500/80'
                        : 'bg-[#0f151f] border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between text-[10px] font-mono">
                        <span className="text-amber-300">
                          +{dc.rewardCR} CR{dc.rewardChest ? ` · ${SUPPLY_CHESTS[dc.rewardChest].name}` : ''}
                        </span>
                        <span className="text-slate-400">{cur}/{dc.target}</span>
                      </div>
                      <div className="text-xs font-bold text-slate-100 mt-0.5">{dc.title}</div>
                      <div className="text-[11px] text-slate-400">{dc.description}</div>
                    </div>
                    {done && !claimed ? (
                      <button
                        type="button"
                        onClick={() => onClaimDailyContract(dc.id)}
                        className="w-full py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-[11px] cursor-pointer"
                      >
                        領取懸賞獎勵
                      </button>
                    ) : claimed ? (
                      <div className="text-[11px] font-semibold text-lime-400">今日已領取</div>
                    ) : (
                      <div className="h-1 bg-slate-900 overflow-hidden">
                        <div className="h-full bg-cyan-400" style={{ width: `${(cur / Math.max(1, dc.target)) * 100}%` }} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* 總進度條 */}
          <div className="bg-[#0b1016] border border-slate-800 p-3.5">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="text-slate-300 font-semibold">協議總里程碑完成度</span>
              <span className="font-mono tabular-nums text-amber-300 font-bold">
                {completedCount} / {milestones.length}（{((completedCount / milestones.length) * 100).toFixed(1)}%）
              </span>
            </div>
            <div className="h-2 bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-amber-500 transition-[width] duration-300"
                style={{ width: `${(completedCount / Math.max(1, milestones.length)) * 100}%` }}
              />
            </div>
          </div>

          {/* 分類與狀態篩選列 */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              <FilterChip active={catFilter === 'all'} onClick={() => setCatFilter('all')}>
                全部分類
              </FilterChip>
              {MILESTONE_CATEGORY_ORDER.map((cat) => (
                <FilterChip key={cat} active={catFilter === cat} onClick={() => setCatFilter(cat)}>
                  {MILESTONE_CATEGORY_LABEL[cat]}
                </FilterChip>
              ))}
            </div>
            <div className="flex items-center gap-1.5">
              <FilterChip active={statusFilter === 'all'} onClick={() => setStatusFilter('all')}>
                全部
              </FilterChip>
              <FilterChip active={statusFilter === 'claimable'} onClick={() => setStatusFilter('claimable')}>
                可領取 ({claimableList.length})
              </FilterChip>
              <FilterChip active={statusFilter === 'active'} onClick={() => setStatusFilter('active')}>
                進行中
              </FilterChip>
              <FilterChip active={statusFilter === 'claimed'} onClick={() => setStatusFilter('claimed')}>
                已領取
              </FilterChip>
            </div>
          </div>

          {/* 里程碑卡片格網 */}
          {filteredMilestones.length === 0 ? (
            <div className="float-idle bg-[#0c1118] border border-slate-800 p-6 text-center text-xs text-slate-400">
              此篩選條件下尚無符合的戰術里程碑。
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {filteredMilestones.map((m) => {
                const pct = Math.min(100, (m.current / Math.max(1, m.target)) * 100);
                return (
                  <div
                    key={m.id}
                    className={`p-3 border flex flex-col justify-between gap-2.5 ${
                      m.claimable
                        ? 'bg-[#1a1811] border-amber-500/80'
                        : m.claimed
                          ? 'bg-[#0c1216] border-lime-800/50 opacity-80'
                          : 'bg-[#10151d] border-slate-800'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2 text-[10px]">
                        <span className="text-slate-400 font-medium">
                          {MILESTONE_CATEGORY_LABEL[m.category]}
                        </span>
                        <span className="font-mono tabular-nums text-amber-300 font-semibold">
                          +{m.rewardCR.toLocaleString()} CR
                        </span>
                      </div>
                      <div className="text-sm font-bold text-slate-100 mt-0.5">{m.title}</div>
                      <p className="text-[11px] text-slate-400 mt-0.5">{m.description}</p>
                    </div>

                    <div>
                      <div className="flex items-center justify-between text-[11px] font-mono tabular-nums mb-1">
                        <span className="text-slate-300">
                          {m.current.toLocaleString()} / {m.target.toLocaleString()}
                        </span>
                        {m.claimable ? (
                          <button
                            type="button"
                            onClick={() => onClaimMilestone(m.id)}
                            className="px-2.5 py-1 bg-amber-500 hover:bg-amber-400 text-slate-950 font-sans font-bold text-[11px] cursor-pointer transition-colors"
                          >
                            領取獎勵
                          </button>
                        ) : m.claimed ? (
                          <span className="text-lime-400 font-sans font-semibold">已入帳</span>
                        ) : (
                          <span className="text-slate-500">{pct.toFixed(0)}%</span>
                        )}
                      </div>
                      <div className="h-1.5 bg-slate-900 overflow-hidden">
                        <div
                          className="h-full transition-[width] duration-200"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: m.claimed ? '#84cc16' : m.claimable ? '#f59e0b' : '#38bdf8',
                          }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ==================== 子頁籤 B：感染者與首領情報圖鑑 ==================== */}
      {subTab === 'codex' && (
        <div className="flex flex-col gap-5">
          <section>
            <h3 className="text-sm font-bold text-slate-100 mb-2.5">常規與精英感染者分類</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {INFECTED_CODEX.map((item) => (
                <div key={item.id} className="bg-[#10151d] border border-slate-800 p-3.5 relative">
                  <div className="absolute top-0 left-0 right-0 h-[2px]" style={{ backgroundColor: item.color }} />
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-sm font-bold text-slate-100">{item.name}</span>
                    <span className="font-mono text-[11px] text-slate-400">{item.code}</span>
                  </div>
                  <div className="text-[11px] font-semibold mt-1" style={{ color: item.color }}>
                    {item.role}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed mt-1.5">{item.traits}</p>
                </div>
              ))}
            </div>
          </section>

          <section>
            <h3 className="text-sm font-bold text-slate-100 mb-2.5">
              九大區域首領檔案（血量 ≤ 50% 進入狂暴階段）
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5">
              {bossCodex.map((b, idx) => {
                const defeated =
                  profile.clearedRegions.includes(b.regionId) ||
                  (profile.regionBestWave?.[b.regionId] ?? 0) >= b.wave;
                return (
                  <div
                    key={`${b.bossId}-${idx}`}
                    className={`relative bg-[#11151d] border p-3.5 ${
                      defeated ? 'border-lime-800/60' : 'border-red-900/50'
                    }`}
                  >
                    <div
                      className="absolute top-0 left-0 right-0 h-[2px]"
                      style={{ backgroundColor: defeated ? '#84cc16' : '#dc2626' }}
                    />
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span>{b.regionName}</span>
                      <span className="flex items-center gap-1.5 font-mono">
                        {defeated && (
                          <span className="px-1 py-0.2 text-[9px] font-sans font-bold bg-lime-950/70 border border-lime-600/60 text-lime-300">
                            已壓制
                          </span>
                        )}
                        <span className="text-red-300">第 {b.wave} 尸潮</span>
                      </span>
                    </div>
                    <div className="text-sm font-bold text-slate-100 mt-1">
                      {b.name}
                      <span className="font-mono text-[11px] text-slate-500 ml-1.5">{b.codeName}</span>
                    </div>
                    <p className="text-xs text-slate-300 leading-relaxed mt-1.5">{b.summary}</p>
                  </div>
                );
              })}
            </div>
          </section>

          <section data-testid="module-codex">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
              <h3 className="text-sm font-bold text-slate-100">
                局內改造模組圖鑑（{MODULE_CARDS.length} 張）
              </h3>
              <div className="flex flex-wrap items-center gap-1.5">
                <FilterChip active={moduleRarityFilter === 'all'} onClick={() => setModuleRarityFilter('all')}>
                  全部 ({MODULE_CARDS.length})
                </FilterChip>
                {moduleRarityOrder.map((r) => (
                  <FilterChip key={r} active={moduleRarityFilter === r} onClick={() => setModuleRarityFilter(r)}>
                    {RARITY_LABEL[r]} ({MODULE_CARDS.filter((c) => c.rarity === r).length})
                  </FilterChip>
                ))}
              </div>
            </div>
            <p className="text-[11px] text-slate-400 mb-1.5">
              每次升級三選一從以上卡池抽取；標記〔待補〕者依 GDD 保留原值，不臆造效果數值。
            </p>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] font-mono text-slate-400 mb-2.5">
              <span className="text-slate-300 font-sans">永久卡池過濾（GDD 11.8.2）：</span>
              {moduleRarityOrder.map((r) => {
                const st = modulePoolStatus[r];
                return (
                  <span key={r} className={st.available <= st.min ? 'text-amber-300' : ''}>
                    {RARITY_LABEL[r]} {st.available}/{st.total}（最低 {st.min}）
                  </span>
                );
              })}
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
              {filteredModules.map((card) => (
                <div
                  key={card.id}
                  className="bg-[#10151d] border border-slate-800 p-2.5 relative flex flex-col gap-1"
                >
                  <div
                    className="absolute top-0 left-0 right-0 h-[2px]"
                    style={{ backgroundColor: RARITY_COLOR[card.rarity] }}
                  />
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-bold text-slate-100">
                      {card.name}
                      <span className="font-mono text-[10px] text-slate-500 ml-1.5">{card.codeName}</span>
                    </span>
                    <span
                      className="font-mono text-[10px] font-bold shrink-0"
                      style={{ color: RARITY_COLOR[card.rarity] }}
                    >
                      {RARITY_LABEL[card.rarity]}
                      {card.pending ? ' · 待補' : ''}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-300 leading-relaxed">{card.description}</p>
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span>{card.valueLabel}</span>
                    <span>{card.stackable ? '可疊加' : '單一生效'}</span>
                  </div>
                  {onToggleModulePool && (() => {
                    const isDisabled = disabledModuleSet.has(card.id);
                    const st = modulePoolStatus[card.rarity];
                    const atMin = !isDisabled && st.available <= st.min;
                    return (
                      <button
                        type="button"
                        disabled={atMin}
                        onClick={() => onToggleModulePool(card.id)}
                        className={`mt-1 self-start px-2 py-0.5 text-[10px] border transition-colors ${
                          isDisabled
                            ? 'bg-red-950/60 border-red-700/70 text-red-300 hover:bg-red-900/60 cursor-pointer'
                            : atMin
                              ? 'bg-slate-900 border-slate-800 text-slate-600 cursor-not-allowed'
                              : 'bg-[#141c26] border-slate-700 text-slate-300 hover:border-slate-500 cursor-pointer'
                        }`}
                        title={atMin ? '已達此稀有度最低卡池，無法再排除' : undefined}
                      >
                        {isDisabled ? '已排除 · 點擊恢復' : atMin ? '已達最低池' : '永久排除'}
                      </button>
                    );
                  })()}
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ==================== 子頁籤 C：本地戰績榜（GDD 12.1.1 離線替代） ==================== */}
      {subTab === 'records' && (
        <div className="flex flex-col gap-5">
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <StatCard label="歷史最高尸潮" value={`第 ${profile.lifetimeStats.highestWave} 波`} />
            <StatCard
              label="最快通關"
              value={fastestClear ? `${fastestClear.regionName} · ${formatRecordDuration(fastestClear.seconds)}` : '尚未通關'}
            />
            <StatCard label="累計擊殺" value={profile.lifetimeStats.totalKills.toLocaleString()} />
            <StatCard label="累計傷害" value={profile.lifetimeStats.totalDamageDealt.toLocaleString()} />
            <StatCard label="已壓制戰區" value={`${regionRecords.filter((r) => r.cleared).length} / ${regionRecords.length}`} />
            <StatCard label="最高單局連殺" value={`${profile.lifetimeStats.maxKillStreak} 連殺`} />
            <StatCard label="總出擊次數" value={profile.lifetimeStats.runs.toLocaleString()} />
            <StatCard label="累計討伐首領" value={profile.lifetimeStats.bossesKilled.toLocaleString()} />
          </section>

          <section className="bg-[#0c1118] border border-slate-800 p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-100">八大戰區個人最佳</h3>
              <span className="text-[11px] font-mono text-slate-500">本地存檔 · 離線榜</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {regionRecords.map((r) => (
                <div
                  key={r.regionId}
                  className={`border p-2.5 flex items-center justify-between gap-3 ${
                    r.cleared ? 'bg-[#111a14] border-lime-800/60' : 'bg-[#11161d] border-slate-800'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                      <span className="font-mono text-[10px] text-slate-500">#{r.index}</span>
                      <span className="truncate">{r.regionName}</span>
                      {r.cleared && (
                        <span className="px-1 py-0.2 text-[9px] font-sans font-bold bg-lime-950/70 border border-lime-600/60 text-lime-300 shrink-0">
                          已壓制
                        </span>
                      )}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-0.5 font-mono tabular-nums">
                      最佳波次 {r.bestWave}/{r.targetWaves}
                      {' · '}
                      最快通關 {r.bestClearSec !== null ? formatRecordDuration(r.bestClearSec) : '—'}
                    </div>
                  </div>
                  <div className="font-mono tabular-nums text-lg font-black text-amber-300 shrink-0">
                    W{r.bestWave}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="bg-[#0c1118] border border-slate-800 p-4 flex flex-col gap-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-100">兵器擊殺榜 TOP 5</h3>
              <span className="text-[11px] font-mono text-slate-500">依生涯擊殺數排序</span>
            </div>
            {weaponKillBoard.length === 0 ? (
              <p className="text-xs text-slate-400">尚無兵器擊殺紀錄，完成一場戰鬥後自動上榜。</p>
            ) : (
              <div className="flex flex-col gap-1.5">
                {weaponKillBoard.map((w, idx) => {
                  const maxKills = Math.max(1, weaponKillBoard[0].kills);
                  return (
                    <div key={w.weaponId} className="flex items-center gap-2 text-[11px] font-mono tabular-nums">
                      <span className="w-5 text-slate-500">#{idx + 1}</span>
                      <span className="w-28 sm:w-36 truncate font-sans font-semibold" style={{ color: RARITY_COLOR[w.rarity] }}>
                        {w.name}
                      </span>
                      <div className="flex-1 h-1.5 bg-slate-900 overflow-hidden">
                        <div
                          className="h-full"
                          style={{
                            width: `${(w.kills / maxKills) * 100}%`,
                            backgroundColor: RARITY_COLOR[w.rarity],
                          }}
                        />
                      </div>
                      <span className="w-20 text-right text-slate-200">{w.kills.toLocaleString()} 殺</span>
                      <span className="w-24 text-right text-amber-300 hidden sm:inline">{w.damage.toLocaleString()} 傷害</span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== 子頁籤 D：攻略分檔（GDD 4.7.2 & 11.11.1，唯讀） ==================== */}
      {subTab === 'guide' && (
        <div className="flex flex-col gap-4">
          <div className="bg-[#0b1118] border border-sky-800/60 p-3 text-[11px] text-slate-400 leading-relaxed">
            {GUIDE_SOURCE_NOTE}
          </div>
          <section className="bg-[#0c1118] border border-slate-800 p-3.5 flex flex-col gap-2">
            <h3 className="text-sm font-bold text-slate-100">技能樹推薦加點順序（GDD 11.11.1）</h3>
            <div className="flex flex-wrap items-center gap-1.5">
              {RECOMMENDED_SKILL_TREE_ORDER.map((step, idx) => (
                <React.Fragment key={step}>
                  <span className="px-2 py-1 bg-[#121a24] border border-slate-700 text-[11px] text-slate-200">
                    <b className="font-mono text-amber-300 mr-1">{idx + 1}</b>
                    {step}
                  </span>
                  {idx < RECOMMENDED_SKILL_TREE_ORDER.length - 1 && (
                    <span className="text-slate-500 text-xs">→</span>
                  )}
                </React.Fragment>
              ))}
            </div>
          </section>
          {UPGRADE_GUIDE_TIERS.map((tier) => (
            <section key={tier.id} className="bg-[#0c1118] border border-slate-800 p-3.5 flex flex-col gap-2">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h3 className="text-sm font-bold" style={{ color: tier.color }}>
                  {tier.label}
                  <span className="text-slate-400 font-normal text-[11px] ml-2">共 {tier.entries.length} 項</span>
                </h3>
                <span className="text-[11px] text-slate-400">{tier.summary}</span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5">
                {tier.entries.map((entry, idx) => (
                  <div
                    key={`${tier.id}-${idx}`}
                    className="bg-[#10161f] border border-slate-800/90 px-2.5 py-2 flex flex-col gap-0.5"
                    style={{ borderLeft: `2px solid ${tier.color}` }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-slate-100">
                        {entry.name}
                        <span className="font-mono text-[10px] text-slate-500 font-normal ml-1.5">
                          {entry.sourceName}
                        </span>
                      </span>
                      <span className="text-[9px] font-mono px-1 py-0.2 border border-slate-700 text-slate-400 shrink-0">
                        {entry.category}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-300 leading-snug">
                      {entry.reason}
                      {entry.pending && (
                        <span className="ml-1 text-amber-300 font-mono">〔待補〕</span>
                      )}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* ==================== 子頁籤 E：生涯統計與存檔管理 ==================== */}
      {subTab === 'saves' && (
        <div className="flex flex-col gap-5">
          <section className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <StatCard label="總出擊次數" value={profile.lifetimeStats.runs.toLocaleString()} />
            <StatCard label="防線壓制勝利" value={profile.lifetimeStats.victories.toLocaleString()} />
            <StatCard label="累計擊殺感染者" value={profile.lifetimeStats.totalKills.toLocaleString()} />
            <StatCard label="累計擊殺精英" value={profile.lifetimeStats.elitesKilled.toLocaleString()} />
            <StatCard label="累計討伐首領" value={profile.lifetimeStats.bossesKilled.toLocaleString()} />
            <StatCard label="歷史最高尸潮" value={`第 ${profile.lifetimeStats.highestWave} 波`} />
            <StatCard label="最高單局連殺" value={`${profile.lifetimeStats.maxKillStreak} 連殺`} />
            <StatCard label="累計造成傷害" value={profile.lifetimeStats.totalDamageDealt.toLocaleString()} />
            <StatCard label="累計承受傷害" value={(profile.lifetimeStats.totalDamageTaken ?? 0).toLocaleString()} />
            <StatCard label="累計死亡次數" value={(profile.lifetimeStats.deaths ?? 0).toLocaleString()} />
            <StatCard label="累計通關尸潮" value={`${(profile.lifetimeStats.totalWaves ?? 0).toLocaleString()} 波`} />
            <StatCard label="累計遊玩時長" value={playTimeLabel} />
          </section>

          {(profile.recentRuns?.length ?? 0) > 0 && (
            <section className="bg-[#0c1118] border border-slate-800 p-4 flex flex-col gap-2.5">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-100">近期出擊戰報（最近 10 局）</h3>
                <span className="text-[11px] font-mono text-slate-500">自動紀錄</span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-[11px] font-mono tabular-nums border-collapse">
                  <thead>
                    <tr className="border-b border-slate-800 text-slate-400 font-sans">
                      <th className="py-1.5 pr-3">結果</th>
                      <th className="py-1.5 pr-3">戰區與難度</th>
                      <th className="py-1.5 pr-3">尸潮</th>
                      <th className="py-1.5 pr-3">擊殺</th>
                      <th className="py-1.5 pr-3">輸出</th>
                      <th className="py-1.5">時間</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(profile.recentRuns ?? []).map((run, idx) => (
                      <tr key={idx} className="border-b border-slate-800/60 text-slate-200">
                        <td className="py-1.5 pr-3 font-sans font-bold">
                          <span className={run.victory ? 'text-lime-400' : 'text-red-400'}>
                            {run.isEndless ? '無盡結束' : run.victory ? '壓制完成' : '撤離'}
                          </span>
                        </td>
                        <td className="py-1.5 pr-3 font-sans">
                          {REGION_MAP[run.regionId]?.name ?? run.regionId} · {DIFFICULTIES[run.difficulty]?.name ?? run.difficulty}
                        </td>
                        <td className="py-1.5 pr-3">第 {run.wave} 波</td>
                        <td className="py-1.5 pr-3">{Number(run.kills ?? 0).toLocaleString()}</td>
                        <td className="py-1.5 pr-3">{Number(run.damageDealt ?? 0).toLocaleString()}</td>
                        <td className="py-1.5 text-slate-400">{run.timestamp}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* Section 34：軍械生涯熟練度戰績榜 */}
          {weaponMasteryList.length > 0 && (
            <section className="bg-[#0c1118] border border-slate-800 p-4 flex flex-col gap-2.5">
              <h3 className="text-sm font-bold text-slate-100">軍械生涯熟練度戰績榜</h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {weaponMasteryList.slice(0, 9).map((wm) => {
                  const def = WEAPON_MAP[wm.weaponId];
                  if (!def) return null;
                  return (
                    <div key={wm.weaponId} className="bg-[#111722] border border-slate-800 px-3 py-2 flex items-center justify-between text-xs">
                      <span className="font-bold text-slate-100 truncate">{def.name}</span>
                      <span className="font-mono tabular-nums text-[11px] text-slate-300 shrink-0 ml-2">
                        {wm.totalDamage.toLocaleString()} 傷 · {wm.totalKills} 殺
                      </span>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Section 36 & 37：無障礙、鏡頭震動與觸控偏好設定 */}
          <section className="bg-[#0c1118] border border-slate-800 p-4 flex flex-col gap-3">
            <h3 className="text-sm font-bold text-slate-100">無障礙與操控偏好設定</h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
              <div className="bg-[#101620] border border-slate-800 p-3 flex flex-col gap-2">
                <span className="text-slate-300 font-semibold">鏡頭震動強度</span>
                <div className="flex gap-1.5">
                  {[
                    { label: '關閉', val: 0 },
                    { label: '50%', val: 0.5 },
                    { label: '100%', val: 1 },
                  ].map((opt) => (
                    <button
                      key={opt.label}
                      type="button"
                      onClick={() => onUpdatePrefs({ screenShakeScale: opt.val })}
                      className={`flex-1 py-1 text-[11px] font-mono border cursor-pointer ${
                        (profile.screenShakeScale ?? 1) === opt.val
                          ? 'bg-amber-500 border-amber-400 text-slate-950 font-bold'
                          : 'bg-[#0b1017] border-slate-700 text-slate-300'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => onUpdatePrefs({ colorblindMode: !profile.colorblindMode })}
                aria-pressed={profile.colorblindMode}
                className="bg-[#101620] hover:bg-[#162030] border border-slate-800 p-3 flex items-center justify-between cursor-pointer"
              >
                <span className="text-slate-200 font-semibold">色盲高對比配色</span>
                <span className={`font-mono font-bold ${profile.colorblindMode ? 'text-sky-400' : 'text-slate-500'}`}>
                  {profile.colorblindMode ? '開啟' : '關閉'}
                </span>
              </button>
              <button
                type="button"
                onClick={() => onUpdatePrefs({ floatingJoystick: !profile.floatingJoystick })}
                aria-pressed={profile.floatingJoystick}
                className="bg-[#101620] hover:bg-[#162030] border border-slate-800 p-3 flex items-center justify-between cursor-pointer"
              >
                <span className="text-slate-200 font-semibold">行動端動態搖桿</span>
                <span className={`font-mono font-bold ${profile.floatingJoystick ? 'text-amber-400' : 'text-slate-500'}`}>
                  {profile.floatingJoystick ? '開啟' : '關閉'}
                </span>
              </button>
            </div>
          </section>

          <section className="bg-[#0c1118] border border-slate-800 p-4 flex flex-col gap-3">
            <div>
              <h3 className="text-sm font-bold text-slate-100">本機存檔匯出與還原</h3>
              <p className="text-xs text-slate-400 mt-1">
                可將目前的信用點、武器與護甲強化、強化樹與 96 項里程碑進度匯出為 JSON 備份，或於更換裝置時貼上還原。
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyExport}
                className="px-3.5 py-2 bg-[#161f2b] hover:bg-[#1f2c3d] border border-slate-700 text-slate-100 text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition-colors"
              >
                <IconDownload className="w-3.5 h-3.5 text-amber-400" />
                <span>複製存檔 JSON</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadExport}
                className="px-3.5 py-2 bg-[#161f2b] hover:bg-[#1f2c3d] border border-slate-700 text-slate-100 text-xs font-semibold cursor-pointer flex items-center gap-1.5 transition-colors"
              >
                <IconDownload className="w-3.5 h-3.5 text-sky-400" />
                <span>下載 .json 備份</span>
              </button>
            </div>

            <textarea
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              aria-label="貼上先前匯出的存檔 JSON 字串以還原進度"
              placeholder="在此貼上先前匯出的存檔 JSON 字串以還原進度..."
              rows={4}
              className="w-full bg-[#090d12] border border-slate-700 p-2.5 text-xs font-mono text-slate-200 focus:outline-none focus:border-amber-500"
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={handleImportSubmit}
                className="px-4 py-2 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer flex items-center gap-1.5 transition-colors"
              >
                <IconUpload className="w-3.5 h-3.5" />
                <span>匯入並覆寫目前存檔</span>
              </button>

              {!confirmReset ? (
                <button
                  type="button"
                  onClick={() => setConfirmReset(true)}
                  className="px-3 py-2 bg-[#1a1215] hover:bg-[#2a171c] border border-red-800/70 text-red-300 text-xs font-semibold cursor-pointer transition-colors"
                >
                  重置全部存檔
                </button>
              ) : (
                <div className="flex items-center gap-2 bg-red-950/70 border border-red-600 px-3 py-1.5 text-xs">
                  <span className="text-red-200">確定清除所有進度？</span>
                  <button
                    type="button"
                    onClick={() => {
                      onResetProfile();
                      setConfirmReset(false);
                      setImportText('');
                      setSaveMessage({ ok: true, text: '已重置為初始幸存者檔案。' });
                    }}
                    className="px-2 py-0.5 bg-red-600 hover:bg-red-500 text-white font-bold cursor-pointer"
                  >
                    確認重置
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmReset(false)}
                    className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                  >
                    取消
                  </button>
                </div>
              )}
            </div>

            {saveMessage && (
              <div
                className={`px-3 py-2 text-xs border ${
                  saveMessage.ok
                    ? 'bg-lime-950/40 border-lime-700/60 text-lime-300'
                    : 'bg-red-950/40 border-red-700/60 text-red-300'
                }`}
              >
                {saveMessage.text}
              </div>
            )}
          </section>
        </div>
      )}
      </div>
    </div>
  );
};

function SubTabBtn({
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
      aria-pressed={active}
      className={`px-3 py-1.5 text-xs font-semibold border cursor-pointer transition-colors flex items-center gap-1.5 ${
        active
          ? 'bg-amber-600 border-amber-500 text-slate-950'
          : 'bg-[#121821] border-slate-800 text-slate-300 hover:border-slate-600'
      }`}
    >
      {children}
    </button>
  );
}

function FilterChip({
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
      aria-pressed={active}
      className={`px-2.5 py-1 text-[11px] font-medium border cursor-pointer transition-colors ${
        active
          ? 'bg-slate-200 border-slate-200 text-slate-950 font-bold'
          : 'bg-[#11161f] border-slate-800 text-slate-400 hover:text-slate-200'
      }`}
    >
      {children}
    </button>
  );
}

function StatCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="bg-[#0c1118] border border-slate-800 p-3">
      <div className="text-[11px] text-slate-400">{label}</div>
      <div className="font-mono tabular-nums text-base font-bold text-slate-100 mt-1">{value}</div>
    </div>
  );
}
