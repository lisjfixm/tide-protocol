/**
 * 《潮蝕協議》核心 3D 戰鬥與尸潮模擬引擎
 * 整合渲染底座、場景建構、統一輸入、自動攻擊武器、四類感染者＋首領 AI、粒子池、音效與附錄 A 升級流程
 */
import * as THREE from 'three';
import { ARMOR_MAP, CLASS_MAP } from '../data/equipment';
import {
  applyChallengeRewardMultiplier,
  computeChallengeMultiplier,
  getActiveChallenges,
  hasChallengeEffect,
  type ChallengeEffect,
} from '../data/challenges';
import { MODULE_MAP } from '../data/modules';
import { DIFFICULTIES, REGION_MAP } from '../data/regions';
import {
  ELEMENT_PARTICLE_COLOR,
  ELITE_AFFIX_LABEL,
  type CombatPopupItem,
  type DifficultyId,
  type EliteAffix,
  type GamePhase,
  type ModuleCardDef,
  type PlayerStats,
  type RadarEntityDot,
  type RadarSnapshot,
  type RegionDef,
  type RunStatsSnapshot,
  TERMINAL_COSTS,
  type WeaponTelemetryItem,
} from '../data/types';
import { SpatialHashGrid } from '../logic/spatialGrid';
import { getWeaponLevelStats, WEAPON_MAP } from '../data/weapons';
import { computeRunRewards } from '../logic/chestLoot';
import { profileToLoadout, type MetaProfile } from '../logic/metaStore';
import { rollModuleChoices } from '../logic/modulePool';
import { clampSandboxWave } from '../logic/sandboxRules';
import {
  computeCameraRelativeMove,
  findSafeSpawnPoint,
  resolveCircleObstacles,
  resolveEnemyPlayerSeparation,
  separateCircleBodies,
} from '../logic/physics';
import { applyHalfStrengthStats, computeHitDamage, computeIncomingDamage, computePlayerStats } from '../logic/stats';
import { SoundSynth } from './audio';
import { InputHub } from './input';
import {
  createSurvivorRig,
  EnemyRigPool,
  type EnemyArchetype,
  type EnemyRig,
  type SurvivorRig,
} from './models';
import { ParticlePool } from './particlePool';
import { createRendererBundle, type RendererBundle } from './renderer';
import { buildRegionScene, type BuiltRegionScene, type ObstacleCollider } from './sceneBuilder';

interface EnemyEntity {
  id: number;
  archetype: EnemyArchetype;
  bossId?: string;
  bossName?: string;
  isElite?: boolean;
  eliteAffix?: EliteAffix;
  enraged?: boolean;
  splitDepth: number;
  rig: EnemyRig;
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  radius: number;
  hp: number;
  maxHp: number;
  speed: number;
  damage: number;
  xpValue: number;
  crValue: number;
  hitFlashTimer: number;
  hitSquashTimer?: number;
  burnTimer: number;
  burnDps: number;
  freezeTimer: number;
  attackCooldown: number;
  // 預警前搖狀態
  windupTimer: number;
  windupDuration: number;
  windupTargetX: number;
  windupTargetZ: number;
  telegraphRing: THREE.Mesh | null;
  lungeTimer: number;
  lungeVx: number;
  lungeVz: number;
  // KO 倒地過渡
  dying: boolean;
  deathTimer: number;
  deathDirX: number;
  deathDirZ: number;
  gaitPhase: number;
  /** 出生起身過渡進度 0→1（動畫回收後歸零，不影響數值） */
  spawnTimer: number;
}

interface ProjectileEntity {
  mesh: THREE.Mesh;
  fromEnemy: boolean;
  weaponId?: string;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  radius: number;
  damage: number;
  knockback: number;
  pierceLeft: number;
  ricochetLeft: number;
  age: number;
  maxLife: number;
  homing: boolean;
  boomerang: boolean;
  returning: boolean;
  aoeRadius: number;
  hitIds: Set<number>;
}

interface GroundZoneEntity {
  mesh: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  damagePerTick: number;
  tickTimer: number;
  life: number;
  slowFactor: number;
  isMine: boolean;
  weaponId: string;
}

interface PickupEntity {
  mesh: THREE.Mesh;
  kind: 'xp' | 'heart' | 'cr';
  x: number;
  z: number;
  value: number;
  age: number;
}

interface LightningBeam {
  line: THREE.Line;
  life: number;
  maxLife: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  age: number;
  maxAge: number;
  startScale: number;
  endScale: number;
}

interface EnvStrikeWarning {
  ring: THREE.Mesh;
  x: number;
  z: number;
  radius: number;
  timer: number;
  duration: number;
  colorHex: number;
}

interface DelayedVolley {
  delay: number;
  weaponId: string;
  row: ReturnType<typeof getWeaponLevelStats>;
  sizeScale: number;
}

interface SupplyPodEntity {
  group: THREE.Group;
  ring: THREE.Mesh;
  x: number;
  z: number;
  progress: number;
  duration: number;
  rewardKind: 'module' | 'credits' | 'heal';
  kindLabel: string;
  life: number;
  /** 迫降下落計時（純視覺，落地後歸零） */
  dropTimer: number;
  dropDuration: number;
  /** 落地擠壓回彈計時（純視覺） */
  landPulse: number;
}

/** 被動來源（如備用核心反蝕爆發）的遙測桶，避免歸入無關武器 */
const PASSIVE_DAMAGE_SOURCE = '__passive__';

// 模組級預配置暫存向量（零 GC 主循環）
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _projVec = new THREE.Vector3();
const _projGeo = new THREE.SphereGeometry(0.24, 8, 8);
const _boltGeo = new THREE.BoxGeometry(0.16, 0.16, 0.85);
const _iceConeGeo = new THREE.ConeGeometry(0.22, 0.78, 6);
_iceConeGeo.rotateX(Math.PI / 2);
const _discGeo = new THREE.CylinderGeometry(0.42, 0.42, 0.08, 10);
const _missileGeo = new THREE.CylinderGeometry(0.12, 0.18, 0.72, 6);
_missileGeo.rotateX(Math.PI / 2);
const _pickupXpGeo = new THREE.OctahedronGeometry(0.28, 0);
const _pickupCrGeo = new THREE.BoxGeometry(0.32, 0.22, 0.32);
const _pickupHeartGeo = new THREE.OctahedronGeometry(0.34, 0);
const _ringGeo = new THREE.RingGeometry(0.75, 1.0, 28);
_ringGeo.rotateX(-Math.PI / 2);
const _unitCircleGeo = new THREE.CircleGeometry(1, 22);
_unitCircleGeo.rotateX(-Math.PI / 2);

export class TideGameEngine {
  private readonly bundle: RendererBundle;
  private readonly input = new InputHub();
  public readonly sound = new SoundSynth();
  private readonly particles: ParticlePool;
  private readonly rigPool = new EnemyRigPool();

  private regionScene: BuiltRegionScene | null = null;
  private currentRegion: RegionDef;
  private profile: MetaProfile;
  private onSnapshot: (snap: RunStatsSnapshot) => void;
  private onRunComplete: (result: {
    creditsEarned: number;
    chestsEarned: Partial<Record<'common' | 'refined' | 'advanced' | 'elite' | 'mythic', number>>;
    victory: boolean;
    kills: number;
    elitesKilled: number;
    bossesKilled: number;
    maxKillStreak: number;
    damageDealt: number;
    /** GDD 11.10.4 終身統計增量：本段結算承受傷害／新增通關尸潮數／遊玩秒數差 */
    damageTaken: number;
    wavesCleared: number;
    playTimeSec: number;
    wave: number;
    elapsedSec: number;
    regionId: string;
    difficulty: DifficultyId;
    isEndless?: boolean;
    weaponTelemetry: WeaponTelemetryItem[];
    /** 無盡續戰二次結算不重複計入出戰次數（擊殺／傷害已歸零） */
    countsAsRun?: boolean;
  }) => void;

  private survivor: SurvivorRig | null = null;
  private combatGroup = new THREE.Group();

  // 模擬狀態
  private phase: GamePhase = 'title';
  private stats: PlayerStats;
  private acquiredModules: Record<string, number> = {};
  private pendingChoices: ModuleCardDef[] | null = null;
  private missesSinceAdvanced = 0;
  private missesSinceElite = 0;

  private px = 0;
  private py = 0;
  private pz = 0;
  private pvx = 0;
  private pvy = 0;
  private pvz = 0;
  private pYaw = 0;
  private pScaleX = 1;
  private pScaleY = 1;
  private grounded = true;
  private coyoteTimer = 0;
  private airJumpsUsed = 0;
  private walkDist = 0;
  private breathClock = 0;
  private invulnTimer = 0;
  private playerHitFlash = 0;
  private dashTimer = 0;
  private dashVx = 0;
  private dashVz = 0;

  private hp = 50;
  private maxHp = 50;
  private xp = 0;
  private xpToNext = 22;
  private level = 1;
  private wave = 1;
  private waveSpawnRemaining = 0;
  private waveSpawnTimer = 0;
  private waveRestTimer = 0;
  private bossSpawnedThisWave = false;
  private elapsedSec = 0;
  private kills = 0;
  private damageDealt = 0;
  private damageTaken = 0;
  private lastFinalizeElapsedSec = 0;
  private lastFinalizeWave = 0;
  /** 本局生效中的挑戰修飾符（依當前區域過濾；模擬場不套用） */
  private activeChallengeIds: string[] = [];
  private runCredits = 0;
  private backupCoreUsed = false;
  private defeatBeatTimer = 0;
  private rewardApplied = false;
  private rewardSummary: RunStatsSnapshot['rewardSummary'];

  private classSkillCooldown = 0;
  private timeWarpTimer = 0;
  private weaponCooldowns: Record<string, number> = {};
  private weaponMaxCooldowns: Record<string, number> = {};
  private weaponDamageMap: Record<string, number> = {};
  private weaponKillsMap: Record<string, number> = {};
  private delayedVolleys: DelayedVolley[] = [];
  private bladeSlashTimer = 0;
  private fireKickTimer = 0;
  private droneMeshes: THREE.Mesh[] = [];
  private droneAngle = 0;
  private trailTimer = 0;

  private elitesKilled = 0;
  private bossesKilled = 0;
  private killStreak = 0;
  private maxKillStreak = 0;
  private streakTimer = 0;
  private rerollsLeft = 1;
  private banishesLeft = 1;
  private banishedCardIds = new Set<string>();
  private hitEdgeSide: 'top' | 'bottom' | 'left' | 'right' | null = null;
  private hitEdgeTimer = 0;
  private combatPopups: CombatPopupItem[] = [];
  private nextPopupId = 1;

  // 共用材質快取（防止長時間作戰造成 WebGL 材質洩漏）
  private projMatCache = new Map<number, THREE.MeshBasicMaterial>();
  private pickupMatCache = new Map<'xp' | 'cr' | 'heart', THREE.MeshStandardMaterial>();

  private enemies: EnemyEntity[] = [];
  private livingScratch: EnemyEntity[] = [];
  private bodiesScratch: { x: number; z: number; radius: number; mass: number }[] = [];
  private projectiles: ProjectileEntity[] = [];
  private zones: GroundZoneEntity[] = [];
  private pickups: PickupEntity[] = [];
  private beams: LightningBeam[] = [];
  private supplyPod: SupplyPodEntity | null = null;
  private shockwaves: ShockwaveRing[] = [];
  private envStrikes: EnvStrikeWarning[] = [];
  private envEventCooldown = 28;
  private isSandbox = false;
  private isEndless = false;
  private introCamTimer = 0;
  private statusAuraMesh: THREE.Mesh | null = null;
  private sanctuaryTimer = 0;
  private fieldTerminalOpen = false;
  /** 空投模組獎勵被戰地終端中斷時，待終端關閉後補發升級選卡 */
  private pendingPodModule = false;
  private showPerfTelemetry = false;
  private smoothFrameMs = 16.6;
  private lastSynergyPopupSec = -10;
  private waveVacuumActive = false;
  private readonly enemyGrid = new SpatialHashGrid<EnemyEntity>(5.0);
  private readonly gridQueryScratch: EnemyEntity[] = [];
  private recentDmgEvents: { t: number; dmg: number }[] = [];
  private nextEnemyId = 1;

  // 軌道相機與拖曳旋轉狀態（支援桌機滑鼠拖曳與行動端觸控滑動）
  private cameraYaw = 0;
  private cameraPitch = 0.72;
  private cameraDistance = 21.5;
  private dragPointerId: number | null = null;
  private dragLastX = 0;
  private dragLastY = 0;
  private titleDragCooldown = 0;
  private vistaElapsed = 0;

  // 視覺回饋與幀率控制
  private hitstopTimer = 0;
  private trauma = 0;
  private hazardWarning: string | null = null;
  private hazardTickTimer = 0;
  private waveBanner: string | null = null;
  private waveBannerTimer = 0;
  private titleOrbitAngle = 0.22;
  private hudEmitTimer = 0;
  private lastTickTime = 0;
  private destroyed = false;

  private readonly onCanvasPointerDown = (e: PointerEvent) => {
    // 允許左鍵／右鍵／單指觸控在畫布上自由拖曳旋轉視角
    if (e.pointerType === 'mouse' && e.button !== 0 && e.button !== 2) return;
    if (this.dragPointerId !== null) return;
    this.dragPointerId = e.pointerId;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;
    try {
      this.bundle.renderer.domElement.setPointerCapture(e.pointerId);
    } catch {
      // 忽略模擬事件不支援 capture 的情況
    }
  };

  private readonly onCanvasPointerMove = (e: PointerEvent) => {
    if (this.dragPointerId !== e.pointerId) return;
    const dx = e.clientX - this.dragLastX;
    const dy = e.clientY - this.dragLastY;
    this.dragLastX = e.clientX;
    this.dragLastY = e.clientY;

    if (this.phase === 'title') {
      this.titleOrbitAngle -= dx * 0.0055;
      this.titleDragCooldown = 2.4;
    } else if (this.phase === 'playing') {
      this.rotateCamera(-dx * 0.0068, dy * 0.0046);
    }
  };

  private readonly onCanvasPointerUp = (e: PointerEvent) => {
    if (this.dragPointerId !== e.pointerId) return;
    this.dragPointerId = null;
    try {
      this.bundle.renderer.domElement.releasePointerCapture(e.pointerId);
    } catch {
      // 忽略未捕獲狀態
    }
  };

  private readonly onCanvasWheel = (e: WheelEvent) => {
    if (this.phase !== 'playing') return;
    e.preventDefault();
    this.cameraDistance = THREE.MathUtils.clamp(
      this.cameraDistance + e.deltaY * 0.012,
      12.5,
      28,
    );
  };

  private readonly onCanvasContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private readonly onVisibilityChange = () => {
    if (document.hidden && this.phase === 'playing') {
      this.togglePause();
    }
  };

  constructor(
    container: HTMLElement,
    initialProfile: MetaProfile,
    onSnapshot: (snap: RunStatsSnapshot) => void,
    onRunComplete: TideGameEngine['onRunComplete'],
  ) {
    this.profile = initialProfile;
    this.onSnapshot = onSnapshot;
    this.onRunComplete = onRunComplete;
    this.currentRegion = REGION_MAP[initialProfile.selectedRegionId] ?? Object.values(REGION_MAP)[0];
    this.stats = computePlayerStats(initialProfile.unlockedSkillIds, profileToLoadout(initialProfile), {});

    this.bundle = createRendererBundle(container);
    this.particles = new ParticlePool(360);
    this.bundle.scene.add(this.combatGroup);
    this.bundle.scene.add(this.particles.mesh);

    this.loadRegion(this.currentRegion.id);
    this.input.attach();
    this.attachCameraPointerControls();
    this.syncBodyState();

    if (!this.bundle.isSoftwareGl) {
      this.bundle.renderer.compile(this.bundle.scene, this.bundle.camera);
    }

    if (initialProfile.mutedPref) {
      this.sound.setMuted(true);
    }
    this.sound.setMasterVolume(initialProfile.masterVolume ?? 1);
    this.statusAuraMesh = new THREE.Mesh(
      _ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    this.statusAuraMesh.position.y = 0.09;
    this.statusAuraMesh.visible = false;
    this.combatGroup.add(this.statusAuraMesh);

    this.lastTickTime = performance.now();
    this.emitSnapshot();
    this.bundle.scheduleNext(this.loop);
  }

  private attachCameraPointerControls() {
    const dom = this.bundle.renderer.domElement;
    dom.style.touchAction = 'none';
    dom.addEventListener('pointerdown', this.onCanvasPointerDown);
    dom.addEventListener('pointermove', this.onCanvasPointerMove);
    dom.addEventListener('pointerup', this.onCanvasPointerUp);
    dom.addEventListener('pointercancel', this.onCanvasPointerUp);
    dom.addEventListener('wheel', this.onCanvasWheel, { passive: false });
    dom.addEventListener('contextmenu', this.onCanvasContextMenu);
    document.addEventListener('visibilitychange', this.onVisibilityChange);
  }

  private detachCameraPointerControls() {
    const dom = this.bundle.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onCanvasPointerDown);
    dom.removeEventListener('pointermove', this.onCanvasPointerMove);
    dom.removeEventListener('pointerup', this.onCanvasPointerUp);
    dom.removeEventListener('pointercancel', this.onCanvasPointerUp);
    dom.removeEventListener('wheel', this.onCanvasWheel);
    dom.removeEventListener('contextmenu', this.onCanvasContextMenu);
    document.removeEventListener('visibilitychange', this.onVisibilityChange);
  }

  /** 調整軌道相機偏航角與俯仰角（供畫布拖曳或快捷視角操作呼叫） */
  public rotateCamera(deltaYaw: number, deltaPitch = 0) {
    this.cameraYaw += deltaYaw;
    this.cameraPitch = THREE.MathUtils.clamp(this.cameraPitch + deltaPitch, 0.28, 1.18);
  }

  public getCameraYaw(): number {
    return this.cameraYaw;
  }

  /** 行動端虛擬操控橋接 */
  public setVirtualMove(x: number, z: number) {
    this.input.setVirtualMove(x, z);
  }

  public triggerVirtualJump() {
    this.input.triggerVirtualJump();
  }

  public releaseVirtualJump() {
    this.input.releaseVirtualJump();
  }

  public triggerVirtualSkill() {
    this.input.triggerVirtualSkill();
  }

  /** 即時切換恐怖廢墟遠景細節 */
  public setHighDetailVista(enabled: boolean) {
    this.profile = { ...this.profile, highDetailVista: enabled };
    this.regionScene?.vista.setDetailEnabled(enabled);
  }

  public updateProfile(nextProfile: MetaProfile) {
    const regionChanged = nextProfile.selectedRegionId !== this.profile.selectedRegionId;
    const nextArmor = nextProfile.equippedArmor ?? {};
    const nextWeapons = nextProfile.equippedWeaponIds ?? [];
    const lookChanged =
      nextProfile.activeClassId !== this.profile.activeClassId ||
      nextArmor.chest !== this.profile.equippedArmor.chest ||
      nextWeapons[0] !== this.profile.equippedWeaponIds[0];
    this.profile = nextProfile;
    this.sound.setMuted(nextProfile.mutedPref);
    this.sound.setMasterVolume(nextProfile.masterVolume ?? 1);
    if (this.phase === 'title') {
      // 標題／整備階段匯入或重置存檔後，清掉上一局殘留的局內狀態，避免屬性預覽混入舊模組
      this.resetRunResidualState();
    }
    if (this.phase === 'title' && regionChanged) {
      this.loadRegion(nextProfile.selectedRegionId);
    } else {
      this.regionScene?.vista.setDetailEnabled(nextProfile.highDetailVista);
      if (this.phase === 'title' && lookChanged && this.regionScene) {
        this.rebuildSurvivorVisual();
      }
    }
    this.recomputeStats(false);
    this.emitSnapshot();
  }

  /** 清離上一局殘留的局內數值與模組（不動實體與場景），供標題階段重置／匯入存檔後使用 */
  private resetRunResidualState() {
    this.acquiredModules = {};
    this.pendingChoices = null;
    this.pendingPodModule = false;
    this.xp = 0;
    this.xpToNext = 22;
    this.level = 1;
    this.wave = 1;
    this.elapsedSec = 0;
    this.kills = 0;
    this.damageDealt = 0;
    this.damageTaken = 0;
    this.lastFinalizeElapsedSec = 0;
    this.lastFinalizeWave = 0;
    this.runCredits = 0;
    this.elitesKilled = 0;
    this.bossesKilled = 0;
    this.killStreak = 0;
    this.maxKillStreak = 0;
    this.weaponDamageMap = {};
    this.weaponKillsMap = {};
    this.delayedVolleys = [];
    this.combatPopups = [];
    this.backupCoreUsed = false;
  }

