/**
 * 《潮蝕協議》（Tide Erosion Protocol）核心資料型別
 * 嚴格對齊 GDD 第 0–13 章與附錄 A 之定名與口徑
 */

/** 裝備／武器稀有度（破舊位於制式之下，永續為最高；局內模組僅用制式～永續五檔） */
export type Rarity =
  | 'worn'
  | 'common'
  | 'refined'
  | 'advanced'
  | 'elite'
  | 'mythic';

export type ModuleRarity = 'common' | 'refined' | 'advanced' | 'elite' | 'mythic';

export const RARITY_LABEL: Record<Rarity, string> = {
  worn: '破舊',
  common: '制式',
  refined: '精煉',
  advanced: '突入',
  elite: '菁英',
  mythic: '永續',
};

export const RARITY_COLOR: Record<Rarity, string> = {
  worn: '#9ca3af',
  common: '#cbd5e1',
  refined: '#38bdf8',
  advanced: '#c084fc',
  elite: '#f59e0b',
  mythic: '#fb7185',
};

/** UI 列表排序序位（相鄰差值用；與 metaStore 內部 0..5 戰力評分表不同，勿混用） */
export const RARITY_ORDER_RANK: Record<Rarity, number> = {
  worn: -1,
  common: 0,
  refined: 1,
  advanced: 2,
  elite: 3,
  mythic: 4,
};

export const RARITY_BG: Record<Rarity, string> = {
  worn: 'rgba(75, 85, 99, 0.28)',
  common: 'rgba(100, 116, 139, 0.24)',
  refined: 'rgba(14, 116, 144, 0.28)',
  advanced: 'rgba(126, 34, 206, 0.28)',
  elite: 'rgba(180, 83, 9, 0.30)',
  mythic: 'rgba(190, 18, 60, 0.30)',
};

export type ElementType =
  | 'heat'
  | 'wind'
  | 'cryo'
  | 'aqua'
  | 'geo'
  | 'terra'
  | 'arc'
  | 'steel'
  | 'null'
  | 'toxin';

/** 元素聯組鍵（與 stats.ts ELEMENT_PAIR_LOOKUP 一一對應） */
export type ElementPairKey =
  | 'thermalGust'
  | 'cryoAqua'
  | 'geoTerra'
  | 'arcConductor'
  | 'nullToxin';

/** 元素聯組單一定義：聯組鍵 → 兩種構成元素；正向查表與卡面反向展示同源派生 */
export const ELEMENT_PAIRS: ReadonlyArray<{
  pair: ElementPairKey;
  elements: readonly [ElementType, ElementType];
}> = [
  { pair: 'thermalGust', elements: ['heat', 'wind'] },
  { pair: 'cryoAqua', elements: ['cryo', 'aqua'] },
  { pair: 'geoTerra', elements: ['geo', 'terra'] },
  { pair: 'arcConductor', elements: ['arc', 'steel'] },
  { pair: 'nullToxin', elements: ['null', 'toxin'] },
];

/** 元素 → 聯組鍵 正向查表（由 ELEMENT_PAIRS 派生） */
export const ELEMENT_PAIR_LOOKUP: Record<ElementType, ElementPairKey> = Object.fromEntries(
  ELEMENT_PAIRS.flatMap(({ pair, elements }) => elements.map((el) => [el, pair])),
) as Record<ElementType, ElementPairKey>;

/** 聯組鍵 → 構成元素 反向查表（由 ELEMENT_PAIRS 派生） */
export const PAIR_ELEMENTS: Record<ElementPairKey, readonly ElementType[]> = Object.fromEntries(
  ELEMENT_PAIRS.map(({ pair, elements }) => [pair, elements]),
) as unknown as Record<ElementPairKey, readonly ElementType[]>;

/** 戰地終端四項現場支援價格（引擎扣款與 HUD 快照同一來源） */
export const TERMINAL_COSTS = {
  heal: 18,
  reroll: 22,
  banish: 20,
  shield: 16,
} as const;

export const ELEMENT_LABEL: Record<ElementType, string> = {
  heat: '熱',
  wind: '風',
  cryo: '冷',
  aqua: '水',
  geo: '岩',
  terra: '植',
  arc: '電',
  steel: '鋼',
  null: '暗',
  toxin: '毒',
};

