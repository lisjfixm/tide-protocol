/**
 * 《潮蝕協議》幸存者元進度儲存層（v0.2.0）
 * 涵蓋信用點、強化樹、武器庫、護甲／飾品升級（GDD 10.1–10.3）、補給箱、職業、96 項里程碑領獎與存檔匯出入
 */
import { CHALLENGE_MAP } from '../data/challenges';
import { generateDailyContracts, getTodayDateKey, isPreviousDateKey } from '../data/dailyContracts';
import { ACCESSORY_MAP, ARMOR_MAP, CHEST_ORDER, CLASS_MAP, SUPPLY_CHESTS } from '../data/equipment';
import { evaluateMilestones, MILESTONE_MAP } from '../data/milestones';
import type { DailyContractMetric } from '../data/dailyContracts';
import { DIFFICULTIES, REGION_MAP } from '../data/regions';
import { SKILL_NODE_MAP } from '../data/skillTree';
import { ARMOR_SLOTS, BASE_PLAYER_STATS, type ArmorSlot, type ChestTier, type DifficultyId, type WeaponMasteryEntry, type WeaponTelemetryItem } from '../data/types';
import { WEAPON_MAP } from '../data/weapons';
import { rollSupplyChest, type ChestDropResult } from './chestLoot';
import { sanitizeDisabledModuleIds } from './modulePool';
import { sanitizeDisabledWeaponIds, toggleDisabledWeaponId } from './weaponPool';
import type { EquippedLoadout } from './stats';

export interface RunHistoryEntry {
  regionId: string;
  difficulty: DifficultyId;
  wave: number;
  kills: number;
  damageDealt: number;
  elapsedSec: number;
  victory: boolean;
  isEndless: boolean;
  timestamp: string;
}

export interface LoadoutPreset {
  name: string;
  activeClassId: string;
  equippedWeaponIds: string[];
  equippedArmor: Partial<Record<ArmorSlot, string>>;
  equippedAmuletId: string | null;
  equippedRingId: string | null;
}

export interface DailyStreakState {
  days: number;
  bestDays: number;
  /** 最後一次計入連簽的日期鍵（YYYY-MM-DD） */
  lastDate: string;
}

export interface MetaProfile {
  credits: number;
  selectedRegionId: string;
  selectedDifficulty: DifficultyId;
  /** GDD 11.5 挑戰修飾符：出戰前於戰區部署頁勾選（區域綁定項目僅在對應區域生效） */
  activeChallengeIds: string[];
  /** GDD 11.8.2 持久化升級卡池過濾：永久排除的模組卡 id（每稀有度保留最低池） */
  disabledModuleIds: string[];
  /** GDD 11.8.1 持久化武器池過濾：停用的武器 id（總池最低保留 15 把） */
  disabledWeaponIds: string[];
  unlockedSkillIds: string[];
  /** 已持有武器：id -> { level: 1..11, copies } */
  ownedWeapons: Record<string, { level: number; copies: number }>;
  equippedWeaponIds: string[];
  ownedArmors: Record<string, { level: number; copies: number }>;
  equippedArmor: Partial<Record<ArmorSlot, string>>;
  ownedAccessories: Record<string, { level: number; copies: number }>;
  equippedAmuletId: string | null;
  equippedRingId: string | null;
  ownedChests: Record<ChestTier, number>;
  unlockedClasses: string[];
  activeClassId: string;
  clearedRegions: string[];
  regionBestWave: Record<string, number>;
  /** 本地戰績榜：各區域最快通關秒數（僅計非無盡通關） */
  regionBestClearSec: Record<string, number>;
  claimedMilestoneIds: string[];
  loadoutPresets: (LoadoutPreset | null)[];
  recentRuns: RunHistoryEntry[];
  weaponMastery: Record<string, WeaponMasteryEntry>;
  dailyContracts: {
    dateKey: string;
    progress: Record<string, number>;
    claimedIds: string[];
  };
  /** GDD 11.7.1 連續簽到：當日 3 項合約全部領取計 +1 Day（各階段獎勵仍待 GDD） */
  dailyStreak: DailyStreakState;
  screenShakeScale: number;
  colorblindMode: boolean;
  floatingJoystick: boolean;
  mutedPref: boolean;
  /** 是否開啟恐怖廢墟遠景細節（大樓窗內殭屍與受襲剪影、閃爍街燈、探照燈與漂浮煙塵） */
  highDetailVista: boolean;
  /** 是否顯示極簡戰鬥浮字 */
  showDamageNumbers: boolean;
  /** 是否顯示左下／右下角純向量戰術雷達 */
  showRadar: boolean;
  /** 首次局內操作提示是否已關閉（一次性新手引導旗標） */
  seenFieldTips: boolean;
  /** 觸控搖桿介面偏好；null 代表依裝置能力自動偵測 */
  touchControls: boolean | null;
  /** GDD 11.10.1 鏡頭視野 FOV（50–110） */
  fieldOfView: number;
  /** GDD 11.10.2 主音量（0.0–1.0） */
  masterVolume: number;
  lifetimeStats: {
    runs: number;
    victories: number;
    totalKills: number;
    highestWave: number;
    totalCredits: number;
    elitesKilled: number;
    bossesKilled: number;
    chestsOpened: number;
    maxKillStreak: number;
    totalDamageDealt: number;
    /** GDD 11.10.4 終身統計補齊：遊玩時長（秒）／總承傷／總死亡／總尸潮 */
    playTimeSec: number;
    totalDamageTaken: number;
    deaths: number;
    totalWaves: number;
    clearedNightmareRegions: string[];
  };
}

const STORAGE_KEY = 'tide_erosion_protocol_profile_v1';

/** 初始信用點（GDD 10.1 新手啟動補給） */
const STARTING_CREDITS = 80;

