/**
 * 《潮蝕協議》專業戰區作戰部署簡報介面（對齊 GDD 第 7–8 章全部 8 張淪陷區域與難度）
 * 左側：八大戰區戰略階梯（含地表都市／地下封閉標識、壓制狀態與尸潮數）
 * 右側：戰區地形簡報圖（純 inline SVG 戰術俯視藍圖）、邊界威脅與環境詳情、難度倍率矩陣、首領情報與一鍵部署
 */
import React from 'react';
import { computeChallengeMultiplier, getActiveChallenges, getAvailableChallenges } from '../game/data/challenges';
import { SUPPLY_CHESTS } from '../game/data/equipment';
import { DIFFICULTIES, REGIONS } from '../game/data/regions';
import type { ChestTier, DifficultyId, RegionDef } from '../game/data/types';
import type { MetaProfile } from '../game/logic/metaStore';
import { CornerBrackets } from './TacticalGlyphs';

interface RegionSelectPanelProps {
  profile: MetaProfile;
  onSelectRegion: (regionId: string, difficulty: DifficultyId) => void;
  onToggleChallenge: (challengeId: string) => void;
  onDeploy: () => void;
  onGoToTree: () => void;
}

const HAZARD_META: Record<
  RegionDef['hazardType'],
  { label: string; color: string; shortDesc: string }
> = {
  mist: { label: '邊緣灰霧感染帶', color: '#94a3b8', shortDesc: '跨線持續掉血逼退' },
  drop: { label: '高空墜落缺口', color: '#f97316', shortDesc: '踏空墜落即刻重創' },
  water: { label: '深水缺氧區', color: '#38bdf8', shortDesc: '水阻減速並窒息扣血' },
  toxin_fog: { label: '灰綠毒霾封鎖帶', color: '#a3e635', shortDesc: '持續中毒與機動減速' },
  lava_crack: { label: '地熱熔岩裂槽', color: '#ef4444', shortDesc: '跌入裂槽高溫灼燒' },
  abyss: { label: '晶巢深淵裂隙', color: '#c084fc', shortDesc: '邊緣失足即刻墜亡' },
};