/** 武器元素命中粒子色盤（純視覺回饋，沿用既有色系） */
export const ELEMENT_PARTICLE_COLOR: Record<ElementType, number> = {
  heat: 0xf97316,
  wind: 0xa7f3d0,
  cryo: 0x7dd3fc,
  aqua: 0x38bdf8,
  geo: 0xd6a96a,
  terra: 0x84cc16,
  arc: 0xfde047,
  steel: 0xe2e8f0,
  null: 0xa855f7,
  toxin: 0xa3e635,
};

/** GDD 2.1.1.1 進場基礎面板與聚合屬性 */
export interface PlayerStats {
  maxHealth: number;          // 結構值（基礎 50）
  healthRegen: number;        // 自癒速率（基礎 1，單位〔待補〕；長期樹/模組為 %/秒）
  healthRegenPct: number;     // 每秒百分比回復（來自強化樹與模組）
  lifesteal: number;          // 汲取 %（基礎 0%）
  armor: number;              // 鍍層 %（基礎 0%，上限 50%）
  evasion: number;            // 規避 %（基礎 0%，上限 80%）
  thorns: number;             // 反蝕 %（基礎 0%，上限 300%）
  knockbackResist: number;    // 抗衝擊 %（基礎 0%，上限 80%）
  damageMult: number;         // 輸出倍率（基礎 x1）
  critChance: number;         // 暴擊率 %（基礎 1%）
  critDamage: number;         // 暴擊傷害倍率（基礎 x2）
  attackSpeedPct: number;     // 射速 %（基礎 100%）
  bonusProjectiles: number;   // 額外彈道數（基礎 0，由武器與模組提供）
  projectileSpeedMult: number;// 彈道速度倍率（基礎 x1）
  payloadSize: number;        // payload 體積（基礎 x2）
  probeLuck: number;          // 偵測度 %（基礎 0%，附錄 A 上限 150%）
  dropLuck: number;           // 掉落偵測（本局當前值，基準參考 x3.7）
  moveSpeedMult: number;      // 機動速度倍率（基礎 x1）
  jumpHeight: number;         // 跳躍力（基礎 7.2，面板直接數值）
  attackRange: number;        // 攻擊偵測範圍（基礎 35，強化樹可升至 45 / 60 / 100）
  pickupRange: number;         // 拾取範圍（原型磁吸基準 6.2；GDD 基數與回收子樹增幅仍標〔待補〕）
  weaponSlots: number;        // 武器槽上限（基礎 3，強化樹可升至 4 / 5 / 6）
  heartDropBonus: number;     // 修復掉落機率加成 %
  // 局內特殊機制累加
  pierceBonus: number;
  ricochetBonus: number;
  extraJumps: number;
  igniteChance: number;
  igniteDamagePct: number;
  freezeChance: number;
  arcChainChance: number;
  arcChainTargets: number;
  bossDamagePct: number;
  cacheRecoveryPct: number;
  elementPairBonus: Record<string, number>;
  multiSpectrumPerElPct: number;
  singleSourceBonusPct: number;
  hasSplitVolley: boolean;
  hasBackupCore: boolean;
  hasMarkslayer: boolean;
  hasAnchorStance: boolean;
}

/** GDD 2.1.1.1 進場基礎數值常數 */
export const BASE_PLAYER_STATS: PlayerStats = {
  maxHealth: 50,
  healthRegen: 1,
  healthRegenPct: 0,
  lifesteal: 0,
  armor: 0,
  evasion: 0,
  thorns: 0,
  knockbackResist: 0,
  damageMult: 1,
  critChance: 1,
  critDamage: 2,
  attackSpeedPct: 100,
  bonusProjectiles: 0,
  projectileSpeedMult: 1,
  payloadSize: 2,
  probeLuck: 0,
  dropLuck: 3.7,
  moveSpeedMult: 1,
  jumpHeight: 7.2,
  attackRange: 35,
  pickupRange: 6.2,
  weaponSlots: 3,
  heartDropBonus: 0,
  pierceBonus: 0,
  ricochetBonus: 0,
  extraJumps: 0,
  igniteChance: 0,
  igniteDamagePct: 0,
  freezeChance: 0,
  arcChainChance: 0,
  arcChainTargets: 0,
  bossDamagePct: 0,
  cacheRecoveryPct: 0,
  elementPairBonus: {},
  multiSpectrumPerElPct: 0,
  singleSourceBonusPct: 0,
  hasSplitVolley: false,
  hasBackupCore: false,
  hasMarkslayer: false,
  hasAnchorStance: false,
};