/** 初始幸存者檔案（含制式短刃 + 啟動補給，便於首局體驗與元進度驗證） */
export function createInitialProfile(): MetaProfile {
  return {
    credits: STARTING_CREDITS,
    selectedRegionId: 'outskirts_line',
    selectedDifficulty: 'normal',
    activeChallengeIds: [],
    disabledModuleIds: [],
    disabledWeaponIds: [],
    unlockedSkillIds: [],
    ownedWeapons: {
      standard_blade: { level: 1, copies: 1 },
      rail_bow: { level: 1, copies: 1 },
    },
    equippedWeaponIds: ['standard_blade', 'rail_bow'],
    ownedArmors: {
      rusted_chest: { level: 1, copies: 1 },
    },
    equippedArmor: {
      chest: 'rusted_chest',
    },
    ownedAccessories: {},
    equippedAmuletId: null,
    equippedRingId: null,
    ownedChests: {
      common: 2,
      refined: 0,
      advanced: 0,
      elite: 0,
      mythic: 0,
    },
    unlockedClasses: ['scavenger'],
    activeClassId: 'scavenger',
    clearedRegions: [],
    regionBestWave: {},
    regionBestClearSec: {},
    claimedMilestoneIds: [],
    loadoutPresets: [null, null, null],
    recentRuns: [],
    weaponMastery: {},
    dailyContracts: {
      dateKey: getTodayDateKey(),
      progress: {},
      claimedIds: [],
    },
    dailyStreak: {
      days: 0,
      bestDays: 0,
      lastDate: '',
    },
    screenShakeScale: 1,
    colorblindMode: false,
    floatingJoystick: false,
    mutedPref: false,
    highDetailVista: true,
    showDamageNumbers: true,
    showRadar: true,
    seenFieldTips: false,
    touchControls: null,
    fieldOfView: 52,
    masterVolume: 1,
    lifetimeStats: {
      runs: 0,
      victories: 0,
      totalKills: 0,
      highestWave: 0,
      totalCredits: STARTING_CREDITS,
      elitesKilled: 0,
      bossesKilled: 0,
      chestsOpened: 0,
      maxKillStreak: 0,
      totalDamageDealt: 0,
      playTimeSec: 0,
      totalDamageTaken: 0,
      deaths: 0,
      totalWaves: 0,
      clearedNightmareRegions: [],
    },
  };
}

/** 取武器目錄等級段數上限（向最長等級表對齊，避免硬編碼） */
function weaponLevelMax(map: Record<string, { levels?: unknown[] }>): number {
  let max = 1;
  for (const def of Object.values(map)) {
    if (Array.isArray(def.levels)) max = Math.max(max, def.levels.length);
  }
  return max;
}

/** 有限非負整數兜底（存檔可能帶入字串／null／NaN） */
function finiteInt(value: unknown, fallback = 0): number {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.floor(n)) : fallback;
}

/** 正規化武器／護甲／飾品持有條目：等級夾取到有效段、份數非負 */
function sanitizeOwnedGear(
  raw: unknown,
  levelMax: number,
  knownMap: Record<string, unknown>,
): Record<string, { level: number; copies: number }> {
  const out: Record<string, { level: number; copies: number }> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!knownMap[id] || !entry || typeof entry !== 'object') continue;
    const e = entry as { level?: unknown; copies?: unknown };
    const level = Math.max(1, Math.min(levelMax, finiteInt(e.level, 1)));
    out[id] = { level, copies: finiteInt(e.copies, 1) };
  }
  return out;
}

function sanitizeMastery(raw: unknown): Record<string, WeaponMasteryEntry> {
  const out: Record<string, WeaponMasteryEntry> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [id, entry] of Object.entries(raw as Record<string, unknown>)) {
    if (!WEAPON_MAP[id]) continue;
    if (!entry || typeof entry !== 'object') continue;
    const e = entry as Partial<WeaponMasteryEntry>;
    out[id] = {
      totalDamage: finiteInt(e.totalDamage),
      totalKills: finiteInt(e.totalKills),
      runsUsed: finiteInt(e.runsUsed, 1),
    };
  }
  return out;
}

function sanitizeIdList(raw: unknown, knownMap: Record<string, unknown>): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const id of raw) {
    if (typeof id === 'string' && knownMap[id] && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  return out;
}

function sanitizeEquippedArmor(
  raw: unknown,
  ownedArmors: Record<string, unknown>,
): Partial<Record<ArmorSlot, string>> {
  const out: Partial<Record<ArmorSlot, string>> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const slot of ARMOR_SLOTS) {
    const id = (raw as Record<string, unknown>)[slot];
    // 與護符／戒指對稱：必須同時在目錄內且已持有
    if (typeof id === 'string' && ARMOR_MAP[id] && ownedArmors[id]) out[slot] = id;
  }
  return out;
}

/** 正規化出戰配置預設槽：裝備歸屬與職業合法性於套用時再過濾，此處僅校驗型別與槽位 */
function sanitizePreset(raw: unknown): LoadoutPreset | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const equippedWeaponIds = Array.isArray(r.equippedWeaponIds)
    ? r.equippedWeaponIds.filter((id): id is string => typeof id === 'string' && Boolean(WEAPON_MAP[id]))
    : [];
  const equippedArmor: Partial<Record<ArmorSlot, string>> = {};
  if (r.equippedArmor && typeof r.equippedArmor === 'object') {
    for (const slot of ARMOR_SLOTS) {
      const id = (r.equippedArmor as Record<string, unknown>)[slot];
      if (typeof id === 'string' && ARMOR_MAP[id]) equippedArmor[slot] = id;
    }
  }
  const presetAmulet = typeof r.equippedAmuletId === 'string' ? r.equippedAmuletId : null;
  const presetRing = typeof r.equippedRingId === 'string' ? r.equippedRingId : null;
  return {
    name: typeof r.name === 'string' && r.name.trim() ? r.name.slice(0, 24) : '方案',
    activeClassId: typeof r.activeClassId === 'string' ? r.activeClassId : 'scavenger',
    equippedWeaponIds,
    equippedArmor,
    equippedAmuletId:
      presetAmulet && ACCESSORY_MAP[presetAmulet]?.kind === 'amulet' ? presetAmulet : null,
    equippedRingId:
      presetRing && ACCESSORY_MAP[presetRing]?.kind === 'ring' ? presetRing : null,
  };
}

const CONTRACT_METRICS: ReadonlySet<DailyContractMetric> = new Set([
  'kills',
  'elites',
  'bosses',
  'victories',
  'streak',
  'damage',
  'runs',
  'playtime',
]);

function sanitizeProgress(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [metric, value] of Object.entries(raw as Record<string, unknown>)) {
    if (CONTRACT_METRICS.has(metric as DailyContractMetric)) {
      out[metric] = finiteInt(value);
    }
  }
  return out;
}

function sanitizeContractClaimed(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const valid = new Set(generateDailyContracts(getTodayDateKey()).map((c) => c.id));
  return raw.filter((id): id is string => typeof id === 'string' && valid.has(id));
}

