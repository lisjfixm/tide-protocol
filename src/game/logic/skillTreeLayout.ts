/**
 * 《潮蝕協議》長期強化樹空間拓撲佈局引擎（嚴格對齊 GDD 第 3 章）
 * 中心樞紐 (0, 0) 向四向展開：右攻擊（含攻擊子樹）、左防禦、下機動、上偵測與系統，並外掛 4 座 GDD 3.7〔待補〕子樹端點
 */
import { PENDING_SKILL_SUBTREES, SKILL_TREE_NODES } from '../data/skillTree';
import type { SkillBranch, SkillNodeDef } from '../data/types';

export interface SpatialTreeNode {
  id: string;
  gx: number; // 邏輯格座標 X（正向右、負向左）
  gy: number; // 邏輯格座標 Y（正向下、負向上）
  x: number;  // 畫布世界座標 X（px）
  y: number;  // 畫布世界座標 Y（px）
  branch: SkillBranch;
  tier: 'core' | 'major' | 'standard' | 'pending_subtree';
  node?: SkillNodeDef;
  pendingSubtree?: { id: string; name: string; direction: string; status: string };
  prereqId: string | null;
}

export interface SpatialTreeEdge {
  id: string;
  fromId: string;
  toId: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  branch: SkillBranch;
  isPendingSubtree?: boolean;
}

export interface SpatialRegionLabel {
  id: string;
  title: string;
  subtitle: string;
  x: number;
  y: number;
  color: string;
}

export const TREE_GRID_X = 122;
export const TREE_GRID_Y = 112;

/** 每個節點的精確空間座標（零重疊、零連線交叉、完整反映 GDD 四向樹結構） */
const NODE_GRID_COORDS: Record<string, [number, number]> = {
  // 中心樞紐
  core_hub: [0, 0],

  // ==================== 右：攻擊主幹（輸出 I–X、武器槽 I–III、暴擊率 I–III、暴擊傷害 I–IV） ====================
  dmg_1: [1.7, 0],
  dmg_2: [2.8, 0],
  dmg_3: [3.9, 0],
  dmg_4: [5.0, 0],
  dmg_5: [6.1, 0],
  dmg_6: [7.2, 0],
  dmg_7: [8.3, 0],
  dmg_8: [9.4, 0],
  dmg_9: [10.5, 0],
  dmg_10: [11.6, 0],

  // 武器槽分支（由輸出 II 向上展開）
  slot_1: [2.8, -1.2],
  slot_2: [3.9, -1.2],
  slot_3: [5.0, -1.2],

  // 暴擊率 → 暴擊傷害分支（由輸出 II 向下展開）
  crit_c_1: [2.8, 1.2],
  crit_c_2: [3.9, 1.2],
  crit_c_3: [5.0, 1.2],
  crit_d_1: [6.1, 1.2],
  crit_d_2: [7.2, 1.2],
  crit_d_3: [8.3, 1.2],
  crit_d_4: [9.4, 1.2],

  // ==================== 攻擊子樹（掛載於輸出 I 上下兩翼：射速 / 攻擊範圍 / 攻擊體型） ====================
  aspd_1: [1.7, -1.2],
  aspd_2: [1.7, -2.4],
  aspd_3: [2.8, -2.4],
  aspd_4: [3.9, -2.4],
  aspd_5: [5.0, -2.4],

  rng_1: [1.7, 1.2],
  rng_2: [1.7, 2.4],
  rng_3: [1.7, 3.6],

  size_1: [2.8, 2.4],
  size_2: [3.9, 2.4],
  size_3: [5.0, 2.4],

  // ==================== 左：防禦主幹（結構值 I–VIII、鍍層 I–III、反蝕 I–III、修復掉落、自癒、汲取） ====================
  hp_1: [-1.7, 0],
  hp_2: [-2.8, 0],
  hp_3: [-3.9, 0],
  hp_4: [-5.0, 0],
  hp_5: [-6.1, 0],
  hp_6: [-7.2, 0],
  hp_7: [-8.3, 0],
  hp_8: [-9.4, 0],

  // 鍍層 → 反蝕分支（由結構值 II 向上展開）
  arm_1: [-2.8, -1.2],
  arm_2: [-3.9, -1.2],
  arm_3: [-5.0, -1.2],
  thrn_1: [-6.1, -1.2],
  thrn_2: [-7.2, -1.2],
  thrn_3: [-8.3, -1.2],

  // 修復掉落 → 自癒速率 → 汲取分支（由結構值 I 向下展開）
  hrt_1: [-1.7, 1.2],
  hrt_2: [-2.8, 1.2],
  hrt_3: [-3.9, 1.2],

  reg_1: [-2.8, 2.4],
  reg_2: [-3.9, 2.4],
  reg_3: [-5.0, 2.4],
  reg_4: [-6.1, 2.4],
  reg_5: [-7.2, 2.4],

  ls_1: [-3.9, 3.6],
  ls_2: [-5.0, 3.6],
  ls_3: [-6.1, 3.6],

  // ==================== 下：機動主幹（機動速度 I–V 與跳躍力 I–IV 雙軌並行） ====================
  spd_1: [0, 1.2],
  spd_2: [-0.55, 2.4],
  spd_3: [-0.55, 3.6],
  spd_4: [-0.55, 4.8],
  spd_5: [-0.55, 6.0],

  jmp_1: [0.55, 2.4],
  jmp_2: [0.55, 3.6],
  jmp_3: [0.55, 4.8],
  jmp_4: [0.55, 6.0],

  // ==================== 上：偵測與系統主幹（模組偵測 I–III、重構評級、模擬場） ====================
  luck_1: [0, -1.2],
  luck_2: [0, -2.4],
  luck_3: [0, -3.6],
  sys_grading: [-1.25, -2.4],
  sys_sandbox: [-2.5, -2.4],
};