/** 面板硬上限（GDD 0.3 & 附錄 A.1 & A.3） */
export const STAT_CAPS = {
  armor: 50,
  evasion: 80,
  thorns: 300,
  knockbackResist: 80,
  probeLuck: 150,
} as const;

/** 面板硬下限（GDD 2.1.1.1 機動／載荷下限） */
export const STAT_FLOORS = {
  moveSpeedMult: 0.45,
  payloadSize: 0.5,
} as const;

export type WeaponArchetype =
  | 'melee_orbit'
  | 'pierce_projectile'
  | 'cone_throw'
  | 'scatter_shot'
  | 'multi_shot'
  | 'ricochet'
  | 'trail_frost'
  | 'poison_pool'
  | 'orbit_drone'
  | 'axe_splash'
  | 'boomerang'
  | 'fireball_aoe'
  | 'chain_lightning'
  | 'aura_field'
  | 'homing_missile'
  | 'hammer_slam'
  | 'wave_summon'
  | 'mine_trap';

export interface WeaponLevelRow {
  level: number;
  damage: number;
  cooldown: number | null; // 攻速（次/秒或冷卻秒數，GDD 5.3 表列值；null 代表〔待補〕）
  radius?: number;
  projectiles?: number;
  pierce?: number;
  ricochet?: number;
  projectileSpeed?: number;
  knockback: number;
}

export interface WeaponDef {
  id: string;
  name: string;
  codeName: string;
  rarity: Rarity;
  archetype: WeaponArchetype;
  element: ElementType;
  description: string;
  starter?: boolean;
  /** 制式短刃已知規則：只按基礎半徑觸發，不吃體積模組（GDD 5.3.1） */
  ignoresSizeModule?: boolean;
  levels: WeaponLevelRow[];
}

export type ModuleEffectKey =
  | 'armor'
  | 'attackSpeed'
  | 'critChance'
  | 'critDamage'
  | 'damageMult'
  | 'maxHealthMult'
  | 'knockbackResist'
  | 'probeLuck'
  | 'moveSpeed'
  | 'projectileSpeed'
  | 'regenPct'
  | 'ignite'
  | 'bossDamage'
  | 'markslayer'
  | 'thermalGust'
  | 'freeze'
  | 'cryoAqua'
  | 'geoTerra'
  | 'lifesteal'
  | 'arcConductor'
  | 'nullToxin'
  | 'pierce'
  | 'multiSpectrum'
  | 'singleSource'
  | 'ricochet'
  | 'payloadSize'
  | 'anchorStance'
  | 'thorns'
  | 'cacheRecovery'
  | 'arcChain'
  | 'heavyFrame'
  | 'bonusProjectiles'
  | 'swiftCore'
  | 'windSheer'
  | 'extraJump'
  | 'splitVolley'
  | 'triCoreSync'
  | 'backupCore';

export interface ModuleCardDef {
  id: string;
  key: ModuleEffectKey;
  name: string;
  codeName: string;
  rarity: ModuleRarity;
  description: string;
  valueLabel: string;
  stackable: boolean;
  /** 若 GDD 標註〔待補〕，如實標記 */
  pending?: boolean;
  /** 該模組所提升之數值增量 */
  delta: {
    armor?: number;
    attackSpeedPct?: number;
    critChance?: number;
    critDamage?: number;
    damageMult?: number;
    maxHealthMult?: number;
    knockbackResist?: number;
    probeLuck?: number;
    moveSpeedMult?: number;
    projectileSpeedMult?: number;
    regenPct?: number;
    igniteChance?: number;
    igniteDamagePct?: number;
    bossDamagePct?: number;
    freezeChance?: number;
    lifesteal?: number;
    pierce?: number;
    ricochet?: number;
    payloadSize?: number;
    thorns?: number;
    cacheRecoveryPct?: number;
    arcChainChance?: number;
    arcChainTargets?: number;
    bonusProjectiles?: number;
    evasion?: number;
    extraJumps?: number;
    elementPair?: { pair: ElementPairKey; pct: number };
    multiSpectrumPct?: number;
    singleSourcePct?: number;
  };
}