function sanitizeBestWave(raw: unknown): Record<string, number> {
  const out: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return out;
  for (const [regionId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (REGION_MAP[regionId]) out[regionId] = finiteInt(value);
  }
  return out;
}

function sanitizeRecentRuns(raw: unknown): RunHistoryEntry[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((r): r is RunHistoryEntry => Boolean(r && typeof r === 'object'))
    .map((r) => ({
      regionId: typeof r.regionId === 'string' && REGION_MAP[r.regionId] ? r.regionId : 'outskirts_line',
      difficulty: r.difficulty in DIFFICULTIES ? r.difficulty : ('normal' as DifficultyId),
      wave: finiteInt(r.wave, 1),
      kills: finiteInt(r.kills),
      damageDealt: finiteInt(r.damageDealt),
      elapsedSec: finiteInt(r.elapsedSec),
      victory: Boolean(r.victory),
      isEndless: Boolean(r.isEndless),
      timestamp: typeof r.timestamp === 'string' ? r.timestamp : new Date().toISOString(),
    }))
    .slice(0, 10);
}

function mergeWithDefaults(parsed: Partial<MetaProfile>): MetaProfile {
  const base = createInitialProfile();
  const parsedStats =
    parsed.lifetimeStats && typeof parsed.lifetimeStats === 'object' && !Array.isArray(parsed.lifetimeStats)
      ? (parsed.lifetimeStats as Partial<MetaProfile['lifetimeStats']>)
      : ({} as Partial<MetaProfile['lifetimeStats']>);
  const safeDifficulty: DifficultyId =
    parsed.selectedDifficulty && parsed.selectedDifficulty in DIFFICULTIES
      ? parsed.selectedDifficulty
      : 'normal';
  const safeRegionId =
    parsed.selectedRegionId && REGION_MAP[parsed.selectedRegionId]
      ? parsed.selectedRegionId
      : base.selectedRegionId;
  const ownedWeapons = sanitizeOwnedGear(parsed.ownedWeapons, weaponLevelMax(WEAPON_MAP), WEAPON_MAP);
  const ownedArmors = sanitizeOwnedGear(parsed.ownedArmors, weaponLevelMax(ARMOR_MAP), ARMOR_MAP);
  const ownedAccessories = sanitizeOwnedGear(parsed.ownedAccessories, weaponLevelMax(ACCESSORY_MAP), ACCESSORY_MAP);
  const unlockedSkillIds = sanitizeIdList(parsed.unlockedSkillIds, SKILL_NODE_MAP);
  const equippedWeaponIds = sanitizeIdList(parsed.equippedWeaponIds, WEAPON_MAP).filter(
    (id) => Boolean(ownedWeapons[id]),
  );
  const unlockedClassesRaw = sanitizeIdList(parsed.unlockedClasses, CLASS_MAP);
  const unlockedClasses =
    unlockedClassesRaw.length > 0 ? unlockedClassesRaw : [...base.unlockedClasses];
  const activeClassId =
    parsed.activeClassId &&
    CLASS_MAP[parsed.activeClassId] &&
    unlockedClasses.includes(parsed.activeClassId)
      ? parsed.activeClassId
      : base.activeClassId;
  const equippedArmor = sanitizeEquippedArmor(parsed.equippedArmor, ownedArmors);
  const equippedAmuletId =
    parsed.equippedAmuletId &&
    ACCESSORY_MAP[parsed.equippedAmuletId]?.kind === 'amulet' &&
    ownedAccessories[parsed.equippedAmuletId]
      ? parsed.equippedAmuletId
      : null;
  const equippedRingId =
    parsed.equippedRingId &&
    ACCESSORY_MAP[parsed.equippedRingId]?.kind === 'ring' &&
    ownedAccessories[parsed.equippedRingId]
      ? parsed.equippedRingId
      : null;
  // 與匯入路徑對稱的空武器兜底：持槍全被白名單過濾時回填制式武器，避免空槽進入運行時
  if (Object.keys(ownedWeapons).length === 0) {
    ownedWeapons['standard_blade'] = { level: 1, copies: 1 };
  }
  // 此時 ownedWeapons 必非空：上方空池已回填 standard_blade，首把武器取值安全
  // 與 applyLoadoutPreset 對稱：出戰武器不超過目前強化樹解鎖的槽位上限
  const maxWeaponSlots = getMaxWeaponSlots(unlockedSkillIds);
  const finalWeaponIds = (
    equippedWeaponIds.length > 0 ? equippedWeaponIds : [Object.keys(ownedWeapons)[0]]
  ).slice(0, maxWeaponSlots);
  const rawStreak =
    parsed.dailyStreak && typeof parsed.dailyStreak === 'object'
      ? (parsed.dailyStreak as Partial<DailyStreakState>)
      : {};
  const streakDays = finiteInt(rawStreak.days);
  const streakBestDays = Math.max(streakDays, finiteInt(rawStreak.bestDays));
  const streakLastDate =
    typeof rawStreak.lastDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawStreak.lastDate)
      ? rawStreak.lastDate
      : '';
  return {
    ...base,
    selectedDifficulty: safeDifficulty,
    selectedRegionId: safeRegionId,
    activeChallengeIds: sanitizeIdList(parsed.activeChallengeIds, CHALLENGE_MAP),
    disabledModuleIds: sanitizeDisabledModuleIds(parsed.disabledModuleIds),
    disabledWeaponIds: sanitizeDisabledWeaponIds(parsed.disabledWeaponIds, finalWeaponIds),
    credits: Number.isFinite(Number(parsed.credits)) ? Math.max(0, Math.floor(Number(parsed.credits))) : base.credits,
    ownedWeapons,
    ownedArmors,
    ownedAccessories,
    equippedWeaponIds: finalWeaponIds,
    equippedArmor,
    equippedAmuletId,
    equippedRingId,
    unlockedClasses,
    activeClassId,
    unlockedSkillIds,
    loadoutPresets: Array.isArray(parsed.loadoutPresets)
      ? [0, 1, 2].map((i) => sanitizePreset(parsed.loadoutPresets?.[i]))
      : [null, null, null],
    recentRuns: sanitizeRecentRuns(parsed.recentRuns),
    weaponMastery: sanitizeMastery(parsed.weaponMastery),
    dailyContracts:
      parsed.dailyContracts && parsed.dailyContracts.dateKey === getTodayDateKey()
        ? {
            dateKey: parsed.dailyContracts.dateKey,
            progress: sanitizeProgress(parsed.dailyContracts.progress),
            claimedIds: sanitizeContractClaimed(parsed.dailyContracts.claimedIds),
          }
        : {
            dateKey: getTodayDateKey(),
            progress: {},
            claimedIds: [],
          },
    dailyStreak: {
      days: streakDays,
      bestDays: streakBestDays,
      lastDate: streakLastDate,
    },
    screenShakeScale: Number.isFinite(Number(parsed.screenShakeScale))
      ? Math.max(0, Math.min(2, Number(parsed.screenShakeScale)))
      : 1,
    colorblindMode: Boolean(parsed.colorblindMode),
    floatingJoystick: Boolean(parsed.floatingJoystick),
    mutedPref: Boolean(parsed.mutedPref),
    highDetailVista: Boolean(parsed.highDetailVista ?? base.highDetailVista),
    claimedMilestoneIds: sanitizeIdList(parsed.claimedMilestoneIds, MILESTONE_MAP),
    regionBestWave: sanitizeBestWave(parsed.regionBestWave),
    regionBestClearSec: sanitizeBestWave(parsed.regionBestClearSec),
    clearedRegions: sanitizeIdList(parsed.clearedRegions, REGION_MAP),
    showDamageNumbers: Boolean(parsed.showDamageNumbers ?? base.showDamageNumbers),
    showRadar: Boolean(parsed.showRadar ?? base.showRadar),
    seenFieldTips: Boolean(parsed.seenFieldTips),
    touchControls: typeof parsed.touchControls === 'boolean' ? parsed.touchControls : null,
    fieldOfView: Number.isFinite(Number(parsed.fieldOfView))
      ? Math.max(50, Math.min(110, Math.round(Number(parsed.fieldOfView))))
      : base.fieldOfView,
    masterVolume: Number.isFinite(Number(parsed.masterVolume))
      ? Math.max(0, Math.min(1, Number(parsed.masterVolume)))
      : base.masterVolume,
    ownedChests: {
      ...base.ownedChests,
      ...Object.fromEntries(
        CHEST_ORDER.map((tier) => [
          tier,
          finiteInt((parsed.ownedChests as Record<string, unknown> | undefined)?.[tier] ?? base.ownedChests[tier]),
        ]),
      ),
    } as MetaProfile['ownedChests'],
    lifetimeStats: {
      ...base.lifetimeStats,
      ...parsedStats,
      runs: finiteInt(parsedStats.runs),
      victories: finiteInt(parsedStats.victories),
      totalKills: finiteInt(parsedStats.totalKills),
      highestWave: finiteInt(parsedStats.highestWave),
      totalCredits: finiteInt(parsedStats.totalCredits),
      elitesKilled: finiteInt(parsedStats.elitesKilled),
      bossesKilled: finiteInt(parsedStats.bossesKilled),
      chestsOpened: finiteInt(parsedStats.chestsOpened),
      maxKillStreak: finiteInt(parsedStats.maxKillStreak),
      totalDamageDealt: finiteInt(parsedStats.totalDamageDealt),
      playTimeSec: finiteInt(parsedStats.playTimeSec),
      totalDamageTaken: finiteInt(parsedStats.totalDamageTaken),
      deaths: finiteInt(parsedStats.deaths),
      totalWaves: finiteInt(parsedStats.totalWaves),
      clearedNightmareRegions: sanitizeIdList(parsedStats.clearedNightmareRegions, REGION_MAP),
    },
  };
}

