/**
 * 《潮蝕協議》幸存者元進度儲存層（信用點、強化樹、武器庫、防具飾品、補給箱、職業與終身統計）
 */
import { CLASS_MAP, SUPPLY_CHESTS } from '../data/equipment';
import { SKILL_NODE_MAP } from '../data/skillTree';
import type { ArmorSlot, ChestTier, DifficultyId } from '../data/types';
import { WEAPON_MAP } from '../data/weapons';
import { rollSupplyChest, type ChestDropResult } from './chestLoot';
import type { EquippedLoadout } from './stats';

export interface MetaProfile {
  credits: number;
  selectedRegionId: string;
  selectedDifficulty: DifficultyId;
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
  /** 是否開啟恐怖廢墟遠景細節（大樓窗內殭屍與受襲剪影、閃爍街燈、探照燈與漂浮煙塵） */
  highDetailVista: boolean;
  lifetimeStats: {
    runs: number;
    victories: number;
    totalKills: number;
    highestWave: number;
    totalCredits: number;
  };
}

const STORAGE_KEY = 'tide_erosion_protocol_profile_v1';

/** 初始幸存者檔案（含制式短刃 + 啟動補給，便於首局體驗與元進度驗證） */
export function createInitialProfile(): MetaProfile {
  return {
    credits: 80,
    selectedRegionId: 'outskirts_line',
    selectedDifficulty: 'normal',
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
    highDetailVista: true,
    lifetimeStats: {
      runs: 0,
      victories: 0,
      totalKills: 0,
      highestWave: 0,
      totalCredits: 80,
    },
  };
}

export function loadProfile(): MetaProfile {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialProfile();
    const parsed = JSON.parse(raw) as Partial<MetaProfile>;
    const base = createInitialProfile();
    return {
      ...base,
      ...parsed,
      ownedChests: { ...base.ownedChests, ...(parsed.ownedChests ?? {}) },
      lifetimeStats: { ...base.lifetimeStats, ...(parsed.lifetimeStats ?? {}) },
    };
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

export function getMaxWeaponSlots(unlockedSkillIds: string[]): number {
  let slots = 3;
  for (const id of unlockedSkillIds) {
    const n = SKILL_NODE_MAP[id];
    if (n?.statDelta?.weaponSlots) slots = Math.max(slots, n.statDelta.weaponSlots);
  }
  return slots;
}

export function profileToLoadout(profile: MetaProfile): EquippedLoadout {
  const armor: EquippedLoadout['armor'] = {};
  for (const slot of ['helmet', 'chest', 'legs'] as ArmorSlot[]) {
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
  let nextCredits = profile.credits;
  const nextChests = { ...profile.ownedChests };

  if (buyWithCredits) {
    if (nextCredits < chestDef.costCR) return { ok: false, profile, reason: '信用點不足' };
    nextCredits -= chestDef.costCR;
  } else {
    if ((nextChests[tier] ?? 0) <= 0) return { ok: false, profile, reason: '沒有庫存補給箱' };
    nextChests[tier] -= 1;
  }

  const drop = rollSupplyChest(tier, rng);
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
    },
  };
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
  return {
    ...profile,
    equippedWeaponIds: [...profile.equippedWeaponIds, weaponId],
  };
}

/** 升級武器等級（I → XI，消耗信用點） */
export function upgradeWeaponLevel(profile: MetaProfile, weaponId: string): { ok: boolean; profile: MetaProfile; cost: number } {
  const owned = profile.ownedWeapons[weaponId];
  const def = WEAPON_MAP[weaponId];
  if (!owned || !def || owned.level >= 11) return { ok: false, profile, cost: 0 };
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
