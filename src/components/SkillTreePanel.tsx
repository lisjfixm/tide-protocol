/**
 * 《潮蝕協議》真正的空間互動長期強化樹（GDD 第 3 章）
 * 連續 2D 藍圖畫布：支援拖曳平移、滾輪／按鈕縮放、節點電路連線、點擊檢視與立即解鎖
 * 絕非分頁列表；中心樞紐向四面輻射展開完整 71 節點與 4 座 GDD 3.7〔待補〕子樹端點
 */
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SKILL_NODE_MAP } from '../game/data/skillTree';
import type { MetaProfile } from '../game/logic/metaStore';
import {
  BRANCH_ACCENT,
  buildSkillTreeGraph,
  type SpatialTreeNode,
} from '../game/logic/skillTreeLayout';

interface SkillTreePanelProps {
  profile: MetaProfile;
  onUnlockSkill: (nodeId: string) => void;
}

const RANK_EXTRACT = /\s+(I|II|III|IV|V|VI|VII|VIII|IX|X)$/;

function getShortRank(name: string): string {
  const m = name.match(RANK_EXTRACT);
  return m ? m[1] : '';
}

/** 依節點屬性組別繪製高辨識度內嵌 SVG 圖示（零 Emoji） */
function SkillNodeIcon({ group, color, className = 'w-5 h-5' }: { group: string; color: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.9" strokeLinecap="square" className={className} aria-hidden="true">
      {group === '中心樞紐' && (
        <>
          <polygon points="12,2 20,7 20,17 12,22 4,17 4,7" fill={color} fillOpacity="0.18" />
          <circle cx="12" cy="12" r="3.2" fill={color} />
        </>
      )}
      {group === '輸出' && (
        <>
          <path d="M19 5L9 15" />
          <path d="M14 5h5v5" />
          <path d="M7 13l4 4" />
          <path d="M5 19l3-3" />
        </>
      )}
      {group === '武器槽' && (
        <>
          <rect x="3" y="4" width="7" height="7" fill={color} fillOpacity="0.2" />
          <rect x="14" y="4" width="7" height="7" fill={color} fillOpacity="0.2" />
          <rect x="3" y="13" width="7" height="7" />
          <line x1="17.5" y1="13.5" x2="17.5" y2="19.5" />
          <line x1="14.5" y1="16.5" x2="20.5" y2="16.5" />
        </>
      )}
      {(group === '暴擊率' || group === '暴擊傷害') && (
        <>
          <circle cx="12" cy="12" r="6.5" />
          <line x1="12" y1="2.5" x2="12" y2="6.5" />
          <line x1="12" y1="17.5" x2="12" y2="21.5" />
          <line x1="2.5" y1="12" x2="6.5" y2="12" />
          <line x1="17.5" y1="12" x2="21.5" y2="12" />
          <circle cx="12" cy="12" r="2" fill={color} />
        </>
      )}
      {group === '射速' && (
        <polygon points="13,2 5,13 11,13 10,22 19,11 13,11" fill={color} fillOpacity="0.2" />
      )}
      {group === '攻擊範圍' && (
        <>
          <circle cx="12" cy="12" r="8.5" strokeDasharray="3 2.5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="12" cy="12" r="1.4" fill={color} />
        </>
      )}
      {group === '攻擊體型' && (
        <>
          <polyline points="15,4 20,4 20,9" />
          <polyline points="9,20 4,20 4,15" />
          <line x1="20" y1="4" x2="13.5" y2="10.5" />
          <line x1="4" y1="20" x2="10.5" y2="13.5" />
        </>
      )}
      {group === '結構值' && (
        <>
          <path d="M12 3L4.5 6.5V12C4.5 16.8 7.7 20.1 12 21.5C16.3 20.1 19.5 16.8 19.5 12V6.5L12 3Z" fill={color} fillOpacity="0.16" />
          <line x1="12" y1="8.5" x2="12" y2="15.5" />
          <line x1="8.5" y1="12" x2="15.5" y2="12" />
        </>
      )}
      {group === '鍍層' && (
        <>
          <path d="M12 3L4.5 6.5V12C4.5 16.8 7.7 20.1 12 21.5C16.3 20.1 19.5 16.8 19.5 12V6.5L12 3Z" fill={color} fillOpacity="0.22" />
          <path d="M12 7L8 8.8V12C8 14.6 9.8 16.4 12 17.2" strokeWidth="1.4" />
        </>
      )}
      {group === '反蝕' && (
        <>
          <polygon points="12,3 15,9 21,9 16,13 18,20 12,16 6,20 8,13 3,9 9,9" fill={color} fillOpacity="0.18" />
        </>
      )}
      {(group === '修復掉落' || group === '自癒速率' || group === '汲取') && (
        <>
          <polyline points="3,12 7.5,12 10,6.5 14,17.5 16.5,12 21,12" />
        </>
      )}
      {group === '機動速度' && (
        <>
          <polyline points="5,17 12,12 5,7" />
          <polyline points="12,17 19,12 12,7" />
        </>
      )}
      {group === '跳躍力' && (
        <>
          <polyline points="6,13 12,6 18,13" />
          <line x1="12" y1="6" x2="12" y2="19" />
          <line x1="6" y1="20" x2="18" y2="20" />
        </>
      )}
      {group === '模組偵測' && (
        <>
          <path d="M2.5 12S6 6.5 12 6.5 21.5 12 21.5 12 18 17.5 12 17.5 2.5 12 2.5 12Z" fill={color} fillOpacity="0.15" />
          <circle cx="12" cy="12" r="2.8" fill={color} />
        </>
      )}
      {group === '系統解鎖' && (
        <>
          <polygon points="12,3 20,7.5 20,16.5 12,21 4,16.5 4,7.5" fill={color} fillOpacity="0.16" />
          <rect x="9.5" y="9.5" width="5" height="5" fill={color} />
        </>
      )}
      {group === '待補子樹' && (
        <>
          <rect x="4" y="4" width="16" height="16" strokeDasharray="3 2" />
          <line x1="9" y1="12" x2="15" y2="12" />
        </>
      )}
    </svg>
  );
}