export function loadProfile(): MetaProfile {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProfile();
    const parsed = JSON.parse(raw) as Partial<MetaProfile>;
    return mergeWithDefaults(parsed);
  } catch {
    return createInitialProfile();
  }
}

export function saveProfile(profile: MetaProfile): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // 忽略儲存空間受限錯誤
  }
}

export function exportProfileJson(profile: MetaProfile): string {
  return JSON.stringify(
    {
      schema: 'tide_erosion_protocol_save',
      version: '1.5.0',
      exportedAt: new Date().toISOString(),
      profile,
    },
    null,
    2,
  );
}

export function importProfileJson(
  rawJson: string,
): { ok: boolean; profile?: MetaProfile; reason?: string } {
  try {
    const parsed = JSON.parse(rawJson) as Record<string, unknown>;
    const candidate =
      parsed && typeof parsed === 'object' && parsed.profile && typeof parsed.profile === 'object'
        ? (parsed.profile as Partial<MetaProfile>)
        : (parsed as Partial<MetaProfile>);

    if (
      !candidate ||
      typeof candidate !== 'object' ||
      typeof candidate.credits !== 'number' ||
      !candidate.ownedWeapons ||
      typeof candidate.ownedWeapons !== 'object'
    ) {
      return { ok: false, reason: '存檔格式不符或缺少必要欄位' };
    }

    const merged = mergeWithDefaults(candidate);
    if (merged.equippedWeaponIds.length === 0) {
      const firstOwned = Object.keys(merged.ownedWeapons)[0] ?? 'standard_blade';
      if (!merged.ownedWeapons[firstOwned]) {
        merged.ownedWeapons[firstOwned] = { level: 1, copies: 1 };
      }
      merged.equippedWeaponIds = [firstOwned];
    }
    return { ok: true, profile: merged };
  } catch {
    return { ok: false, reason: '無法解析 JSON 內容，請確認存檔字串完整' };
  }
}

export function resetProfile(): MetaProfile {
  const fresh = createInitialProfile();
  saveProfile(fresh);
  return fresh;
}

export function getMaxWeaponSlots(unlockedSkillIds: string[]): number {
  let slots = BASE_PLAYER_STATS.weaponSlots;
  for (const id of unlockedSkillIds) {
    const n = SKILL_NODE_MAP[id];
    if (n?.statDelta?.weaponSlots) slots = Math.max(slots, n.statDelta.weaponSlots);
  }
  return slots;
}

export function profileToLoadout(profile: MetaProfile): EquippedLoadout {
  const armor: EquippedLoadout['armor'] = {};
  for (const slot of ARMOR_SLOTS) {
    const id = profile.equippedArmor[slot];
    if (id && profile.ownedArmors[id]) {
      armor[slot] = { id, level: profile.ownedArmors[id].level };
    }
  }
  const weaponLevels: Record<string, number> = {};
  for (const [id, data] of Object.entries(profile.ownedWeapons)) {
    weaponLevels[id] = data.level;
  }
  return {
    weaponIds: profile.equippedWeaponIds.filter((id) => Boolean(profile.ownedWeapons[id])),
    weaponLevels,
    armor,
    amulet:
      profile.equippedAmuletId && profile.ownedAccessories[profile.equippedAmuletId]
        ? { id: profile.equippedAmuletId, level: profile.ownedAccessories[profile.equippedAmuletId].level }
        : undefined,
    ring:
      profile.equippedRingId && profile.ownedAccessories[profile.equippedRingId]
        ? { id: profile.equippedRingId, level: profile.ownedAccessories[profile.equippedRingId].level }
        : undefined,
  };
}

