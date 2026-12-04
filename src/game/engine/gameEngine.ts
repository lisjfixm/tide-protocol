/**
 * 《潮蝕協議》核心 3D 戰鬥與尸潮模擬引擎
 * 整合渲染底座、場景建構、統一輸入、自動攻擊武器、四類感染者＋首領 AI、粒子池、音效與附錄 A 升級流程
 */
import * as THREE from 'three';
import { CLASS_MAP } from '../data/equipment';
import { MODULE_MAP } from '../data/modules';
import { DIFFICULTIES, REGION_MAP } from '../data/regions';
import type {
  GamePhase,
  ModuleCardDef,
  PlayerStats,
  RegionDef,
  RunStatsSnapshot,
} from '../data/types';
import { getWeaponLevelStats, WEAPON_MAP } from '../data/weapons';
import { computeRunRewards } from '../logic/chestLoot';
import { profileToLoadout, type MetaProfile } from '../logic/metaStore';
import { rollModuleChoices } from '../logic/modulePool';
import {
  computeCameraRelativeMove,
  findSafeSpawnPoint,
  resolveCircleObstacles,
  resolveEnemyPlayerSeparation,
  separateCircleBodies,
} from '../logic/physics';
import { computeHitDamage, computeIncomingDamage, computePlayerStats } from '../logic/stats';
import { SoundSynth } from './audio';
import { InputHub } from './input';
import {
  createEnemyRig,
  createSurvivorRig,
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
}

// 模組級預配置暫存向量（零 GC 主循環）
const _camTarget = new THREE.Vector3();
const _camDesired = new THREE.Vector3();
const _projGeo = new THREE.SphereGeometry(0.24, 8, 8);
const _boltGeo = new THREE.BoxGeometry(0.16, 0.16, 0.85);
const _pickupXpGeo = new THREE.OctahedronGeometry(0.28, 0);
const _pickupCrGeo = new THREE.BoxGeometry(0.32, 0.22, 0.32);
const _pickupHeartGeo = new THREE.OctahedronGeometry(0.34, 0);
const _ringGeo = new THREE.RingGeometry(0.75, 1.0, 28);
_ringGeo.rotateX(-Math.PI / 2);

export class TideGameEngine {
  private readonly bundle: RendererBundle;
  private readonly input = new InputHub();
  public readonly sound = new SoundSynth();
  private readonly particles: ParticlePool;

  private regionScene: BuiltRegionScene | null = null;
  private currentRegion: RegionDef;
  private profile: MetaProfile;
  private onSnapshot: (snap: RunStatsSnapshot) => void;
  private onRunComplete: (result: {
    creditsEarned: number;
    chestsEarned: Partial<Record<'common' | 'refined' | 'advanced' | 'elite' | 'mythic', number>>;
    victory: boolean;
    kills: number;
    wave: number;
    regionId: string;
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
  private invulnTimer = 0;
  private playerHitFlash = 0;
  private dashTimer = 0;
  private dashVx = 0;
  private dashVz = 0;

  private hp = 50;
  private maxHp = 50;
  private xp = 0;
  private xpToNext = 24;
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
  private runCredits = 0;
  private backupCoreUsed = false;
  private defeatBeatTimer = 0;
  private rewardApplied = false;
  private rewardSummary: RunStatsSnapshot['rewardSummary'];

  private classSkillCooldown = 0;
  private timeWarpTimer = 0;
  private weaponCooldowns: Record<string, number> = {};
  private bladeSlashTimer = 0;
  private droneMeshes: THREE.Mesh[] = [];
  private droneAngle = 0;
  private trailTimer = 0;

  private enemies: EnemyEntity[] = [];
  private projectiles: ProjectileEntity[] = [];
  private zones: GroundZoneEntity[] = [];
  private pickups: PickupEntity[] = [];
  private beams: LightningBeam[] = [];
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
  }

  private detachCameraPointerControls() {
    const dom = this.bundle.renderer.domElement;
    dom.removeEventListener('pointerdown', this.onCanvasPointerDown);
    dom.removeEventListener('pointermove', this.onCanvasPointerMove);
    dom.removeEventListener('pointerup', this.onCanvasPointerUp);
    dom.removeEventListener('pointercancel', this.onCanvasPointerUp);
    dom.removeEventListener('wheel', this.onCanvasWheel);
    dom.removeEventListener('contextmenu', this.onCanvasContextMenu);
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
    this.profile = nextProfile;
    if (this.phase === 'title' && regionChanged) {
      this.loadRegion(nextProfile.selectedRegionId);
    } else {
      this.regionScene?.vista.setDetailEnabled(nextProfile.highDetailVista);
    }
    this.recomputeStats(false);
    this.emitSnapshot();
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
      this.survivor = null;
    }

    this.regionScene = buildRegionScene(
      this.bundle.scene,
      region,
      this.bundle.renderer.capabilities.getMaxAnisotropy(),
      this.bundle.isSoftwareGl,
      this.profile.highDetailVista,
    );

    this.survivor = createSurvivorRig(this.regionScene.textures.contactShadowMap);
    this.survivor.root.position.set(0, 0, 0);
    this.combatGroup.add(this.survivor.root);
  }