/** 戰區環境分類圖示（純 inline SVG：都市摩天樓 vs 地下隧道） */
function BiomeGlyph({ indoor, className = 'w-3.5 h-3.5' }: { indoor: boolean; className?: string }) {
  if (!indoor) {
    return (
      <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className={className}>
        <path d="M3 17V7h4v10M8 17V3h5v14M14 17V9h3v8M1.5 17h17" />
        <path d="M10 6h1M10 9h1M10 12h1" strokeLinecap="square" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" className={className}>
      <path d="M2.5 17V9.5a7.5 7.5 0 0 1 15 0V17" />
      <path d="M6 17v-6.5a4 4 0 0 1 8 0V17" opacity="0.65" />
      <path d="M1.5 17h17" />
    </svg>
  );
}

/** 戰區地形俯視戰術藍圖（純 inline SVG，依 GDD 格數、開闊度與邊界類型即時生成） */
function TacticalSectorBlueprint({ region }: { region: RegionDef }) {
  const hazard = HAZARD_META[region.hazardType];
  const aspect = region.gridWidth / Math.max(1, region.gridDepth);
  const boxW = aspect >= 1 ? 136 : Math.round(136 * aspect);
  const boxH = aspect >= 1 ? Math.round(92 / aspect) : 92;
  const rx = (220 - boxW) / 2;
  const ry = (158 - boxH) / 2 + 4;

  // 依據區域索引確定性繪製示意掩體點位（避開中心出生點）
  const obsMarkers: { x: number; y: number; w: number; h: number }[] = [];
  const count = Math.min(14, Math.max(5, Math.round(region.obstacleCount / 2)));
  const centerY = ry + boxH / 2;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + region.index * 0.45;
    const dist = 0.27 + ((i * 19 + region.index * 7) % 10) * 0.017;
    const ox = 110 + Math.cos(angle) * (boxW * dist);
    const oy = centerY + Math.sin(angle) * (boxH * dist);
    obsMarkers.push({
      x: ox - 4,
      y: oy - 3,
      w: i % 2 === 0 ? 9 : 6,
      h: i % 2 === 0 ? 5 : 7,
    });
  }

  return (
    <div className="panel-enter relative bg-[#080c11] border border-slate-800 p-3 flex flex-col gap-2">
      <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
        <span>SECTOR-{String(region.index).padStart(2, '0')} TOPOGRAPHY</span>
        <span style={{ color: hazard.color }}>{hazard.label}</span>
      </div>
      <svg viewBox="0 0 220 158" className="w-full h-[140px] block">
        <defs>
          <pattern id={`grid-${region.id}`} width="14" height="14" patternUnits="userSpaceOnUse">
            <path d="M 14 0 L 0 0 0 14" fill="none" stroke="#1e293b" strokeWidth="0.6" />
          </pattern>
        </defs>
        <rect x="0" y="0" width="220" height="158" fill={`url(#grid-${region.id})`} />

        {/* 外圍軟邊界危險帶 */}
        <rect
          x={rx - 9}
          y={ry - 9}
          width={boxW + 18}
          height={boxH + 18}
          fill={hazard.color}
          fillOpacity="0.09"
          stroke={hazard.color}
          strokeOpacity="0.45"
          strokeWidth="1"
          strokeDasharray="4 3"
        />

        {/* 可作戰區域框線 */}
        <rect
          x={rx}
          y={ry}
          width={boxW}
          height={boxH}
          fill={region.palette.groundPrimary}
          fillOpacity="0.48"
          stroke={region.palette.accentGlow}
          strokeWidth="1.6"
        />

        {/* 區域掩體示意 */}
        {obsMarkers.map((m, idx) => (
          <rect
            key={idx}
            x={m.x}
            y={m.y}
            width={m.w}
            height={m.h}
            fill="#64748b"
            fillOpacity="0.72"
            stroke="#0f172a"
            strokeWidth="0.7"
          />
        ))}

        {/* 中央出生安全區 */}
        <circle
          cx="110"
          cy={centerY}
          r="12"
          fill="none"
          stroke="#94a3b8"
          strokeWidth="1"
          strokeDasharray="2 2"
        />
        <circle cx="110" cy={centerY} r="3" fill="#f59e0b" />

        {/* 尺寸標尺 */}
        <text x="110" y={Math.max(14, ry - 15)} textAnchor="middle" fill="#cbd5e1" fontSize="9" fontFamily="monospace">
          {region.gridWidth} 格
        </text>
        <text
          x={Math.max(14, rx - 16)}
          y={centerY + 3}
          textAnchor="middle"
          fill="#cbd5e1"
          fontSize="9"
          fontFamily="monospace"
          transform={`rotate(-90 ${Math.max(14, rx - 16)} ${centerY + 3})`}
        >
          {region.gridDepth} 格
        </text>
      </svg>

      {/* 開闊度與掩體密度指標列 */}
      <div className="grid grid-cols-3 gap-2 pt-1.5 border-t border-slate-800/80 text-[11px] font-mono tabular-nums">
        <div className="flex flex-col">
          <span className="text-slate-500 font-sans">開闊比例</span>
          <span className="text-slate-100 font-bold">{region.openRatioPct}%</span>
        </div>
        <div className="flex flex-col">
          <span className="text-slate-500 font-sans">掩體總數</span>
          <span className="text-slate-100 font-bold">{region.obstacleCount} 處</span>
        </div>
        <div className="flex flex-col">
          <span className="text-slate-500 font-sans">防線波數</span>
          <span className="text-amber-300 font-bold">{region.targetWaves} 尸潮</span>
        </div>
      </div>
    </div>
  );
}