/** 解鎖長期強化樹節點 */
export function unlockSkillNode(profile: MetaProfile, nodeId: string): { ok: boolean; profile: MetaProfile; reason?: string } {
  const node = SKILL_NODE_MAP[nodeId];
  if (!node) return { ok: false, profile, reason: '找不到節點' };
  if (profile.unlockedSkillIds.includes(nodeId)) return { ok: false, profile, reason: '已解鎖' };
  if (node.costCR === null) return { ok: false, profile, reason: '該節點費用〔待補〕，暫不開放解鎖' };
  if (node.prereqId && !profile.unlockedSkillIds.includes(node.prereqId)) {
    return { ok: false, profile, reason: '尚未解鎖前置節點' };
  }
  if (profile.credits < node.costCR) return { ok: false, profile, reason: '信用點不足' };

  return {
    ok: true,
    profile: {
      ...profile,
      credits: profile.credits - node.costCR,
      unlockedSkillIds: [...profile.unlockedSkillIds, nodeId],
    },
  };
}

/** 購買或開啟補給箱 */
export function openSupplyChest(
  profile: MetaProfile,
  tier: ChestTier,
  buyWithCredits: boolean,
  rng: () => number = Math.random,
): { ok: boolean; profile: MetaProfile; drop?: ChestDropResult; reason?: string } {
  const chestDef = SUPPLY_CHESTS[tier];
  if (!chestDef) return { ok: false, profile, reason: '找不到補給箱' };
  let nextCredits = profile.credits;
  const nextChests = { ...profile.ownedChests };

  if (buyWithCredits) {
    if (nextCredits < chestDef.costCR) return { ok: false, profile, reason: '信用點不足' };
    nextCredits -= chestDef.costCR;
  } else {
    if ((nextChests[tier] ?? 0) <= 0) return { ok: false, profile, reason: '沒有庫存補給箱' };
    nextChests[tier] -= 1;
  }

  const drop = rollSupplyChest(tier, rng, profile.disabledWeaponIds);
  const nextWeapons = { ...profile.ownedWeapons };
  const nextArmors = { ...profile.ownedArmors };
  const nextAcc = { ...profile.ownedAccessories };

  if (drop.kind === 'weapon') {
    const cur = nextWeapons[drop.id];
    nextWeapons[drop.id] = cur ? { ...cur, copies: cur.copies + 1 } : { level: 1, copies: 1 };
  } else if (drop.kind === 'armor') {
    const cur = nextArmors[drop.id];
    nextArmors[drop.id] = cur ? { ...cur, copies: cur.copies + 1 } : { level: 1, copies: 1 };
  } else {
    const cur = nextAcc[drop.id];
    nextAcc[drop.id] = cur ? { ...cur, copies: cur.copies + 1 } : { level: 1, copies: 1 };
  }

  return {
    ok: true,
    drop,
    profile: {
      ...profile,
      credits: nextCredits,
      ownedChests: nextChests,
      ownedWeapons: nextWeapons,
      ownedArmors: nextArmors,
      ownedAccessories: nextAcc,
      lifetimeStats: {
        ...profile.lifetimeStats,
        chestsOpened: profile.lifetimeStats.chestsOpened + 1,
      },
    },
  };
}

/** 批次開啟庫存補給箱（最多一次開啟 count 個，節省重複點擊） */
export function openSupplyChestsBatch(
  profile: MetaProfile,
  tier: ChestTier,
  count: number,
  rng: () => number = Math.random,
): { ok: boolean; profile: MetaProfile; drops: ChestDropResult[] } {
  const available = Math.min(Math.max(0, Math.floor(count)), profile.ownedChests[tier] ?? 0);
  if (available <= 0) return { ok: false, profile, drops: [] };

  let current = profile;
  const drops: ChestDropResult[] = [];
  for (let i = 0; i < available; i++) {
    const res = openSupplyChest(current, tier, false, rng);
    if (!res.ok || !res.drop) break;
    current = res.profile;
    drops.push(res.drop);
  }
  return { ok: drops.length > 0, profile: current, drops };
}

/** 切換裝備武器（遵守強化樹解鎖之武器槽上限） */
export function toggleEquipWeapon(profile: MetaProfile, weaponId: string): MetaProfile {
  if (!profile.ownedWeapons[weaponId]) return profile;
  const exists = profile.equippedWeaponIds.includes(weaponId);
  if (exists) {
    // 至少保留 1 把武器進場
    if (profile.equippedWeaponIds.length <= 1) return profile;
    return {
      ...profile,
      equippedWeaponIds: profile.equippedWeaponIds.filter((id) => id !== weaponId),
    };
  }
  const maxSlots = getMaxWeaponSlots(profile.unlockedSkillIds);
  if (profile.equippedWeaponIds.length >= maxSlots) return profile;
  // 裝備停用中的武器時自動恢復其掉落池（出戰武器不允許留在停用清單）
  const nextDisabled = (profile.disabledWeaponIds ?? []).filter((id) => id !== weaponId);
  return {
    ...profile,
    equippedWeaponIds: [...profile.equippedWeaponIds, weaponId],
    disabledWeaponIds: nextDisabled,
  };
}

/** GDD 11.8.1 切換武器池停用狀態（正出戰武器鎖定；池最低 15 把） */
export function toggleWeaponPoolId(
  profile: MetaProfile,
  weaponId: string,
): { ok: boolean; profile: MetaProfile; reason?: string } {
  const res = toggleDisabledWeaponId(profile.disabledWeaponIds, weaponId, profile.equippedWeaponIds);
  if (!res.ok) return { ok: false, profile, reason: res.reason };
  return { ok: true, profile: { ...profile, disabledWeaponIds: res.ids } };
}

/** 升級武器等級（I → XI，消耗信用點） */
export function upgradeWeaponLevel(profile: MetaProfile, weaponId: string): { ok: boolean; profile: MetaProfile; cost: number } {
  const owned = profile.ownedWeapons[weaponId];
  const def = WEAPON_MAP[weaponId];
  if (!owned || !def || owned.level >= def.levels.length) return { ok: false, profile, cost: 0 };
  // worn（破旧）檔升級費用 GDD 尚待重分配，暫沿用末檔係數 18，標記待調
  const rarityFactor =
    def.rarity === 'common' ? 1 : def.rarity === 'refined' ? 2.2 : def.rarity === 'advanced' ? 4.5 : def.rarity === 'elite' ? 9 : 18;
  const cost = Math.round(20 * owned.level * owned.level * rarityFactor);
  if (profile.credits < cost) return { ok: false, profile, cost };

  return {
    ok: true,
    cost,
    profile: {
      ...profile,
      credits: profile.credits - cost,
      ownedWeapons: {
        ...profile.ownedWeapons,
        [weaponId]: { ...owned, level: owned.level + 1 },
      },
    },
  };
}

