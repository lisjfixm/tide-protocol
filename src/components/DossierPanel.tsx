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
import { DIFFICULTIES, REGION_MAP, REGIONS } from '../game/data/regions';
import type { MilestoneCategory } from '../game/data/types';
import { exportProfileJson, type MetaProfile } from '../game/logic/metaStore';
import { IconCredit, IconDownload, IconTrophy, IconUpload } from './Icons';

type DossierSubTab = 'milestones' | 'codex' | 'saves';
type MilestoneFilter = 'all' | 'claimable' | 'active' | 'claimed';

interface DossierPanelProps {
  profile: MetaProfile;
  onClaimMilestone: (milestoneId: string) => void;
  onClaimAllMilestones: () => void;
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
  onImportProfile,
  onResetProfile,
}) => {
  const [subTab, setSubTab] = useState<DossierSubTab>('milestones');
  const [catFilter, setCatFilter] = useState<MilestoneCategory | 'all'>('all');
  const [statusFilter, setStatusFilter] = useState<MilestoneFilter>('all');
  const [importText, setImportText] = useState('');
  const [saveMessage, setSaveMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const milestones = useMemo(() => evaluateMilestones(profile), [profile]);
  const completedCount = useMemo(() => milestones.filter((m) => m.completed).length, [milestones]);
  const claimableList = useMemo(() => milestones.filter((m) => m.claimable), [milestones]);
  const claimableCR = useMemo(
    () => claimableList.reduce((sum, m) => sum + m.rewardCR, 0),
    [claimableList],
  );

  const filteredMilestones = useMemo(() => {
    return milestones.filter((m) => {
      if (catFilter !== 'all' && m.category !== catFilter) return false;
      if (statusFilter === 'claimable' && !m.claimable) return false;
      if (statusFilter === 'active' && (m.completed || m.claimed)) return false;
      if (statusFilter === 'claimed' && !m.claimed) return false;
      return true;
    });
  }, [milestones, catFilter, statusFilter]);

  const bossCodex = useMemo(() => {
    const list: { regionName: string; wave: number; bossId: string; name: string; codeName: string; summary: string }[] = [];
    for (const r of REGIONS) {
      for (const b of r.bosses) {
        list.push({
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
    <div className="flex flex-col gap-4">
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
          <SubTabBtn active={subTab === 'saves'} onClick={() => setSubTab('saves')}>
            <span>生涯與存檔</span>
          </SubTabBtn>
        </div>

        {subTab === 'milestones' && claimableList.length > 0 && (
          <button
            type="button"
            data-testid="claim-all-milestones"
            onClick={onClaimAllMilestones}
            className="px-3.5 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-xs font-mono tabular-nums cursor-pointer transition-colors flex items-center gap-1.5"
          >
            <IconCredit className="w-3.5 h-3.5" />
            <span>一鍵領取全部 ({claimableList.length}) · +{claimableCR.toLocaleString()} CR</span>
          </button>
        )}
      </div>

      {/* ==================== 子頁籤 A：96 項戰術里程碑 ==================== */}
      {subTab === 'milestones' && (
        <div className="flex flex-col gap-3.5">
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
            <div className="bg-[#0c1118] border border-slate-800 p-6 text-center text-xs text-slate-400">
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
              {bossCodex.map((b, idx) => (
                <div key={`${b.bossId}-${idx}`} className="bg-[#11151d] border border-red-900/50 p-3.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>{b.regionName}</span>
                    <span className="font-mono text-red-300">第 {b.wave} 尸潮</span>
                  </div>
                  <div className="text-sm font-bold text-slate-100 mt-1">
                    {b.name}
                    <span className="font-mono text-[11px] text-slate-500 ml-1.5">{b.codeName}</span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed mt-1.5">{b.summary}</p>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* ==================== 子頁籤 C：生涯統計與存檔管理 ==================== */}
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
                        <td className="py-1.5 pr-3">{run.kills.toLocaleString()}</td>
                        <td className="py-1.5 pr-3">{run.damageDealt.toLocaleString()}</td>
                        <td className="py-1.5 text-slate-400">{run.timestamp}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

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
