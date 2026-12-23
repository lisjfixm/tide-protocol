/**
 * 《潮蝕協議》本地戰績榜（GDD 12.1.1 離線替代）
 * 直接由現有存檔欄位（regionBestWave / regionBestClearSec / clearedRegions /
 * recentRuns / weaponMastery / lifetimeStats）匯總，不新增重複持久化資料。
 */
import { REGIONS, REGION_MAP } from '../data/regions';
import { WEAPON_MAP } from '../data/weapons';
import type { Rarity } from '../data/types';
import type { MetaProfile } from './metaStore';

export interface RegionRecord {
  regionId: string;
  regionName: string;
  index: number;
  cleared: boolean;
  bestWave: number;
  targetWaves: number;
  /** 最快通關秒數；尚未通關為 null */
  bestClearSec: number | null;
}

export interface WeaponRecord {
  weaponId: string;
  name: string;
  rarity: Rarity;
  kills: number;
  damage: number;
  runsUsed: number;
}

function safeNonNegInt(v: unknown): number {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
}

/** 將秒數格式化為 M:SS 或 MM:SS */
export function formatRecordDuration(totalSec: number): string {
  const sec = Math.max(0, Math.floor(Number.isFinite(totalSec) ? totalSec : 0));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m >= 60
    ? `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${m}:${String(s).padStart(2, '0')}`;
}

/** 八大戰區個人紀錄（依區域順序） */
export function buildRegionRecords(profile: MetaProfile): RegionRecord[] {
  return REGIONS.map((r) => {
    const clear = profile.regionBestClearSec?.[r.id];
    const clearSec = Number.isFinite(Number(clear)) && Number(clear) > 0 ? Math.floor(Number(clear)) : null;
    return {
      regionId: r.id,
      regionName: r.name,
      index: r.index,
      cleared: (profile.clearedRegions ?? []).includes(r.id) || clearSec !== null,
      bestWave: Math.max(0, safeNonNegInt(profile.regionBestWave?.[r.id])),
      targetWaves: r.targetWaves,
      bestClearSec: clearSec,
    };
  });
}

/** 最快通關紀錄（跨區域取最小秒數） */
export function getFastestClear(profile: MetaProfile): { regionId: string; regionName: string; seconds: number } | null {
  let best: { regionId: string; regionName: string; seconds: number } | null = null;
  for (const [regionId, raw] of Object.entries(profile.regionBestClearSec ?? {})) {
    const seconds = safeNonNegInt(raw);
    if (seconds <= 0) continue;
    const region = REGION_MAP[regionId];
    if (!region) continue;
    if (!best || seconds < best.seconds) best = { regionId, regionName: region.name, seconds };
  }
  return best;
}

/** 兵器擊殺榜（依擊殺數排序，過濾未知武器 id；同擊殺以傷害次之） */
export function buildWeaponKillBoard(profile: MetaProfile, limit = 5): WeaponRecord[] {
  const rows: WeaponRecord[] = [];
  for (const [weaponId, entry] of Object.entries(profile.weaponMastery ?? {})) {
    const def = WEAPON_MAP[weaponId];
    if (!def || !entry || typeof entry !== 'object') continue;
    rows.push({
      weaponId,
      name: def.name,
      rarity: def.rarity,
      kills: safeNonNegInt(entry.totalKills),
      damage: safeNonNegInt(entry.totalDamage),
      runsUsed: safeNonNegInt(entry.runsUsed),
    });
  }
  return rows
    .filter((r) => r.kills > 0 || r.damage > 0)
    .sort((a, b) => b.kills - a.kills || b.damage - a.damage)
    .slice(0, Math.max(0, limit));
}