/** 升級護甲等級（GDD 10.1：Lv.1 → Lv.6，消耗對應 CR 與重複份數 copies） */
export function upgradeArmorLevel(
  profile: MetaProfile,
  armorId: string,
): { ok: boolean; profile: MetaProfile; costCR: number; costCopies: number; reason?: string } {
  const owned = profile.ownedArmors[armorId];
  const def = ARMOR_MAP[armorId];
  if (!owned || !def) return { ok: false, profile, costCR: 0, costCopies: 0, reason: '未持有該護甲' };
  const row = def.levels[owned.level - 1];
  if (!row || row.upgradeCR === null || row.copies === null || owned.level >= def.levels.length) {
    return { ok: false, profile, costCR: 0, costCopies: 0, reason: '已達最高階' };
  }
  if (profile.credits < row.upgradeCR) {
    return { ok: false, profile, costCR: row.upgradeCR, costCopies: row.copies, reason: '信用點不足' };
  }
  if (owned.copies < row.copies) {
    return { ok: false, profile, costCR: row.upgradeCR, costCopies: row.copies, reason: '重複份數不足' };
  }

  return {
    ok: true,
    costCR: row.upgradeCR,
    costCopies: row.copies,
    profile: {
      ...profile,
      credits: profile.credits - row.upgradeCR,
      ownedArmors: {
        ...profile.ownedArmors,
        [armorId]: {
          level: owned.level + 1,
          copies: owned.copies - row.copies,
        },
      },
    },
  };
}

/** 升級飾品（護符／戒指）等級（GDD 10.2 & 10.3：Lv.1 → Lv.6，消耗 CR 與重複份數） */
export function upgradeAccessoryLevel(
  profile: MetaProfile,
  accessoryId: string,
): { ok: boolean; profile: MetaProfile; costCR: number; costCopies: number; reason?: string } {
  const owned = profile.ownedAccessories[accessoryId];
  const def = ACCESSORY_MAP[accessoryId];
  if (!owned || !def) return { ok: false, profile, costCR: 0, costCopies: 0, reason: '未持有該飾品' };
  const row = def.levels[owned.level - 1];
  if (!row || row.upgradeCR === null || row.copies === null || owned.level >= def.levels.length) {
    return { ok: false, profile, costCR: 0, costCopies: 0, reason: '已達最高階' };
  }
  if (profile.credits < row.upgradeCR) {
    return { ok: false, profile, costCR: row.upgradeCR, costCopies: row.copies, reason: '信用點不足' };
  }
  if (owned.copies < row.copies) {
    return { ok: false, profile, costCR: row.upgradeCR, costCopies: row.copies, reason: '重複份數不足' };
  }

  return {
    ok: true,
    costCR: row.upgradeCR,
    costCopies: row.copies,
    profile: {
      ...profile,
      credits: profile.credits - row.upgradeCR,
      ownedAccessories: {
        ...profile.ownedAccessories,
        [accessoryId]: {
          level: owned.level + 1,
          copies: owned.copies - row.copies,
        },
      },
    },
  };
}

/** 領取單項已完成里程碑獎勵 */
export function claimMilestone(
  profile: MetaProfile,
  milestoneId: string,
): { ok: boolean; profile: MetaProfile; rewardCR: number; reason?: string } {
  const def = MILESTONE_MAP[milestoneId];
  if (!def) return { ok: false, profile, rewardCR: 0, reason: '找不到里程碑' };
  const evaluated = evaluateMilestones(profile).find((m) => m.id === milestoneId);
  if (!evaluated || !evaluated.claimable) {
    return { ok: false, profile, rewardCR: 0, reason: '尚未達成或已領取' };
  }

  return {
    ok: true,
    rewardCR: def.rewardCR,
    profile: {
      ...profile,
      credits: profile.credits + def.rewardCR,
      claimedMilestoneIds: [...profile.claimedMilestoneIds, milestoneId],
      lifetimeStats: {
        ...profile.lifetimeStats,
        totalCredits: profile.lifetimeStats.totalCredits + def.rewardCR,
      },
    },
  };
}

/** 一鍵領取所有可領取里程碑獎勵 */
export function claimAllMilestones(
  profile: MetaProfile,
): { ok: boolean; profile: MetaProfile; count: number; totalCR: number } {
  const claimable = evaluateMilestones(profile).filter((m) => m.claimable);
  if (claimable.length === 0) {
    return { ok: false, profile, count: 0, totalCR: 0 };
  }
  const totalCR = claimable.reduce((sum, m) => sum + m.rewardCR, 0);
  const nextClaimed = [...profile.claimedMilestoneIds, ...claimable.map((m) => m.id)];

  return {
    ok: true,
    count: claimable.length,
    totalCR,
    profile: {
      ...profile,
      credits: profile.credits + totalCR,
      claimedMilestoneIds: nextClaimed,
      lifetimeStats: {
        ...profile.lifetimeStats,
        totalCredits: profile.lifetimeStats.totalCredits + totalCR,
      },
    },
  };
}

/** 解鎖或切換職業 */
export function selectOrUnlockClass(profile: MetaProfile, classId: string): { ok: boolean; profile: MetaProfile; reason?: string } {
  const cls = CLASS_MAP[classId];
  if (!cls) return { ok: false, profile, reason: '找不到職業' };
  if (profile.unlockedClasses.includes(classId)) {
    return { ok: true, profile: { ...profile, activeClassId: classId } };
  }
  if (profile.credits < cls.costCR) {
    return { ok: false, profile, reason: '信用點不足' };
  }
  return {
    ok: true,
    profile: {
      ...profile,
      credits: profile.credits - cls.costCR,
      unlockedClasses: [...profile.unlockedClasses, classId],
      activeClassId: classId,
    },
  };
}


/** 儲存目前出戰配置至指定預設槽（0–2） */
export function saveLoadoutPreset(
  profile: MetaProfile,
  slotIndex: number,
  name?: string,
): MetaProfile {
  if (slotIndex < 0 || slotIndex > 2) return profile;
  const nextPresets = [...(profile.loadoutPresets ?? [null, null, null])];
  while (nextPresets.length < 3) nextPresets.push(null);
  nextPresets[slotIndex] = {
    name: name?.trim() || `方案 ${slotIndex + 1}`,
    activeClassId: profile.activeClassId,
    equippedWeaponIds: [...profile.equippedWeaponIds],
    equippedArmor: { ...profile.equippedArmor },
    equippedAmuletId: profile.equippedAmuletId,
    equippedRingId: profile.equippedRingId,
  };
  return { ...profile, loadoutPresets: nextPresets };
}