/** 生成俐落直角轉折電路路徑（從父節點連向子節點） */
function buildCircuitPath(x1: number, y1: number, x2: number, y2: number): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dx) < 2 || Math.abs(dy) < 2) {
    return `M ${x1} ${y1} L ${x2} ${y2}`;
  }
  // 優雅 45° / 轉折電路導線
  const midY = y1 + dy * 0.5;
  return `M ${x1} ${y1} L ${x1} ${midY} L ${x2} ${midY} L ${x2} ${y2}`;
}

export const SkillTreePanel: React.FC<SkillTreePanelProps> = ({
  profile,
  onUnlockSkill,
}) => {
  const graph = useMemo(() => buildSkillTreeGraph(), []);
  const [searchQuery, setSearchQuery] = useState('');
  const [showTreeBonus, setShowTreeBonus] = useState(false);
  const unlockedSet = useMemo(
    () => new Set(profile.unlockedSkillIds),
    [profile.unlockedSkillIds],
  );

  const totalInvestedCR = useMemo(() => {
    let sum = 0;
    for (const id of profile.unlockedSkillIds) {
      const n = SKILL_NODE_MAP[id];
      if (n && n.costCR !== null) sum += n.costCR;
    }
    return sum;
  }, [profile.unlockedSkillIds]);

  const searchMatches = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return graph.nodes.filter((n) => {
      const name = (n.node?.name ?? n.pendingSubtree?.name ?? '').toLowerCase();
      const grp = (n.node?.group ?? '').toLowerCase();
      const eff = (n.node?.effectLabel ?? n.pendingSubtree?.direction ?? '').toLowerCase();
      return name.includes(q) || grp.includes(q) || eff.includes(q);
    });
  }, [searchQuery, graph.nodes]);
  const coreUnlocked = unlockedSet.has('core_hub');

  // 相機平移與縮放（初始居中於核心樞紐 (0, 0)，呈現完整四向展開氣勢）
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [zoom, setZoom] = useState<number>(0.76);
  const [selectedId, setSelectedId] = useState<string>(() =>
    coreUnlocked ? 'dmg_1' : 'core_hub',
  );
  const [dragging, setDragging] = useState(false);

  const viewportRef = useRef<HTMLDivElement | null>(null);
  const dragStateRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    originPanX: number;
    originPanY: number;
    moved: boolean;
  }>({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    originPanX: 0,
    originPanY: 0,
    moved: false,
  });

  // 統計目前已啟用的永久強化總計
  const summaryTags = useMemo(() => {
    const hi: Record<string, number> = {};
    for (const id of profile.unlockedSkillIds) {
      const d = SKILL_NODE_MAP[id]?.statDelta;
      if (!d) continue;
      if (d.damagePct) hi.dmg = Math.max(hi.dmg ?? 0, d.damagePct);
      if (d.weaponSlots) hi.slots = Math.max(hi.slots ?? 3, d.weaponSlots);
      if (d.maxHealthPct) hi.hp = Math.max(hi.hp ?? 0, d.maxHealthPct);
      if (d.armor) hi.armor = Math.max(hi.armor ?? 0, d.armor);
      if (d.moveSpeedPct) hi.spd = Math.max(hi.spd ?? 0, d.moveSpeedPct);
      if (d.attackSpeedPct) hi.aspd = Math.max(hi.aspd ?? 0, d.attackSpeedPct);
      if (d.probeLuck) hi.luck = Math.max(hi.luck ?? 0, d.probeLuck);
    }
    const items: string[] = [];
    if (hi.dmg) items.push(`輸出 +${hi.dmg}%`);
    if (hi.slots) items.push(`武器槽 ${hi.slots}`);
    if (hi.hp) items.push(`結構值 +${hi.hp}%`);
    if (hi.armor) items.push(`鍍層 +${hi.armor}%`);
    if (hi.aspd) items.push(`射速 +${hi.aspd}%`);
    if (hi.spd) items.push(`機動 +${hi.spd}%`);
    if (hi.luck) items.push(`偵測度 +${hi.luck}%`);
    return items;
  }, [profile.unlockedSkillIds]);

  const totalBuyableNodes = useMemo(
    () => graph.nodes.filter((n) => n.node && n.node.costCR !== null).length,
    [graph.nodes],
  );

  const selectedNode: SpatialTreeNode =
    graph.nodeMap[selectedId] ?? graph.nodeMap.core_hub;

  const focusWorldPoint = (wx: number, wy: number, targetZoom?: number) => {
    const z = targetZoom ?? zoom;
    setZoom(z);
    setPan({ x: -wx * z, y: -wy * z });
  };

  const handleFitAll = () => {
    const vp = viewportRef.current;
    const vw = vp ? vp.clientWidth : 980;
    const vh = vp ? vp.clientHeight : 520;
    const spanW = graph.bounds.maxX - graph.bounds.minX + 320;
    const spanH = graph.bounds.maxY - graph.bounds.minY + 300;
    const fitZ = Math.max(0.36, Math.min(0.88, Math.min(vw / spanW, vh / spanH)));
    const midX = (graph.bounds.minX + graph.bounds.maxX) * 0.5;
    const midY = (graph.bounds.minY + graph.bounds.maxY) * 0.5;
    focusWorldPoint(midX, midY, Number(fitZ.toFixed(2)));
  };

  /** v2.1.0：可負擔的前沿節點列表（依費用低至高排序，方便一鍵聚焦） */
  const affordableFrontier = useMemo(() => {
    return graph.nodes
      .filter((n) => {
        const def = n.node;
        if (!def || def.costCR === null) return false;
        if (unlockedSet.has(def.id)) return false;
        const prereqMet = !def.prereqId || unlockedSet.has(def.prereqId);
        return prereqMet && profile.credits >= def.costCR;
      })
      .sort((a, b) => (a.node?.costCR ?? 0) - (b.node?.costCR ?? 0));
  }, [graph.nodes, unlockedSet, profile.credits]);

  const handleFocusNextAffordable = () => {
    if (affordableFrontier.length === 0) return;
    const curIdx = affordableFrontier.findIndex((n) => n.id === selectedId);
    const nextNode = affordableFrontier[(curIdx + 1) % affordableFrontier.length];
    setSelectedId(nextNode.id);
    focusWorldPoint(nextNode.x, nextNode.y, Math.max(zoom, 0.92));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragStateRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      originPanX: pan.x,
      originPanY: pan.y,
      moved: false,
    };
    setDragging(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 忽略模擬事件不支援 capture
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragStateRef.current;
    if (!ds.active || ds.pointerId !== e.pointerId) return;
    const dx = e.clientX - ds.startX;
    const dy = e.clientY - ds.startY;
    if (Math.hypot(dx, dy) > 4) ds.moved = true;
    setPan({ x: ds.originPanX + dx, y: ds.originPanY + dy });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const ds = dragStateRef.current;
    if (!ds.active || ds.pointerId !== e.pointerId) return;
    ds.active = false;
    setDragging(false);
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // 忽略未捕獲狀態
    }
  };

  // React onWheel 為被動監聽，preventDefault 無效；改原生掛載並標記 passive:false，
  // 避免縮放手勢與彈窗捲動互相干擾
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 0.89;
      setZoom((z) => {
        const next = Math.max(0.36, Math.min(1.38, Number((z * factor).toFixed(2))));
        const ratio = next / z;
        setPan((p) => ({ x: p.x * ratio, y: p.y * ratio }));
        return next;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  // 檢視中節點狀態計算
  const selDef = selectedNode.node;
  const selUnlocked = selDef ? unlockedSet.has(selDef.id) : false;
  const selPrereq = selectedNode.prereqId
    ? graph.nodeMap[selectedNode.prereqId]
    : null;
  const selPrereqMet = !selectedNode.prereqId || unlockedSet.has(selectedNode.prereqId);
  const selIsPending = !selDef || selDef.costCR === null;
  const selCanAfford =
    Boolean(selDef && selDef.costCR !== null && profile.credits >= selDef.costCR);
  const selCanBuy = Boolean(selDef && !selUnlocked && selPrereqMet && selCanAfford);
  const selAccent = BRANCH_ACCENT[selectedNode.branch];

  // 計算自最近已解鎖祖先至此節點的完整路徑總費用（含前置未解鎖節點）
  const selPathInfo = useMemo(() => {
    if (!selDef || selUnlocked || selDef.costCR === null) return null;
    let total = 0;
    let steps = 0;
    let hasPending = false;
    let cur: SpatialTreeNode | undefined = selectedNode;
    const seen = new Set<string>();
    while (cur && !seen.has(cur.id)) {
      seen.add(cur.id);
      if (unlockedSet.has(cur.id)) break;
      if (!cur.node || cur.node.costCR === null) {
        hasPending = true;
        break;
      }
      total += cur.node.costCR;
      steps += 1;
      cur = cur.prereqId ? graph.nodeMap[cur.prereqId] : undefined;
    }
    return { total, steps, hasPending };
  }, [selDef, selUnlocked, selectedNode, unlockedSet, graph.nodeMap]);

  const handleFocusNextBuyable = () => {
    const buyable = graph.nodes.find((n) => {
      if (!n.node || unlockedSet.has(n.id) || n.node.costCR === null) return false;
      const prereqOk = !n.prereqId || unlockedSet.has(n.prereqId);
      return prereqOk && profile.credits >= n.node.costCR;
    });
    if (buyable) {
      setSelectedId(buyable.id);
      focusWorldPoint(buyable.x, buyable.y, 0.92);
    }
  };

  const handleNodeClick = (n: SpatialTreeNode) => {
    if (dragStateRef.current.moved) return;
    // 若重複點擊已選取且可解鎖的節點，直接解鎖（零阻力體驗）
    if (selectedId === n.id && n.node) {
      const isUnlocked = unlockedSet.has(n.id);
      const prereqOk = !n.prereqId || unlockedSet.has(n.prereqId);
      const afford = n.node.costCR !== null && profile.credits >= n.node.costCR;
      if (!isUnlocked && prereqOk && afford) {
        onUnlockSkill(n.id);
        return;
      }
    }
    setSelectedId(n.id);
  };

  return (
    <div className="panel-enter flex flex-col gap-3 h-full min-h-[560px]">
      {/* ==================== 頂部總覽與語意聚焦導覽列（無上下左右分頁） ==================== */}
      <div className="bg-[#0c1118] border border-slate-800 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h2 className="text-sm sm:text-base font-bold text-slate-100">
            長期強化樹
          </h2>
          <span className="font-mono tabular-nums text-xs text-slate-400">
            已解鎖 {profile.unlockedSkillIds.length} / {totalBuyableNodes}
          </span>
          <span className="font-mono tabular-nums text-xs text-amber-300/90">
            累計投入 {totalInvestedCR.toLocaleString()} CR
          </span>
          {summaryTags.length > 0 && (
            <button
              type="button"
              onClick={() => setShowTreeBonus((v) => !v)}
              className="px-2 py-0.5 text-[10px] bg-[#131d19] hover:bg-[#1a2b23] border border-lime-700/70 text-lime-300 cursor-pointer"
            >
              {showTreeBonus ? '收合總加成' : `檢視永久加成 (${summaryTags.length})`}
            </button>
          )}
          {summaryTags.length > 0 ? (
            <span className="text-xs font-mono tabular-nums text-lime-300">
              {summaryTags.join(' · ')}
            </span>
          ) : (
            <span className="text-xs text-slate-400">
              拖曳畫布探索完整脈絡，滾輪縮放，點擊節點檢視或解鎖
            </span>
          )}
        </div>

        {/* 快速聚焦脈絡鏡頭按鈕（純語意名稱，不出現方向詞） */}
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { label: '核心', x: 0, y: 0, z: 0.78 },
            { label: '攻擊脈絡', x: 560, y: 0, z: 0.72 },
            { label: '防禦脈絡', x: -500, y: 80, z: 0.72 },
            { label: '機動脈絡', x: 0, y: 360, z: 0.78 },
            { label: '偵測與系統', x: -80, y: -320, z: 0.78 },
          ].map((cam) => (
            <button
              key={cam.label}
              type="button"
              onClick={() => focusWorldPoint(cam.x, cam.y, cam.z)}
              className="px-2.5 py-1 text-[11px] font-semibold bg-[#131a24] hover:bg-[#1c2635] border border-slate-700/80 text-slate-200 cursor-pointer transition-colors whitespace-nowrap"
            >
              {cam.label}
            </button>
          ))}
          <button
            type="button"
            onClick={handleFocusNextBuyable}
            className="px-2.5 py-1 text-[11px] font-semibold bg-[#13221a] hover:bg-[#1a3024] border border-lime-600/70 text-lime-300 cursor-pointer transition-colors whitespace-nowrap"
          >
            定位可解鎖
          </button>
          <button
            type="button"
            onClick={handleFitAll}
            className="px-2.5 py-1 text-[11px] font-semibold bg-[#182230] hover:bg-[#223044] border border-amber-500/60 text-amber-300 cursor-pointer transition-colors whitespace-nowrap"
          >
            全樹一覽
          </button>
        </div>

        {showTreeBonus && summaryTags.length > 0 && (
          <div className="w-full bg-[#090e14] border border-lime-800/50 px-3 py-2 flex flex-wrap gap-1.5 text-[11px] font-mono text-lime-300">
            {summaryTags.map((tag, i) => (
              <span key={i} className="px-2 py-0.5 bg-[#101c16] border border-lime-800/70">
                {tag}
              </span>
            ))}
          </div>
        )}

        {/* 節點即時檢索與點擊跳轉列 */}
        <div className="w-full flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="搜尋技能節點名稱或效果"
            placeholder="搜尋節點名稱或效果（如：武器槽、暴擊、模擬場、重構評級）..."
            className="flex-1 min-w-[200px] bg-[#090d12] border border-slate-700/80 px-2.5 py-1 text-xs text-slate-200 focus:outline-none focus:border-amber-500"
          />
          {searchMatches.length > 0 && (
            <div className="flex flex-wrap items-center gap-1">
              {searchMatches.slice(0, 6).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(m.id);
                    focusWorldPoint(m.x, m.y, 0.96);
                  }}
                  className="px-2 py-0.5 text-[11px] bg-[#16202d] hover:bg-[#223044] border border-sky-500/60 text-sky-200 cursor-pointer"
                >
                  {m.node?.name ?? m.pendingSubtree?.name}
                </button>
              ))}
              {searchMatches.length > 6 && (
                <span className="text-[10px] font-mono text-slate-500">+{searchMatches.length - 6}</span>
              )}
            </div>
          )}
          {searchQuery.trim() !== '' && searchMatches.length === 0 && (
            <span className="text-[10px] text-slate-500">沒有符合名稱或效果的節點</span>
          )}
        </div>
      </div>

      {/* ==================== 互動式 2D 空間強化樹主畫布 ==================== */}
      <div
        ref={viewportRef}
        data-testid="skill-tree-canvas"
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        style={{
          touchAction: 'none',
          backgroundImage:
            'radial-gradient(circle at 50% 50%, rgba(30,41,59,0.28) 0%, rgba(9,13,18,0.96) 72%), linear-gradient(to right, rgba(30,41,59,0.22) 1px, transparent 1px), linear-gradient(to bottom, rgba(30,41,59,0.22) 1px, transparent 1px)',
          backgroundSize: '100% 100%, 40px 40px, 40px 40px',
          backgroundPosition: `0 0, ${pan.x % 40}px ${pan.y % 40}px, ${pan.x % 40}px ${pan.y % 40}px`,
        }}
        className={`relative flex-1 min-h-[380px] sm:min-h-[450px] bg-[#080c11] border border-slate-800 overflow-hidden select-none ${
          dragging ? 'cursor-grabbing' : 'cursor-grab'
        }`}
      >
        {/* 世界座標變換根容器（中心原點對齊視口中央） */}
        <div
          className="absolute left-1/2 top-1/2"
          style={{
            transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})`,
            transformOrigin: '0 0',
          }}
        >
          {/* SVG 連線與中心雷達環底層 */}
          <svg
            width="3400"
            height="2200"
            viewBox="-1500 -900 3400 2200"
            className="skill-link absolute -left-[1500px] -top-[900px] pointer-events-none overflow-visible"
            aria-hidden="true"
          >
            {/* 中心樞紐同心定位環 */}
            <circle cx="0" cy="0" r="88" fill="none" stroke="rgba(132,204,22,0.16)" strokeWidth="1.5" strokeDasharray="6 6" />
            <circle cx="0" cy="0" r="195" fill="none" stroke="rgba(148,163,184,0.08)" strokeWidth="1" />

            {/* 繪製所有父子節點電路連線 */}
            {graph.edges.map((edge) => {
              const parentUnlocked = unlockedSet.has(edge.fromId);
              const childUnlocked = unlockedSet.has(edge.toId);
              const childNode = graph.nodeMap[edge.toId]?.node;
              const childBuyable =
                Boolean(
                  parentUnlocked &&
                    !childUnlocked &&
                    childNode &&
                    childNode.costCR !== null &&
                    profile.credits >= childNode.costCR,
                );
              const d = buildCircuitPath(edge.x1, edge.y1, edge.x2, edge.y2);
              const accent = BRANCH_ACCENT[edge.branch];

              const stroke = childUnlocked
                ? '#84cc16'
                : childBuyable
                  ? accent
                  : parentUnlocked && !edge.isPendingSubtree
                    ? 'rgba(148,163,184,0.58)'
                    : 'rgba(51,65,85,0.58)';

              return (
                <g key={edge.id}>
                  {(childUnlocked || childBuyable) && (
                    <path
                      d={d}
                      fill="none"
                      stroke={stroke}
                      strokeOpacity="0.24"
                      strokeWidth="8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  )}
                  <path
                    d={d}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={childUnlocked ? 3.2 : childBuyable ? 2.6 : 1.8}
                    strokeDasharray={
                      edge.isPendingSubtree
                        ? '6 6'
                        : childUnlocked || parentUnlocked
                          ? undefined
                          : '4 4'
                    }
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </g>
              );
            })}
          </svg>

          {/* 藍圖分區浮標（低對比嵌入式工程標註） */}
          {graph.regionLabels.map((lbl) => (
            <div
              key={lbl.id}
              style={{
                left: `${lbl.x}px`,
                top: `${lbl.y}px`,
                transform: 'translate(-50%, -50%)',
              }}
              className="absolute pointer-events-none text-center whitespace-nowrap"
            >
              <div
                className="text-xs font-black tracking-[0.18em]"
                style={{ color: lbl.color, opacity: 0.85 }}
              >
                {lbl.title}
              </div>
              <div className="text-[10px] text-slate-500 mt-0.5">
                {lbl.subtitle}
              </div>
            </div>
          ))}

          {/* 所有互動強化樹節點 */}
          {graph.nodes.map((n) => {
            const isPending = n.tier === 'pending_subtree';
            const def = n.node;
            const unlocked = Boolean(def && unlockedSet.has(n.id));
            const prereqMet = !n.prereqId || unlockedSet.has(n.prereqId);
            const canAfford = Boolean(
              def && def.costCR !== null && profile.credits >= def.costCR,
            );
            const canBuy = Boolean(def && !unlocked && prereqMet && canAfford);
            const selected = selectedId === n.id;
            const accent = BRANCH_ACCENT[n.branch];

            const sizeClass =
              n.tier === 'core'
                ? 'w-[78px] h-[78px]'
                : n.tier === 'pending_subtree'
                  ? 'w-[104px] h-[54px]'
                  : n.tier === 'major'
                    ? 'w-[66px] h-[66px]'
                    : 'w-[58px] h-[58px]';

            const borderColor = selected
              ? '#f8fafc'
              : unlocked
                ? '#84cc16'
                : canBuy
                  ? accent
                  : prereqMet && !isPending
                    ? '#475569'
                    : '#263242';

            const bgClass = unlocked
              ? 'bg-[#13261a]'
              : canBuy
                ? 'bg-[#1a2433] hover:bg-[#223044]'
                : prereqMet && !isPending
                  ? 'bg-[#121923] hover:bg-[#192331]'
                  : 'bg-[#0b1016] hover:bg-[#121922]';

            const iconColor = unlocked
              ? '#a3e635'
              : canBuy
                ? accent
                : prereqMet && !isPending
                  ? '#cbd5e1'
                  : '#64748b';

            const shortRank = def ? getShortRank(def.name) : '';

            return (
              <button
                key={n.id}
                type="button"
                data-testid={`skill-node-${n.id}`}
                aria-label={
                  def
                    ? `${def.name}，${def.effectLabel}`
                    : `${n.pendingSubtree?.name ?? ''} 待補子樹`
                }
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => handleNodeClick(n)}
                onDoubleClick={() => {
                  if (def && canBuy) onUnlockSkill(def.id);
                }}
                style={{
                  left: `${n.x}px`,
                  top: `${n.y}px`,
                  transform: 'translate(-50%, -50%)',
                  borderColor,
                  boxShadow: selected
                    ? `0 0 0 2px ${accent}, 0 0 22px ${accent}55`
                    : unlocked
                      ? '0 0 16px rgba(132,204,22,0.28)'
                      : canBuy
                        ? `0 0 14px ${accent}38`
                        : undefined,
                }}
                className={`absolute ${sizeClass} ${bgClass} border-2 flex flex-col items-center justify-center gap-0.5 cursor-pointer transition-colors ${
                  canBuy ? 'node-pulse-ready' : ''
                } ${
                  isPending ? 'border-dashed' : ''
                }`}
              >
                {isPending && n.pendingSubtree ? (
                  <>
                    <span className="text-[11px] font-bold text-slate-300 leading-tight px-1 truncate max-w-full">
                      {n.pendingSubtree.name}
                    </span>
                    <span className="font-mono text-[10px] text-slate-500">
                      {n.pendingSubtree.status}
                    </span>
                  </>
                ) : (
                  <>
                    <SkillNodeIcon
                      group={def?.group ?? '中心樞紐'}
                      color={iconColor}
                      className={n.tier === 'core' ? 'w-7 h-7' : 'w-5 h-5'}
                    />
                    <span
                      className={`font-mono text-[10px] font-bold leading-none ${
                        unlocked
                          ? 'text-lime-300'
                          : canBuy
                            ? 'text-slate-100'
                            : 'text-slate-400'
                      }`}
                    >
                      {n.tier === 'core'
                        ? '核心'
                        : shortRank || (def?.name.slice(0, 2) ?? '')}
                    </span>
                  </>
                )}

                {/* 節點下方簡短標籤（僅在選取、核心、大節點或可解鎖前沿顯示，維持圖面乾淨俐落） */}
                {!isPending && (selected || n.tier === 'core' || n.tier === 'major' || canBuy) && def && (
                  <span
                    className="pointer-events-none absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold px-1.5 py-0.5 bg-[#090d12]/90 border border-slate-800/90 text-slate-200"
                  >
                    {def.name}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* 右下角縮放與歸位控制列 */}
        <div
          onPointerDown={(e) => e.stopPropagation()}
          className="absolute bottom-3 right-3 z-10 flex items-center gap-1 bg-[#0b0f14]/95 border border-slate-700/90 p-1"
        >
          <button
            type="button"
            aria-label="縮小強化樹"
            onClick={() => setZoom((z) => Math.max(0.36, Number((z - 0.14).toFixed(2))))}
            className="w-7 h-7 bg-[#141b25] hover:bg-slate-700 text-slate-200 font-mono text-sm font-bold cursor-pointer"
          >
            -
          </button>
          <span className="px-2 font-mono tabular-nums text-[11px] text-slate-300">
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            aria-label="放大強化樹"
            onClick={() => setZoom((z) => Math.min(1.38, Number((z + 0.14).toFixed(2))))}
            className="w-7 h-7 bg-[#141b25] hover:bg-slate-700 text-slate-200 font-mono text-sm font-bold cursor-pointer"
          >
            +
          </button>
          {affordableFrontier.length > 0 && (
            <button
              type="button"
              data-testid="skill-focus-affordable"
              onClick={handleFocusNextAffordable}
              className="px-2.5 h-7 bg-amber-600/20 hover:bg-amber-600/35 border border-amber-500/70 text-amber-300 font-semibold text-[11px] font-mono tabular-nums cursor-pointer whitespace-nowrap"
            >
              聚焦可買 ({affordableFrontier.length})
            </button>
          )}
          <button
            type="button"
            onClick={() => focusWorldPoint(0, 0, 0.76)}
            className="px-2 h-7 bg-[#141b25] hover:bg-slate-700 text-slate-300 text-[11px] cursor-pointer whitespace-nowrap"
          >
            置中
          </button>
        </div>

        {/* 左上角未啟用核心引導浮標 */}
        {!coreUnlocked && (
          <div
            onPointerDown={(e) => e.stopPropagation()}
            className="absolute top-3 left-3 z-10 bg-[#122017]/95 border border-lime-500/80 px-3.5 py-2.5 flex items-center gap-3 shadow-lg"
          >
            <div className="text-xs text-lime-200">
              先免費啟動中央「強化樹核心」，解鎖四向脈絡
            </div>
            <button
              type="button"
              data-testid="unlock-core-hub"
              onClick={() => {
                onUnlockSkill('core_hub');
                setSelectedId('dmg_1');
              }}
              className="px-3 py-1.5 bg-lime-500 hover:bg-lime-400 text-slate-950 font-bold text-xs cursor-pointer whitespace-nowrap"
            >
              啟動核心 (0 CR)
            </button>
          </div>
        )}
      </div>

      {/* ==================== 底部固定節點檢視器與一鍵解鎖操作列 ==================== */}
      <div className="relative bg-[#0d1219] border border-slate-700/90 px-4 py-3.5 flex flex-wrap items-center justify-between gap-4">
        <div
          className="absolute top-0 left-0 right-0 h-[2px]"
          style={{ backgroundColor: selUnlocked ? '#84cc16' : selAccent }}
        />

        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          <div
            className="w-12 h-12 bg-[#090d12] border flex items-center justify-center shrink-0"
            style={{ borderColor: selUnlocked ? '#84cc16' : selAccent }}
          >
            <SkillNodeIcon
              group={selDef?.group ?? '待補子樹'}
              color={selUnlocked ? '#a3e635' : selAccent}
              className="w-6 h-6"
            />
          </div>

          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-2">
              <h3 className="text-sm sm:text-base font-bold text-slate-100">
                {selDef ? selDef.name : selectedNode.pendingSubtree?.name}
              </h3>
              <span className="text-xs text-slate-400">
                {selDef ? selDef.group : 'GDD 3.7 延伸子樹'}
              </span>
              {selPrereq && (
                <span className="text-[11px] text-slate-400">
                  · 前置：{selPrereq.node?.name ?? selPrereq.pendingSubtree?.name}
                  <span className={selPrereqMet ? ' text-lime-400' : ' text-amber-400'}>
                    （{selPrereqMet ? '已滿足' : '未解鎖'}）
                  </span>
                </span>
              )}
            </div>
            <p className="text-xs text-slate-200 mt-1">
              {selDef
                ? selDef.effectLabel
                : `${selectedNode.pendingSubtree?.direction ?? ''}（依 GDD 3.7 節點明細保留〔待補〕狀態）`}
            </p>
          </div>
        </div>

        {/* 右側費用與解鎖主按鈕 */}
        <div className="flex items-center gap-3 shrink-0 ml-auto">
          {selDef && (
            <div className="text-right font-mono tabular-nums">
              <div className="text-[10px] text-slate-400">所需信用點</div>
              <div className="text-sm font-bold text-amber-300">
                {selDef.costCR === null
                  ? '〔待補〕'
                  : `${selDef.costCR.toLocaleString()} CR`}
              </div>
              {selPathInfo && selPathInfo.steps > 1 && !selPathInfo.hasPending && (
                <div className="text-[10px] text-sky-300 mt-0.5">
                  含前置 {selPathInfo.steps} 階共 {selPathInfo.total.toLocaleString()} CR
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            data-testid="skill-inspector-unlock"
            disabled={!selCanBuy}
            onClick={() => {
              if (selDef && selCanBuy) onUnlockSkill(selDef.id);
            }}
            className={`px-5 py-2.5 text-xs font-bold transition-colors whitespace-nowrap ${
              selUnlocked
                ? 'bg-lime-950/80 border border-lime-600/70 text-lime-300 cursor-default'
                : selCanBuy
                  ? 'tactical-cut bg-amber-600 hover:bg-amber-500 text-slate-950 cursor-pointer'
                  : 'bg-slate-800 text-slate-500 cursor-not-allowed'
            }`}
          >
            {selUnlocked
              ? '已永久啟用'
              : selIsPending
                ? '〔待補〕暫未開放'
                : !selPrereqMet
                  ? '需先解鎖前置節點'
                  : !selCanAfford
                    ? '信用點不足'
                    : selDef?.costCR === 0
                      ? '免費啟動節點'
                      : `解鎖節點 · ${selDef?.costCR?.toLocaleString()} CR`}
          </button>
        </div>
      </div>
    </div>
  );
};