export type DifficultyId = 'normal' | 'hard' | 'nightmare';

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  multiplier: number;
  enemyHpMult: number;
  enemyDmgMult: number;
}

export interface RegionBossSchedule {
  wave: number;
  bossId: 'husk_alpha' | 'skeleton_warlord' | 'slime_core' | 'giant_ape' | 'magma_matriarch' | 'magma_overlord' | 'frost_warlord' | 'subsunken_sentinel' | 'abyss_kraken';
  name: string;
  codeName: string;
  summary: string;
}

export interface RegionDef {
  id: string;
  index: number;
  name: string;
  gridWidth: number;
  gridDepth: number;
  obstacleCount: number;
  openRatioPct: number;
  terrainSummary: string;
  sceneryNotes: string;
  vistaNotes: string;
  boundaryNotes: string;
  hazardType: 'mist' | 'drop' | 'water' | 'toxin_fog' | 'lava_crack' | 'abyss';
  /** 基礎普通難度（1x）獎勵 */
  baseCredits: number;
  baseChests: Partial<Record<ChestTier, number>>;
  targetWaves: number;
  bosses: RegionBossSchedule[];
  /** 3D 場景視覺色彩配置 */
  palette: {
    sky: string;
    fog: string;
    fogDensity: number;
    groundPrimary: string;
    groundSecondary: string;
    keyLight: string;
    keyIntensity: number;
    hemiSky: string;
    hemiGround: string;
    hemiIntensity: number;
    accentGlow: string;
    hazardColor: string;
    indoor: boolean;
  };
}

export type ChestTier = 'common' | 'refined' | 'advanced' | 'elite' | 'mythic';

export interface ChestDef {
  tier: ChestTier;
  name: string;
  codeName: string;
  costCR: number;
  /** GDD 9.1.2 常規五箱稀有度掉率（百分比總和 100） */
  dropRates: Partial<Record<Rarity, number>>;
}

export type SkillBranch = 'center' | 'right' | 'down' | 'left' | 'up' | 'attack_sub';

export interface SkillNodeDef {
  id: string;
  branch: SkillBranch;
  group: string;
  name: string;
  effectLabel: string;
  /** null 表示 GDD 標註〔待補〕，如跳躍力 IV */
  costCR: number | null;
  prereqId: string | null;
  maxRank?: boolean;
  statDelta?: {
    damagePct?: number;
    weaponSlots?: number;
    critChance?: number;
    critDamagePct?: number;
    moveSpeedPct?: number;
    jumpHeightPct?: number;
    maxHealthPct?: number;
    armor?: number;
    thorns?: number;
    heartDropBonus?: number;
    healthRegenPct?: number;
    lifesteal?: number;
    probeLuck?: number;
    attackSpeedPct?: number;
    attackRange?: number;
    payloadSizePct?: number;
  };
  unlocksSystem?: 'grading' | 'sandbox';
}

export type ArmorSlot = 'helmet' | 'chest' | 'legs';

/** 護甲槽位清單（聚合、存檔正規化、配裝診斷同一來源） */
export const ARMOR_SLOTS: readonly ArmorSlot[] = ['helmet', 'chest', 'legs'];

export interface ArmorItemDef {
  id: string;
  setName: string;
  slot: ArmorSlot;
  rarity: Rarity;
  name: string;
  levels: { level: number; maxHealth: number; armor?: number; evasion?: number; upgradeCR: number | null; copies: number | null }[];
}

export interface AccessoryDef {
  id: string;
  kind: 'amulet' | 'ring';
  rarity: Rarity;
  name: string;
  levels: {
    level: number;
    damagePct: number;
    critChance?: number;
    healthRegen?: number;
    lifesteal?: number;
    attackSpeedPct?: number;
    moveSpeed?: number;
    payloadSize?: number;
    upgradeCR: number | null;
    copies: number | null;
  }[];
}

export interface ClassDef {
  id: string;
  name: string;
  codeName: string;
  rarity: Rarity | 'starter';
  costCR: number;
  skillName: string;
  skillDesc: string;
  cooldownSec: number;
}

export type GamePhase = 'title' | 'playing' | 'levelup' | 'paused' | 'victory' | 'gameover';