/** 套用已儲存之出戰配置（自動過濾未持有裝備與武器槽上限） */
export function applyLoadoutPreset(profile: MetaProfile, slotIndex: number): MetaProfile {
  const preset = profile.loadoutPresets?.[slotIndex];
  if (!preset || typeof preset !== 'object') return profile;
  const presetWeapons = Array.isArray(preset.equippedWeaponIds) ? preset.equippedWeaponIds : [];
  const presetArmor = preset.equippedArmor && typeof preset.equippedArmor === 'object' ? preset.equippedArmor : {};
  const maxSlots = getMaxWeaponSlots(profile.unlockedSkillIds);
  const validWeapons = presetWeapons
    .filter((id): id is string => typeof id === 'string' && Boolean(profile.ownedWeapons[id]))
    .slice(0, maxSlots);
  const finalWeapons =
    validWeapons.length > 0 ? validWeapons : profile.equippedWeaponIds;

  const validArmor: Partial<Record<ArmorSlot, string>> = {};
  for (const slot of ARMOR_SLOTS) {
    const aid = presetArmor[slot];
    if (aid && profile.ownedArmors[aid]) validArmor[slot] = aid;
  }

  return {
    ...profile,
    activeClassId: profile.unlockedClasses.includes(preset.activeClassId)
      ? preset.activeClassId
      : profile.activeClassId,
    equippedWeaponIds: finalWeapons,
    equippedArmor: validArmor,
    equippedAmuletId:
      preset.equippedAmuletId &&
      ACCESSORY_MAP[preset.equippedAmuletId]?.kind === 'amulet' &&
      profile.ownedAccessories[preset.equippedAmuletId]
        ? preset.equippedAmuletId
        : null,
    equippedRingId:
      preset.equippedRingId &&
      ACCESSORY_MAP[preset.equippedRingId]?.kind === 'ring' &&
      profile.ownedAccessories[preset.equippedRingId]
        ? preset.equippedRingId
        : null,
  };
}


const RARITY_RANK: Record<string, number> = {
  worn: 0,
  common: 1,
  refined: 2,
  advanced: 3,
  elite: 4,
  mythic: 5,
};

/** 一鍵自動穿戴當前已持有之最高戰力武器、護甲與飾品配置 */
export function autoEquipBestLoadout(profile: MetaProfile): MetaProfile {
  const maxSlots = getMaxWeaponSlots(profile.unlockedSkillIds);

  // 武器依（稀有度權重 * 100 + 等級 * 12）排序取前 maxSlots 把
  const bestWeapons = Object.entries(profile.ownedWeapons)
    .filter(([id]) => Boolean(WEAPON_MAP[id]))
    .sort(([idA, dA], [idB, dB]) => {
      const sA = (RARITY_RANK[WEAPON_MAP[idA].rarity] ?? 0) * 100 + dA.level * 12;
      const sB = (RARITY_RANK[WEAPON_MAP[idB].rarity] ?? 0) * 100 + dB.level * 12;
      return sB - sA;
    })
    .slice(0, maxSlots)
    .map(([id]) => id);

  // 護甲各部位取當前等級最大結構值最高者
  const bestArmor: Partial<Record<ArmorSlot, string>> = {};
  for (const slot of ARMOR_SLOTS) {
    let bestId: string | undefined;
    let bestVal = -1;
    for (const [aid, d] of Object.entries(profile.ownedArmors)) {
      const def = ARMOR_MAP[aid];
      if (!def || def.slot !== slot) continue;
      const row = def.levels[Math.max(0, Math.min(def.levels.length - 1, d.level - 1))];
      if (!row) continue;
      const val = row.maxHealth + (row.armor ?? 0) * 15 + (row.evasion ?? 0) * 12;
      if (val > bestVal) {
        bestVal = val;
        bestId = aid;
      }
    }
    if (bestId) bestArmor[slot] = bestId;
  }

  // 護符與戒指取輸出增幅最高者
  let bestAmulet: string | null = null;
  let bestAmuletVal = -1;
  let bestRing: string | null = null;
  let bestRingVal = -1;
  for (const [accId, d] of Object.entries(profile.ownedAccessories)) {
    const def = ACCESSORY_MAP[accId];
    if (!def) continue;
    const row = def.levels[Math.max(0, Math.min(def.levels.length - 1, d.level - 1))];
    if (!row) continue;
    const val = row.damagePct + (row.critChance ?? 0) * 2 + (row.attackSpeedPct ?? 0) * 1.5;
    if (def.kind === 'amulet' && val > bestAmuletVal) {
      bestAmuletVal = val;
      bestAmulet = accId;
    } else if (def.kind === 'ring' && val > bestRingVal) {
      bestRingVal = val;
      bestRing = accId;
    }
  }

  return {
    ...profile,
    equippedWeaponIds: bestWeapons.length > 0 ? bestWeapons : profile.equippedWeaponIds,
    equippedArmor: bestArmor,
    equippedAmuletId: bestAmulet,
    equippedRingId: bestRing,
  };
}