/** GDD 3.7 其餘四子樹（節點明細保留〔待補〕，以虛線終端樞紐形式掛載於對應外緣） */
const PENDING_SUBTREE_LAYOUT: Record<
  string,
  { gx: number; gy: number; prereqId: string; branch: SkillBranch }
> = {
  salvage: { gx: 1.35, gy: -3.6, prereqId: 'luck_2', branch: 'up' },
  module_sub: { gx: 0, gy: -4.85, prereqId: 'luck_3', branch: 'up' },
  grading_sub: { gx: -1.25, gy: -3.6, prereqId: 'sys_grading', branch: 'up' },
  final_swarm: { gx: -3.75, gy: -2.4, prereqId: 'sys_sandbox', branch: 'up' },
};

export const BRANCH_ACCENT: Record<SkillBranch, string> = {
  center: '#84cc16',
  right: '#f59e0b',
  attack_sub: '#fb7185',
  left: '#38bdf8',
  down: '#a78bfa',
  up: '#2dd4bf',
};

export interface BuiltSkillTreeGraph {
  nodes: SpatialTreeNode[];
  nodeMap: Record<string, SpatialTreeNode>;
  edges: SpatialTreeEdge[];
  regionLabels: SpatialRegionLabel[];
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

/** 建置完整空間強化樹圖譜（純函數，供 UI 繪製與單元測試驗證） */
export function buildSkillTreeGraph(): BuiltSkillTreeGraph {
  const nodes: SpatialTreeNode[] = [];

  for (const def of SKILL_TREE_NODES) {
    const coord = NODE_GRID_COORDS[def.id];
    if (!coord) {
      throw new Error(`Missing spatial grid coordinate for skill node: ${def.id}`);
    }
    const [gx, gy] = coord;
    const isMajor =
      def.id === 'core_hub' ||
      Boolean(def.unlocksSystem) ||
      Boolean(def.statDelta?.weaponSlots) ||
      Boolean(def.maxRank);

    nodes.push({
      id: def.id,
      gx,
      gy,
      x: Math.round(gx * TREE_GRID_X),
      y: Math.round(gy * TREE_GRID_Y),
      branch: def.branch,
      tier: def.id === 'core_hub' ? 'core' : isMajor ? 'major' : 'standard',
      node: def,
      prereqId: def.prereqId,
    });
  }

  for (const sub of PENDING_SKILL_SUBTREES) {
    const cfg = PENDING_SUBTREE_LAYOUT[sub.id];
    if (!cfg) continue;
    nodes.push({
      id: `pending_${sub.id}`,
      gx: cfg.gx,
      gy: cfg.gy,
      x: Math.round(cfg.gx * TREE_GRID_X),
      y: Math.round(cfg.gy * TREE_GRID_Y),
      branch: cfg.branch,
      tier: 'pending_subtree',
      pendingSubtree: sub,
      prereqId: cfg.prereqId,
    });
  }

  const nodeMap: Record<string, SpatialTreeNode> = Object.fromEntries(
    nodes.map((n) => [n.id, n]),
  );

  const edges: SpatialTreeEdge[] = [];
  for (const n of nodes) {
    if (!n.prereqId) continue;
    const parent = nodeMap[n.prereqId];
    if (!parent) continue;
    edges.push({
      id: `${parent.id}__${n.id}`,
      fromId: parent.id,
      toId: n.id,
      x1: parent.x,
      y1: parent.y,
      x2: n.x,
      y2: n.y,
      branch: n.branch,
      isPendingSubtree: n.tier === 'pending_subtree',
    });
  }

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const n of nodes) {
    if (n.x < minX) minX = n.x;
    if (n.x > maxX) maxX = n.x;
    if (n.y < minY) minY = n.y;
    if (n.y > maxY) maxY = n.y;
  }
  // 防禦：空節點陣列（異常配置）時回退原點範圍，避免 bounds 落成 ±Infinity
  if (nodes.length === 0) {
    minX = maxX = minY = maxY = 0;
  }