  private clearCombatEntities() {
    for (const e of this.enemies) {
      this.combatGroup.remove(e.rig.root);
      if (e.telegraphRing) this.combatGroup.remove(e.telegraphRing);
    }
    for (const p of this.projectiles) this.combatGroup.remove(p.mesh);
    for (const z of this.zones) this.combatGroup.remove(z.mesh);
    for (const pk of this.pickups) this.combatGroup.remove(pk.mesh);
    for (const b of this.beams) this.combatGroup.remove(b.line);
    for (const d of this.droneMeshes) this.combatGroup.remove(d);

    this.enemies = [];
    this.projectiles = [];
    this.zones = [];
    this.pickups = [];
    this.beams = [];
    this.droneMeshes = [];
    this.particles.clear();
  }

  public startRun() {
    this.input.clearAll();
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }

    if (this.currentRegion.id !== this.profile.selectedRegionId) {
      this.loadRegion(this.profile.selectedRegionId);
    }
    this.clearCombatEntities();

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
    this.invulnTimer = 1.2;
    this.dashTimer = 0;

    this.xp = 0;
    this.xpToNext = 22;
    this.level = 1;
    this.wave = 1;
    this.elapsedSec = 0;
    this.kills = 0;
    this.damageDealt = 0;
    this.damageTaken = 0;
    this.runCredits = 0;
    this.backupCoreUsed = false;
    this.defeatBeatTimer = 0;
    this.rewardApplied = false;
    this.rewardSummary = undefined;
    this.classSkillCooldown = 0;
    this.timeWarpTimer = 0;
    this.weaponCooldowns = {};
    this.hazardWarning = null;

    if (this.survivor) {
      this.survivor.root.position.set(0, 0, 0);
      this.survivor.bodyPivot.rotation.set(0, 0, 0);
      this.survivor.bodyPivot.scale.set(1, 1, 1);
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
    this.beginWave(1);
    this.emitSnapshot();
  }

  public returnToTitle() {
    this.clearCombatEntities();
    this.input.clearAll();
    this.phase = 'title';
    this.pendingChoices = null;
    this.hazardWarning = null;
    this.waveBanner = null;
    if (this.survivor) {
      this.survivor.root.position.set(0, 0, 0);
      this.survivor.bodyPivot.rotation.set(0, 0, 0);
      this.survivor.bodyPivot.scale.set(1, 1, 1);
    }
    this.syncBodyState();
    this.emitSnapshot();
  }

  public togglePause() {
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
    this.phase = 'playing';
    this.sound.playPickup();
    this.syncBodyState();
    this.emitSnapshot();
  }

  private recomputeStats(resetHp: boolean) {
    this.stats = computePlayerStats(
      this.profile.unlockedSkillIds,
      profileToLoadout(this.profile),
      this.acquiredModules,
    );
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
      waveNum <= 4
        ? 5 + waveNum * 2
        : 12 + (waveNum - 4) * 4;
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
    if (scheduledBoss) {
      this.waveBanner = `第 ${waveNum} 尸潮 · 首領來襲：${scheduledBoss.name}`;
      this.sound.playBossHorn();
      this.spawnBoss(scheduledBoss.bossId, scheduledBoss.name);
      this.bossSpawnedThisWave = true;
    } else {
      this.waveBanner = `第 ${waveNum} / ${this.currentRegion.targetWaves} 尸潮`;
    }
    this.waveBannerTimer = 2.6;
  }