export interface RunStatsSnapshot {
  phase: GamePhase;
  regionId: string;
  difficulty: DifficultyId;
  hp: number;
  maxHp: number;
  xp: number;
  xpToNext: number;
  level: number;
  wave: number;
  targetWaves: number;
  waveEnemiesLeft: number;
  elapsedSec: number;
  kills: number;
  damageDealt: number;
  damageTaken: number;
  runCredits: number;
  classSkillCooldown: number;
  classSkillMaxCooldown: number;
  muted: boolean;
  isSandbox: boolean;
  isEndless: boolean;
  recentDps: number;
  elitesKilled: number;
  bossesKilled: number;
  killStreak: number;
  maxKillStreak: number;
  rerollsLeft: number;
  banishesLeft: number;
  hitEdgeSide: 'top' | 'bottom' | 'left' | 'right' | null;
  bossActive: {
    name: string;
    hp: number;
    maxHp: number;
    enraged?: boolean;
    count?: number;
  } | null;
  hazardWarning: string | null;
  waveBanner: string | null;
  activeSupplyPod: { progress: number; kindLabel: string } | null;
  waveRestCountdown: number;
  canCallWaveEarly: boolean;
  fieldTerminal: FieldTerminalState | null;
  perf: PerfTelemetry | null;
  activeWeaponIds: string[];
  /** GDD 11.5 本局生效中的挑戰修飾符 id 清單 */
  activeChallengeIds: string[];
  weaponCooldownProgress: Record<string, number>;
  weaponTelemetry: WeaponTelemetryItem[];
  /** 被動／模組來源傷害（如備用核心反蝕爆發），不計入武器占比 */
  passiveTelemetry: { damage: number; kills: number };
  combatPopups: CombatPopupItem[];
  radar: RadarSnapshot | null;
  acquiredModules: { cardId: string; name: string; rarity: ModuleRarity; count: number }[];
  pendingChoices: ModuleCardDef[] | null;
  currentStats: PlayerStats;
  backupCoreUsed: boolean;
  rewardSummary?: {
    creditsEarned: number;
    chestsEarned: Partial<Record<ChestTier, number>>;
    victory: boolean;
    /** 挑戰修飾符總掉落倍率（無挑戰時為 1 或省略） */
    challengeMultiplier?: number;
  };
}

export interface WeaponTelemetryItem {
  weaponId: string;
  damage: number;
  kills: number;
}

export interface CombatPopupItem {
  id: number;
  text: string;
  kind: 'crit' | 'normal' | 'evade' | 'heal' | 'thorns' | 'revive' | 'elite';
  /** 螢幕標準化座標 0..100 (%) */
  sx: number;
  sy: number;
  age: number;
}

export interface RadarEntityDot {
  x: number;
  z: number;
  kind: 'enemy' | 'elite' | 'boss' | 'xp' | 'cr' | 'heart' | 'supply_pod';
}

export interface RadarObstacleBox {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
}

export interface RadarSnapshot {
  px: number;
  pz: number;
  pYaw: number;
  cameraYaw: number;
  halfW: number;
  halfD: number;
  obstacles: RadarObstacleBox[];
  entities: RadarEntityDot[];
}

export type MilestoneCategory =
  | 'combat'
  | 'regions'
  | 'arsenal'
  | 'gear'
  | 'growth'
  | 'mastery';

export interface MilestoneDef {
  id: string;
  category: MilestoneCategory;
  title: string;
  description: string;
  target: number;
  rewardCR: number;
}


export type EliteAffix = 'swift' | 'armored' | 'twin' | 'pulse';

export const ELITE_AFFIX_LABEL: Record<EliteAffix, string> = {
  swift: '疾行',
  armored: '重甲',
  twin: '雙生分裂',
  pulse: '脈衝外殼',
};

export interface FieldTerminalState {
  runCredits: number;
  healCost: number;
  rerollCost: number;
  banishCost: number;
  shieldCost: number;
}

export interface PerfTelemetry {
  fps: number;
  frameMs: number;
  drawCalls: number;
  enemies: number;
  projectiles: number;
  pickups: number;
}

export interface WeaponMasteryEntry {
  totalDamage: number;
  totalKills: number;
  runsUsed: number;
}