  const regionLabels: SpatialRegionLabel[] = [
    {
      id: 'lbl_attack',
      title: '攻擊主幹',
      subtitle: '輸出 · 武器槽 · 暴擊',
      x: Math.round(7.4 * TREE_GRID_X),
      y: Math.round(-1.05 * TREE_GRID_Y),
      color: BRANCH_ACCENT.right,
    },
    {
      id: 'lbl_attack_sub',
      title: '攻擊子樹',
      subtitle: '射速 · 攻擊範圍 · 攻擊體型',
      x: Math.round(3.6 * TREE_GRID_X),
      y: Math.round(-3.2 * TREE_GRID_Y),
      color: BRANCH_ACCENT.attack_sub,
    },
    {
      id: 'lbl_defense',
      title: '防禦主幹',
      subtitle: '結構值 · 鍍層 · 反蝕 · 自癒 · 汲取',
      x: Math.round(-5.5 * TREE_GRID_X),
      y: Math.round(-2.05 * TREE_GRID_Y),
      color: BRANCH_ACCENT.left,
    },
    {
      id: 'lbl_mobility',
      title: '機動主幹',
      subtitle: '移動速度 · 跳躍力',
      x: 0,
      y: Math.round(6.85 * TREE_GRID_Y),
      color: BRANCH_ACCENT.down,
    },
    {
      id: 'lbl_probe',
      title: '偵測與系統延伸',
      subtitle: '模組偵測 · 重構評級 · 模擬場 · 四待補子樹',
      x: 0,
      y: Math.round(-5.65 * TREE_GRID_Y),
      color: BRANCH_ACCENT.up,
    },
  ];

  return {
    nodes,
    nodeMap,
    edges,
    regionLabels,
    bounds: { minX, maxX, minY, maxY },
  };
}