  private rebuildSurvivorVisual() {
    if (!this.regionScene) return;
    if (this.survivor) {
      this.combatGroup.remove(this.survivor.root);
      this.survivor.disposeUnique();
      this.survivor = null;
    }
    const chestId = this.profile.equippedArmor.chest;
    const chestRarity = chestId ? ARMOR_MAP[chestId]?.rarity : undefined;
    const leadWeaponId = this.profile.equippedWeaponIds[0];
    const primaryEl = leadWeaponId ? WEAPON_MAP[leadWeaponId]?.element : undefined;
    this.survivor = createSurvivorRig(
      this.regionScene.textures.contactShadowMap,
      this.profile.activeClassId,
      chestRarity,
      primaryEl,
    );
    this.survivor.root.position.set(this.px, 0, this.pz);
    this.survivor.root.scale.setScalar(1);
    this.combatGroup.add(this.survivor.root);
  }

  private loadRegion(regionId: string) {
    const region = REGION_MAP[regionId] ?? Object.values(REGION_MAP)[0];
    this.currentRegion = region;

    if (this.regionScene) {
      this.regionScene.dispose();
      this.regionScene = null;
    }
    if (this.survivor) {
      this.combatGroup.remove(this.survivor.root);
      this.survivor.disposeUnique();
      this.survivor = null;
    }

    this.regionScene = buildRegionScene(
      this.bundle.scene,
      region,
      this.bundle.renderer.capabilities.getMaxAnisotropy(),
      this.bundle.isSoftwareGl,
      this.profile.highDetailVista,
    );

    this.rebuildSurvivorVisual();
  }

  private getProjMaterial(colorHex: number): THREE.MeshBasicMaterial {
    let mat = this.projMatCache.get(colorHex);
    if (!mat) {
      mat = new THREE.MeshBasicMaterial({ color: colorHex });
      this.projMatCache.set(colorHex, mat);
    }
    return mat;
  }