/** 同步更新武器生涯熟練度與當日戰術懸賞合約進度 */
export function recordRunMasteryAndContracts(
  profile: MetaProfile,
  params: {
    kills: number;
    elitesKilled: number;
    bossesKilled: number;
    maxKillStreak: number;
    damageDealt: number;
    victory: boolean;
    weaponTelemetry: WeaponTelemetryItem[];
    /** GDD 11.7.1 遊玩時長型合約：本段結算新增遊玩秒數 */
    playTimeSec?: number;
    /** 續戰二次結算不重複計入出戰次數（擊殺／傷害已歸零） */
    countsAsRun?: boolean;
  },
  dateKey = getTodayDateKey(),
): MetaProfile {
  const countsAsRun = params.countsAsRun !== false;
  const nextMastery: Record<string, WeaponMasteryEntry> = { ...(profile.weaponMastery ?? {}) };
  // 同一 weaponId 若回報多筆（防禦性合併）：傷害／擊殺加總，出戰次數每把只 +1
  const aggregatedTelemetry = new Map<string, { damage: number; kills: number }>();
  for (const item of params.weaponTelemetry) {
    if (!item || typeof item.weaponId !== 'string' || !WEAPON_MAP[item.weaponId]) continue;
    const prev = aggregatedTelemetry.get(item.weaponId) ?? { damage: 0, kills: 0 };
    aggregatedTelemetry.set(item.weaponId, {
      damage: prev.damage + finiteInt(item.damage),
      kills: prev.kills + finiteInt(item.kills),
    });
  }
  for (const [weaponId, agg] of aggregatedTelemetry) {
    const prev = nextMastery[weaponId] ?? { totalDamage: 0, totalKills: 0, runsUsed: 0 };
    nextMastery[weaponId] = {
      totalDamage: prev.totalDamage + agg.damage,
      totalKills: prev.totalKills + agg.kills,
      runsUsed: prev.runsUsed + (countsAsRun ? 1 : 0),
    };
  }

  const baseDaily =
    profile.dailyContracts?.dateKey === dateKey
      ? profile.dailyContracts
      : { dateKey, progress: {}, claimedIds: [] };
  const nextProg = { ...baseDaily.progress };
  nextProg.kills = finiteInt((nextProg.kills ?? 0) + params.kills);
  nextProg.elites = finiteInt((nextProg.elites ?? 0) + params.elitesKilled);
  nextProg.bosses = finiteInt((nextProg.bosses ?? 0) + params.bossesKilled);
  nextProg.victories = finiteInt((nextProg.victories ?? 0) + (params.victory ? 1 : 0));
  nextProg.streak = Math.max(nextProg.streak ?? 0, finiteInt(params.maxKillStreak));
  nextProg.damage = finiteInt((nextProg.damage ?? 0) + params.damageDealt);
  nextProg.runs = finiteInt((nextProg.runs ?? 0) + (countsAsRun ? 1 : 0));
  nextProg.playtime = finiteInt((nextProg.playtime ?? 0) + finiteInt(params.playTimeSec));

  return {
    ...profile,
    weaponMastery: nextMastery,
    dailyContracts: {
      dateKey,
      progress: nextProg,
      claimedIds: baseDaily.claimedIds,
    },
  };
}

/** GDD 11.7.1 連續簽到推進：當日 3 項合約全部領取才 +1 Day；斷簽歸 1；每日只計一次 */
export function advanceDailyStreak(
  prev: DailyStreakState | undefined,
  dateKey: string,
  allClaimed: boolean,
): DailyStreakState {
  const safe: DailyStreakState = {
    days: finiteInt(prev?.days),
    bestDays: finiteInt(prev?.bestDays),
    lastDate: typeof prev?.lastDate === 'string' ? prev.lastDate : '',
  };
  if (!allClaimed || safe.lastDate === dateKey) {
    return { ...safe, bestDays: Math.max(safe.bestDays, safe.days) };
  }
  const days = isPreviousDateKey(safe.lastDate, dateKey) ? safe.days + 1 : 1;
  return { days, bestDays: Math.max(safe.bestDays, days), lastDate: dateKey };
}

/** 領取已完成之每日戰術懸賞合約獎勵 */
export function claimDailyContract(
  profile: MetaProfile,
  contractId: string,
  dateKey = getTodayDateKey(),
): { ok: boolean; profile: MetaProfile; reason?: string } {
  const contracts = generateDailyContracts(dateKey);
  const def = contracts.find((c) => c.id === contractId);
  if (!def) return { ok: false, profile, reason: '非今日合約' };

  const dc =
    profile.dailyContracts?.dateKey === dateKey
      ? profile.dailyContracts
      : { dateKey, progress: {}, claimedIds: [] };
  if (dc.claimedIds.includes(contractId)) return { ok: false, profile, reason: '已領取' };
  const current = dc.progress[def.metric] ?? 0;
  if (current < def.target) return { ok: false, profile, reason: '尚未達成目標' };

  const nextChests = { ...profile.ownedChests };
  if (def.rewardChest) {
    nextChests[def.rewardChest] = (nextChests[def.rewardChest] ?? 0) + 1;
  }

  const claimedIds = [...dc.claimedIds, contractId];
  const allClaimed = contracts.every((c) => claimedIds.includes(c.id));
  const nextStreak = advanceDailyStreak(profile.dailyStreak, dateKey, allClaimed);

  return {
    ok: true,
    profile: {
      ...profile,
      credits: profile.credits + def.rewardCR,
      ownedChests: nextChests,
      dailyContracts: {
        dateKey,
        progress: dc.progress,
        claimedIds,
      },
      dailyStreak: nextStreak,
      lifetimeStats: {
        ...profile.lifetimeStats,
        totalCredits: profile.lifetimeStats.totalCredits + def.rewardCR,
      },
    },
  };
}

/** 把單局結算增量併入終身統計（GDD 11.10.4；缺欄位以 0 兜底） */
export function accumulateLifetimeStats(
  prev: MetaProfile['lifetimeStats'],
  delta: {
    playTimeSec?: number;
    damageTaken?: number;
    wavesCleared?: number;
    died?: boolean;
  },
): MetaProfile['lifetimeStats'] {
  return {
    ...prev,
    playTimeSec: Math.max(0, (prev.playTimeSec ?? 0) + finiteInt(delta.playTimeSec)),
    totalDamageTaken: Math.max(0, (prev.totalDamageTaken ?? 0) + finiteInt(delta.damageTaken)),
    deaths: Math.max(0, (prev.deaths ?? 0) + (delta.died ? 1 : 0)),
    totalWaves: Math.max(0, (prev.totalWaves ?? 0) + finiteInt(delta.wavesCleared)),
  };
}


/** 一鍵強化所有滿足 GDD 10.1–10.3 CR 與 copies 條件的已持有護甲與飾品 */
export function upgradeAllAffordableGear(
  profile: MetaProfile,
): { ok: boolean; profile: MetaProfile; upgradedCount: number; totalSpentCR: number } {
  let current = profile;
  let upgradedCount = 0;
  let totalSpentCR = 0;

  let progress = true;
  let guard = 0;
  while (progress && guard < 120) {
    progress = false;
    guard++;
    for (const aid of Object.keys(current.ownedArmors)) {
      const res = upgradeArmorLevel(current, aid);
      if (res.ok) {
        current = res.profile;
        upgradedCount += 1;
        totalSpentCR += res.costCR;
        progress = true;
      }
    }
    for (const accId of Object.keys(current.ownedAccessories)) {
      const res = upgradeAccessoryLevel(current, accId);
      if (res.ok) {
        current = res.profile;
        upgradedCount += 1;
        totalSpentCR += res.costCR;
        progress = true;
      }
    }
  }
  return { ok: upgradedCount > 0, profile: current, upgradedCount, totalSpentCR };
}