export const RegionSelectPanel: React.FC<RegionSelectPanelProps> = ({
  profile,
  onSelectRegion,
  onToggleChallenge,
  onDeploy,
  onGoToTree,
}) => {
  const selectedRegion =
    REGIONS.find((r) => r.id === profile.selectedRegionId) ?? REGIONS[0];
  const diff = DIFFICULTIES[profile.selectedDifficulty] ?? DIFFICULTIES.normal;
  const sandboxUnlocked = profile.unlockedSkillIds.includes('sys_sandbox');

  const availableChallenges = getAvailableChallenges(selectedRegion.id);
  const activeChallengeIds = getActiveChallenges(profile.activeChallengeIds, selectedRegion.id).map((c) => c.id);
  // 與引擎結算同源（共用 computeChallengeMultiplier），避免預估與實發漂移
  const challengeMultiplier = computeChallengeMultiplier(activeChallengeIds, selectedRegion.id);
  const projectedCredits = Math.round(selectedRegion.baseCredits * diff.multiplier);
  const projectedChests = Object.entries(selectedRegion.baseChests).map(([tier, qty]) => ({
    tier: tier as ChestTier,
    name: SUPPLY_CHESTS[tier as ChestTier].name,
    qty: Math.round((qty ?? 0) * diff.multiplier),
  }));

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[340px_1fr] gap-4 min-h-full">
      {/* 左側：八大戰區戰略階梯 */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between px-1 pb-1.5 border-b border-slate-800">
          <span className="text-xs font-bold tracking-wider text-slate-200">
            淪陷戰區清單（{profile.clearedRegions.length} / {REGIONS.length} 已壓制）
          </span>
          <span className="text-[11px] font-mono text-slate-500">即時同步 3D 實景</span>
        </div>

        <div className="flex flex-col gap-1.5">
          {REGIONS.map((r, idx) => {
            const active = r.id === selectedRegion.id;
            const cleared = profile.clearedRegions.includes(r.id);
          const nightmareCleared = (profile.lifetimeStats.clearedNightmareRegions ?? []).includes(r.id);
          const bestWave = profile.regionBestWave?.[r.id] ?? 0;
            const isUrban = !r.palette.indoor;
            return (
              <button
                key={r.id}
                type="button"
                aria-pressed={active}
                data-testid={`region-card-${r.id}`}
                onClick={() => onSelectRegion(r.id, profile.selectedDifficulty)}
                style={{ animationDelay: `${idx * 35}ms` }}
                className={`animate-card-deal relative text-left px-3.5 py-2.5 border transition-colors cursor-pointer flex items-center justify-between gap-3 ${
                  active
                    ? 'bg-[#17212e] border-amber-500'
                    : 'bg-[#10161f] border-slate-800/90 hover:border-slate-600 hover:bg-[#141c27]'
                }`}
              >
                <div
                  className="absolute inset-y-0 left-0 w-[3px]"
                  style={{ backgroundColor: active ? '#f59e0b' : r.palette.accentGlow }}
                />
                <div className="flex items-center gap-2.5 min-w-0 pl-1">
                  <span className="font-mono text-xs font-bold text-slate-500 shrink-0">
                    0{r.index}
                  </span>
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-100 truncate">
                        {r.name}
                      </span>
                      {cleared && (
                        <span className="text-[10px] font-bold text-lime-400 shrink-0">
                          已壓制
                        </span>
                      )}
                      {nightmareCleared && (
                        <span className="px-1 py-0.2 text-[9px] font-bold bg-rose-950/80 border border-rose-500/60 text-rose-300 shrink-0">
                          噩夢
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400 mt-0.5">
                      <BiomeGlyph indoor={r.palette.indoor} className="w-3 h-3 shrink-0" />
                      <span>{isUrban ? '地表都市' : '地下封閉'}</span>
                      <span className="text-slate-600">·</span>
                      <span className="font-mono tabular-nums">
                        {bestWave > 0 ? `W${bestWave}/${r.targetWaves}` : `${r.targetWaves} 尸潮`}
                      </span>
                    </div>
                  </div>
                </div>

                <div className="text-right font-mono tabular-nums shrink-0">
                  <div className="text-xs font-bold text-amber-300">
                    {Math.round(r.baseCredits * diff.multiplier)} CR
                  </div>
                  <div className="text-[10px] text-slate-500">
                    {r.gridWidth}×{r.gridDepth}
                  </div>
                </div>

                {/* 底部 2px 推進進度微條 */}
                {bestWave > 0 && (
                  <div className="absolute bottom-0 left-[3px] right-0 h-[2px] bg-slate-900">
                    <div
                      className="h-full"
                      style={{
                        width: `${Math.min(100, Math.round((bestWave / Math.max(1, r.targetWaves)) * 100))}%`,
                        backgroundColor: cleared ? '#84cc16' : '#f59e0b',
                      }}
                    />
                  </div>
                )}
              </button>
            );
          })}
        </div>

        {/* GDD 3.6 模擬場模式節點狀態條 */}
        <div className="mt-1 p-3 bg-[#0c1118] border border-slate-800 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
              <span>模擬場模式</span>
              <span className={`text-[10px] font-mono ${sandboxUnlocked ? 'text-lime-400' : 'text-slate-500'}`}>
                {sandboxUnlocked ? '已解鎖' : '待強化樹解鎖'}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 mt-0.5">
              需於強化樹偵測脈絡啟用「模擬場模式」節點
            </p>
          </div>
          {!sandboxUnlocked && (
            <button
              type="button"
              onClick={onGoToTree}
              className="px-2.5 py-1.5 bg-[#151d28] hover:bg-[#1e2938] border border-slate-700 text-[11px] font-semibold text-cyan-300 cursor-pointer shrink-0 transition-colors"
            >
              前往強化樹
            </button>
          )}
        </div>
      </div>

      {/* 右側：選定戰區戰術作戰簡報 */}
      <div className="relative bg-[#10161e] border border-slate-800 p-4 sm:p-5 flex flex-col gap-4">
        <CornerBrackets color={selectedRegion.palette.accentGlow} />

        {/* 標頭與難度切換 */}
        <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-slate-800">
          <div>
            <div className="flex items-center gap-2 text-xs text-slate-400">
              <span className="font-mono text-amber-400 font-bold">
                SECTOR 0{selectedRegion.index}
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1">
                <BiomeGlyph indoor={selectedRegion.palette.indoor} className="w-3.5 h-3.5" />
                {selectedRegion.palette.indoor ? '地下封閉環境' : '地表都市廢墟（含遠距高樓與邊緣灰霧）'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 mt-1">
              <h2 className="text-xl font-black text-slate-100 tracking-wide">
                {selectedRegion.name}
              </h2>
              {(() => {
                const threatLevel = Math.min(
                  5,
                  Math.max(1, Math.ceil(selectedRegion.index / 2) + (diff.multiplier >= 2 ? 1 : 0)),
                );
                const threatColor =
                  threatLevel >= 5 ? '#ef4444' : threatLevel >= 3 ? '#f59e0b' : '#84cc16';
                return (
                  <div className="inline-flex items-center gap-1.5 px-2 py-0.5 bg-[#090d12] border border-slate-800">
                    <span className="text-[10px] font-mono text-slate-400">威脅等級</span>
                    <div className="flex items-center gap-0.5" aria-label={`威脅等級 ${threatLevel} / 5`}>
                      {Array.from({ length: 5 }).map((_, i) => (
                        <span
                          key={i}
                          className="w-2.5 h-1.5 block"
                          style={{ backgroundColor: i < threatLevel ? threatColor : '#1e293b' }}
                        />
                      ))}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="flex items-center gap-1 bg-[#090d12] p-1 border border-slate-800">
            {(['normal', 'hard', 'nightmare'] as DifficultyId[]).map((dId) => {
              const d = DIFFICULTIES[dId];
              const active = profile.selectedDifficulty === dId;
              return (
                <button
                  key={dId}
                  type="button"
                  aria-pressed={active}
                  data-testid={`difficulty-${dId}`}
                  onClick={() => onSelectRegion(selectedRegion.id, dId)}
                  className={`px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-amber-600 text-slate-950'
                      : 'text-slate-300 hover:text-white hover:bg-[#171f2b]'
                  }`}
                >
                  {d.name} {d.multiplier}x
                </button>
              );
            })}
          </div>
        </div>

        {/* 上半部：戰術地形藍圖 + 環境情報摘要 */}
        <div className="grid grid-cols-1 xl:grid-cols-[260px_1fr] gap-4">
          <TacticalSectorBlueprint region={selectedRegion} />

          <div className="flex flex-col gap-2.5 text-xs">
            <IntelRow label="地形特徵" value={selectedRegion.terrainSummary} />
            <IntelRow label="場景要素" value={selectedRegion.sceneryNotes} />
            <IntelRow label="遠景氛圍" value={selectedRegion.vistaNotes} />
            <IntelRow
              label="邊界威脅"
              value={selectedRegion.boundaryNotes}
              accentColor={HAZARD_META[selectedRegion.hazardType].color}
            />
          </div>
        </div>

        {/* 首領威脅情報 */}
        <div className="flex flex-col gap-2">
          <div className="text-xs font-bold text-slate-300 tracking-wider">
            區域首領攔截情報
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {selectedRegion.bosses.map((b) => (
              <div
                key={`${b.wave}-${b.bossId}`}
                className="bg-[#0c1118] border border-red-900/50 p-3 flex flex-col gap-1"
              >
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-sm font-bold text-red-300">{b.name}</span>
                  <span className="font-mono text-[11px] text-amber-300 font-bold">
                    第 {b.wave} 尸潮
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">{b.summary}</p>
              </div>
            ))}
          </div>
        </div>

        {/* GDD 11.5 挑戰修飾符（本原型已完整實作效果者） */}
        <div className="flex flex-col gap-2" data-testid="challenge-modifiers">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-300 tracking-wider">
              挑戰修飾符（可自選疊加）
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              總掉落倍率{' '}
              <b className={challengeMultiplier > 1 ? 'text-amber-300' : challengeMultiplier < 1 ? 'text-sky-300' : 'text-slate-300'}>
                ×{challengeMultiplier.toFixed(2)}
              </b>
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {availableChallenges.map((c) => {
              const active = activeChallengeIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={active}
                  data-testid={`challenge-${c.id}`}
                  onClick={() => onToggleChallenge(c.id)}
                  className={`text-left p-2.5 border cursor-pointer transition-colors ${
                    active
                      ? c.negative
                        ? 'bg-sky-950/60 border-sky-500/70'
                        : 'bg-amber-950/50 border-amber-500/70'
                      : 'bg-[#0c1118] border-slate-800 hover:border-slate-600'
                  }`}
                >
                  <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs font-bold text-slate-100">
                      {c.name}
                      <span className="font-mono text-[10px] text-slate-500 ml-1.5">{c.codeName}</span>
                    </span>
                    <span className={`font-mono text-[11px] font-bold shrink-0 ${c.negative ? 'text-sky-300' : 'text-amber-300'}`}>
                      ×{c.multiplier}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">{c.description}</p>
                </button>
              );
            })}
          </div>
          <p className="text-[10px] text-slate-500 leading-relaxed">
            僅列出已完整實作的 GDD 11.5 修飾符；未收錄項（第一人稱、追獵者、半副身手、無限氧氣）待後續版本實作，不臆造效果。
          </p>
        </div>

        {/* 難度威脅係數與預期結算收益 + 立即部署 CTA */}
        <div className="mt-auto pt-3.5 border-t border-slate-800 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-col gap-1">
            <div className="flex flex-wrap items-center gap-3 text-xs font-mono tabular-nums">
              <span className="text-slate-400 font-sans">
                {diff.name}難度係數：
              </span>
              <span className="text-slate-200">感染者結構值 ×{diff.enemyHpMult}</span>
              <span className="text-slate-600">·</span>
              <span className="text-red-300">敵方傷害 ×{diff.enemyDmgMult}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2.5 text-xs font-mono tabular-nums">
              <span className="text-amber-300 font-bold">
                通關預估 +{Math.round(projectedCredits * challengeMultiplier).toLocaleString()} CR
                {Math.abs(challengeMultiplier - 1) > 1e-6 && (
                  <span className="text-slate-400 font-normal">（含挑戰倍率）</span>
                )}
              </span>
              <span className="text-slate-600">·</span>
              <span className="text-slate-200">
                {projectedChests.map((c) => `${c.name} ×${c.qty}`).join(' / ')}
              </span>
            </div>
          </div>

          <button
            type="button"
            data-testid="region-deploy-cta"
            onClick={onDeploy}
            className="tactical-cut px-6 py-2.5 bg-[#d97706] hover:bg-[#ea8c1a] active:bg-[#b45309] text-slate-950 font-bold text-sm tracking-wider cursor-pointer transition-colors shrink-0"
          >
            部署至 {selectedRegion.name}
          </button>
        </div>
      </div>
    </div>
  );
};

function IntelRow({
  label,
  value,
  accentColor,
}: {
  label: string;
  value: string;
  accentColor?: string;
}) {
  return (
    <div className="bg-[#0b1016] border border-slate-800/80 px-3 py-2 flex flex-col gap-0.5">
      <span
        className="text-[11px] font-bold tracking-wider"
        style={{ color: accentColor ?? '#94a3b8' }}
      >
        {label}
      </span>
      <span className="text-slate-200 leading-relaxed">{value}</span>
    </div>
  );
}
