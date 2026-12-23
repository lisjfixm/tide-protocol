/**
 * 《潮蝕協議》每日戰術懸賞合約系統（Section 35）
 * 依本機日期確定性生成 3 項當日合約，完成可領取額外 CR 與補給箱，跨日自動刷新
 */
import type { ChestTier } from './types';

export type DailyContractMetric =
  | 'kills'
  | 'elites'
  | 'bosses'
  | 'victories'
  | 'streak'
  | 'damage'
  | 'runs'
  | 'playtime';

export interface DailyContractDef {
  id: string;
  title: string;
  description: string;
  metric: DailyContractMetric;
  target: number;
  rewardCR: number;
  rewardChest?: ChestTier;
}

const CONTRACT_POOL: DailyContractDef[] = [
  {
    id: 'dc_kills_120',
    title: '街區淨化任務',
    description: '今日累計擊殺 120 名感染者',
    metric: 'kills',
    target: 120,
    rewardCR: 90,
    rewardChest: 'common',
  },
  {
    id: 'dc_kills_300',
    title: '深度尸潮清剿',
    description: '今日累計擊殺 300 名感染者',
    metric: 'kills',
    target: 300,
    rewardCR: 180,
    rewardChest: 'refined',
  },
  {
    id: 'dc_elites_5',
    title: '變異體獵殺令',
    description: '今日累計擊殺 5 名精英變異感染者',
    metric: 'elites',
    target: 5,
    rewardCR: 140,
    rewardChest: 'common',
  },
  {
    id: 'dc_boss_1',
    title: '首領斬首行動',
    description: '今日討伐 1 名區域首領',
    metric: 'bosses',
    target: 1,
    rewardCR: 160,
    rewardChest: 'refined',
  },
  {
    id: 'dc_victory_1',
    title: '防線壓制驗收',
    description: '今日完成 1 次任意戰區通關勝利',
    metric: 'victories',
    target: 1,
    rewardCR: 150,
    rewardChest: 'common',
  },
  {
    id: 'dc_streak_25',
    title: '高壓連殺檢定',
    description: '單局達成 25 連殺動能',
    metric: 'streak',
    target: 25,
    rewardCR: 130,
    rewardChest: 'common',
  },
  {
    id: 'dc_damage_25k',
    title: '重火力傾瀉',
    description: '今日累計造成 25,000 點總傷害',
    metric: 'damage',
    target: 25000,
    rewardCR: 145,
    rewardChest: 'common',
  },
  {
    id: 'dc_runs_2',
    title: '雙重前線部署',
    description: '今日完成 2 次戰區出擊行動',
    metric: 'runs',
    target: 2,
    rewardCR: 100,
    rewardChest: 'common',
  },
  {
    // GDD 11.7.1 任務示例「Play 45:00」：以累計遊玩秒數計量（2700 秒）
    id: 'dc_playtime_45m',
    title: '長時作戰值班',
    description: '今日累計遊玩 45 分鐘',
    metric: 'playtime',
    target: 2700,
    rewardCR: 160,
    rewardChest: 'common',
  },
];

export function getTodayDateKey(now = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** GDD 11.7.1 連續簽到里程碑階段天數（各檔獎勵仍待 GDD，不臆造） */
export const STREAK_TIER_DAYS: readonly number[] = [1, 3, 7, 10, 15, 20, 30];

/** 取下一階連續簽到天數；已達最高階段回傳 null */
export function getNextStreakTier(currentDays: number): number | null {
  return STREAK_TIER_DAYS.find((d) => d > currentDays) ?? null;
}

/**
 * 將日期鍵（曆法標籤 YYYY-MM-DD）轉為連續日序。
 * 僅以 UTC 日曆做整數日數換算，不經本地時區加減，因此不受 DST 23/25 小時日影響；
 * 同時驗證日期真實存在（例如 2 月 30 日視為無效）。
 */
function toCalendarDayNumber(key: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const ms = Date.UTC(year, month - 1, day);
  const probe = new Date(ms);
  if (probe.getUTCFullYear() !== year || probe.getUTCMonth() !== month - 1 || probe.getUTCDate() !== day) {
    return null;
  }
  return Math.floor(ms / 86400000);
}

/** 判斷 prevKey 是否為 currKey 的前一日（YYYY-MM-DD，本地曆法日序差，DST 安全） */
export function isPreviousDateKey(prevKey: string, currKey: string): boolean {
  const prev = toCalendarDayNumber(prevKey);
  const curr = toCalendarDayNumber(currKey);
  if (prev === null || curr === null) return false;
  return curr - prev === 1;
}

function hashDateKey(dateKey: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateKey.length; i++) {
    h ^= dateKey.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

/** 依 YYYY-MM-DD 確定性抽出 3 項不重複每日戰術合約 */
export function generateDailyContracts(dateKey: string): DailyContractDef[] {
  const seed = hashDateKey(dateKey);
  const pool = [...CONTRACT_POOL];
  const picked: DailyContractDef[] = [];
  let s = seed || 1337;
  for (let i = 0; i < 3 && pool.length > 0; i++) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const idx = s % pool.length;
    picked.push(pool.splice(idx, 1)[0]);
  }
  return picked;
}