  private readonly loop = () => {
    if (this.destroyed) return;
    const now = performance.now();
    const rawDt = (now - this.lastTickTime) / 1000;
    this.lastTickTime = now;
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
        }
      }
    }

    this.input.endFrame();
    this.bundle.renderer.render(this.bundle.scene, this.bundle.camera);
    this.bundle.scheduleNext(this.loop);
  };

  private handleGlobalShortcuts() {
    if (this.input.consumeJustPressed('KeyM')) {
      this.sound.setMuted(!this.sound.isMuted());
      this.emitSnapshot();
    }
    if (this.phase === 'playing' || this.phase === 'paused') {
      if (this.input.consumeJustPressed('KeyP') || this.input.consumeJustPressed('Escape')) {
        this.togglePause();
      } else if (this.phase === 'playing' && this.input.consumeJustPressed('KeyR')) {
        this.startRun();
      }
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
    const damp = 1 - Math.exp(-11.5 * dt);
    const horiz = Math.cos(this.cameraPitch) * this.cameraDistance;
    const camY = Math.sin(this.cameraPitch) * this.cameraDistance;
    _camTarget.set(this.px, 1.3 + this.py * 0.25, this.pz);
    _camDesired.set(
      this.px + Math.sin(this.cameraYaw) * horiz,
      camY + this.py * 0.35,
      this.pz + Math.cos(this.cameraYaw) * horiz,
    );
    this.bundle.camera.position.lerp(_camDesired, damp);

    // 創傷平方衰減鏡頭震動
    if (this.trauma > 0.005) {
      const shake = this.trauma * this.trauma * 0.65;
      this.bundle.camera.position.x += (Math.random() * 2 - 1) * shake;
      this.bundle.camera.position.y += (Math.random() * 2 - 1) * shake * 0.6;
    }
    this.bundle.camera.lookAt(_camTarget);
  }

  private stepSimulation(dt: number) {
    this.elapsedSec += dt;
    if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
    if (this.classSkillCooldown > 0) this.classSkillCooldown = Math.max(0, this.classSkillCooldown - dt);
    if (this.timeWarpTimer > 0) this.timeWarpTimer = Math.max(0, this.timeWarpTimer - dt);

    // 自癒速率回復（GDD 2.1.1.1 & 3.4.5）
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
    this.updateBeams(dt);
  }

  private updatePlayer(dt: number) {
    const rawAxis = this.input.getMoveAxis();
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
      this.survivor.root.position.set(this.px, 0, this.pz);
      this.survivor.bodyPivot.position.y = this.py;
      this.survivor.bodyPivot.rotation.y = this.pYaw;
      this.survivor.bodyPivot.scale.set(this.pScaleX, this.pScaleY, this.pScaleX);

      const swing = this.grounded && speed > 0.4 ? Math.sin(this.walkDist * 2.4) * 0.55 : 0;
      this.survivor.leftLeg.rotation.x = swing;
      this.survivor.rightLeg.rotation.x = -swing;
      this.survivor.leftArm.rotation.x = -swing * 0.7;
      this.survivor.rightArm.rotation.x = swing * 0.7;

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
      for (const wid of this.profile.equippedWeaponIds) {
        this.weaponCooldowns[wid] = 0;
      }
      this.particles.burst(this.px, 1.1, this.pz, 16, 0xfbbf24, 7, 0.18, 0.38, 4);
    } else if (cls.id === 'resonance_adept') {
      this.timeWarpTimer = 4.0;
      this.particles.burst(this.px, 1.0, this.pz, 22, 0xc084fc, 8, 0.2, 0.55, 1);
    } else if (cls.id === 'frame_operator') {
      this.spawnGroundZone(this.px, this.pz, 5.5, 14 * this.stats.damageMult, 6.0, 1.0, false, 'standard_blade', 0xf59e0b);
    } else if (cls.id === 'arbiter_support') {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.28);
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
    const equipped = this.profile.equippedWeaponIds.length
      ? this.profile.equippedWeaponIds
      : ['standard_blade'];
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

      this.weaponCooldowns[wid] = Math.max(0.14, baseCd / speedFactor);
      this.fireWeapon(def.id, row, target, sizeScale);
      if (this.stats.hasSplitVolley && target) {
        this.fireWeapon(def.id, row, target, sizeScale);
      }
    }
  }

  private updateOrbitDrones(dt: number, active: boolean, sizeScale: number) {
    if (!active) {
      if (this.droneMeshes.length) {
        for (const m of this.droneMeshes) this.combatGroup.remove(m);
        this.droneMeshes = [];
      }
      return;
    }
    const lvl = this.profile.ownedWeapons.spike_drone?.level ?? 1;
    const row = getWeaponLevelStats('spike_drone', lvl);
    const count = (row.projectiles ?? 4) + this.stats.bonusProjectiles;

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

    for (let i = 0; i < projCount; i++) {
      const frac = projCount === 1 ? 0 : i / (projCount - 1) - 0.5;
      const angle = baseAngle + frac * spread;
      const mesh = new THREE.Mesh(
        def.archetype === 'pierce_projectile' ? _boltGeo : _projGeo,
        new THREE.MeshBasicMaterial({ color }),
      );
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
    this.sound.playAttack(def.archetype === 'fireball_aoe' || def.archetype === 'scatter_shot');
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
    const geo = new THREE.CircleGeometry(radius, 22);
    geo.rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: isMine ? 0.65 : 0.34,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(geo, mat);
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
        new THREE.LineBasicMaterial({ color: colorHex }),
      );
      this.combatGroup.add(line);
      this.beams.push({ line, life: 0.14 });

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
    const aliveCount = this.enemies.filter((e) => !e.dying).length;
    if (this.waveSpawnRemaining > 0) {
      this.waveSpawnTimer -= dt;
      if (this.waveSpawnTimer <= 0 && aliveCount < 38) {
        this.spawnInfected();
        this.waveSpawnRemaining--;
        this.waveSpawnTimer = Math.max(0.28, 1.15 - this.wave * 0.06);
      }
    } else if (aliveCount === 0) {
      if (this.wave >= this.currentRegion.targetWaves) {
        this.finalizeRun(true);
        return;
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
    const diff = DIFFICULTIES[this.profile.selectedDifficulty];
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

    const pos = customPos ?? this.pickSpawnPosition();
    const rig = createEnemyRig(archetype, this.regionScene.textures.contactShadowMap, 1);
    rig.root.position.set(pos.x, 0, pos.z);
    this.combatGroup.add(rig.root);

    const baseHp =
      archetype === 'brute' ? 32 : archetype === 'spitter' ? 14 : archetype === 'charger' ? 15 : 12;
    const hp = Math.round(baseHp * regionScale * waveScale * diff.enemyHpMult);
    const speed =
      archetype === 'charger' ? 5.6 : archetype === 'brute' ? 3.2 : archetype === 'spitter' ? 3.8 : 4.4;
    const dmg = Math.round(
      (archetype === 'brute' ? 11 : archetype === 'charger' ? 8 : 6) * diff.enemyDmgMult * (1 + this.wave * 0.05),
    );

    this.enemies.push({
      id: this.nextEnemyId++,
      archetype,
      splitDepth: 0,
      rig,
      x: pos.x,
      y: 0,
      z: pos.z,
      vx: 0,
      vz: 0,
      radius: archetype === 'brute' ? 1.15 : 0.72,
      hp,
      maxHp: hp,
      speed,
      damage: dmg,
      xpValue: archetype === 'brute' ? 14 : archetype === 'spitter' ? 9 : 7,
      crValue: archetype === 'brute' ? 3 : 1,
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
    });
  }

  private spawnBoss(bossId: string, bossName: string, splitDepth = 0, customPos?: { x: number; z: number }) {
    if (!this.regionScene) return;
    const diff = DIFFICULTIES[this.profile.selectedDifficulty];
    const regionScale = 1 + (this.currentRegion.index - 1) * 0.75;
    const scale = splitDepth > 0 ? Math.max(0.45, 1 - splitDepth * 0.22) : 1.0;
    const pos = customPos ?? this.pickSpawnPosition();
    const rig = createEnemyRig('boss', this.regionScene.textures.contactShadowMap, scale);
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
    });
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
        e.rig.bodyPivot.scale.setScalar(Math.max(0.01, 1 - progress * 0.7));
        if (e.deathTimer <= 0) {
          this.combatGroup.remove(e.rig.root);
          if (e.telegraphRing) this.combatGroup.remove(e.telegraphRing);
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

      // 受擊閃白恢復
      if (e.hitFlashTimer > 0) {
        e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
        const on = e.hitFlashTimer > 0;
        for (const m of e.rig.hitFlashMats) {
          m.emissive.setHex(on ? 0xffffff : 0x000000);
          m.emissiveIntensity = on ? 0.9 : 0;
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
        e.rig.bodyPivot.scale.y = 0.82 + frac * 0.28;
        if (e.telegraphRing) {
          (e.telegraphRing.material as THREE.MeshBasicMaterial).opacity = 0.35 + frac * 0.55;
        }
        if (e.windupTimer <= 0) {
          e.rig.bodyPivot.scale.y = 1;
          if (e.telegraphRing) {
            this.combatGroup.remove(e.telegraphRing);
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
          e.attackCooldown = e.archetype === 'boss' ? 2.8 : 3.4;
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

      e.gaitPhase += effSpeed * dt * 2.2;
      e.rig.bodyPivot.rotation.y = Math.atan2(nx, nz);
      e.rig.bodyPivot.position.y = Math.abs(Math.sin(e.gaitPhase)) * 0.08;
    }

    // 怪物間多輪實體互斥分離（嚴禁怪物彼此重疊穿模）
    const livingEnemies = this.enemies.filter((e) => !e.dying);
    const bodies = livingEnemies.map((e) => ({
      x: e.x,
      z: e.z,
      radius: e.radius,
      mass: e.archetype === 'boss' ? 10 : e.archetype === 'brute' ? 3.5 : 1,
    }));
    separateCircleBodies(bodies, 2);

    const obstacles = this.regionScene?.obstacles ?? [];
    const hw = (this.regionScene?.halfWidth ?? 22) + 2.2;
    const hd = (this.regionScene?.halfDepth ?? 22) + 2.2;

    for (let i = 0; i < livingEnemies.length; i++) {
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
      const mesh = new THREE.Mesh(_projGeo, new THREE.MeshBasicMaterial({ color: 0xa3e635 }));
      mesh.position.set(e.x, 1.2, e.z);
      mesh.scale.setScalar(1.2);
      this.combatGroup.add(mesh);
      this.projectiles.push({
        mesh,
        fromEnemy: true,
        x: e.x,
        y: 1.2,
        z: e.z,
        vx: (dx / len) * 12,
        vy: 0,
        vz: (dz / len) * 12,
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

        if (e.bossId === 'skeleton_warlord' && this.enemies.length < 32) {
          // 骨骸統領：安全點召喚骨骸近戰與遠程增援
          const pA = findSafeSpawnPoint(e.x + 2.6, e.z, 0.65, obstacles, hw, hd);
          const pB = findSafeSpawnPoint(e.x - 2.6, e.z, 0.65, obstacles, hw, hd);
          this.spawnInfected('swarmer', pA);
          this.spawnInfected('spitter', pB);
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
    const mesh = new THREE.Mesh(_projGeo, new THREE.MeshBasicMaterial({ color: colorHex }));
    mesh.position.set(boss.x, heightY, boss.z);
    mesh.scale.setScalar(radius * 2.1);
    this.combatGroup.add(mesh);
    this.projectiles.push({
      mesh,
      fromEnemy: true,
      x: boss.x,
      y: heightY,
      z: boss.z,
      vx: Math.cos(angle) * speed,
      vy: 0,
      vz: Math.sin(angle) * speed,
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
      equippedWeaponIds: this.profile.equippedWeaponIds,
      stats: this.stats,
      isBoss: e.archetype === 'boss',
    });

    e.hp -= hit.damage;
    this.damageDealt += hit.damage;
    e.hitFlashTimer = 0.055;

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
    this.particles.burst(e.x, 1.05, e.z, hit.isCrit ? 10 : 5, hit.isCrit ? 0xfbbf24 : 0xe2e8f0, 4.5, 0.14, 0.28, 9);

    if (e.hp <= 0) {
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
      this.combatGroup.remove(e.telegraphRing);
      e.telegraphRing = null;
    }
    e.rig.hpBarGroup.visible = false;

    this.kills += 1;
    this.hitstopTimer = Math.max(this.hitstopTimer, e.archetype === 'boss' ? 0.065 : 0.028);
    this.trauma = Math.min(1, this.trauma + (e.archetype === 'boss' ? 0.45 : 0.12));
    this.sound.playKill();
    this.particles.burst(e.x, 1.0, e.z, e.archetype === 'boss' ? 28 : 14, 0x84cc16, 6.2, 0.2, 0.48, 10);

    // 仲裁支援被動：擊殺回血 1%
    if (this.profile.activeClassId === 'arbiter_support') {
      this.hp = Math.min(this.maxHp, this.hp + this.maxHp * 0.01);
    }

    // 軟泥核心分裂機制（GDD 7.2.1.3）
    if (e.bossId === 'slime_core' && e.splitDepth < 3) {
      this.spawnBoss('slime_core', '軟泥核心（分裂）', e.splitDepth + 1, { x: e.x + 1.5, z: e.z });
      this.spawnBoss('slime_core', '軟泥核心（分裂）', e.splitDepth + 1, { x: e.x - 1.5, z: e.z });
    }

    // 掉落數據緩存、信用點與修復掉落（受長期樹修復掉落加成影響）
    this.spawnPickup('xp', e.x, e.z, e.xpValue);
    if (Math.random() < 0.45 || e.archetype === 'boss') {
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
      return;
    }

    if (res.thornsReflect > 0 && attacker && !attacker.dying) {
      attacker.hp -= res.thornsReflect;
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
    }

    if (this.hp <= 0) {
      // 永續模組「備用核心」每局一次免死（GDD 4.6.1.20）
      if (this.stats.hasBackupCore && !this.backupCoreUsed) {
        this.backupCoreUsed = true;
        this.hp = this.maxHp;
        this.invulnTimer = 3.0;
        this.particles.burst(this.px, 1.2, this.pz, 32, 0xfbbf24, 9, 0.28, 0.65, 5);
        for (const e of this.enemies) {
          if (!e.dying && Math.hypot(e.x - this.px, e.z - this.pz) < 12) {
            this.damageEnemy(e, 30 * 3, 'standard_blade', 65);
          }
        }
        return;
      }
      this.defeatBeatTimer = 0.55;
      this.emitSnapshot();
    }
  }

  private spawnPickup(kind: PickupEntity['kind'], x: number, z: number, value: number) {
    const geo = kind === 'xp' ? _pickupXpGeo : kind === 'cr' ? _pickupCrGeo : _pickupHeartGeo;
    const color = kind === 'xp' ? 0x38bdf8 : kind === 'cr' ? 0xf59e0b : 0x22c55e;
    const mesh = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.75,
        roughness: 0.25,
        metalness: 0.4,
      }),
    );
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
      p.mesh.position.set(p.x, p.y, p.z);
      if (p.boomerang) p.mesh.rotation.y += dt * 16;

      if (p.fromEnemy) {
        if (Math.hypot(this.px - p.x, this.pz - p.z) < p.radius + 0.7) {
          this.applyPlayerDamage(p.damage, null);
          this.particles.burst(p.x, 0.8, p.z, 8, 0xa3e635, 4, 0.14, 0.3, 8);
          this.combatGroup.remove(p.mesh);
          this.projectiles.splice(i, 1);
        }
        continue;
      }

      // 玩家投射物碰撞感染者
      let remove = false;
      for (const e of this.enemies) {
        if (e.dying || p.hitIds.has(e.id)) continue;
        if (Math.hypot(e.x - p.x, e.z - p.z) < e.radius + p.radius) {
          p.hitIds.add(e.id);
          if (p.aoeRadius > 0) {
            this.particles.burst(p.x, 0.8, p.z, 12, 0xf97316, 5.5, 0.18, 0.38, 8);
            for (const other of this.enemies) {
              if (!other.dying && Math.hypot(other.x - p.x, other.z - p.z) <= p.aoeRadius + other.radius) {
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
        z.mesh.geometry.dispose();
        (z.mesh.material as THREE.Material).dispose();
        this.zones.splice(i, 1);
        continue;
      }

      if (z.isMine) {
        const triggered = this.enemies.some((e) => !e.dying && Math.hypot(e.x - z.x, e.z - z.z) < 2.1);
        if (triggered) {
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
    const magnetRange = 6.2;
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.age += dt;
      pk.mesh.rotation.y += dt * 3.2;
      pk.mesh.position.y = 0.45 + Math.sin(pk.age * 4) * 0.12;

      const dx = this.px - pk.x;
      const dz = this.pz - pk.z;
      const dist = Math.hypot(dx, dz);
      if (dist < magnetRange) {
        const pull = 14 * dt;
        pk.x += (dx / (dist || 1)) * pull;
        pk.z += (dz / (dist || 1)) * pull;
        pk.mesh.position.x = pk.x;
        pk.mesh.position.z = pk.z;
      }

      if (dist < 1.05) {
        this.sound.playPickup();
        if (pk.kind === 'xp') {
          const gain = Math.round(pk.value * (1 + this.stats.cacheRecoveryPct / 100));
          this.xp += gain;
          if (this.xp >= this.xpToNext) {
            this.triggerLevelUp();
          }
        } else if (pk.kind === 'cr') {
          this.runCredits += pk.value;
        } else if (pk.kind === 'heart') {
          this.hp = Math.min(this.maxHp, this.hp + pk.value);
        }
        this.combatGroup.remove(pk.mesh);
        this.pickups.splice(i, 1);
      }
    }
  }

  private updateBeams(dt: number) {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      this.beams[i].life -= dt;
      if (this.beams[i].life <= 0) {
        this.combatGroup.remove(this.beams[i].line);
        this.beams[i].line.geometry.dispose();
        (this.beams[i].line.material as THREE.Material).dispose();
        this.beams.splice(i, 1);
      }
    }
  }

  private triggerLevelUp() {
    this.xp -= this.xpToNext;
    this.level += 1;
    this.xpToNext = Math.round(22 + this.level * 12 + Math.pow(this.level, 1.45) * 4);

    const rolled = rollModuleChoices({
      level: this.level,
      stats: this.stats,
      acquiredModules: this.acquiredModules,
      missesSinceAdvanced: this.missesSinceAdvanced,
      missesSinceElite: this.missesSinceElite,
    });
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
    if (this.rewardApplied) return;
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
    this.rewardSummary = {
      creditsEarned: totalCR,
      chestsEarned: rewards.chestsEarned,
      victory,
    };

    this.phase = victory ? 'victory' : 'gameover';
    this.input.clearAll();
    this.syncBodyState();
    this.onRunComplete({
      creditsEarned: totalCR,
      chestsEarned: rewards.chestsEarned,
      victory,
      kills: this.kills,
      wave: this.wave,
      regionId: this.currentRegion.id,
    });
    this.emitSnapshot();
  }

  private findNearestEnemy(maxRange: number): EnemyEntity | null {
    let best: EnemyEntity | null = null;
    let bestD = maxRange;
    for (const e of this.enemies) {
      if (e.dying) continue;
      const d = Math.hypot(e.x - this.px, e.z - this.pz);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    }
    return best;
  }

  private emitSnapshot() {
    const activeBoss = this.enemies.find((e) => !e.dying && e.archetype === 'boss');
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
      damageDealt: Math.round(this.damageDealt),
      damageTaken: Math.round(this.damageTaken),
      runCredits: this.runCredits,
      classSkillCooldown: Number(this.classSkillCooldown.toFixed(1)),
      classSkillMaxCooldown: cls.cooldownSec,
      bossActive: activeBoss
        ? {
            name: activeBoss.bossName ?? '區域首領',
            hp: Math.max(0, Math.round(activeBoss.hp)),
            maxHp: Math.round(activeBoss.maxHp),
          }
        : null,
      hazardWarning: this.hazardWarning,
      waveBanner: this.waveBanner,
      activeWeaponIds: this.profile.equippedWeaponIds,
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
    if (this.regionScene) this.regionScene.dispose();
    this.particles.dispose();
    this.bundle.dispose();
  }
}