  private getPickupMaterial(kind: 'xp' | 'cr' | 'heart'): THREE.MeshStandardMaterial {
    let mat = this.pickupMatCache.get(kind);
    if (!mat) {
      const color = kind === 'xp' ? 0x38bdf8 : kind === 'cr' ? 0xf59e0b : 0x22c55e;
      mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.4,
      });
      this.pickupMatCache.set(kind, mat);
    }
    return mat;
  }

  private spawnShockwave(x: number, z: number, startScale: number, endScale: number, colorHex: number, maxAge = 0.28) {
    if (this.shockwaves.length >= 16) {
      const oldest = this.shockwaves.shift();
      if (oldest) {
        this.combatGroup.remove(oldest.mesh);
        (oldest.mesh.material as THREE.Material).dispose();
      }
    }
    const mesh = new THREE.Mesh(
      _ringGeo,
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.82,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    mesh.position.set(x, 0.08, z);
    mesh.scale.setScalar(startScale);
    this.combatGroup.add(mesh);
    this.shockwaves.push({ mesh, age: 0, maxAge, startScale, endScale });
  }

  private updateShockwaves(dt: number) {
    for (let i = this.shockwaves.length - 1; i >= 0; i--) {
      const sw = this.shockwaves[i];
      sw.age += dt;
      if (sw.age >= sw.maxAge) {
        this.combatGroup.remove(sw.mesh);
        (sw.mesh.material as THREE.Material).dispose();
        this.shockwaves.splice(i, 1);
        continue;
      }
      const frac = sw.age / sw.maxAge;
      const eased = 1 - Math.pow(1 - frac, 2);
      sw.mesh.scale.setScalar(sw.startScale + (sw.endScale - sw.startScale) * eased);
      (sw.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - frac) * 0.78;
    }
  }

  private updateEnvEvents(dt: number) {
    // 處理已生成的環境異常預警圈引爆
    for (let i = this.envStrikes.length - 1; i >= 0; i--) {
      const st = this.envStrikes[i];
      st.timer -= dt;
      const frac = 1 - Math.max(0, st.timer / st.duration);
      (st.ring.material as THREE.MeshBasicMaterial).opacity = 0.3 + frac * 0.65;
      if (st.timer <= 0) {
        this.disposeTelegraphRing(st.ring);
        this.envStrikes.splice(i, 1);
        this.spawnShockwave(st.x, st.z, 0.5, st.radius, st.colorHex, 0.34);
        this.particles.burst(st.x, 0.5, st.z, 20, st.colorHex, 7.2, 0.22, 0.45, 9);
        this.trauma = Math.min(1, this.trauma + 0.18);

        // 環境災害對敵我雙方均生效（善用走位可引怪吃環境爆發！）
        const envDmg = Math.round((14 + this.wave * 3.5) * (1 + (this.currentRegion.index - 1) * 0.3));
        for (const e of this.enemies) {
          if (e.dying) continue;
          if (Math.hypot(e.x - st.x, e.z - st.z) <= st.radius + e.radius) {
            e.hp -= envDmg;
            if (e.hp <= 0) this.killEnemy(e, 0, 1);
          }
        }
        if (Math.hypot(this.px - st.x, this.pz - st.z) <= st.radius && this.py < 1.1) {
          this.applyPlayerDamage(Math.max(4, Math.round(this.maxHp * 0.12)), null);
        }
      }
    }

    if (this.isSandbox || this.wave < 2) return;
    this.envEventCooldown -= dt;
    if (this.envEventCooldown > 0) return;
    this.envEventCooldown = 28 + Math.random() * 8;

    const hz = this.currentRegion.hazardType;
    // 負向挑戰修飾符「禁用落石」：地熱深井的環境災害不再觸發（GDD 11.5.2）
    if (hz === 'lava_crack' && this.hasChallenge('disable_rocks')) return;
    const hw = this.regionScene?.halfWidth ?? 20;
    const hd = this.regionScene?.halfDepth ?? 20;
    const obstacles = this.regionScene?.obstacles ?? [];
    const strikeCount = hz === 'lava_crack' ? 3 : 2;
    const colorHex =
      hz === 'lava_crack'
        ? 0xf97316
        : hz === 'water' || hz === 'abyss'
          ? 0x38bdf8
          : hz === 'toxin_fog' || hz === 'mist'
            ? 0x84cc16
            : 0xf59e0b;
    const label =
      hz === 'lava_crack'
        ? '熔岩裂隙噴發預警'
        : hz === 'water' || hz === 'abyss'
          ? '深潮高壓湧浪預警'
          : hz === 'toxin_fog' || hz === 'mist'
            ? '高濃度毒霾爆發預警'
            : '高空碎石墜落預警';

    for (let k = 0; k < strikeCount; k++) {
      const a = Math.random() * Math.PI * 2;
      const dist = 3.5 + Math.random() * 6.5;
      const pos = findSafeSpawnPoint(this.px + Math.cos(a) * dist, this.pz + Math.sin(a) * dist, 1.5, obstacles, hw, hd);
      const radius = hz === 'lava_crack' ? 3.4 : 3.8;
      const ring = this.createTelegraphRing(pos.x, pos.z, radius, colorHex);
      this.envStrikes.push({ ring, x: pos.x, z: pos.z, radius, timer: 1.65, duration: 1.65, colorHex });
    }
    this.waveBanner = `環境異常 · ${label}（可誘導尸潮踏入！）`;
    this.waveBannerTimer = 2.6;
  }

  private disposeTelegraphRing(ring: THREE.Mesh | null) {
    if (!ring) return;
    this.combatGroup.remove(ring);
    (ring.material as THREE.Material).dispose();
  }

  private disposeSupplyPod() {
    if (!this.supplyPod) return;
    const pod = this.supplyPod;
    this.combatGroup.remove(pod.group);
    this.combatGroup.remove(pod.ring);
    pod.group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry?.dispose();
        if (Array.isArray(m.material)) m.material.forEach((mt) => mt.dispose());
        else m.material?.dispose();
      }
    });
    (pod.ring.material as THREE.Material).dispose();
    this.supplyPod = null;
  }

  private spawnTacticalSupplyPod() {
    this.disposeSupplyPod();
    const obstacles = this.regionScene?.obstacles ?? [];
    const hw = this.regionScene?.halfWidth ?? 20;
    const hd = this.regionScene?.halfDepth ?? 20;
    const angle = Math.random() * Math.PI * 2;
    const dist = 7.5 + Math.random() * 5.0;
    const safe = findSafeSpawnPoint(
      this.px + Math.cos(angle) * dist,
      this.pz + Math.sin(angle) * dist,
      1.3,
      obstacles,
      hw,
      hd,
    );

    const group = new THREE.Group();
    const crate = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 0.9, 1.15),
      new THREE.MeshStandardMaterial({
        color: 0x1e293b,
        emissive: 0x0891b2,
        emissiveIntensity: 0.45,
        metalness: 0.65,
        roughness: 0.3,
      }),
    );
    crate.position.y = 0.45;
    group.add(crate);

    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.08, 5.2, 8),
      new THREE.MeshBasicMaterial({
        color: 0x22d3ee,
        transparent: true,
        opacity: 0.35,
        depthWrite: false,
      }),
    );
    beacon.position.y = 2.6;
    group.add(beacon);

    group.position.set(safe.x, 9, safe.z);
    this.combatGroup.add(group);

    const ring = this.createTelegraphRing(safe.x, safe.z, 3.2, 0x22d3ee);
    const roll = Math.random();
    const rewardKind: SupplyPodEntity['rewardKind'] =
      roll < 0.45 ? 'module' : roll < 0.78 ? 'credits' : 'heal';
    const kindLabel =
      rewardKind === 'module' ? '額外改造模組' : rewardKind === 'credits' ? '高價信用點箱' : '緊急結構修復';

    this.supplyPod = {
      group,
      ring,
      x: safe.x,
      z: safe.z,
      progress: 0,
      duration: 2.2,
      rewardKind,
      kindLabel,
      life: 36,
      dropTimer: 0.55,
      dropDuration: 0.55,
      landPulse: 0,
    };
    this.sound.playSupplyDrop();
    this.waveBanner = `戰術空投墜落中（${kindLabel}）· 靠近光柱佔領解鎖！`;
    this.waveBannerTimer = 3.0;
  }

  private spawnCombatPopup(
    wx: number,
    wy: number,
    wz: number,
    text: string,
    kind: CombatPopupItem['kind'],
  ) {
    if (!this.profile.showDamageNumbers) return;
    _projVec.set(wx, wy, wz).project(this.bundle.camera);
    if (_projVec.z > 1) return;
    const sx = (_projVec.x * 0.5 + 0.5) * 100;
    const sy = (-_projVec.y * 0.5 + 0.5) * 100;
    if (sx < 4 || sx > 96 || sy < 8 || sy > 92) return;
    if (this.combatPopups.length >= 24) {
      this.combatPopups.shift();
    }
    this.combatPopups.push({
      id: this.nextPopupId++,
      text,
      kind,
      sx: Number((sx + (Math.random() - 0.5) * 1.8).toFixed(2)),
      sy: Number(sy.toFixed(2)),
      age: 0,
    });
  }

  private clearCombatEntities() {
    for (const e of this.enemies) {
      this.combatGroup.remove(e.rig.root);
      this.rigPool.release(e.rig);
      this.disposeTelegraphRing(e.telegraphRing);
      e.telegraphRing = null;
    }
    for (const p of this.projectiles) this.combatGroup.remove(p.mesh);
    for (const z of this.zones) {
      this.combatGroup.remove(z.mesh);
      (z.mesh.material as THREE.Material).dispose();
    }
    for (const pk of this.pickups) this.combatGroup.remove(pk.mesh);
    for (const b of this.beams) {
      this.combatGroup.remove(b.line);
      b.line.geometry.dispose();
      (b.line.material as THREE.Material).dispose();
    }
    for (const d of this.droneMeshes) {
      this.combatGroup.remove(d);
      d.geometry.dispose();
      (d.material as THREE.Material).dispose();
    }

    this.enemies = [];
    this.projectiles = [];
    this.zones = [];
    this.pickups = [];
    this.beams = [];
    this.droneMeshes = [];
    this.disposeSupplyPod();
    for (const sw of this.shockwaves) {
      this.combatGroup.remove(sw.mesh);
      (sw.mesh.material as THREE.Material).dispose();
    }
    this.shockwaves = [];
    for (const st of this.envStrikes) {
      this.disposeTelegraphRing(st.ring);
    }
    this.envStrikes = [];
    this.recentDmgEvents = [];
    this.delayedVolleys = [];
    this.combatPopups = [];
    this.particles.clear();
  }

  public startSandboxRun() {
    this.startRun(true);
  }

  public sandboxSpawnUnit(archetype: EnemyArchetype, elite = false) {
    if (!this.isSandbox || this.phase !== 'playing') return;
    if (archetype === 'boss') {
      const firstBoss = this.currentRegion.bosses[0] ?? { bossId: 'husk_alpha', name: '尸潮首領' };
      this.spawnBoss(firstBoss.bossId, firstBoss.name);
      this.sound.playBossHorn();
      this.emitSnapshot();
      return;
    }
    this.spawnInfected(archetype);
    if (elite && this.enemies.length > 0) {
      const e = this.enemies[this.enemies.length - 1];
      e.isElite = true;
      e.hp = Math.round(e.hp * 2.2);
      e.maxHp = e.hp;
      e.rig.root.scale.setScalar(1.22);
      for (const m of e.rig.hitFlashMats) {
        m.emissive.setHex(0xd97706);
        m.emissiveIntensity = 0.28;
      }
    }
    this.emitSnapshot();
  }

  public sandboxGrantModule() {
    if (!this.isSandbox || this.phase !== 'playing') return;
    this.triggerLevelUp(true);
  }

  public sandboxSetWave(targetWave: number) {
    if (!this.isSandbox) return;
    // GDD 11.9.1 Final Swarm Wave 1–500
    this.wave = clampSandboxWave(targetWave);
    this.waveBanner = `模擬場強度切換至第 ${this.wave} 尸潮倍率`;
    this.waveBannerTimer = 2.0;
    this.emitSnapshot();
  }

  public sandboxSpawnBossRush() {
    if (!this.isSandbox || this.phase !== 'playing') return;
    const rushList: { id: string; name: string }[] = [
      { id: 'husk_alpha', name: '尸潮首領' },
      { id: 'frost_warlord', name: '霜王' },
      { id: 'magma_overlord', name: '熔王' },
    ];
    for (const b of rushList) {
      this.spawnBoss(b.id, b.name);
    }
    this.sound.playBossHorn();
    this.waveBanner = '模擬場首領連戰啟動 · 三首領同時進場！';
    this.waveBannerTimer = 2.6;
    this.emitSnapshot();
  }

  public sandboxResetCooldowns() {
    if (!this.isSandbox) return;
    this.classSkillCooldown = 0;
    this.weaponCooldowns = {};
    this.hp = this.maxHp;
    this.particles.burst(this.px, 1.0, this.pz, 14, 0x38bdf8, 5, 0.16, 0.35, 4);
    this.emitSnapshot();
  }

  public sandboxClearField() {
    if (!this.isSandbox) return;
    // 複用完整實體清理，連同投射物／地帶／掉落物／光束／無人機／空投一併清除
    this.clearCombatEntities();
    this.waveSpawnRemaining = 0;
    this.emitSnapshot();
  }

  /** 通關後保留既有獎勵並進入無盡超載尸潮（每 5 波額外出現首領） */
  public continueEndlessRun() {
    if (this.phase !== 'victory') return;
    this.isEndless = true;
    this.phase = 'playing';
    this.hp = Math.min(this.maxHp, Math.round(this.hp + this.maxHp * 0.45));
    this.invulnTimer = 1.6;
    this.syncBodyState();
    this.beginWave(this.wave + 1);
    this.waveBanner = `無盡超載模式啟動 · 第 ${this.wave} 尸潮！`;
    this.waveBannerTimer = 3.0;
    this.emitSnapshot();
  }

  public startRun(sandbox = false) {
    this.isSandbox = sandbox;
    this.isEndless = false;
    this.envEventCooldown = 26;
    this.introCamTimer = 0.8;
    this.sanctuaryTimer = 0;
    this.fieldTerminalOpen = false;
    this.pendingPodModule = false;
    this.lastSynergyPopupSec = -10;
    this.waveVacuumActive = false;
    this.dragPointerId = null;
    this.input.clearAll();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    if (this.currentRegion.id !== this.profile.selectedRegionId) {
      this.loadRegion(this.profile.selectedRegionId);
    }
    this.activeChallengeIds = sandbox
      ? []
      : getActiveChallenges(this.profile.activeChallengeIds, this.currentRegion.id).map((c) => c.id);
    this.clearCombatEntities();
    this.rigPool.disposeAll();

    this.acquiredModules = {};
    this.pendingChoices = null;
    this.missesSinceAdvanced = 0;
    this.missesSinceElite = 0;
    this.recomputeStats(true);

    this.px = 0;
    this.py = 0;
    this.pz = 0;
    this.pvx = 0;
    this.pvy = 0;
    this.pvz = 0;
    this.pYaw = 0;
    this.pScaleX = 1;
    this.pScaleY = 1;
    this.grounded = true;
    this.coyoteTimer = 0;
    this.airJumpsUsed = 0;
    this.walkDist = 0;
    this.breathClock = 0;
    this.invulnTimer = 1.2;
    this.playerHitFlash = 0;
    if (this.survivor) {
      for (const m of this.survivor.hitFlashMats) {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
    }
    this.dashTimer = 0;

    this.xp = 0;
    this.xpToNext = 22;
    this.level = 1;
    this.wave = 1;
    this.elapsedSec = 0;
    this.kills = 0;
    this.damageDealt = 0;
    this.damageTaken = 0;
    this.lastFinalizeElapsedSec = 0;
    this.lastFinalizeWave = 0;
    this.runCredits = 0;
    this.backupCoreUsed = false;
    this.defeatBeatTimer = 0;
    this.hitstopTimer = 0;
    this.trauma = 0;
    this.rewardApplied = false;
    this.rewardSummary = undefined;
    this.classSkillCooldown = 0;
    this.timeWarpTimer = 0;
    this.weaponCooldowns = {};
    this.weaponMaxCooldowns = {};
    this.weaponDamageMap = {};
    this.weaponKillsMap = {};
    this.delayedVolleys = [];
    this.combatPopups = [];
    this.elitesKilled = 0;
    this.bossesKilled = 0;
    this.killStreak = 0;
    this.maxKillStreak = 0;
    this.streakTimer = 0;
    this.rerollsLeft = 1;
    this.banishesLeft = 1;
    this.banishedCardIds.clear();
    // GDD 11.8.2：載入玩家永久排除的升級卡池（與本局放逐共用 disabledCardIds）
    for (const id of this.profile.disabledModuleIds ?? []) this.banishedCardIds.add(id);
    this.hitEdgeSide = null;
    this.hitEdgeTimer = 0;
    this.hazardWarning = null;
    this.bladeSlashTimer = 0;
    this.fireKickTimer = 0;
    this.trailTimer = 0;
    this.hazardTickTimer = 0;

    if (this.survivor) {
      this.survivor.root.position.set(0, 0, 0);
      this.survivor.bodyPivot.rotation.set(0, 0, 0);
      this.survivor.bodyPivot.scale.set(1, 1, 1);
      // GDD 11.5.1.6 Half Strength：體型 ×0.5
      this.survivor.root.scale.setScalar(this.hasChallenge('half_strength') ? 0.5 : 1);
      this.survivor.muzzleFlash.visible = false;
    }

    // 切回戰鬥軌道相機起始位姿（可隨時滑鼠／觸控拖曳旋轉）
    this.cameraYaw = 0;
    this.cameraPitch = 0.72;
    this.cameraDistance = 21.5;
    const horiz = Math.cos(this.cameraPitch) * this.cameraDistance;
    const camY = Math.sin(this.cameraPitch) * this.cameraDistance;
    this.bundle.camera.position.set(
      Math.sin(this.cameraYaw) * horiz,
      camY,
      Math.cos(this.cameraYaw) * horiz,
    );
    this.bundle.camera.lookAt(0, 1.2, 0);

    this.phase = 'playing';
    this.syncBodyState();
    if (sandbox) {
      this.wave = 1;
      this.waveSpawnRemaining = 0;
      this.waveBanner = '戰術模擬場已啟動 · 使用右側面板自由生成目標與測試 DPS';
      this.waveBannerTimer = 3.2;
      this.spawnInfected('swarmer');
      this.spawnInfected('brute');
    } else {
      this.beginWave(1);
    }
    this.emitSnapshot();
  }

  public returnToTitle() {
    this.clearCombatEntities();
    this.rigPool.disposeAll();
    this.input.clearAll();
    this.phase = 'title';
    this.pendingChoices = null;
    this.fieldTerminalOpen = false;
    this.pendingPodModule = false;
    this.rewardApplied = false;
    this.rewardSummary = undefined;
    this.weaponCooldowns = {};
    this.weaponMaxCooldowns = {};
    this.hazardWarning = null;
    this.waveBanner = null;
    this.dragPointerId = null;
    this.hitstopTimer = 0;
    this.trauma = 0;
    // 離戰顯式收回戰鬥光環，避免標題相機掃到殘留可見態
    if (this.statusAuraMesh) this.statusAuraMesh.visible = false;
    if (this.survivor) {
      this.survivor.root.position.set(0, 0, 0);
      this.survivor.bodyPivot.rotation.set(0, 0, 0);
      this.survivor.bodyPivot.scale.set(1, 1, 1);
      // GDD 11.5.1.6 Half Strength：體型 ×0.5
      this.survivor.root.scale.setScalar(this.hasChallenge('half_strength') ? 0.5 : 1);
      this.survivor.muzzleFlash.visible = false;
    }
    this.syncBodyState();
    this.emitSnapshot();
  }

  /** Section 28：波次間歇提前召潮，依剩餘準備時間給予額外信用點獎勵 */
  public callNextWaveEarly() {
    if (this.phase !== 'playing' || this.isSandbox) return;
    if (this.waveSpawnRemaining > 0 || this.enemies.some((e) => !e.dying)) return;
    if (this.waveRestTimer <= 0 || (!this.isEndless && this.wave >= this.currentRegion.targetWaves)) return;
    const bonusCr = 8 + this.wave * 2;
    this.runCredits += bonusCr;
    this.spawnCombatPopup(this.px, 2.2, this.pz, `提前召潮 +${bonusCr} CR`, 'elite');
    this.sound.playPickup();
    this.beginWave(this.wave + 1);
    this.emitSnapshot();
  }

  /** Section 29：戰地終端購買現場支援（消耗本局 runCredits） */
  public purchaseFieldTerminal(kind: 'heal' | 'reroll' | 'banish' | 'shield') {
    if (!this.fieldTerminalOpen) return;
    const cost = TERMINAL_COSTS[kind];
    if (this.runCredits < cost) return;
    this.runCredits -= cost;
    if (kind === 'heal') {
      const amt = Math.round(this.maxHp * 0.5);
      this.hp = Math.min(this.maxHp, this.hp + amt);
      this.spawnCombatPopup(this.px, 2.2, this.pz, `終端修復 +${amt}`, 'heal');
    } else if (kind === 'reroll') {
      this.rerollsLeft += 1;
      this.spawnCombatPopup(this.px, 2.2, this.pz, '重骰 +1', 'revive');
    } else if (kind === 'banish') {
      this.banishesLeft += 1;
      this.spawnCombatPopup(this.px, 2.2, this.pz, '放逐 +1', 'revive');
    } else {
      this.invulnTimer = Math.max(this.invulnTimer, 5.0);
      this.spawnShockwave(this.px, this.pz, 0.5, 4.5, 0xfbbf24, 0.35);
      this.spawnCombatPopup(this.px, 2.2, this.pz, '能量護盾 5s', 'revive');
    }
    this.sound.playPickup();
    this.emitSnapshot();
  }

  public closeFieldTerminal() {
    if (!this.fieldTerminalOpen) return;
    this.fieldTerminalOpen = false;
    if (this.phase === 'paused') {
      this.phase = 'playing';
      this.syncBodyState();
    }
    // 補發被終端中斷的空投模組獎勵
    if (this.pendingPodModule) {
      this.pendingPodModule = false;
      this.triggerLevelUp(true);
      return;
    }
    this.emitSnapshot();
  }

  public togglePerfTelemetry() {
    this.showPerfTelemetry = !this.showPerfTelemetry;
    this.emitSnapshot();
  }

  public togglePause() {
    // 戰地終端開啟期間禁止一般暫停切換，避免終端遮罩殘留而底層模擬恢復
    if (this.fieldTerminalOpen) return;
    if (this.phase === 'playing') {
      this.phase = 'paused';
      this.input.clearAll();
      this.syncBodyState();
      this.emitSnapshot();
    } else if (this.phase === 'paused') {
      this.phase = 'playing';
      this.input.clearAll();
      this.syncBodyState();
      this.emitSnapshot();
    }
  }

  public selectModuleChoice(cardId: string) {
    if (this.phase !== 'levelup' || !this.pendingChoices) return;
    const valid = this.pendingChoices.find((c) => c.id === cardId);
    if (!valid) return;

    this.acquiredModules[cardId] = (this.acquiredModules[cardId] ?? 0) + 1;
    const prevMax = this.maxHp;
    this.recomputeStats(false);
    // 結構值上限提升時等比例補入差額
    if (this.maxHp > prevMax) {
      this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - prevMax));
    }

    this.pendingChoices = null;
    this.sound.playPickup();
    // 若先前經驗溢位超過下一級門檻，立即連鎖觸發下一次升級選卡
    if (this.xp >= this.xpToNext) {
      this.triggerLevelUp();
      return;
    }
    // v2.2.0：升級恢復戰鬥時釋放金色脈衝波、安全擊退貼臉非首領敵人並給予 0.65s 緩衝無敵
    this.invulnTimer = Math.max(this.invulnTimer, 0.65);
    this.spawnShockwave(this.px, this.pz, 0.5, 5.2, 0xfbbf24, 0.34);
    this.particles.burst(this.px, 1.0, this.pz, 14, 0xfbbf24, 5.2, 0.2, 0.36, 6);
    const hwBound = (this.regionScene?.halfWidth ?? 20) - 0.8;
    const hdBound = (this.regionScene?.halfDepth ?? 20) - 0.8;
    for (const enemy of this.enemies) {
      if (enemy.dying || enemy.archetype === 'boss') continue;
      const dx = enemy.x - this.px;
      const dz = enemy.z - this.pz;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.001 && dist < 4.8) {
        const push = (1 - dist / 4.8) * 2.4 + 0.6;
        enemy.x = Math.max(-hwBound, Math.min(hwBound, enemy.x + (dx / dist) * push));
        enemy.z = Math.max(-hdBound, Math.min(hdBound, enemy.z + (dz / dist) * push));
      }
    }

    this.phase = 'playing';
    this.syncBodyState();
    this.emitSnapshot();
  }

  /** 戰術重骰：每局提供 1 次免費重骰，嚴格沿用附錄 A 抽池權重 */
  public rerollModuleChoices() {
    if (this.phase !== 'levelup' || this.rerollsLeft <= 0) return;
    const rolled = rollModuleChoices({
      level: this.level,
      stats: this.stats,
      acquiredModules: this.acquiredModules,
      disabledCardIds: this.banishedCardIds,
      missesSinceAdvanced: this.missesSinceAdvanced,
      missesSinceElite: this.missesSinceElite,
    });
    // 補抽為空時不退還次數也不清空原選項，保持彈窗可結束
    if (rolled.choices.length === 0) {
      this.emitSnapshot();
      return;
    }
    this.rerollsLeft -= 1;
    this.missesSinceAdvanced = rolled.nextMissesSinceAdvanced;
    this.missesSinceElite = rolled.nextMissesSinceElite;
    this.pendingChoices = rolled.choices;
    this.sound.playReroll();
    this.emitSnapshot();
  }

  /** 放逐模組：本局永久移出該張模組卡並立即補抽一張不重複新卡 */
  public banishModuleChoice(cardId: string) {
    if (this.phase !== 'levelup' || this.banishesLeft <= 0 || !this.pendingChoices) return;
    const idx = this.pendingChoices.findIndex((c) => c.id === cardId);
    if (idx < 0) return;

    const excludeSet = new Set(this.banishedCardIds);
    for (const c of this.pendingChoices) excludeSet.add(c.id);

    const replacement = rollModuleChoices(
      {
        level: this.level,
        stats: this.stats,
        acquiredModules: this.acquiredModules,
        disabledCardIds: excludeSet,
        missesSinceAdvanced: this.missesSinceAdvanced,
        missesSinceElite: this.missesSinceElite,
      },
      1,
    );
    // 補抽為空時放棄本次放逐：不消耗次數、不移除原選項，避免列表清空死鎖
    if (!replacement.choices[0]) {
      this.emitSnapshot();
      return;
    }

    this.banishesLeft -= 1;
    this.banishedCardIds.add(cardId);
    this.missesSinceAdvanced = replacement.nextMissesSinceAdvanced;
    this.missesSinceElite = replacement.nextMissesSinceElite;
    const nextChoices = [...this.pendingChoices];
    nextChoices[idx] = replacement.choices[0];
    this.pendingChoices = nextChoices;
    this.sound.playReroll();
    this.emitSnapshot();
  }

  private hasChallenge(effect: ChallengeEffect): boolean {
    return hasChallengeEffect(this.activeChallengeIds, this.currentRegion.id, effect);
  }

  /** 本局實際可用武器欄：單手作戰只取出戰欄首位 */
  private getActiveWeaponIds(): string[] {
    const ids = this.profile.equippedWeaponIds ?? [];
    return this.hasChallenge('single_weapon') ? ids.slice(0, 1) : ids;
  }

  private recomputeStats(resetHp: boolean) {
    const loadout = profileToLoadout(this.profile);
    if (this.hasChallenge('barebones')) {
      loadout.armor = {};
      loadout.amulet = undefined;
      loadout.ring = undefined;
    }
    this.stats = computePlayerStats(
      this.profile.unlockedSkillIds,
      loadout,
      this.acquiredModules,
    );
    if (this.hasChallenge('made_of_glass')) {
      this.stats.maxHealth = 1;
    }
    if (this.hasChallenge('half_strength')) {
      this.stats = applyHalfStrengthStats(this.stats);
    }
    this.maxHp = this.stats.maxHealth;
    if (resetHp) {
      this.hp = this.maxHp;
    } else {
      this.hp = Math.min(this.maxHp, this.hp);
    }
  }

  private syncBodyState() {
    if (typeof document === 'undefined') return;
    const mapped =
      this.phase === 'levelup'
        ? 'playing'
        : this.phase === 'victory'
          ? 'gameover'
          : this.phase;
    document.body.dataset.state = mapped;
  }

  private beginWave(waveNum: number) {
    this.wave = waveNum;
    this.bossSpawnedThisWave = false;
    // GDD 2.2.2 節奏：1-4 尸潮較平緩，5+ 顯著增加，8+ 側重精英與首領壓力
    const baseCount =
      (waveNum <= 4
        ? 5 + waveNum * 2
        : 12 + (waveNum - 4) * 4) * (this.hasChallenge('double_trouble') ? 2 : 1);
    // 開局立即於安全半徑外（10.5m–13m）生成先遣 3 隻感染者（經掩體防穿模安全校正）
    const vanguard = Math.min(3, baseCount);
    const obstacles = this.regionScene?.obstacles ?? [];
    const hw = this.regionScene?.halfWidth ?? 20;
    const hd = this.regionScene?.halfDepth ?? 20;
    for (let i = 0; i < vanguard; i++) {
      const a = (i / vanguard) * Math.PI * 2 + Math.random() * 0.6;
      const dist = 10.2 + Math.random() * 2.4;
      const safe = findSafeSpawnPoint(
        this.px + Math.cos(a) * dist,
        this.pz + Math.sin(a) * dist,
        0.85,
        obstacles,
        hw,
        hd,
      );
      this.spawnInfected(undefined, safe);
    }
    this.waveSpawnRemaining = Math.max(0, baseCount - vanguard);
    this.waveSpawnTimer = 0.65;
    this.waveRestTimer = 0;

    const scheduledBoss = this.currentRegion.bosses.find((b) => b.wave === waveNum);
    const endlessBoss =
      this.isEndless && waveNum % 5 === 0 && this.currentRegion.bosses.length > 0
        ? this.currentRegion.bosses[(Math.floor(waveNum / 5) - 1) % this.currentRegion.bosses.length]
        : null;
    const bossToSpawn = scheduledBoss ?? endlessBoss;
    if (bossToSpawn) {
      this.waveBanner = this.isEndless
        ? `無盡第 ${waveNum} 尸潮 · 超載首領：${bossToSpawn.name}`
        : `第 ${waveNum} 尸潮 · 首領來襲：${bossToSpawn.name}`;
      this.sound.playBossHorn();
      this.spawnBoss(bossToSpawn.bossId, bossToSpawn.name);
      this.bossSpawnedThisWave = true;
    } else {
      this.waveBanner = this.isEndless
        ? `無盡超載 · 第 ${waveNum} 尸潮`
        : `第 ${waveNum} / ${this.currentRegion.targetWaves} 尸潮`;
    }
    this.waveBannerTimer = 2.6;

    this.waveVacuumActive = false;
    if (waveNum >= 3 && waveNum % 3 === 0) {
      this.spawnTacticalSupplyPod();
    }
  }

  private readonly loop = () => {
    if (this.destroyed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTickTime) / 1000;
    this.lastTickTime = now;
    this.smoothFrameMs = this.smoothFrameMs * 0.9 + Math.min(100, rawDt * 1000) * 0.1;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    this.handleGlobalShortcuts();

    if (this.phase === 'title') {
      this.vistaElapsed += dt;
      this.updateTitleCamera(dt);
      this.regionScene?.vista.update(dt, this.vistaElapsed);
      this.particles.update(dt);
    } else if (this.phase === 'playing') {
      this.vistaElapsed += dt;
      this.input.tickTimers(dt);
      this.regionScene?.vista.update(dt, this.vistaElapsed);

      // 視覺層計時器（hitstop 期間仍以真實 dt 運轉）
      this.trauma = Math.max(0, this.trauma - dt * 1.9);
      if (this.waveBannerTimer > 0) {
        this.waveBannerTimer -= dt;
        if (this.waveBannerTimer <= 0) this.waveBanner = null;
      }

      if (this.defeatBeatTimer > 0) {
        this.defeatBeatTimer -= dt;
        this.particles.update(dt);
        this.updateGameplayCamera(dt);
        if (this.defeatBeatTimer <= 0) {
          this.finalizeRun(false);
        }
      } else if (this.hitstopTimer > 0) {
        this.hitstopTimer = Math.max(0, this.hitstopTimer - dt);
        this.updateGameplayCamera(dt);
      } else {
        this.stepSimulation(dt);
        this.particles.update(dt);
        this.updateGameplayCamera(dt);
      }

      this.hudEmitTimer += dt;
      if (this.hudEmitTimer >= 0.12) {
        this.hudEmitTimer = 0;
        this.emitSnapshot();
      }
    } else if (this.phase === 'levelup') {
      // 鍵盤 1 / 2 / 3 快速選擇模組
      if (this.pendingChoices) {
        if (this.input.consumeJustPressed('Digit1') && this.pendingChoices[0]) {
          this.selectModuleChoice(this.pendingChoices[0].id);
        } else if (this.input.consumeJustPressed('Digit2') && this.pendingChoices[1]) {
          this.selectModuleChoice(this.pendingChoices[1].id);
        } else if (this.input.consumeJustPressed('Digit3') && this.pendingChoices[2]) {
          this.selectModuleChoice(this.pendingChoices[2].id);
        } else if (this.input.consumeJustPressed('KeyR') && this.rerollsLeft > 0) {
          this.rerollModuleChoices();
        }
      }
    }

    this.input.endFrame();
    this.bundle.renderer.render(this.bundle.scene, this.bundle.camera);
    this.bundle.scheduleNext(this.loop);
  };

  private handleGlobalShortcuts() {
    if (this.input.consumeJustPressed('KeyM')) {
      const nextMuted = !this.sound.isMuted();
      this.sound.setMuted(nextMuted);
      this.profile = { ...this.profile, mutedPref: nextMuted };
      this.emitSnapshot();
    }
    if (this.phase === 'playing' || this.phase === 'paused') {
      if (this.input.consumeJustPressed('KeyP') || this.input.consumeJustPressed('Escape')) {
        if (this.fieldTerminalOpen) {
          this.closeFieldTerminal();
        } else {
          this.togglePause();
        }
      } else if (this.phase === 'playing' && this.input.consumeJustPressed('KeyR')) {
        this.startRun();
      } else if (this.phase === 'playing' && this.input.consumeJustPressed('KeyC')) {
        this.cameraYaw = 0;
        this.cameraPitch = 0.72;
      } else if (this.phase === 'playing' && this.input.consumeJustPressed('KeyG')) {
        this.callNextWaveEarly();
      } else if (this.phase === 'playing' && this.input.consumeJustPressed('KeyV')) {
        const presets = [15.5, 21.5, 27.5];
        const nextDist = presets.find((d) => d > this.cameraDistance + 1.0) ?? presets[0];
        this.cameraDistance = nextDist;
        const label = nextDist < 18 ? '近距特寫' : nextDist < 24 ? '標準戰術' : '廣域俯瞰';
        this.waveBanner = `鏡頭距離切換：${label} (${nextDist}m)`;
        this.waveBannerTimer = 1.6;
        this.emitSnapshot();
      }
    }
    if (this.input.consumeJustPressed('F3')) {
      this.togglePerfTelemetry();
    }
  }

  private updateTitleCamera(dt: number) {
    if (this.titleDragCooldown > 0) {
      this.titleDragCooldown = Math.max(0, this.titleDragCooldown - dt);
    } else if (this.dragPointerId === null) {
      this.titleOrbitAngle += dt * 0.11;
    }

    // 低視角略微仰望，越過場景邊緣灰霧望向遠方高聳摩天大廈天際線，左側留白承載標題
    const radius = 19.2;
    const camX = Math.cos(this.titleOrbitAngle) * radius;
    const camZ = Math.sin(this.titleOrbitAngle) * radius;
    const isUrban = !this.currentRegion.palette.indoor;
    this.bundle.camera.position.set(camX, (isUrban ? 5.9 : 7.4) + Math.sin(this.titleOrbitAngle * 1.8) * 0.5, camZ);
    this.bundle.camera.lookAt(-2.6, isUrban ? 7.6 : 4.6, 0);

    if (this.survivor) {
      this.survivor.bodyPivot.position.y = Math.sin(this.vistaElapsed * 2.4) * 0.05;
      this.survivor.bodyPivot.rotation.y = -this.titleOrbitAngle + Math.PI * 0.4;
    }
    // 廢墟飄起微亮火星與灰燼粒子
    if (this.profile.highDetailVista && Math.random() < dt * 4.5) {
      this.particles.burst(
        (Math.random() - 0.5) * 26,
        0.6,
        (Math.random() - 0.5) * 26,
        2,
        0xe0912a,
        1.4,
        0.11,
        1.6,
        -0.45,
      );
    }
  }

  private updateGameplayCamera(dt: number) {
    if (this.introCamTimer > 0) {
      this.introCamTimer = Math.max(0, this.introCamTimer - dt);
    }
    const introOffset = this.introCamTimer > 0 ? Math.pow(this.introCamTimer / 0.8, 2) * 7.5 : 0;
    const effDist = this.cameraDistance + introOffset;
    // GDD 11.10.1 鏡頭視野 FOV 50–110（預設 52）；衝刺時小幅擴張
    const baseFov = Math.max(50, Math.min(110, this.profile.fieldOfView ?? 52));
    const isPov = this.hasChallenge('pov_camera');
    const targetFov = this.dashTimer > 0 && !isPov ? Math.min(110, baseFov + 5) : baseFov;
    if (Math.abs(this.bundle.camera.fov - targetFov) > 0.05) {
      this.bundle.camera.fov = THREE.MathUtils.lerp(this.bundle.camera.fov, targetFov, 1 - Math.exp(-12 * dt));
      this.bundle.camera.updateProjectionMatrix();
    }

    // 創傷平方衰減鏡頭震動
    const shakeScale = this.profile.screenShakeScale ?? 1;
    const shake = this.trauma > 0.005 && shakeScale > 0 ? this.trauma * this.trauma * 0.65 * shakeScale : 0;

    if (isPov) {
      // GDD 11.5.1.2 POV You：鏡頭鎖定第一人稱，沿軌道偏航方向前視
      const eyeY = 1.62 + this.py * 0.25;
      this.bundle.camera.position.set(
        this.px + (Math.random() * 2 - 1) * shake,
        eyeY + (Math.random() * 2 - 1) * shake * 0.6,
        this.pz,
      );
      _camTarget.set(
        this.px - Math.sin(this.cameraYaw) * 12,
        eyeY - 0.06,
        this.pz - Math.cos(this.cameraYaw) * 12,
      );
    } else {
      const damp = 1 - Math.exp(-11.5 * dt);
      const horiz = Math.cos(this.cameraPitch) * effDist;
      const camY = Math.sin(this.cameraPitch) * effDist;
      _camTarget.set(this.px, 1.3 + this.py * 0.25, this.pz);
      _camDesired.set(
        this.px + Math.sin(this.cameraYaw) * horiz,
        camY + this.py * 0.35,
        this.pz + Math.cos(this.cameraYaw) * horiz,
      );
      this.bundle.camera.position.lerp(_camDesired, damp);
      if (shake > 0) {
        this.bundle.camera.position.x += (Math.random() * 2 - 1) * shake;
        this.bundle.camera.position.y += (Math.random() * 2 - 1) * shake * 0.6;
      }
    }
    this.bundle.camera.lookAt(_camTarget);

    // 陰影相機依紋素對齊跟隨玩家，大戰區邊緣依然保持銳利陰影且無抖動
    if (this.regionScene && !this.bundle.isSoftwareGl) {
      const snap = 0.5;
      const sx = Math.round(this.px / snap) * snap;
      const sz = Math.round(this.pz / snap) * snap;
      this.regionScene.keyLight.position.set(sx + 28, 42, sz + 24);
      this.regionScene.keyLight.target.position.set(sx, 0, sz);
    }
  }

  private stepSimulation(dt: number) {
    this.elapsedSec += dt;
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.classSkillCooldown > 0) this.classSkillCooldown = Math.max(0, this.classSkillCooldown - dt);
    if (this.timeWarpTimer > 0) this.timeWarpTimer = Math.max(0, this.timeWarpTimer - dt);
    if (this.streakTimer > 0) {
      this.streakTimer -= dt;
      if (this.streakTimer <= 0) this.killStreak = 0;
    }
    if (this.hitEdgeTimer > 0) {
      this.hitEdgeTimer -= dt;
      if (this.hitEdgeTimer <= 0) this.hitEdgeSide = null;
    }
    for (let i = this.combatPopups.length - 1; i >= 0; i--) {
      this.combatPopups[i].age += dt;
      if (this.combatPopups[i].age >= 0.85) {
        this.combatPopups.splice(i, 1);
      }
    }

    // 自癒速率回復（GDD 2.1.1.1 & 3.4.5）
    if (this.hp > 0 && this.hp / Math.max(1, this.maxHp) < 0.25) {
      this.sound.playLowHpWarn();
    }
    if (this.hp > 0 && this.hp < this.maxHp) {
      const regenAmt = (this.stats.healthRegen * 0.25 + (this.maxHp * this.stats.healthRegenPct) / 100) * dt;
      this.hp = Math.min(this.maxHp, this.hp + regenAmt);
    }

    this.updatePlayer(dt);
    this.updateWeapons(dt);
    this.updateWaveSpawner(dt);
    this.updateEnemies(dt);
    this.updateProjectiles(dt);
    this.updateZones(dt);
    this.updatePickups(dt);
    this.updateSupplyPod(dt);
    this.updateEnvEvents(dt);
    this.updateStatusAura(dt);
    this.updateAmbientWeather(dt);
    this.updateEnvironmentCrystals();
    this.updateBeams(dt);
    this.updateShockwaves(dt);
  }

  private updateStatusAura(dt: number) {
    if (this.sanctuaryTimer > 0) this.sanctuaryTimer = Math.max(0, this.sanctuaryTimer - dt);
    if (!this.statusAuraMesh) return;
    const mat = this.statusAuraMesh.material as THREE.MeshBasicMaterial;
    if (this.timeWarpTimer > 0) {
      this.statusAuraMesh.visible = true;
      this.statusAuraMesh.position.set(this.px, 0.09, this.pz);
      this.statusAuraMesh.scale.setScalar(3.4 + Math.sin(this.elapsedSec * 7) * 0.2);
      mat.color.setHex(0xc084fc);
      mat.opacity = 0.55;
    } else if (this.sanctuaryTimer > 0) {
      this.statusAuraMesh.visible = true;
      this.statusAuraMesh.position.set(this.px, 0.09, this.pz);
      this.statusAuraMesh.scale.setScalar(2.6 + Math.sin(this.elapsedSec * 6) * 0.15);
      mat.color.setHex(0x84cc16);
      mat.opacity = 0.52;
    } else if (this.invulnTimer > 0.6) {
      this.statusAuraMesh.visible = true;
      this.statusAuraMesh.position.set(this.px, 0.09, this.pz);
      this.statusAuraMesh.scale.setScalar(1.65);
      mat.color.setHex(0xfbbf24);
      mat.opacity = 0.6;
    } else {
      this.statusAuraMesh.visible = false;
    }
  }

  private updateAmbientWeather(dt: number) {
    if (!this.profile.highDetailVista) return;
    if (Math.random() > dt * 5.2) return;
    const hz = this.currentRegion.hazardType;
    const color =
      hz === 'lava_crack'
        ? 0xf97316
        : hz === 'toxin_fog'
          ? 0x84cc16
          : hz === 'water'
            ? 0x38bdf8
            : hz === 'abyss'
              ? 0xc084fc
              : 0x94a3b8;
    const grav = hz === 'lava_crack' || hz === 'abyss' ? -1.4 : 0.45;
    this.particles.burst(
      this.px + (Math.random() - 0.5) * 26,
      hz === 'lava_crack' ? 0.35 : 3.5 + Math.random() * 2.5,
      this.pz + (Math.random() - 0.5) * 26,
      1,
      color,
      0.8,
      0.1,
      1.7,
      grav,
    );
  }

  /** 晶簇輕微脈動（純視覺縮放，不參與碰撞；複用場景內既有群組，不新建物件） */
  private updateEnvironmentCrystals() {
    const crystals = this.regionScene?.crystalProps;
    if (!crystals || crystals.length === 0) return;
    for (let i = 0; i < crystals.length; i++) {
      const wave = Math.sin(this.vistaElapsed * 1.4 + i * 1.37);
      crystals[i].scale.setScalar(1 + wave * 0.03);
    }
  }

  private updatePlayer(dt: number) {
    const rawMove = this.input.getMoveAxis();
    // 挑戰修飾符「暈眩尸潮」：移動輸入反向（GDD 11.5.1）
    const rawAxis = this.hasChallenge('reverse_controls')
      ? { x: -rawMove.x, z: -rawMove.z }
      : rawMove;
    // 依當前旋轉後的軌道相機偏航角轉換為世界移動方向
    const axis = computeCameraRelativeMove(rawAxis.x, rawAxis.z, this.cameraYaw);

    // 職業主動技能（Shift 或 Q 或行動端技能鍵）
    if (
      (this.input.consumeJustPressed('ShiftLeft') ||
        this.input.consumeJustPressed('ShiftRight') ||
        this.input.consumeJustPressed('KeyQ')) &&
      this.classSkillCooldown <= 0
    ) {
      this.triggerClassSkill(axis);
    }

    const baseMoveSpeed = 9.2 * this.stats.moveSpeedMult;
    if (this.dashTimer > 0) {
      this.dashTimer -= dt;
      this.pvx = this.dashVx;
      this.pvz = this.dashVz;
      if (Math.random() < dt * 32) {
        this.particles.burst(this.px, 0.9, this.pz, 2, 0x38bdf8, 1.8, 0.14, 0.24, 1);
      }
    } else {
      const accel = 1 - Math.exp(-16 * dt);
      this.pvx = THREE.MathUtils.lerp(this.pvx, axis.x * baseMoveSpeed, accel);
      this.pvz = THREE.MathUtils.lerp(this.pvz, axis.z * baseMoveSpeed, accel);
    }

    // 跳躍（0.10s 土狼時間 + 0.13s 緩衝 + 可變跳高截斷 + 二段推進）
    if (this.grounded) {
      this.coyoteTimer = 0.1;
      this.airJumpsUsed = 0;
    } else {
      this.coyoteTimer = Math.max(0, this.coyoteTimer - dt);
    }

    if (this.input.hasJumpBuffered()) {
      const canGroundJump = this.grounded || this.coyoteTimer > 0;
      const canAirJump = !canGroundJump && this.airJumpsUsed < this.stats.extraJumps;
      if (canGroundJump || canAirJump) {
        this.input.consumeJumpBuffer();
        if (!canGroundJump) this.airJumpsUsed++;
        // GDD 2.1.1.1 跳躍力基準 7.2
        this.pvy = this.stats.jumpHeight * 1.48;
        this.grounded = false;
        this.coyoteTimer = 0;
        this.pScaleX = 0.85;
        this.pScaleY = 1.18;
        this.sound.playJump();
        this.particles.burst(this.px, 0.15, this.pz, 6, 0x94a3b8, 3.2, 0.14, 0.3, 8);
      }
    }

    if (this.input.wasJumpReleased() && this.pvy > 1.2) {
      this.pvy *= 0.48;
    }

    // 重力與落地判定
    this.pvy -= 26 * dt;
    this.py += this.pvy * dt;
    if (this.py <= 0) {
      if (!this.grounded && this.pvy < -4) {
        this.pScaleX = 1.22;
        this.pScaleY = 0.78;
        this.particles.burst(this.px, 0.1, this.pz, 5, 0x64748b, 2.5, 0.12, 0.25, 7);
      }
      this.py = 0;
      this.pvy = 0;
      this.grounded = true;
    }

    // 水平位移與掩體圓-方盒滑動碰撞
    this.px += this.pvx * dt;
    this.pz += this.pvz * dt;
    const playerRadius = 0.65;
    if (this.regionScene) {
      this.resolveObstacles(playerRadius, this.regionScene.obstacles);

      // GDD 8.1.1.9 三層邊界封鎖：超出場區警示線即觸發軟邊界環境扣血，外緣硬擋
      const hw = this.regionScene.halfWidth;
      const hd = this.regionScene.halfDepth;
      const hardX = hw + 3.2;
      const hardZ = hd + 3.2;
      this.px = THREE.MathUtils.clamp(this.px, -hardX, hardX);
      this.pz = THREE.MathUtils.clamp(this.pz, -hardZ, hardZ);

      const inHazard = Math.abs(this.px) > hw || Math.abs(this.pz) > hd;
      if (inHazard) {
        this.hazardWarning = `已進入邊緣危險區（${this.currentRegion.name}），請立即折返防線內！`;
        this.hazardTickTimer += dt;
        if (this.hazardTickTimer >= 0.75) {
          this.hazardTickTimer = 0;
          this.applyPlayerDamage(Math.max(3, Math.round(this.maxHp * 0.06)), null);
        }
      } else {
        this.hazardWarning = null;
        this.hazardTickTimer = 0;
      }
    }

    // 更新模型姿態、步態同步與受擊閃白
    const speed = Math.hypot(this.pvx, this.pvz);
    if (speed > 0.35) {
      const targetYaw = Math.atan2(this.pvx, this.pvz);
      let diff = targetYaw - this.pYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.pYaw += diff * (1 - Math.exp(-14 * dt));
      this.walkDist += speed * dt;
    }

    const scaleDamp = 1 - Math.exp(-14 * dt);
    this.pScaleX = THREE.MathUtils.lerp(this.pScaleX, 1, scaleDamp);
    this.pScaleY = THREE.MathUtils.lerp(this.pScaleY, 1, scaleDamp);

    if (this.survivor) {
      this.breathClock += dt;
      const moving = this.grounded && speed > 0.4;
      const idle = !moving;
      const phase = this.walkDist * 2.4;
      const breath = idle ? Math.sin(this.breathClock * 2.2) * 0.03 : 0;
      // 行走隨步伐垂直彈跳；站立回到呼吸起伏
      const strideBob = moving ? Math.abs(Math.sin(phase)) * 0.055 : 0;
      this.survivor.root.position.set(this.px, 0, this.pz);
      this.survivor.bodyPivot.position.y = this.py + breath + strideBob;
      this.survivor.bodyPivot.rotation.y = this.pYaw;
      // 步行輕微左右傾斜，站立歸正
      this.survivor.bodyPivot.rotation.z = moving ? Math.sin(phase) * 0.035 : 0;
      this.survivor.bodyPivot.scale.set(this.pScaleX, this.pScaleY, this.pScaleX);

      const swing = moving ? Math.sin(phase) * 0.55 : 0;
      const idleArm = idle ? Math.sin(this.breathClock * 2.2) * 0.04 : 0;
      // 開火後座力：持槍雙臂上抬回踢、軀幹微後仰，計時器線性衰減
      if (this.fireKickTimer > 0) {
        this.fireKickTimer = Math.max(0, this.fireKickTimer - dt);
      }
      const kick = this.fireKickTimer > 0 ? Math.min(1, this.fireKickTimer / 0.1) : 0;
      // 槍口火光：跟隨後座力計時器亮起並快速收縮淡出
      const flash = this.survivor.muzzleFlash;
      if (kick > 0) {
        flash.visible = true;
        flash.scale.setScalar(0.5 + kick * 1.15);
        flash.rotation.z += dt * 28;
        (flash.material as THREE.MeshBasicMaterial).opacity = kick * 0.95;
      } else if (flash.visible) {
        flash.visible = false;
        (flash.material as THREE.MeshBasicMaterial).opacity = 0;
      }
      this.survivor.leftLeg.rotation.x = swing;
      this.survivor.rightLeg.rotation.x = -swing;
      this.survivor.leftArm.rotation.x = -swing * 0.7 + idleArm - kick * 0.1;
      this.survivor.rightArm.rotation.x = swing * 0.7 + idleArm - kick * 0.24;
      this.survivor.bodyPivot.rotation.x = -kick * 0.045;

      // 發光核心呼吸脈動（背包核心／武器輝光／護目鏡／飾條）；低結構值時改為急促心跳感
      const lowHpPulse = this.hp > 0 && this.hp < this.maxHp * 0.3;
      for (let i = 0; i < this.survivor.coreMats.length; i++) {
        const g = this.survivor.coreMats[i];
        g.mat.emissiveIntensity =
          g.base +
          Math.sin(this.breathClock * g.speed * (lowHpPulse ? 2.4 : 1) + i * 0.9) *
            g.amp *
            (lowHpPulse ? 1.5 : 1);
      }
      if (lowHpPulse && Math.random() < dt * 3.5) {
        this.particles.burst(
          this.px + (Math.random() - 0.5) * 0.6,
          0.9 + this.py,
          this.pz + (Math.random() - 0.5) * 0.6,
          1,
          0xef4444,
          0.9,
          0.09,
          0.45,
          1.5,
        );
      }

      // 短刃斬擊殘影衰減
      if (this.bladeSlashTimer > 0) {
        this.bladeSlashTimer = Math.max(0, this.bladeSlashTimer - dt);
        this.survivor.bladeRing.rotation.y += dt * 16;
        const slashMesh = this.survivor.bladeRing.children[0] as THREE.Mesh;
        (slashMesh.material as THREE.MeshBasicMaterial).opacity = (this.bladeSlashTimer / 0.22) * 0.78;
      }

      // 受擊閃白恢復
      if (this.playerHitFlash > 0) {
        this.playerHitFlash = Math.max(0, this.playerHitFlash - dt);
        const on = this.playerHitFlash > 0;
        for (const m of this.survivor.hitFlashMats) {
          m.emissive.setHex(on ? 0xef4444 : 0x000000);
          m.emissiveIntensity = on ? 0.9 : 0;
        }
      }
    }
  }

  private triggerClassSkill(axis: { x: number; z: number }) {
    const cls = CLASS_MAP[this.profile.activeClassId] ?? CLASS_MAP.scavenger;
    this.classSkillCooldown = cls.cooldownSec;
    this.sound.playDash();

    if (cls.id === 'scavenger' || cls.id === 'shade_runner') {
      const dirX = Math.hypot(axis.x, axis.z) > 0.1 ? axis.x : Math.sin(this.pYaw);
      const dirZ = Math.hypot(axis.x, axis.z) > 0.1 ? axis.z : Math.cos(this.pYaw);
      const dashSpd = cls.id === 'shade_runner' ? 30 : 21;
      this.dashTimer = cls.id === 'shade_runner' ? 0.24 : 0.18;
      this.dashVx = dirX * dashSpd;
      this.dashVz = dirZ * dashSpd;
      this.invulnTimer = Math.max(this.invulnTimer, 0.35);
      this.particles.burst(this.px, 0.9, this.pz, 14, 0x38bdf8, 6, 0.18, 0.35, 3);
    } else if (cls.id === 'wanderer_gunner') {
      for (const wid of this.getActiveWeaponIds()) {
        this.weaponCooldowns[wid] = 0;
      }
      this.particles.burst(this.px, 1.1, this.pz, 16, 0xfbbf24, 7, 0.18, 0.38, 4);
    } else if (cls.id === 'resonance_adept') {
      this.timeWarpTimer = 4.0;
      this.particles.burst(this.px, 1.0, this.pz, 22, 0xc084fc, 8, 0.2, 0.55, 1);
    } else if (cls.id === 'frame_operator') {
      this.spawnGroundZone(this.px, this.pz, 5.5, 14 * this.stats.damageMult, 6.0, 1.0, false, 'standard_blade', 0xf59e0b);
      this.spawnShockwave(this.px, this.pz, 0.5, 5.5, 0xf59e0b, 0.35);
    } else if (cls.id === 'arbiter_support') {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.28);
      this.sanctuaryTimer = 4.5;
      this.spawnShockwave(this.px, this.pz, 0.5, 4.2, 0x84cc16, 0.35);
      this.particles.burst(this.px, 1.0, this.pz, 22, 0x84cc16, 6, 0.2, 0.5, 2);
    }
  }

  private resolveObstacles(radius: number, obstacles: ObstacleCollider[]) {
    const res = resolveCircleObstacles(this.px, this.pz, radius, obstacles);
    this.px = res.x;
    this.pz = res.z;
  }

  // ==================== 自動攻擊武器系統（GDD 1.1.1.4 & 第 5 章） ====================
  private updateWeapons(dt: number) {
    const activeWeaponIds = this.getActiveWeaponIds();
    const equipped = activeWeaponIds.length ? activeWeaponIds : ['standard_blade'];
    const speedFactor = Math.max(0.25, this.stats.attackSpeedPct / 100);
    const sizeScale = Math.max(0.6, this.stats.payloadSize / 2);

    // 處理環繞視覺（尖刺浮游球與環繞力場）
    const hasAura = equipped.includes('aura_field');
    if (this.survivor) {
      this.survivor.auraDisc.visible = hasAura;
      if (hasAura) {
        const lvl = this.profile.ownedWeapons.aura_field?.level ?? 1;
        const row = getWeaponLevelStats('aura_field', lvl);
        const r = ((row.radius ?? 10) * 0.36) * sizeScale;
        this.survivor.auraDisc.scale.setScalar(r);
        this.survivor.auraDisc.rotation.z += dt * 1.4;
      }
    }

    const hasDrones = equipped.includes('spike_drone');
    this.updateOrbitDrones(dt, hasDrones, sizeScale);

    for (const wid of equipped) {
      const def = WEAPON_MAP[wid];
      if (!def) continue;
      const level = this.profile.ownedWeapons[wid]?.level ?? 1;
      const row = getWeaponLevelStats(wid, level);
      const baseCd = row.cooldown ?? 0.6; // 若為焰杖 IX/X 〔待補〕，僅以相鄰安全節拍運轉

      // 冰蝕靴：移動軌跡武器
      if (def.archetype === 'trail_frost') {
        this.trailTimer -= dt;
        if (this.trailTimer <= 0 && Math.hypot(this.pvx, this.pvz) > 1.2) {
          this.trailTimer = Math.max(0.22, baseCd / speedFactor);
          const r = ((row.radius ?? 5) * 0.32) * sizeScale;
          this.spawnGroundZone(this.px, this.pz, r, row.damage, 3.6, 0.55, false, wid, 0x38bdf8);
        }
        continue;
      }

      if (def.archetype === 'orbit_drone') continue;

      this.weaponCooldowns[wid] = (this.weaponCooldowns[wid] ?? 0) - dt;
      if (this.weaponCooldowns[wid] > 0) continue;

      const target = this.findNearestEnemy(this.stats.attackRange * 0.65);
      if (!target && def.archetype !== 'aura_field' && def.archetype !== 'mine_trap') continue;

      const nextCd = Math.max(0.14, baseCd / speedFactor);
      this.weaponCooldowns[wid] = nextCd;
      this.weaponMaxCooldowns[wid] = nextCd;
      this.fireWeapon(def.id, row, target, sizeScale);
      if (this.stats.hasSplitVolley && target) {
        this.delayedVolleys.push({ delay: 0.12, weaponId: def.id, row, sizeScale });
      }
    }

    // 處理雙波彈道延遲補射（避免同幀重疊）
    for (let i = this.delayedVolleys.length - 1; i >= 0; i--) {
      const dv = this.delayedVolleys[i];
      dv.delay -= dt;
      if (dv.delay <= 0) {
        this.delayedVolleys.splice(i, 1);
        const target = this.findNearestEnemy(this.stats.attackRange * 0.65);
        if (target) {
          this.fireWeapon(dv.weaponId, dv.row, target, dv.sizeScale);
        }
      }
    }
  }

  private updateOrbitDrones(dt: number, active: boolean, sizeScale: number) {
    if (!active) {
      if (this.droneMeshes.length) {
        for (const m of this.droneMeshes) {
          this.combatGroup.remove(m);
          m.geometry.dispose();
          (m.material as THREE.Material).dispose();
        }
        this.droneMeshes = [];
      }
      return;
    }
    const lvl = this.profile.ownedWeapons.spike_drone?.level ?? 1;
    const row = getWeaponLevelStats('spike_drone', lvl);
    const count = (row.projectiles ?? 4) + this.stats.bonusProjectiles;

    while (this.droneMeshes.length > count) {
      const m = this.droneMeshes.pop();
      if (m) {
        this.combatGroup.remove(m);
        m.geometry.dispose();
        (m.material as THREE.Material).dispose();
      }
    }
    while (this.droneMeshes.length < count) {
      const m = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.35, 0),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0xc084fc, emissiveIntensity: 0.65, metalness: 0.8, roughness: 0.25 }),
      );
      this.combatGroup.add(m);
      this.droneMeshes.push(m);
    }

    this.droneAngle += dt * 3.1;
    const orbitR = 3.6 * sizeScale;
    for (let i = 0; i < this.droneMeshes.length; i++) {
      const a = this.droneAngle + (i / this.droneMeshes.length) * Math.PI * 2;
      const dx = this.px + Math.cos(a) * orbitR;
      const dz = this.pz + Math.sin(a) * orbitR;
      this.droneMeshes[i].position.set(dx, 1.05, dz);
      this.droneMeshes[i].rotation.y += dt * 5;

      for (const e of this.enemies) {
        if (e.dying) continue;
        if (Math.hypot(e.x - dx, e.z - dz) < e.radius + 0.55) {
          if (e.hitFlashTimer <= 0) {
            this.damageEnemy(e, row.damage * 0.28, 'spike_drone', row.knockback * 0.35);
          }
        }
      }
    }
  }

  private fireWeapon(
    weaponId: string,
    row: ReturnType<typeof getWeaponLevelStats>,
    target: EnemyEntity | null,
    sizeScale: number,
  ) {
    const def = WEAPON_MAP[weaponId];
    if (!def) return;
    const projCount = Math.max(1, (row.projectiles ?? 1) + this.stats.bonusProjectiles);
    const speed = 22 * this.stats.projectileSpeedMult;

    if (def.archetype === 'melee_orbit') {
      // GDD 5.3.1 制式短刃只按基礎半徑觸發，不吃體積模組
      const worldRadius = (row.radius ?? 12) * 0.34;
      let hitAny = false;
      for (const e of this.enemies) {
        if (e.dying) continue;
        if (Math.hypot(e.x - this.px, e.z - this.pz) <= worldRadius + e.radius) {
          this.damageEnemy(e, row.damage, weaponId, row.knockback);
          hitAny = true;
        }
      }
      if (hitAny || target) {
        this.bladeSlashTimer = 0.22;
        if (this.survivor) {
          this.survivor.bladeRing.scale.setScalar(worldRadius / 2.2);
        }
        if (hitAny) {
          this.spawnShockwave(this.px, this.pz, worldRadius * 0.45, worldRadius, 0xe2e8f0, 0.18);
        }
        this.sound.playAttack(false);
      }
      return;
    }

    if (def.archetype === 'aura_field') {
      const r = ((row.radius ?? 10) * 0.36) * sizeScale;
      for (const e of this.enemies) {
        if (e.dying) continue;
        if (Math.hypot(e.x - this.px, e.z - this.pz) <= r + e.radius) {
          this.damageEnemy(e, row.damage, weaponId, 0);
        }
      }
      return;
    }

    if (def.archetype === 'mine_trap') {
      const r = ((row.radius ?? 14) * 0.28) * sizeScale;
      this.spawnGroundZone(
        this.px + (Math.random() - 0.5) * 4,
        this.pz + (Math.random() - 0.5) * 4,
        r,
        row.damage,
        12,
        1,
        true,
        weaponId,
        0xc084fc,
      );
      return;
    }

    if (!target) return;
    const baseAngle = Math.atan2(target.z - this.pz, target.x - this.px);

    if (def.archetype === 'chain_lightning') {
      this.triggerChainLightning(target, row.damage, weaponId, 4 + this.stats.arcChainTargets, 0x38bdf8);
      this.sound.playAttack(true);
      return;
    }

    if (def.archetype === 'poison_pool') {
      const r = ((row.radius ?? 9) * 0.32) * sizeScale;
      this.spawnGroundZone(target.x, target.z, r, row.damage, 5.0, 0.85, false, weaponId, 0x84cc16);
      this.sound.playAttack(false);
      return;
    }

    if (def.archetype === 'hammer_slam') {
      const r = ((row.radius ?? 15) * 0.3) * sizeScale;
      this.spawnShockwave(target.x, target.z, 0.5, r, 0xfbbf24, 0.32);
      this.particles.burst(target.x, 0.4, target.z, 18, 0xfbbf24, 7, 0.24, 0.45, 10);
      this.trauma = Math.min(1, this.trauma + 0.26);
      for (const e of this.enemies) {
        if (e.dying) continue;
        if (Math.hypot(e.x - target.x, e.z - target.z) <= r + e.radius) {
          this.damageEnemy(e, row.damage, weaponId, row.knockback);
        }
      }
      this.sound.playAttack(true);
      return;
    }

    // 投射系（弩弓 / 投擲刃 / 散射霰彈 / 轉輪磁軌 / 旋翼飛刃 / 回旋鏢盤 / 重斧 / 焰杖 / 追蹤導彈 / 三叉戟）
    const spread =
      def.archetype === 'scatter_shot'
        ? 0.52
        : def.archetype === 'cone_throw'
          ? 0.38
          : projCount > 1
            ? 0.22
            : 0;
    const colorMap: Record<string, number> = {
      heat: 0xf97316,
      wind: 0x38bdf8,
      cryo: 0x7dd3fc,
      aqua: 0x0ea5e9,
      geo: 0xeab308,
      terra: 0x22c55e,
      arc: 0x60a5fa,
      steel: 0xe2e8f0,
      null: 0xc084fc,
      toxin: 0x84cc16,
    };
    const color = colorMap[def.element] ?? 0xfbbf24;

    // 開火後座力（散射霰彈更重一點），由 updatePlayer 驅動持槍臂回踢
    this.fireKickTimer = Math.max(this.fireKickTimer, def.archetype === 'scatter_shot' ? 0.12 : 0.1);

    for (let i = 0; i < projCount; i++) {
      const frac = projCount === 1 ? 0 : i / (projCount - 1) - 0.5;
      const angle = baseAngle + frac * spread;
      const projGeo =
        def.archetype === 'pierce_projectile'
          ? _boltGeo
          : def.archetype === 'boomerang' || def.archetype === 'ricochet'
            ? _discGeo
            : def.archetype === 'homing_missile'
              ? _missileGeo
              : def.element === 'cryo'
                ? _iceConeGeo
                : _projGeo;
      const mesh = new THREE.Mesh(projGeo, this.getProjMaterial(color));
      mesh.position.set(this.px, 1.1, this.pz);
      mesh.rotation.y = -angle + Math.PI / 2;
      mesh.scale.setScalar(0.85 * Math.min(1.9, sizeScale));
      this.combatGroup.add(mesh);

      this.projectiles.push({
        mesh,
        fromEnemy: false,
        weaponId,
        x: this.px,
        y: 1.1,
        z: this.pz,
        vx: Math.cos(angle) * speed,
        vy: 0,
        vz: Math.sin(angle) * speed,
        radius: 0.45 * Math.min(1.8, sizeScale),
        damage: row.damage,
        knockback: row.knockback,
        pierceLeft: (row.pierce ?? 0) + this.stats.pierceBonus + (def.archetype === 'boomerang' || def.archetype === 'wave_summon' ? 8 : 0),
        ricochetLeft: (row.ricochet ?? 0) + this.stats.ricochetBonus,
        age: 0,
        maxLife: def.archetype === 'boomerang' ? 1.5 : 1.75,
        homing: def.archetype === 'homing_missile',
        boomerang: def.archetype === 'boomerang',
        returning: false,
        aoeRadius:
          def.archetype === 'fireball_aoe' || def.archetype === 'axe_splash' || def.archetype === 'homing_missile'
            ? ((row.radius ?? 10) * 0.28) * sizeScale
            : 0,
        hitIds: new Set<number>(),
      });
    }
    this.sound.playAttack(def.archetype === 'fireball_aoe' || def.archetype === 'scatter_shot', def.element);
  }

  private spawnGroundZone(
    x: number,
    z: number,
    radius: number,
    damagePerTick: number,
    life: number,
    slowFactor: number,
    isMine: boolean,
    weaponId: string,
    colorHex: number,
  ) {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: isMine ? 0.65 : 0.34,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(_unitCircleGeo, mat);
    mesh.scale.setScalar(radius);
    mesh.position.set(x, 0.04, z);
    this.combatGroup.add(mesh);

    this.zones.push({
      mesh,
      x,
      z,
      radius,
      damagePerTick,
      tickTimer: 0.1,
      life,
      slowFactor,
      isMine,
      weaponId,
    });
  }

  private triggerChainLightning(
    start: EnemyEntity,
    baseDamage: number,
    weaponId: string,
    jumps: number,
    colorHex: number,
  ) {
    const visited = new Set<number>();
    let current: EnemyEntity | null = start;
    let prevX = this.px;
    let prevZ = this.pz;

    for (let step = 0; step < jumps && current; step++) {
      visited.add(current.id);
      this.damageEnemy(current, baseDamage, weaponId, 0);

      // 繪製閃電折線
      const pts = [
        new THREE.Vector3(prevX, 1.25, prevZ),
        new THREE.Vector3((prevX + current.x) / 2 + (Math.random() - 0.5) * 0.7, 1.65, (prevZ + current.z) / 2 + (Math.random() - 0.5) * 0.7),
        new THREE.Vector3(current.x, 1.2, current.z),
      ];
      const line = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 1 }),
      );
      this.combatGroup.add(line);
      this.beams.push({ line, life: 0.14, maxLife: 0.14 });

      prevX = current.x;
      prevZ = current.z;

      // 找下一個鄰近未命中目標
      let next: EnemyEntity | null = null;
      let bestDist = 9.5;
      for (const e of this.enemies) {
        if (e.dying || visited.has(e.id)) continue;
        const d = Math.hypot(e.x - prevX, e.z - prevZ);
        if (d < bestDist) {
          bestDist = d;
          next = e;
        }
      }
      current = next;
    }
  }

  // ==================== 尸潮生成與四類感染者＋首領 AI ====================
  private updateWaveSpawner(dt: number) {
    if (this.isSandbox) return;
    const aliveCount = this.enemies.filter((e) => !e.dying).length;
    if (this.waveSpawnRemaining > 0) {
      this.waveSpawnTimer -= dt;
      if (this.waveSpawnTimer <= 0 && aliveCount < 38) {
        this.spawnInfected();
        this.waveSpawnRemaining--;
        this.waveSpawnTimer = Math.max(0.28, 1.15 - this.wave * 0.06);
      }
    } else if (aliveCount === 0) {
      if (!this.isEndless && this.wave >= this.currentRegion.targetWaves) {
        this.finalizeRun(true);
        return;
      }
      if (!this.waveVacuumActive) {
        this.waveVacuumActive = true;
        if (this.pickups.length > 0) {
          this.spawnShockwave(this.px, this.pz, 0.6, 12, 0x38bdf8, 0.36);
        }
      }
      this.waveRestTimer += dt;
      if (this.waveRestTimer >= 1.6) {
        this.beginWave(this.wave + 1);
      }
    }
  }

  private pickSpawnPosition(radius = 0.85): { x: number; z: number } {
    const hw = this.regionScene?.halfWidth ?? 20;
    const hd = this.regionScene?.halfDepth ?? 20;
    const obstacles = this.regionScene?.obstacles ?? [];
    const angle = Math.random() * Math.PI * 2;
    const dist = 10.5 + Math.random() * 5.5;
    return findSafeSpawnPoint(
      this.px + Math.cos(angle) * dist,
      this.pz + Math.sin(angle) * dist,
      radius,
      obstacles,
      hw,
      hd,
    );
  }

  private spawnInfected(forcedArchetype?: EnemyArchetype, customPos?: { x: number; z: number }) {
    if (!this.regionScene) return;
    const diff = DIFFICULTIES[this.profile.selectedDifficulty] ?? DIFFICULTIES.normal;
    const regionScale = 1 + (this.currentRegion.index - 1) * 0.55;
    const waveScale = 1 + (this.wave - 1) * 0.24;

    let archetype: EnemyArchetype = forcedArchetype ?? 'swarmer';
    if (!forcedArchetype) {
      const r = Math.random();
      if (this.wave >= 5 && r < 0.16) archetype = 'brute';
      else if (this.wave >= 3 && r < 0.36) archetype = 'spitter';
      else if (this.wave >= 2 && r < 0.58) archetype = 'charger';
      else archetype = 'swarmer';
    }

    const eliteChance = this.wave >= 4 && !forcedArchetype
      ? Math.min(0.22, 0.12 + (this.wave - 4) * 0.015)
      : 0;
    const isElite = eliteChance > 0 && Math.random() < eliteChance;
    const affixes: EliteAffix[] = ['swift', 'armored', 'twin', 'pulse'];
    const eliteAffix: EliteAffix | undefined =
      isElite && this.wave >= 6 ? affixes[Math.floor(Math.random() * affixes.length)] : undefined;
    const pos = customPos ?? this.pickSpawnPosition(isElite ? 1.0 : 0.85);
    const rig = this.rigPool.acquire(archetype, this.regionScene.textures.contactShadowMap, isElite ? 1.22 : 1);
    if (isElite) {
      const affixHex =
        eliteAffix === 'swift'
          ? 0x38bdf8
          : eliteAffix === 'armored'
            ? 0x94a3b8
            : eliteAffix === 'twin'
              ? 0xa855f7
              : 0xd97706;
      for (const m of rig.hitFlashMats) {
        m.emissive.setHex(affixHex);
        m.emissiveIntensity = 0.3;
      }
    }
    rig.root.position.set(pos.x, 0, pos.z);
    this.combatGroup.add(rig.root);

    const doubleTrouble = this.hasChallenge('double_trouble') ? 2 : 1;
    const baseHp =
      archetype === 'brute' ? 32 : archetype === 'spitter' ? 14 : archetype === 'charger' ? 15 : 12;
    const hp = Math.round(baseHp * regionScale * waveScale * diff.enemyHpMult * (isElite ? 2.2 : 1) * doubleTrouble);
    const speed =
      (archetype === 'charger' ? 5.6 : archetype === 'brute' ? 3.2 : archetype === 'spitter' ? 3.8 : 4.4) *
      (isElite ? (eliteAffix === 'swift' ? 1.32 : 1.08) : 1) *
      doubleTrouble;
    const dmg = Math.round(
      (archetype === 'brute' ? 11 : archetype === 'charger' ? 8 : 6) *
        diff.enemyDmgMult *
        (1 + this.wave * 0.05) *
        (isElite ? 1.35 : 1) *
        doubleTrouble,
    );

    this.enemies.push({
      id: this.nextEnemyId++,
      archetype,
      isElite,
      eliteAffix,
      splitDepth: 0,
      rig,
      x: pos.x,
      y: 0,
      z: pos.z,
      vx: 0,
      vz: 0,
      radius: (archetype === 'brute' ? 1.15 : 0.72) * (isElite ? 1.18 : 1),
      hp,
      maxHp: hp,
      speed,
      damage: dmg,
      xpValue: Math.round((archetype === 'brute' ? 14 : archetype === 'spitter' ? 9 : 7) * (isElite ? 2.5 : 1)),
      crValue: Math.round((archetype === 'brute' ? 3 : 1) * (isElite ? 3 : 1)),
      hitFlashTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      freezeTimer: 0,
      attackCooldown: 0.6 + Math.random() * 0.6,
      windupTimer: 0,
      windupDuration: 0,
      windupTargetX: 0,
      windupTargetZ: 0,
      telegraphRing: null,
      lungeTimer: 0,
      lungeVx: 0,
      lungeVz: 0,
      dying: false,
      deathTimer: 0,
      deathDirX: 0,
      deathDirZ: 1,
      gaitPhase: Math.random() * 6,
      spawnTimer: 0,
    });

    // 破土而出塵埃（純視覺，不影響碰撞與數值）
    this.particles.burst(pos.x, 0.22, pos.z, isElite ? 9 : 5, 0x94a3b8, 2.4, 0.13, 0.3, 7);
    // 精英出生額外一發琥珀光環，強化威脅辨識
    if (isElite) {
      this.spawnShockwave(pos.x, pos.z, 0.3, 2.2, 0xd97706, 0.3);
    }
  }

  private spawnBoss(bossId: string, bossName: string, splitDepth = 0, customPos?: { x: number; z: number }) {
    if (!this.regionScene) return;
    const diff = DIFFICULTIES[this.profile.selectedDifficulty] ?? DIFFICULTIES.normal;
    const regionScale = 1 + (this.currentRegion.index - 1) * 0.75;
    const scale = splitDepth > 0 ? Math.max(0.45, 1 - splitDepth * 0.22) : 1.0;
    const pos = customPos ?? this.pickSpawnPosition();
    const rig = this.rigPool.acquire('boss', this.regionScene.textures.contactShadowMap, scale, bossId);
    rig.root.position.set(pos.x, 0, pos.z);
    this.combatGroup.add(rig.root);

    const hp = Math.round((260 * regionScale * (1 + this.wave * 0.14) * diff.enemyHpMult) / Math.pow(1.8, splitDepth));
    const dmg = Math.round(14 * diff.enemyDmgMult * (1 + this.wave * 0.05));

    this.enemies.push({
      id: this.nextEnemyId++,
      archetype: 'boss',
      bossId,
      bossName,
      splitDepth,
      rig,
      x: pos.x,
      y: 0,
      z: pos.z,
      vx: 0,
      vz: 0,
      radius: 1.85 * scale,
      hp,
      maxHp: hp,
      speed: 3.6 + splitDepth * 0.45,
      damage: dmg,
      xpValue: 55,
      crValue: 18,
      hitFlashTimer: 0,
      burnTimer: 0,
      burnDps: 0,
      freezeTimer: 0,
      attackCooldown: 2.2,
      windupTimer: 0,
      windupDuration: 0,
      windupTargetX: 0,
      windupTargetZ: 0,
      telegraphRing: null,
      lungeTimer: 0,
      lungeVx: 0,
      lungeVz: 0,
      dying: false,
      deathTimer: 0,
      deathDirX: 0,
      deathDirZ: 1,
      gaitPhase: 0,
      spawnTimer: 0,
    });

    // 首領登場震屏＋落地光環與塵粒（分裂體不重複強震）
    if (splitDepth === 0) {
      this.trauma = Math.min(1, this.trauma + 0.45);
      this.spawnShockwave(pos.x, pos.z, 0.7, 6.0, 0xef4444, 0.4);
      this.particles.burst(pos.x, 0.4, pos.z, 22, 0x78716c, 6.5, 0.22, 0.5, 10);
    }
  }

  private createTelegraphRing(x: number, z: number, radius: number, colorHex: number): THREE.Mesh {
    const mesh = new THREE.Mesh(
      _ringGeo,
      new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: 0.75,
        side: THREE.DoubleSide,
        depthWrite: false,
      }),
    );
    mesh.position.set(x, 0.055, z);
    mesh.scale.setScalar(radius);
    this.combatGroup.add(mesh);
    return mesh;
  }

  private updateEnemies(dt: number) {
    // 群體攻擊令牌池（最多 4 名感染者同時發起攻擊前搖，保持動作可讀性）
    let activeAttackTokens = 0;
    for (const e of this.enemies) {
      if (!e.dying && (e.windupTimer > 0 || e.lungeTimer > 0)) activeAttackTokens++;
    }

    const globalSlow = this.timeWarpTimer > 0 ? 0.5 : 1.0;

    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];

      // KO 倒地／消散過渡（0.35s）
      if (e.dying) {
        e.deathTimer -= dt;
        const progress = 1 - Math.max(0, e.deathTimer / 0.35);
        e.x += e.deathDirX * dt * 2.5 * (1 - progress);
        e.z += e.deathDirZ * dt * 2.5 * (1 - progress);
        e.rig.root.position.set(e.x, 0, e.z);
        e.rig.bodyPivot.rotation.x = progress * (Math.PI * 0.48);
        // 倒地時依死亡方向輕微側翻，破除單一軸向僵硬的「直板」感
        e.rig.bodyPivot.rotation.z = progress * 0.24 * (e.deathDirX >= 0 ? 1 : -1);
        e.rig.bodyPivot.scale.setScalar(Math.max(0.01, 1 - progress * 0.7));
        if (e.deathTimer <= 0) {
          // 倒地收尾一發低量塵埃，強化消散讀感（複用粒子池）
          this.particles.burst(e.x, 0.3, e.z, 4, 0x78716c, 2.2, 0.16, 0.3, 4);
          this.combatGroup.remove(e.rig.root);
          this.rigPool.release(e.rig);
          this.disposeTelegraphRing(e.telegraphRing);
          e.telegraphRing = null;
          this.enemies.splice(i, 1);
        }
        continue;
      }

      // 灼燒 DoT 與冰凍減速
      if (e.burnTimer > 0) {
        e.burnTimer -= dt;
        e.hp -= e.burnDps * dt;
        if (e.hp <= 0) {
          this.killEnemy(e, 0, 1);
          continue;
        }
      }
      const freezeSlow = e.freezeTimer > 0 ? 0.35 : 1.0;
      if (e.freezeTimer > 0) e.freezeTimer = Math.max(0, e.freezeTimer - dt);

      // 出生起身過渡在所有存活狀態（含蓄力／衝刺）下統一推進，避免卡在起身中間態
      e.spawnTimer = Math.min(1, e.spawnTimer + dt / 0.45);

      // 受擊擠壓回彈（Squash & Stretch）
      if (e.hitSquashTimer && e.hitSquashTimer > 0) {
        e.hitSquashTimer = Math.max(0, e.hitSquashTimer - dt);
        const sq = e.hitSquashTimer / 0.14;
        const baseScale = e.archetype === 'boss' ? Math.max(0.45, 1 - e.splitDepth * 0.22) : e.isElite ? 1.22 : 1;
        e.rig.bodyPivot.scale.set(baseScale * (1 + sq * 0.14), baseScale * (1 - sq * 0.16), baseScale * (1 + sq * 0.14));
      }

      // 受擊閃白恢復（保留精英／首領狂暴發光輪廓）
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
        const on = e.hitFlashTimer > 0;
        const baseHex = e.enraged ? 0xdc2626 : e.isElite ? 0xd97706 : 0x000000;
        const baseInt = e.enraged ? 0.36 : e.isElite ? 0.28 : 0;
        for (const m of e.rig.hitFlashMats) {
          m.emissive.setHex(on ? 0xffffff : baseHex);
          m.emissiveIntensity = on ? 0.9 : baseInt;
        }
      }

      // 血條面向鏡頭
      if (e.rig.hpBarGroup.visible) {
        e.rig.hpBarGroup.lookAt(this.bundle.camera.position);
      }

      const dx = this.px - e.x;
      const dz = this.pz - e.z;
      const dist = Math.max(0.001, Math.hypot(dx, dz));
      const nx = dx / dist;
      const nz = dz / dist;

      e.attackCooldown = Math.max(0, e.attackCooldown - dt);
      const effSpeed = e.speed * globalSlow * freezeSlow;

      // 處理前搖預警（0.45–0.65s 視覺地圈）
      if (e.windupTimer > 0) {
        e.windupTimer -= dt;
        const frac = 1 - Math.max(0, e.windupTimer / Math.max(0.01, e.windupDuration));
        e.rig.bodyPivot.scale.y = 0.84 + frac * 0.26;
        // 蓄力前搖高舉雙臂強化動作可讀性
        e.rig.leftArm.rotation.x = -Math.PI * (0.35 + frac * 0.72);
        e.rig.rightArm.rotation.x = -Math.PI * (0.35 + frac * 0.72);
        // 蓄力時核心高頻閃爍（越接近出手越急促）
        e.rig.glowMat.emissiveIntensity = 2.2 + frac * 0.9 + Math.sin(this.elapsedSec * (16 + frac * 14)) * 0.4;
        if (e.telegraphRing) {
          (e.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0.35 + frac * 0.55;
        }
        if (e.windupTimer <= 0) {
          e.rig.bodyPivot.scale.y = 1;
          if (e.telegraphRing) {
            this.disposeTelegraphRing(e.telegraphRing);
            e.telegraphRing = null;
          }
          this.executeEnemyTelegraphedAttack(e);
        }
        continue;
      }

      // 疾衝者衝刺中（同樣受掩體與玩家防穿模約束）
      if (e.lungeTimer > 0) {
        e.lungeTimer -= dt;
        e.x += e.lungeVx * dt;
        e.z += e.lungeVz * dt;
        if (this.regionScene) {
          const obsHit = resolveCircleObstacles(e.x, e.z, e.radius, this.regionScene.obstacles);
          e.x = obsHit.x;
          e.z = obsHit.z;
          if (obsHit.collided) {
            e.lungeTimer = 0; // 撞到廢車或石柱立刻停止衝刺
          }
        }
        if (Math.hypot(this.px - e.x, this.pz - e.z) < e.radius + 0.95) {
          this.applyPlayerDamage(e.damage, e);
          e.lungeTimer = 0;
        }
        const sepP = resolveEnemyPlayerSeparation(e.x, e.z, e.radius, this.px, this.pz, 0.65, this.py);
        e.x = sepP.x;
        e.z = sepP.z;
        e.rig.root.position.set(e.x, 0, e.z);
        continue;
      }

      // 4 種獨立行為策略
      let moveX = 0;
      let moveZ = 0;
      if (e.archetype === 'spitter') {
        // 遠程風箏：維持 9-13m 射距，發射拋物酸彈
        if (dist > 12.5) {
          moveX = nx * effSpeed * dt;
          moveZ = nz * effSpeed * dt;
        } else if (dist < 7.2) {
          moveX = -nx * effSpeed * 0.75 * dt;
          moveZ = -nz * effSpeed * 0.75 * dt;
        } else if (e.attackCooldown <= 0 && activeAttackTokens < 4) {
          e.windupDuration = 0.55;
          e.windupTimer = 0.55;
          e.windupTargetX = this.px;
          e.windupTargetZ = this.pz;
          e.telegraphRing = this.createTelegraphRing(this.px, this.pz, 1.5, 0xa3e635);
          e.attackCooldown = 2.8;
          activeAttackTokens++;
        }
      } else if (e.archetype === 'charger') {
        // 視線突刺：距離 5-10m 蓄力前搖 0.45s 後直線高速撲殺
        if (dist < 10.5 && dist > 3.2 && e.attackCooldown <= 0 && activeAttackTokens < 4) {
          e.windupDuration = 0.45;
          e.windupTimer = 0.45;
          e.windupTargetX = this.px;
          e.windupTargetZ = this.pz;
          e.telegraphRing = this.createTelegraphRing(e.x + nx * 3.5, e.z + nz * 3.5, 1.35, 0xf97316);
          e.attackCooldown = 3.2;
          activeAttackTokens++;
        } else {
          moveX = nx * effSpeed * dt;
          moveZ = nz * effSpeed * dt;
        }
      } else if (e.archetype === 'brute' || e.archetype === 'boss') {
        // 重裝畸變體／首領：逼近並施放範圍震地前搖；骨骸統領額外召喚
        const slamRange = e.archetype === 'boss' ? 5.6 : 3.8;
        if (dist <= slamRange && e.attackCooldown <= 0 && activeAttackTokens < 4) {
          e.windupDuration = 0.65;
          e.windupTimer = 0.65;
          e.windupTargetX = e.x;
          e.windupTargetZ = e.z;
          e.telegraphRing = this.createTelegraphRing(e.x, e.z, slamRange, 0xef4444);
          e.attackCooldown = e.archetype === 'boss' ? (e.enraged ? 2.1 : 2.8) : 3.4;
          activeAttackTokens++;
        } else {
          moveX = nx * effSpeed * dt;
          moveZ = nz * effSpeed * dt;
        }
      } else {
        // 遊蕩感染者（側翼圍攻）
        const flank = Math.sin(e.id * 1.7 + this.elapsedSec) * 0.25;
        const fx = nx - nz * flank;
        const fz = nz + nx * flank;
        const fl = Math.hypot(fx, fz) || 1;
        moveX = (fx / fl) * effSpeed * dt;
        moveZ = (fz / fl) * effSpeed * dt;

        // 接觸判定距離略大於實體分離距離，確保怪物貼身攻擊而不穿模
        if (dist < e.radius + 0.65 + 0.35 && e.attackCooldown <= 0) {
          this.applyPlayerDamage(e.damage, e);
          e.attackCooldown = 1.05;
        }
      }

      // 位移＋擊退衰減
      e.x += moveX + e.vx * dt;
      e.z += moveZ + e.vz * dt;
      e.vx *= Math.exp(-8 * dt);
      e.vz *= Math.exp(-8 * dt);

      // 掩體防穿模推擠＋沿掩體切向繞行轉向（避免怪物卡死在車體或石柱正面）
      if (this.regionScene) {
        const obsRes = resolveCircleObstacles(e.x, e.z, e.radius, this.regionScene.obstacles);
        e.x = obsRes.x;
        e.z = obsRes.z;
        if (obsRes.collided) {
          const slideSign = e.id % 2 === 0 ? 1 : -1;
          const tanX = -obsRes.normalZ * slideSign;
          const tanZ = obsRes.normalX * slideSign;
          e.x += tanX * effSpeed * dt * 0.72;
          e.z += tanZ * effSpeed * dt * 0.72;
        }
      }

      // 出生起身進度（spawnTimer 已在上方統一推進）
      const spawnP = 1 - Math.pow(1 - e.spawnTimer, 2);

      e.gaitPhase += effSpeed * dt * 2.4;
      e.rig.bodyPivot.rotation.y = Math.atan2(nx, nz);
      const stride = Math.sin(e.gaitPhase);

      // 原型體態差異：前傾／後仰與步幅、擺臂幅度（純姿態，不改數值）
      let lean = 0.05;
      let strideAmp = 0.52;
      let armSwing = 0.28;
      if (e.archetype === 'charger') {
        lean = 0.18;
        strideAmp = 0.62;
        armSwing = 0.34;
      } else if (e.archetype === 'brute') {
        lean = 0.1;
        strideAmp = 0.38;
        armSwing = 0.2;
      } else if (e.archetype === 'boss') {
        lean = 0.12;
        strideAmp = 0.34;
        armSwing = 0.18;
      } else if (e.archetype === 'spitter') {
        lean = -0.12;
        strideAmp = 0.42;
        armSwing = 0.24;
      }

      const moving = effSpeed > 0.35;
      // 行走時步態起伏；駐留時胸口呼吸起伏
      const bob = moving ? Math.abs(stride) * 0.08 : 0.035 + Math.sin(e.gaitPhase * 0.5) * 0.025;
      e.rig.bodyPivot.position.y = bob;

      // 受擊後仰（獨立 X 軸，不影響面向 yaw）
      const hitLean = e.hitFlashTimer > 0 ? (e.hitFlashTimer / 0.055) * -0.16 : 0;
      e.rig.bodyPivot.rotation.x = lean * (0.35 + 0.65 * spawnP) + hitLean;

      e.rig.leftLeg.rotation.x = stride * strideAmp;
      e.rig.rightLeg.rotation.x = -stride * strideAmp;
      // 駐留時雙臂隨呼吸輕微擺動，避免僵硬定格
      const idleArm = moving ? 0 : Math.sin(e.gaitPhase * 0.5) * 0.06;
      e.rig.leftArm.rotation.x = -Math.PI * 0.35 - stride * armSwing + idleArm;
      e.rig.rightArm.rotation.x = -Math.PI * 0.35 + stride * armSwing - idleArm;

      // 眼窩／胸腔核心呼吸脈動：狂暴時更亮更快，提升威脅可讀性
      const glowBase = 1.65 + (e.enraged ? 0.55 : 0);
      const glowAmp = 0.3 + (e.enraged ? 0.25 : 0);
      const glowSpeed = e.enraged ? 6.2 : 1.9;
      e.rig.glowMat.emissiveIntensity =
        glowBase + Math.sin(this.elapsedSec * glowSpeed + e.id * 0.9) * glowAmp;
      // 原型專屬發光件脈動（噴吐者酸囊等）
      const pMats = e.rig.pulseMats;
      if (pMats) {
        for (let pi = 0; pi < pMats.length; pi++) {
          const pm = pMats[pi];
          pm.mat.emissiveIntensity =
            pm.base + Math.sin(this.elapsedSec * pm.speed + e.id * 0.7 + pi) * pm.amp;
        }
      }

      // 冰凍震顫：低溫哆嗦＋偶發霜粒（純姿態，不改數值）
      if (e.freezeTimer > 0) {
        e.rig.bodyPivot.rotation.z = Math.sin(this.elapsedSec * 46 + e.id * 2.3) * 0.05;
        if (Math.random() < dt * 6) {
          this.particles.burst(e.x, 0.55 + Math.random() * 0.9, e.z, 1, 0x7dd3fc, 0.8, 0.1, 0.35, 2);
        }
      } else {
        e.rig.bodyPivot.rotation.z = 0;
      }

      // 起身縮放僅在過渡期接管；完成後交回受擊擠壓邏輯，避免覆寫 squash
      if (e.spawnTimer < 1) {
        const baseScale =
          e.archetype === 'boss' ? Math.max(0.45, 1 - e.splitDepth * 0.22) : e.isElite ? 1.22 : 1;
        e.rig.bodyPivot.scale.setScalar(baseScale * (0.35 + 0.65 * spawnP));
      }
    }

    // 怪物間多輪實體互斥分離（零 GC 複用暫存陣列，嚴禁怪物彼此重疊穿模）
    const livingEnemies = this.livingScratch;
    const bodies = this.bodiesScratch;
    livingEnemies.length = 0;
    let liveIdx = 0;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dying) continue;
      livingEnemies.push(e);
      const mass = e.archetype === 'boss' ? 10 : e.archetype === 'brute' ? 3.5 : 1;
      if (liveIdx < bodies.length) {
        const b = bodies[liveIdx];
        b.x = e.x;
        b.z = e.z;
        b.radius = e.radius;
        b.mass = mass;
      } else {
        bodies.push({ x: e.x, z: e.z, radius: e.radius, mass });
      }
      liveIdx++;
    }
    bodies.length = liveIdx;
    separateCircleBodies(bodies, 2);

    const obstacles = this.regionScene?.obstacles ?? [];
    const hw = (this.regionScene?.halfWidth ?? 22) + 2.2;
    const hd = (this.regionScene?.halfDepth ?? 22) + 2.2;

    for (let i = 0; i < liveIdx; i++) {
      const e = livingEnemies[i];
      let ex = bodies[i].x;
      let ez = bodies[i].z;

      // 防止怪物穿入玩家身體
      const sepP = resolveEnemyPlayerSeparation(ex, ez, e.radius, this.px, this.pz, 0.65, this.py);
      ex = sepP.x;
      ez = sepP.z;

      // 分離後再次執行掩體防穿模與邊界限制，保證絕不被擠進掩體內部
      if (obstacles.length > 0) {
        const finalObs = resolveCircleObstacles(ex, ez, e.radius, obstacles);
        ex = finalObs.x;
        ez = finalObs.z;
      }

      e.x = THREE.MathUtils.clamp(ex, -hw, hw);
      e.z = THREE.MathUtils.clamp(ez, -hd, hd);
      e.rig.root.position.set(e.x, 0, e.z);
    }

    // Section 39：每幀重建零 GC 空間雜湊格網供投射物與範圍查詢使用
    this.enemyGrid.clear();
    for (let i = 0; i < liveIdx; i++) {
      this.enemyGrid.insert(livingEnemies[i]);
    }
  }

  private executeEnemyTelegraphedAttack(e: EnemyEntity) {
    if (e.archetype === 'charger') {
      const dx = e.windupTargetX - e.x;
      const dz = e.windupTargetZ - e.z;
      const len = Math.hypot(dx, dz) || 1;
      e.lungeVx = (dx / len) * 16.5;
      e.lungeVz = (dz / len) * 16.5;
      e.lungeTimer = 0.42;
      this.particles.burst(e.x, 0.5, e.z, 8, 0xf97316, 4, 0.16, 0.3, 6);
    } else if (e.archetype === 'spitter') {
      const dx = e.windupTargetX - e.x;
      const dz = e.windupTargetZ - e.z;
      const len = Math.hypot(dx, dz) || 1;
      const mesh = new THREE.Mesh(_projGeo, this.getProjMaterial(0xa3e635));
      mesh.position.set(e.x, 1.2, e.z);
      mesh.scale.setScalar(1.2);
      this.combatGroup.add(mesh);
      this.projectiles.push({
        mesh,
        fromEnemy: true,
        x: e.x,
        y: 1.2,
        z: e.z,
        vx: (dx / len) * 12 * (this.hasChallenge('double_trouble') ? 2 : 1),
        vy: 0,
        vz: (dz / len) * 12 * (this.hasChallenge('double_trouble') ? 2 : 1),
        radius: 0.55,
        damage: e.damage,
        knockback: 18,
        pierceLeft: 0,
        ricochetLeft: 0,
        age: 0,
        maxLife: 2.2,
        homing: false,
        boomerang: false,
        returning: false,
        aoeRadius: 1.6,
        hitIds: new Set<number>(),
      });
    } else {
      // 重裝畸變體 / 首領震地重擊與 GDD 7.2 九大首領專屬技能
      const slamRange = e.archetype === 'boss' ? 5.8 : 4.0;
      const slamColor =
        e.bossId === 'frost_warlord'
          ? 0x7dd3fc
          : e.bossId === 'abyss_kraken'
            ? 0xa855f7
            : e.bossId === 'subsunken_sentinel'
              ? 0x38bdf8
              : e.bossId === 'magma_matriarch' || e.bossId === 'magma_overlord'
                ? 0xf97316
                : 0xef4444;
      this.spawnShockwave(e.x, e.z, 0.8, slamRange, slamColor, 0.34);
      this.particles.burst(e.x, 0.35, e.z, 22, slamColor, 7.8, 0.22, 0.45, 9);
      this.trauma = Math.min(1, this.trauma + 0.3);
      if (Math.hypot(this.px - e.x, this.pz - e.z) <= slamRange && this.py < 1.2) {
        this.applyPlayerDamage(e.damage, e);
      }

      if (e.archetype === 'boss' && e.bossId) {
        const aimAngle = Math.atan2(this.pz - e.z, this.px - e.x);
        const obstacles = this.regionScene?.obstacles ?? [];
        const hw = this.regionScene?.halfWidth ?? 20;
        const hd = this.regionScene?.halfDepth ?? 20;

        if (e.bossId === 'husk_alpha') {
          // 異變巨骸：三向地面震盪波扇形擴散
          for (let k = -1; k <= 1; k++) {
            this.spawnBossProjectile(e, aimAngle + k * 0.32, 11.5, 0xef4444, 0.6, e.damage * 0.72, 2.0, 0.75);
          }
        } else if (e.bossId === 'skeleton_warlord') {
          // 骨骸統領：三連骨矛齊射＋安全點召喚增援
          for (let k = -1; k <= 1; k++) {
            this.spawnBossProjectile(e, aimAngle + k * 0.2, 13.0, 0xe2e8f0, 0.5, e.damage * 0.68, 2.1);
          }
          if (this.enemies.length < 32) {
            const pA = findSafeSpawnPoint(e.x + 2.6, e.z, 0.65, obstacles, hw, hd);
            const pB = findSafeSpawnPoint(e.x - 2.6, e.z, 0.65, obstacles, hw, hd);
            this.spawnInfected('swarmer', pA);
            this.spawnInfected('spitter', pB);
          }
        } else if (e.bossId === 'slime_core') {
          // 軟泥核心：四向酸液飛濺
          for (let k = 0; k < 4; k++) {
            const a = aimAngle + (k * Math.PI) / 2;
            this.spawnBossProjectile(e, a, 10.5, 0x84cc16, 0.55, e.damage * 0.75, 2.0);
          }
        } else if (e.bossId === 'giant_ape') {
          // 巨靈猿：高速三連扇形巨岩回旋投擲
          for (let k = -1; k <= 1; k++) {
            this.spawnBossProjectile(e, aimAngle + k * 0.24, 14.5, 0xf59e0b, 0.72, e.damage * 0.85, 2.2);
          }
        } else if (e.bossId === 'frost_warlord') {
          // 霜王：六向冰刺陣與重雪球
          for (let k = 0; k < 6; k++) {
            const a = aimAngle + (k / 6) * Math.PI * 2;
            this.spawnBossProjectile(e, a, 11.5, 0x7dd3fc, 0.62, e.damage * 0.75, 2.4);
          }
        } else if (e.bossId === 'magma_matriarch') {
          // 熔后：五道錐形火山吐息
          for (let k = -2; k <= 2; k++) {
            this.spawnBossProjectile(e, aimAngle + k * 0.18, 12.8, 0xf97316, 0.58, e.damage * 0.7, 2.1);
          }
        } else if (e.bossId === 'magma_overlord') {
          // 熔王：八向岩漿流星火環
          for (let k = 0; k < 8; k++) {
            const a = aimAngle + (k / 8) * Math.PI * 2;
            this.spawnBossProjectile(e, a, 12.2, 0xef4444, 0.68, e.damage * 0.8, 2.4);
          }
        } else if (e.bossId === 'subsunken_sentinel') {
          // 沉陸守衛：十向擴散環形低空衝擊波（可起跳規避）
          for (let k = 0; k < 10; k++) {
            const a = (k / 10) * Math.PI * 2;
            this.spawnBossProjectile(e, a, 11.0, 0x38bdf8, 0.6, e.damage * 0.72, 2.6, 0.62);
          }
        } else if (e.bossId === 'abyss_kraken') {
          // 深潮觸手王：十二向螺旋深潮衝擊波
          const phase = this.elapsedSec * 1.1;
          for (let k = 0; k < 12; k++) {
            const a = phase + (k / 12) * Math.PI * 2;
            this.spawnBossProjectile(e, a, 12.5, 0xa855f7, 0.64, e.damage * 0.78, 2.8, 0.7);
          }
        }
      }
    }
  }

  private spawnBossProjectile(
    boss: EnemyEntity,
    angle: number,
    speed: number,
    colorHex: number,
    radius: number,
    damage: number,
    maxLife: number,
    heightY = 1.15,
  ) {
    const mesh = new THREE.Mesh(_projGeo, this.getProjMaterial(colorHex));
    mesh.position.set(boss.x, heightY, boss.z);
    mesh.scale.setScalar(radius * 2.1);
    this.combatGroup.add(mesh);
    const speedMul = this.hasChallenge('double_trouble') ? 2 : 1;
    this.projectiles.push({
      mesh,
      fromEnemy: true,
      x: boss.x,
      y: heightY,
      z: boss.z,
      vx: Math.cos(angle) * speed * speedMul,
      vy: 0,
      vz: Math.sin(angle) * speed * speedMul,
      radius,
      damage,
      knockback: 22,
      pierceLeft: 0,
      ricochetLeft: 0,
      age: 0,
      maxLife,
      homing: false,
      boomerang: false,
      returning: false,
      aoeRadius: 1.4,
      hitIds: new Set<number>(),
    });
  }

  private damageEnemy(e: EnemyEntity, baseDmg: number, weaponId: string, knockback: number) {
    if (e.dying) return;
    const def = WEAPON_MAP[weaponId];
    const hit = computeHitDamage({
      baseDamage: baseDmg,
      weaponElement: def?.element ?? 'steel',
      equippedWeaponIds: this.getActiveWeaponIds(),
      stats: this.stats,
      isBoss: e.archetype === 'boss',
    });

    const mitigated = e.eliteAffix === 'armored' ? Math.max(1, Math.round(hit.damage * 0.7)) : hit.damage;
    e.hp -= mitigated;
    this.damageDealt += mitigated;
    this.recentDmgEvents.push({ t: this.elapsedSec, dmg: mitigated });
    this.weaponDamageMap[weaponId] = (this.weaponDamageMap[weaponId] ?? 0) + mitigated;
    e.hitFlashTimer = 0.055;
    e.hitSquashTimer = 0.14;

    const hasPairSynergy = Object.keys(this.stats.elementPairBonus).length > 0;
    if (hasPairSynergy && (e.isElite || e.archetype === 'boss') && this.elapsedSec - this.lastSynergyPopupSec > 2.2) {
      this.lastSynergyPopupSec = this.elapsedSec;
      this.spawnCombatPopup(e.x, 2.35, e.z, '元素聯組!', 'revive');
    }
    if (hit.isCrit || e.archetype === 'boss' || e.isElite || hit.damage >= 18) {
      this.spawnCombatPopup(
        e.x,
        e.archetype === 'boss' ? 2.6 : 1.75,
        e.z,
        hit.isCrit ? `${hit.damage}!` : `${hit.damage}`,
        hit.isCrit ? 'crit' : 'normal',
      );
    }

    // 區域首領 50% 血量進入狂暴二階段
    if (e.archetype === 'boss' && !e.enraged && e.hp > 0 && e.hp / e.maxHp <= 0.5) {
      e.enraged = true;
      e.speed *= 1.15;
      this.sound.playBossEnrage();
      this.trauma = Math.min(1, this.trauma + 0.35);
      this.spawnShockwave(e.x, e.z, 0.7, 5.2, 0xef4444, 0.4);
      this.waveBanner = `首領狂暴 · ${e.bossName ?? '區域首領'} 攻擊節拍大幅提升！`;
      this.waveBannerTimer = 2.6;
      for (const m of e.rig.hitFlashMats) {
        m.emissive.setHex(0xdc2626);
        m.emissiveIntensity = 0.36;
      }
      this.particles.burst(e.x, 1.5, e.z, 26, 0xef4444, 8, 0.25, 0.55, 6);
    }

    // 汲取回血（GDD 0.3.3 & 3.4.6）
    if (this.stats.lifesteal > 0 && Math.random() * 100 < this.stats.lifesteal) {
      this.hp = Math.min(this.maxHp, this.hp + Math.max(1, hit.damage * 0.12));
    }

    // 灼燒與凍結模組觸發
    if (this.stats.igniteChance > 0 && Math.random() * 100 < this.stats.igniteChance) {
      e.burnTimer = 3.0;
      e.burnDps = Math.max(e.burnDps, hit.damage * (0.18 + this.stats.igniteDamagePct / 100));
    }
    if (this.stats.freezeChance > 0 && Math.random() * 100 < this.stats.freezeChance) {
      e.freezeTimer = 2.0;
    }
    if (this.stats.arcChainChance > 0 && weaponId !== 'arc_staff' && Math.random() * 100 < this.stats.arcChainChance) {
      this.triggerChainLightning(e, baseDmg * 0.85, 'arc_staff', Math.max(2, this.stats.arcChainTargets), 0x60a5fa);
    }

    // 方向性擊退
    const dx = e.x - this.px;
    const dz = e.z - this.pz;
    const len = Math.hypot(dx, dz) || 1;
    const kbForce = (knockback / 20) * (e.archetype === 'boss' ? 0.25 : 1.0);
    e.vx += (dx / len) * kbForce * 4.5;
    e.vz += (dz / len) * kbForce * 4.5;

    // 更新世界血條
    if (e.archetype !== 'boss') {
      e.rig.hpBarGroup.visible = true;
      const ratio = Math.max(0, e.hp / e.maxHp);
      e.rig.hpBarFill.scale.x = Math.max(0.001, ratio);
    }

    this.sound.playHit(hit.isCrit);
    // 命中粒子依武器元素著色，暴擊仍以金色強調
    const hitColor = hit.isCrit
      ? 0xfbbf24
      : ELEMENT_PARTICLE_COLOR[def?.element ?? 'steel'] ?? 0xe2e8f0;
    this.particles.burst(e.x, 1.05, e.z, hit.isCrit ? 10 : 5, hitColor, 4.5, 0.14, 0.28, 9);

    if (e.hp <= 0) {
      this.weaponKillsMap[weaponId] = (this.weaponKillsMap[weaponId] ?? 0) + 1;
      this.killEnemy(e, dx / len, dz / len);
    }
  }

  private killEnemy(e: EnemyEntity, dirX: number, dirZ: number) {
    if (e.dying) return;
    e.dying = true;
    e.deathTimer = 0.35;
    e.deathDirX = dirX;
    e.deathDirZ = dirZ;
    if (e.telegraphRing) {
      this.disposeTelegraphRing(e.telegraphRing);
      e.telegraphRing = null;
    }
    e.rig.hpBarGroup.visible = false;

    this.kills += 1;
    this.killStreak += 1;
    this.streakTimer = 4.5;
    if (this.killStreak > this.maxKillStreak) this.maxKillStreak = this.killStreak;
    if (
      this.killStreak === 10 ||
      this.killStreak === 25 ||
      this.killStreak === 50 ||
      this.killStreak === 100
    ) {
      this.sound.playStreakMilestone();
      this.spawnShockwave(this.px, this.pz, 0.6, 5.5, 0xfbbf24, 0.34);
      this.spawnCombatPopup(this.px, 2.3, this.pz, `${this.killStreak} 連殺!`, 'revive');
    }
    if (e.isElite) {
      this.elitesKilled += 1;
      const lbl = e.eliteAffix ? `精英[${ELITE_AFFIX_LABEL[e.eliteAffix]}]擊破` : '精英擊破';
      this.spawnCombatPopup(e.x, 2.0, e.z, lbl, 'elite');
      if (e.eliteAffix === 'twin' && this.enemies.length < 36) {
        const obs = this.regionScene?.obstacles ?? [];
        const hw = this.regionScene?.halfWidth ?? 20;
        const hd = this.regionScene?.halfDepth ?? 20;
        this.spawnInfected('swarmer', findSafeSpawnPoint(e.x + 1.2, e.z, 0.7, obs, hw, hd));
        this.spawnInfected('swarmer', findSafeSpawnPoint(e.x - 1.2, e.z, 0.7, obs, hw, hd));
      } else if (e.eliteAffix === 'pulse') {
        this.spawnShockwave(e.x, e.z, 0.5, 4.4, 0xf59e0b, 0.32);
        if (Math.hypot(this.px - e.x, this.pz - e.z) <= 4.4 && this.py < 1.1) {
          this.applyPlayerDamage(Math.max(4, Math.round(e.damage * 0.8)), null);
        }
      }
    }
    if (e.archetype === 'boss') {
      if (e.splitDepth === 0) {
        this.bossesKilled += 1;
      }
      // v2.2.0：首領討伐雙層衝擊波（內圈赤紅 + 外圈琥珀金）
      this.spawnShockwave(e.x, e.z, 0.8, 6.4, 0xef4444, 0.34);
      this.spawnShockwave(e.x, e.z, 1.2, 9.6, 0xfbbf24, 0.48);
      this.particles.burst(e.x, 1.5, e.z, 24, 0xfbbf24, 7.6, 0.25, 0.56, 12);
    }

    this.hitstopTimer = Math.max(this.hitstopTimer, e.archetype === 'boss' ? 0.065 : e.isElite ? 0.045 : 0.028);
    this.trauma = Math.min(1, this.trauma + (e.archetype === 'boss' ? 0.45 : e.isElite ? 0.2 : 0.12));
    this.sound.playKill();
    this.particles.burst(e.x, 1.0, e.z, e.archetype === 'boss' ? 28 : e.isElite ? 20 : 14, e.isElite ? 0xf59e0b : 0x84cc16, 6.2, 0.2, 0.48, 10);

    // 仲裁支援被動：擊殺回血 1%
    if (this.profile.activeClassId === 'arbiter_support') {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.01);
    }

    // 軟泥核心分裂機制（GDD 7.2.1.3，經掩體安全座標校正防穿模）
    if (e.bossId === 'slime_core' && e.splitDepth < 3) {
      const obstacles = this.regionScene?.obstacles ?? [];
      const hw = this.regionScene?.halfWidth ?? 20;
      const hd = this.regionScene?.halfDepth ?? 20;
      const posL = findSafeSpawnPoint(e.x + 1.5, e.z, 1.1, obstacles, hw, hd);
      const posR = findSafeSpawnPoint(e.x - 1.5, e.z, 1.1, obstacles, hw, hd);
      this.spawnBoss('slime_core', '軟泥核心（分裂）', e.splitDepth + 1, posL);
      this.spawnBoss('slime_core', '軟泥核心（分裂）', e.splitDepth + 1, posR);
    }

    // 掉落數據緩存、信用點與修復掉落（精英與首領必定掉落信用點）
    this.spawnPickup('xp', e.x, e.z, e.xpValue);
    if (Math.random() < 0.45 || e.archetype === 'boss' || e.isElite) {
      this.spawnPickup('cr', e.x + 0.45, e.z - 0.3, e.crValue);
    }
    const heartChance = 0.06 + this.stats.heartDropBonus / 100;
    if (Math.random() < heartChance) {
      this.spawnPickup('heart', e.x - 0.4, e.z + 0.4, Math.round(this.maxHp * 0.22));
    }
  }

  private applyPlayerDamage(rawDamage: number, attacker: EnemyEntity | null) {
    if (this.invulnTimer > 0 || this.defeatBeatTimer > 0) return;

    const res = computeIncomingDamage({ rawDamage, stats: this.stats });
    if (res.evaded) {
      this.particles.burst(this.px, 1.2, this.pz, 6, 0x38bdf8, 4, 0.14, 0.3, 4);
      this.spawnCombatPopup(this.px, 2.0, this.pz, '規避', 'evade');
      return;
    }

    if (res.thornsReflect > 0 && attacker && !attacker.dying) {
      attacker.hp -= res.thornsReflect;
      this.spawnCombatPopup(attacker.x, 1.8, attacker.z, `反蝕 ${res.thornsReflect}`, 'thorns');
      if (attacker.hp <= 0) this.killEnemy(attacker, 0, 1);
    }

    this.hp = Math.max(0, this.hp - res.finalDamage);
    this.damageTaken += res.finalDamage;
    this.invulnTimer = 0.45;
    this.playerHitFlash = 0.12;
    this.trauma = Math.min(1, this.trauma + 0.38);
    this.hitstopTimer = Math.max(this.hitstopTimer, 0.04);
    this.sound.playHurt();
    this.particles.burst(this.px, 1.0, this.pz, 14, 0xef4444, 5.5, 0.18, 0.4, 9);

    // 衝擊擊退（受抗衝擊上限 80% 減免）
    if (attacker) {
      const dx = this.px - attacker.x;
      const dz = this.pz - attacker.z;
      const len = Math.hypot(dx, dz) || 1;
      const kbFactor = 1 - this.stats.knockbackResist / 100;
      this.pvx += (dx / len) * 9.5 * kbFactor;
      this.pvz += (dz / len) * 9.5 * kbFactor;

      // 依相機偏航角換算受擊來源位於螢幕上下左右哪一側
      const toAtkX = (attacker.x - this.px) / len;
      const toAtkZ = (attacker.z - this.pz) / len;
      const sinY = Math.sin(this.cameraYaw);
      const cosY = Math.cos(this.cameraYaw);
      const screenRight = toAtkX * cosY - toAtkZ * sinY;
      const screenFwd = -toAtkX * sinY - toAtkZ * cosY;
      this.hitEdgeSide =
        Math.abs(screenRight) >= Math.abs(screenFwd)
          ? screenRight >= 0
            ? 'right'
            : 'left'
          : screenFwd >= 0
            ? 'top'
            : 'bottom';
      this.hitEdgeTimer = 0.42;
    }

    if (this.hp <= 0) {
      // 永續模組「備用核心」每局一次免死（GDD 4.6.1.20）
      if (this.stats.hasBackupCore && !this.backupCoreUsed) {
        this.backupCoreUsed = true;
        this.hp = this.maxHp;
        this.invulnTimer = 3.0;
        this.sound.playRevive();
        this.spawnCombatPopup(this.px, 2.4, this.pz, '備用核心啟動', 'revive');
        this.spawnShockwave(this.px, this.pz, 1.0, 12, 0xfbbf24, 0.42);
        this.particles.burst(this.px, 1.2, this.pz, 32, 0xfbbf24, 9, 0.28, 0.65, 5);
        for (const e of this.enemies) {
          if (!e.dying && Math.hypot(e.x - this.px, e.z - this.pz) < 12) {
            this.damageEnemy(e, 30 * 3, PASSIVE_DAMAGE_SOURCE, 65);
          }
        }
        return;
      }
      if (this.isSandbox) {
        this.hp = this.maxHp;
        this.invulnTimer = 1.5;
        this.spawnCombatPopup(this.px, 2.2, this.pz, '模擬場結構重置', 'heal');
        return;
      }
      this.defeatBeatTimer = 0.55;
      this.emitSnapshot();
    }
  }

  private spawnPickup(kind: PickupEntity['kind'], x: number, z: number, value: number) {
    const geo = kind === 'xp' ? _pickupXpGeo : kind === 'cr' ? _pickupCrGeo : _pickupHeartGeo;
    const mesh = new THREE.Mesh(geo, this.getPickupMaterial(kind));
    mesh.position.set(x, 0.48, z);
    this.combatGroup.add(mesh);
    this.pickups.push({ mesh, kind, x, z, value, age: 0 });
  }

  private updateProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      if (p.age >= p.maxLife) {
        this.combatGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
        continue;
      }

      if (p.boomerang && !p.returning && p.age > 0.55) {
        p.returning = true;
        p.hitIds.clear();
      }
      if (p.returning) {
        const dx = this.px - p.x;
        const dz = this.pz - p.z;
        const dist = Math.hypot(dx, dz) || 1;
        p.vx = (dx / dist) * 24;
        p.vz = (dz / dist) * 24;
        if (dist < 1.1) {
          this.combatGroup.remove(p.mesh);
          this.projectiles.splice(i, 1);
          continue;
        }
      } else if (p.homing) {
        const target = this.findNearestEnemy(26);
        if (target) {
          const dx = target.x - p.x;
          const dz = target.z - p.z;
          const dist = Math.hypot(dx, dz) || 1;
          const spd = Math.hypot(p.vx, p.vz) || 18;
          p.vx = THREE.MathUtils.lerp(p.vx, (dx / dist) * spd, 1 - Math.exp(-7 * dt));
          p.vz = THREE.MathUtils.lerp(p.vz, (dz / dist) * spd, 1 - Math.exp(-7 * dt));
        }
      }

      p.x += p.vx * dt;
      p.z += p.vz * dt;
      // 非迴鏢歸還階段的投射物越出場區邊界即回收，避免在邊界外空飛
      if (!p.returning) {
        const boundX = (this.regionScene?.halfWidth ?? 20) + 3;
        const boundZ = (this.regionScene?.halfDepth ?? 20) + 3;
        if (Math.abs(p.x) > boundX || Math.abs(p.z) > boundZ) {
          this.combatGroup.remove(p.mesh);
          this.projectiles.splice(i, 1);
          continue;
        }
      }
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.boomerang) p.mesh.rotation.y += dt * 16;
      // 敵方酸彈自旋＋呼吸縮放（提升來襲投射物的辨識度）
      if (p.fromEnemy) {
        p.mesh.rotation.x += dt * 6;
        p.mesh.rotation.z += dt * 4;
        p.mesh.scale.setScalar(1 + Math.sin(p.age * 18) * 0.12);
      }

      // 彈道拖尾：低機率逐幀拖 1 粒殘影（複用粒子池，不新建幾何／材質；低詳細級別減量）
      if (Math.random() < dt * (this.profile.highDetailVista ? 20 : 8)) {
        this.particles.burst(
          p.x,
          p.y,
          p.z,
          1,
          p.fromEnemy ? 0xa3e635 : 0x93c5fd,
          0.6,
          0.1,
          0.22,
          0,
        );
      }

      if (p.fromEnemy) {
        if (this.regionScene && this.regionScene.obstacles.length > 0) {
          const hitObs = resolveCircleObstacles(p.x, p.z, p.radius * 0.75, this.regionScene.obstacles);
          if (hitObs.collided) {
            this.particles.burst(p.x, 0.9, p.z, 6, 0x94a3b8, 3.5, 0.12, 0.24, 8);
            this.combatGroup.remove(p.mesh);
            this.projectiles.splice(i, 1);
            continue;
          }
        }
        if (Math.hypot(this.px - p.x, this.pz - p.z) < p.radius + 0.7) {
          this.applyPlayerDamage(p.damage, null);
          this.particles.burst(p.x, 0.8, p.z, 8, 0xa3e635, 4, 0.14, 0.3, 8);
          this.combatGroup.remove(p.mesh);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // 玩家投射物碰撞感染者（透過空間雜湊格網 O(1) 查詢近鄰候選）
      let remove = false;
      const nearby = this.enemyGrid.queryRadius(p.x, p.z, p.radius + 1.5, this.gridQueryScratch);
      for (let ei = 0; ei < nearby.length; ei++) {
        const e = nearby[ei];
        if (e.dying || p.hitIds.has(e.id)) continue;
        if (Math.hypot(e.x - p.x, e.z - p.z) < e.radius + p.radius) {
          p.hitIds.add(e.id);
          if (p.aoeRadius > 0) {
            this.spawnShockwave(p.x, p.z, 0.4, p.aoeRadius, 0xf97316, 0.26);
            this.particles.burst(p.x, 0.8, p.z, 12, 0xf97316, 5.5, 0.18, 0.38, 8);
            for (const other of this.enemies) {
              if (other.dying || p.hitIds.has(other.id)) continue;
              if (Math.hypot(other.x - p.x, other.z - p.z) <= p.aoeRadius + other.radius) {
                p.hitIds.add(other.id);
                this.damageEnemy(other, p.damage, p.weaponId ?? 'pyro_staff', p.knockback);
              }
            }
          } else {
            this.damageEnemy(e, p.damage, p.weaponId ?? 'rail_bow', p.knockback);
          }

          if (p.ricochetLeft > 0) {
            p.ricochetLeft--;
            const next = this.enemies.find(
              (cand) => !cand.dying && !p.hitIds.has(cand.id) && Math.hypot(cand.x - p.x, cand.z - p.z) < 12,
            );
            if (next) {
              const ndx = next.x - p.x;
              const ndz = next.z - p.z;
              const nl = Math.hypot(ndx, ndz) || 1;
              const spd = Math.hypot(p.vx, p.vz) || 22;
              p.vx = (ndx / nl) * spd;
              p.vz = (ndz / nl) * spd;
              continue;
            }
          }

          if (p.pierceLeft > 0) {
            p.pierceLeft--;
          } else {
            remove = true;
            break;
          }
        }
      }
      if (remove) {
        this.combatGroup.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private updateZones(dt: number) {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.life -= dt;
      if (z.life <= 0) {
        this.combatGroup.remove(z.mesh);
        (z.mesh.material as THREE.Material).dispose();
        this.zones.splice(i, 1);
        continue;
      }
      // 範圍光環呼吸脈動＋緩慢旋轉（純視覺，不影響傷害判定）
      const zonePulse = 0.8 + 0.2 * Math.sin(this.elapsedSec * 5 + i * 1.1);
      const zoneMat = z.mesh.material as THREE.MeshBasicMaterial;
      zoneMat.opacity = (z.isMine ? 0.65 : 0.34) * zonePulse;
      z.mesh.scale.setScalar(z.radius * (0.97 + 0.03 * Math.sin(this.elapsedSec * 3.2 + i * 0.7)));
      z.mesh.rotation.y += dt * (z.isMine ? 2.2 : 0.45);

      if (z.isMine) {
        const triggered = this.enemies.some((e) => !e.dying && Math.hypot(e.x - z.x, e.z - z.z) < 2.1);
        if (triggered) {
          this.spawnShockwave(z.x, z.z, 0.4, z.radius, 0xc084fc, 0.3);
          this.particles.burst(z.x, 0.5, z.z, 20, 0xc084fc, 7, 0.24, 0.45, 9);
          for (const e of this.enemies) {
            if (!e.dying && Math.hypot(e.x - z.x, e.z - z.z) <= z.radius + e.radius) {
              this.damageEnemy(e, z.damagePerTick, z.weaponId, 60);
            }
          }
          z.life = 0;
        }
        continue;
      }

      z.tickTimer -= dt;
      if (z.tickTimer <= 0) {
        z.tickTimer = 0.45;
        for (const e of this.enemies) {
          if (!e.dying && Math.hypot(e.x - z.x, e.z - z.z) <= z.radius + e.radius) {
            if (z.slowFactor < 1) e.freezeTimer = Math.max(e.freezeTimer, 0.6);
            this.damageEnemy(e, z.damagePerTick * 0.45, z.weaponId, 0);
          }
        }
      }
    }
  }

  private updatePickups(dt: number) {
    // 常態磁吸取面板拾取範圍（原型基準 6.2）；屍潮清空後的全場真空為事件級覆蓋，不面板化
    const magnetRange = this.waveVacuumActive ? 120 : this.stats.pickupRange;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.age += dt;
      pk.mesh.rotation.y += dt * 3.2;
      pk.mesh.position.y = 0.45 + Math.sin(pk.age * 4) * 0.12;
      const pickupColor = pk.kind === 'heart' ? 0x4ade80 : pk.kind === 'cr' ? 0xfbbf24 : 0x38bdf8;
      // 掉落物呼吸縮放：修復心臟脈動更明顯，其餘輕微起伏
      const pkScale =
        pk.kind === 'heart' ? 1 + Math.sin(pk.age * 9) * 0.16 : 1 + Math.sin(pk.age * 5) * 0.06;
      pk.mesh.scale.setScalar(pkScale);

      const dx = this.px - pk.x;
      const dz = this.pz - pk.z;
      const dist = Math.hypot(dx, dz);
      if (dist < magnetRange && (!this.waveVacuumActive || pk.kind !== 'heart')) {
        const pull = (this.waveVacuumActive ? 34 : 14) * dt;
        pk.x += (dx / (dist || 1)) * pull;
        pk.z += (dz / (dist || 1)) * pull;
        pk.mesh.position.x = pk.x;
        pk.mesh.position.z = pk.z;
        // 磁吸飛行拖尾（複用粒子池，低機率逐幀）
        if (Math.random() < dt * 16) {
          this.particles.burst(pk.x, 0.5, pk.z, 1, pickupColor, 0.6, 0.08, 0.2, 0);
        }
      }

      if (dist < 1.05) {
        this.sound.playPickup();
        let leveledUp = false;
        if (pk.kind === 'xp') {
          const gain = Math.round(
            pk.value * (1 + this.stats.cacheRecoveryPct / 100) * (this.hasChallenge('half_strength') ? 0.5 : 1),
          );
          this.xp += gain;
          if (this.xp >= this.xpToNext) {
            leveledUp = true;
          }
        } else if (pk.kind === 'cr') {
          this.runCredits += pk.value;
        } else if (pk.kind === 'heart') {
          this.hp = Math.min(this.maxHp, this.hp + pk.value);
          this.spawnCombatPopup(this.px, 2.0, this.pz, `+${pk.value}`, 'heal');
        }
        // 拾取爆開粒子（複用粒子池，顏色依掉落類型）
        this.particles.burst(pk.x, 0.55, pk.z, 8, pickupColor, 3.2, 0.13, 0.32, 5);
        this.combatGroup.remove(pk.mesh);
        this.pickups.splice(i, 1);
        if (leveledUp) {
          this.triggerLevelUp();
          break;
        }
      }
    }
  }

  private updateSupplyPod(dt: number) {
    const pod = this.supplyPod;
    if (!pod) return;
    pod.life -= dt;
    if (pod.life <= 0) {
      this.disposeSupplyPod();
      return;
    }
    pod.group.rotation.y += dt * 0.9;
    // 迫降下落（二次加速）→ 落地擠壓回彈（純視覺，不影響佔領判定）
    if (pod.dropTimer > 0) {
      pod.dropTimer = Math.max(0, pod.dropTimer - dt);
      const fall = 1 - pod.dropTimer / pod.dropDuration;
      pod.group.position.y = (1 - fall) * (1 - fall) * 9;
      if (pod.dropTimer <= 0) {
        pod.group.position.y = 0;
        pod.landPulse = 0.28;
        this.spawnShockwave(pod.x, pod.z, 0.6, 3.4, 0x22d3ee, 0.32);
        this.particles.burst(pod.x, 0.35, pod.z, 20, 0x94a3b8, 7.2, 0.22, 0.45, 9);
        this.particles.burst(pod.x, 0.5, pod.z, 10, 0x22d3ee, 5.5, 0.16, 0.35, 6);
        this.trauma = Math.min(1, this.trauma + 0.14);
      }
    } else if (pod.landPulse > 0) {
      pod.landPulse = Math.max(0, pod.landPulse - dt);
      const squash = Math.sin((pod.landPulse / 0.28) * Math.PI) * 0.16;
      pod.group.scale.set(1 + squash, 1 - squash, 1 + squash);
    }
    const dx = this.px - pod.x;
    const dz = this.pz - pod.z;
    const inZone = dx * dx + dz * dz <= 3.2 * 3.2;
    if (inZone) {
      pod.progress = Math.min(1, pod.progress + dt / pod.duration);
      (pod.ring.material as THREE.MeshBasicMaterial).opacity = Math.min(
        1,
        0.45 + pod.progress * 0.5 + Math.sin(this.elapsedSec * 9) * 0.1,
      );
      if (pod.progress >= 1) {
        const reward = pod.rewardKind;
        const px = pod.x;
        const pz = pod.z;
        this.disposeSupplyPod();
        this.sound.playChestOpen();
        this.particles.burst(px, 1.0, pz, 24, 0x22d3ee, 7, 0.22, 0.5, 8);

        // 先結算空投本身獎勵，再決定是否開啟戰地終端，避免獎勵被終端分支跳過
        if (reward === 'credits') {
          const bonusCr = 12 + this.wave * 4;
          this.runCredits += bonusCr;
          this.spawnCombatPopup(px, 2.2, pz, `+${bonusCr} CR`, 'elite');
        } else if (reward === 'heal') {
          const healAmt = Math.round(this.maxHp * 0.4);
          this.hp = Math.min(this.maxHp, this.hp + healAmt);
          this.spawnCombatPopup(px, 2.2, pz, `+${healAmt} 修復`, 'heal');
        }

        if (this.wave % 6 === 0 && this.runCredits >= 18) {
          // 模組獎勵延到終端關閉後補發，避免與終端暫停狀態搶階段
          if (reward === 'module') this.pendingPodModule = true;
          this.fieldTerminalOpen = true;
          this.phase = 'paused';
          this.input.clearAll();
          this.syncBodyState();
          this.emitSnapshot();
          return;
        }

        if (reward === 'module') {
          this.spawnCombatPopup(px, 2.2, pz, '額外模組解鎖', 'revive');
          this.triggerLevelUp(true);
        }
      }
    } else if (pod.progress > 0) {
      pod.progress = Math.max(0, pod.progress - dt * 0.25);
    }
  }

  private updateBeams(dt: number) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.life -= dt;
      if (b.life <= 0) {
        this.combatGroup.remove(b.line);
        b.line.geometry.dispose();
        (b.line.material as THREE.Material).dispose();
        this.beams.splice(i, 1);
        continue;
      }
      // 電弧高頻抖動淡出（每幀隨機透明度，模擬放電閃爍）
      const bm = b.line.material as THREE.LineBasicMaterial;
      bm.opacity = Math.max(0, b.life / b.maxLife) * (0.55 + 0.45 * Math.random());
    }
  }

  private triggerLevelUp(bonusFromSupplyPod = false) {
    if (!bonusFromSupplyPod) {
      this.xp -= this.xpToNext;
      this.level += 1;
      this.xpToNext = Math.round(22 + this.level * 12 + Math.pow(this.level, 1.45) * 4);
    }

    const rolled = rollModuleChoices({
      level: this.level,
      stats: this.stats,
      acquiredModules: this.acquiredModules,
      disabledCardIds: this.banishedCardIds,
      missesSinceAdvanced: this.missesSinceAdvanced,
      missesSinceElite: this.missesSinceElite,
    });
    // 抽池耗盡（屬性全滿／不可疊加已擁有／全遭放逐）時不進入選卡彈窗，避免無出口死鎖；
    // 空池這一輪沒有實際選項，保底計數維持不變，比照重骰空池路徑
    if (rolled.choices.length === 0) {
      this.pendingChoices = null;
      this.phase = 'playing';
      this.syncBodyState();
      this.emitSnapshot();
      return;
    }

    this.missesSinceAdvanced = rolled.nextMissesSinceAdvanced;
    this.missesSinceElite = rolled.nextMissesSinceElite;

    this.pendingChoices = rolled.choices;
    this.sound.playLevelUp();
    this.phase = 'levelup';
    this.input.clearAll();
    this.syncBodyState();
    this.emitSnapshot();
  }

  private finalizeRun(victory: boolean) {
    if (this.rewardApplied) {
      if (this.isEndless && !victory) {
        this.phase = 'gameover';
        this.sound.playDefeat();
        this.input.clearAll();
        this.syncBodyState();
        // 續戰敗戰不沿用首場勝利獎勵摘要，避免敗戰畫面列出上一場 CR／補給箱
        this.rewardSummary = undefined;
        const endElapsedSec = Math.round(this.elapsedSec);
        const endPlayTimeSec = Math.max(0, endElapsedSec - this.lastFinalizeElapsedSec);
        this.lastFinalizeElapsedSec = endElapsedSec;
        const endWavesCleared = Math.max(0, this.wave - 1 - this.lastFinalizeWave);
        this.lastFinalizeWave += endWavesCleared;
        this.onRunComplete({
          creditsEarned: this.runCredits,
          chestsEarned: {},
          victory: false,
          kills: 0,
          elitesKilled: 0,
          bossesKilled: 0,
          maxKillStreak: this.maxKillStreak,
          damageDealt: 0,
          damageTaken: Math.round(this.damageTaken),
          wavesCleared: endWavesCleared,
          playTimeSec: endPlayTimeSec,
          wave: this.wave,
          elapsedSec: endElapsedSec,
          regionId: this.currentRegion.id,
          difficulty: this.profile.selectedDifficulty,
          isEndless: this.isEndless,
          countsAsRun: false,
          weaponTelemetry: this.getActiveWeaponIds().map((weaponId) => ({
            weaponId,
            damage: 0,
            kills: 0,
          })),
        });
        this.emitSnapshot();
      }
      return;
    }
    this.rewardApplied = true;
    const rewards = computeRunRewards({
      regionId: this.currentRegion.id,
      difficulty: this.profile.selectedDifficulty,
      wavesCleared: victory ? this.currentRegion.targetWaves : Math.max(0, this.wave - 1),
      targetWaves: this.currentRegion.targetWaves,
      kills: this.kills,
      victory,
    });
    const totalCR = rewards.creditsEarned + this.runCredits;
    // GDD 11.5 挑戰修飾符總掉落倍率（模擬場不計）
    const challengeMultiplier = this.isSandbox
      ? 1
      : computeChallengeMultiplier(this.profile.activeChallengeIds, this.currentRegion.id);
    const scaledRewards = applyChallengeRewardMultiplier(
      { creditsEarned: totalCR, chestsEarned: rewards.chestsEarned },
      challengeMultiplier,
    );
    this.rewardSummary = {
      creditsEarned: scaledRewards.creditsEarned,
      chestsEarned: scaledRewards.chestsEarned,
      victory,
      challengeMultiplier,
    };

    this.phase = victory ? 'victory' : 'gameover';
    if (victory) this.sound.playVictory();
    else this.sound.playDefeat();
    this.input.clearAll();
    this.syncBodyState();
    const endElapsedSec = Math.round(this.elapsedSec);
    const endPlayTimeSec = Math.max(0, endElapsedSec - this.lastFinalizeElapsedSec);
    this.lastFinalizeElapsedSec = endElapsedSec;
    const endWavesCleared = victory
      ? Math.max(0, this.currentRegion.targetWaves - this.lastFinalizeWave)
      : Math.max(0, this.wave - 1 - this.lastFinalizeWave);
    this.lastFinalizeWave += endWavesCleared;
    this.onRunComplete({
      creditsEarned: scaledRewards.creditsEarned,
      chestsEarned: scaledRewards.chestsEarned,
      victory,
      kills: this.kills,
      elitesKilled: this.elitesKilled,
      bossesKilled: this.bossesKilled,
      maxKillStreak: this.maxKillStreak,
      damageDealt: Math.round(this.damageDealt),
      damageTaken: Math.round(this.damageTaken),
      wavesCleared: endWavesCleared,
      playTimeSec: endPlayTimeSec,
      wave: this.wave,
      elapsedSec: endElapsedSec,
      regionId: this.currentRegion.id,
      difficulty: this.profile.selectedDifficulty,
      isEndless: this.isEndless,
      weaponTelemetry: this.getActiveWeaponIds().map((weaponId) => ({
        weaponId,
        damage: Math.round(this.weaponDamageMap[weaponId] ?? 0),
        kills: this.weaponKillsMap[weaponId] ?? 0,
      })),
    });
    this.emitSnapshot();
  }

  private findNearestEnemy(maxRange: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestDSq = maxRange * maxRange;
    for (let i = 0; i < this.enemies.length; i++) {
      const e = this.enemies[i];
      if (e.dying) continue;
      const dx = e.x - this.px;
      const dz = e.z - this.pz;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDSq) {
        bestDSq = dSq;
        best = e;
      }
    }
    return best;
  }

  private buildRadarSnapshot(): RadarSnapshot | null {
    if (!this.regionScene || !this.profile.showRadar) return null;
    const entities: RadarEntityDot[] = [];
    for (const e of this.enemies) {
      if (e.dying) continue;
      entities.push({
        x: e.x,
        z: e.z,
        kind: e.archetype === 'boss' ? 'boss' : e.isElite ? 'elite' : 'enemy',
      });
    }
    if (this.supplyPod) {
      entities.push({ x: this.supplyPod.x, z: this.supplyPod.z, kind: 'supply_pod' });
    }
    for (let i = 0; i < this.pickups.length && i < 40; i++) {
      const pk = this.pickups[i];
      entities.push({ x: pk.x, z: pk.z, kind: pk.kind });
    }
    return {
      px: this.px,
      pz: this.pz,
      pYaw: this.pYaw,
      cameraYaw: this.cameraYaw,
      halfW: this.regionScene.halfWidth,
      halfD: this.regionScene.halfDepth,
      obstacles: this.regionScene.obstacles,
      entities,
    };
  }

  private emitSnapshot() {
    const activeBosses = this.enemies.filter((e) => !e.dying && e.archetype === 'boss');
    const primaryBoss = activeBosses[0];
    const cls = CLASS_MAP[this.profile.activeClassId] ?? CLASS_MAP.scavenger;

    const acquiredList = Object.entries(this.acquiredModules)
      .filter(([, cnt]) => cnt > 0)
      .map(([cardId, count]) => {
        const card = MODULE_MAP[cardId];
        return {
          cardId,
          name: card?.name ?? cardId,
          rarity: card?.rarity ?? 'common',
          count,
        };
      });

    const activeWeaponIds = this.getActiveWeaponIds();
    const activeChallengeIds = [...this.activeChallengeIds];
    const weaponCooldownProgress: Record<string, number> = {};
    for (const wid of activeWeaponIds) {
      const maxCd = this.weaponMaxCooldowns[wid] ?? 0;
      const curCd = Math.max(0, this.weaponCooldowns[wid] ?? 0);
      weaponCooldownProgress[wid] = maxCd > 0 ? Math.max(0, Math.min(1, 1 - curCd / maxCd)) : 1;
    }

    const weaponTelemetry: WeaponTelemetryItem[] = activeWeaponIds
      .map((weaponId) => ({
        weaponId,
        damage: Math.round(this.weaponDamageMap[weaponId] ?? 0),
        kills: this.weaponKillsMap[weaponId] ?? 0,
      }))
      .sort((a, b) => b.damage - a.damage);
    const passiveTelemetry = {
      damage: Math.round(this.weaponDamageMap[PASSIVE_DAMAGE_SOURCE] ?? 0),
      kills: this.weaponKillsMap[PASSIVE_DAMAGE_SOURCE] ?? 0,
    };

    const bossTotalHp = activeBosses.reduce((sum, b) => sum + Math.max(0, b.hp), 0);
    const bossTotalMaxHp = activeBosses.reduce((sum, b) => sum + b.maxHp, 0);
    const bossAnyEnraged = activeBosses.some((b) => b.enraged);

    this.onSnapshot({
      phase: this.phase,
      regionId: this.currentRegion.id,
      difficulty: this.profile.selectedDifficulty,
      hp: Math.round(this.hp),
      maxHp: Math.round(this.maxHp),
      xp: Math.round(this.xp),
      xpToNext: Math.round(this.xpToNext),
      level: this.level,
      wave: this.wave,
      targetWaves: this.currentRegion.targetWaves,
      waveEnemiesLeft: this.waveSpawnRemaining + this.enemies.filter((e) => !e.dying).length,
      elapsedSec: Math.round(this.elapsedSec),
      kills: this.kills,
      elitesKilled: this.elitesKilled,
      bossesKilled: this.bossesKilled,
      killStreak: this.killStreak,
      maxKillStreak: this.maxKillStreak,
      rerollsLeft: this.rerollsLeft,
      banishesLeft: this.banishesLeft,
      hitEdgeSide: this.hitEdgeSide,
      muted: this.sound.isMuted(),
      isSandbox: this.isSandbox,
      isEndless: this.isEndless,
      recentDps: (() => {
        const cutoff = this.elapsedSec - 3.0;
        while (this.recentDmgEvents.length > 0 && this.recentDmgEvents[0].t < cutoff) {
          this.recentDmgEvents.shift();
        }
        const sum = this.recentDmgEvents.reduce((acc, ev) => acc + ev.dmg, 0);
        return Math.round(sum / Math.min(3.0, Math.max(0.5, this.elapsedSec)));
      })(),
      damageDealt: Math.round(this.damageDealt),
      damageTaken: Math.round(this.damageTaken),
      runCredits: this.runCredits,
      classSkillCooldown: Number(this.classSkillCooldown.toFixed(1)),
      classSkillMaxCooldown: cls.cooldownSec,
      bossActive: primaryBoss
        ? {
            name: primaryBoss.bossName ?? '區域首領',
            hp: Math.round(bossTotalHp),
            maxHp: Math.round(bossTotalMaxHp),
            enraged: bossAnyEnraged,
            count: activeBosses.length,
          }
        : null,
      hazardWarning: this.hazardWarning,
      waveBanner: this.waveBanner,
      activeSupplyPod: this.supplyPod
        ? { progress: this.supplyPod.progress, kindLabel: this.supplyPod.kindLabel }
        : null,
      waveRestCountdown:
        !this.isSandbox && this.waveSpawnRemaining === 0 && !this.enemies.some((e) => !e.dying)
          ? Math.max(0, Number((1.6 - this.waveRestTimer).toFixed(1)))
          : 0,
      canCallWaveEarly:
        !this.isSandbox &&
        this.waveSpawnRemaining === 0 &&
        !this.enemies.some((e) => !e.dying) &&
        this.waveRestTimer > 0 &&
        (this.isEndless || this.wave < this.currentRegion.targetWaves),
      fieldTerminal: this.fieldTerminalOpen
        ? {
            runCredits: this.runCredits,
            healCost: TERMINAL_COSTS.heal,
            rerollCost: TERMINAL_COSTS.reroll,
            banishCost: TERMINAL_COSTS.banish,
            shieldCost: TERMINAL_COSTS.shield,
          }
        : null,
      perf: this.showPerfTelemetry
        ? {
            fps: Math.round(1000 / Math.max(1, this.smoothFrameMs)),
            frameMs: Number(this.smoothFrameMs.toFixed(1)),
            drawCalls: this.bundle.renderer.info.render.calls,
            enemies: this.enemies.length,
            projectiles: this.projectiles.length,
            pickups: this.pickups.length,
          }
        : null,
      activeWeaponIds,
      activeChallengeIds,
      weaponCooldownProgress,
      weaponTelemetry,
      passiveTelemetry,
      combatPopups: this.combatPopups.map((p) => ({ ...p })),
      radar: this.phase === 'playing' ? this.buildRadarSnapshot() : null,
      acquiredModules: acquiredList,
      pendingChoices: this.pendingChoices,
      currentStats: this.stats,
      backupCoreUsed: this.backupCoreUsed,
      rewardSummary: this.rewardSummary,
    });
  }

  public dispose() {
    this.destroyed = true;
    this.input.detach();
    this.detachCameraPointerControls();
    this.clearCombatEntities();
    this.rigPool.disposeAll();
    for (const mat of this.projMatCache.values()) mat.dispose();
    this.projMatCache.clear();
    for (const mat of this.pickupMatCache.values()) mat.dispose();
    this.pickupMatCache.clear();
    if (this.statusAuraMesh) {
      this.combatGroup.remove(this.statusAuraMesh);
      (this.statusAuraMesh.material as THREE.Material).dispose();
      this.statusAuraMesh = null;
    }
    if (this.survivor) {
      this.combatGroup.remove(this.survivor.root);
      this.survivor.disposeUnique();
      this.survivor = null;
    }
    this.sound.dispose();
    if (this.regionScene) this.regionScene.dispose();
    this.particles.dispose();
    this.bundle.dispose();
  }
}
