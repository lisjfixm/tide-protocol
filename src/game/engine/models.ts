/**
 * 《潮蝕協議》v1.6.0 精雕程序化 3D 模型建構器與物件池（底面中心歸零對齊地面）
 * - 圓角膠囊四肢與分層戰術裝甲（幸存者外觀隨職業與護甲稀有度聯動）
 * - 九大區域首領專屬造型（bossId 差異化骨架與發光特徵件）
 * - 敵人幾何體靜態快取＋EnemyRigPool 物件池（生怪 0 GC、零 GPU 幾何體洩漏）
 * - 場景掩體共用材質集（大幅降低材質數量與渲染狀態切換）
 */
import * as THREE from 'three';
import { RARITY_COLOR, type ElementType, type Rarity } from '../data/types';

export type EnemyArchetype = 'swarmer' | 'charger' | 'spitter' | 'brute' | 'boss';

export interface SurvivorRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  leftArm: THREE.Mesh;
  rightArm: THREE.Mesh;
  bladeRing: THREE.Group;
  auraDisc: THREE.Mesh;
  hitFlashMats: THREE.MeshStandardMaterial[];
}

export interface EnemyRig {
  archetype: EnemyArchetype;
  bossId?: string;
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  hitFlashMats: THREE.MeshStandardMaterial[];
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
  /** 僅釋放本實例獨有之材質（絕不釋放共用幾何體） */
  disposeUnique: () => void;
}

export interface ObstacleMaterialSet {
  concreteMat: THREE.MeshStandardMaterial;
  rustMetalMat: THREE.MeshStandardMaterial;
  darkSteelMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  hazardMat: THREE.MeshStandardMaterial;
  crystalMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

// ==================== 模組級共用幾何體快取（零重複配置、零 GPU 洩漏） ====================
const sharedShadowGeo = new THREE.CircleGeometry(1, 20);
sharedShadowGeo.rotateX(-Math.PI / 2);

const sharedHpBarBgGeo = new THREE.PlaneGeometry(1, 0.14);
const sharedHpBarFillGeo = new THREE.PlaneGeometry(0.96, 0.09);
const sharedHpBarBgMat = new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide });
const sharedHpBarFillMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide });

const sharedUnitBox = new THREE.BoxGeometry(1, 1, 1);
const sharedCapsuleLimb = new THREE.CapsuleGeometry(0.11, 0.42, 4, 8);
const sharedConeSpike = new THREE.ConeGeometry(0.12, 0.52, 6);
const sharedDodeca = new THREE.DodecahedronGeometry(0.32, 0);
const sharedOctaCore = new THREE.OctahedronGeometry(0.26, 0);
const sharedSphereDome = new THREE.SphereGeometry(0.92, 16, 12);
const sharedTentacle = new THREE.CylinderGeometry(0.08, 0.18, 1.35, 7);
const sharedWheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12);
sharedWheelGeo.rotateZ(Math.PI / 2);
const sharedPostGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6);
const sharedPlinthGeo = new THREE.CylinderGeometry(1.45, 1.75, 0.55, 7);
const sharedPipeGeo = new THREE.CylinderGeometry(0.16, 0.16, 4.2, 10);

const shadowMatCache = new WeakMap<THREE.Texture, THREE.MeshBasicMaterial>();

function getSharedShadowMat(shadowMap: THREE.Texture): THREE.MeshBasicMaterial {
  let mat = shadowMatCache.get(shadowMap);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      map: shadowMap,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
    });
    shadowMatCache.set(shadowMap, mat);
  }
  return mat;
}

function addContactShadow(parent: THREE.Group, radius: number, shadowMap: THREE.Texture) {
  const disc = new THREE.Mesh(sharedShadowGeo, getSharedShadowMat(shadowMap));
  disc.scale.setScalar(radius);
  disc.position.y = 0.025;
  parent.add(disc);
}

const ELEMENT_GLOW_HEX: Record<ElementType, number> = {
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

const CLASS_VISOR_HEX: Record<string, number> = {
  scavenger: 0x38bdf8,
  shade_runner: 0x22d3ee,
  wanderer_gunner: 0xfbbf24,
  resonance_adept: 0xc084fc,
  frame_operator: 0xf97316,
  arbiter_support: 0x84cc16,
};

/** 精雕圓角戰術裝甲「幸存者」模型（外觀即時聯動職業護目鏡與護甲稀有度色調） */
export function createSurvivorRig(
  shadowMap: THREE.Texture,
  activeClassId = 'scavenger',
  armorRarity?: Rarity,
  primaryElement?: ElementType,
): SurvivorRig {
  const root = new THREE.Group();
  addContactShadow(root, 0.95, shadowMap);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const visorHex = CLASS_VISOR_HEX[activeClassId] ?? 0x38bdf8;
  const accentHex = armorRarity ? new THREE.Color(RARITY_COLOR[armorRarity]).getHex() : 0xe0912a;

  const suitMat = new THREE.MeshStandardMaterial({ color: 0x242b33, roughness: 0.82, metalness: 0.18 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x62707d, roughness: 0.32, metalness: 0.74 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.38,
    roughness: 0.25,
    metalness: 0.52,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: visorHex,
    emissive: visorHex,
    emissiveIntensity: 1.25,
    roughness: 0.12,
    metalness: 0.85,
  });
  const packCoreMat = new THREE.MeshStandardMaterial({
    color: 0x84cc16,
    emissive: 0x65a30d,
    emissiveIntensity: 0.9,
    roughness: 0.2,
    metalness: 0.3,
  });

  // 圓角膠囊雙腿＋戰術護膝
  const leftLeg = new THREE.Mesh(sharedCapsuleLimb, suitMat);
  leftLeg.scale.set(1.05, 1.05, 1.05);
  leftLeg.position.set(-0.2, 0.38, 0);
  leftLeg.castShadow = true;
  bodyPivot.add(leftLeg);

  const rightLeg = new THREE.Mesh(sharedCapsuleLimb, suitMat);
  rightLeg.scale.set(1.05, 1.05, 1.05);
  rightLeg.position.set(0.2, 0.38, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(rightLeg);

  // 分層軀幹（腰帶＋上胸甲）
  const waist = new THREE.Mesh(sharedUnitBox, suitMat);
  waist.scale.set(0.56, 0.28, 0.36);
  waist.position.set(0, 0.82, 0);
  waist.castShadow = true;
  bodyPivot.add(waist);

  const chestPlate = new THREE.Mesh(sharedUnitBox, plateMat);
  chestPlate.scale.set(0.68, 0.56, 0.46);
  chestPlate.position.set(0, 1.2, 0.02);
  chestPlate.castShadow = true;
  bodyPivot.add(chestPlate);

  const chestStrip = new THREE.Mesh(sharedUnitBox, accentMat);
  chestStrip.scale.set(0.46, 0.1, 0.49);
  chestStrip.position.set(0, 1.24, 0.03);
  bodyPivot.add(chestStrip);

  // 不對稱斜面肩甲
  const leftPauldron = new THREE.Mesh(sharedUnitBox, accentMat);
  leftPauldron.scale.set(0.28, 0.24, 0.38);
  leftPauldron.position.set(-0.47, 1.38, 0);
  leftPauldron.rotation.z = 0.24;
  leftPauldron.castShadow = true;
  bodyPivot.add(leftPauldron);

  const rightPauldron = new THREE.Mesh(sharedUnitBox, plateMat);
  rightPauldron.scale.set(0.28, 0.24, 0.38);
  rightPauldron.position.set(0.47, 1.38, 0);
  rightPauldron.rotation.z = -0.24;
  rightPauldron.castShadow = true;
  bodyPivot.add(rightPauldron);

  // 圓角膠囊雙臂＋右手戰術武器骨架
  const leftArm = new THREE.Mesh(sharedCapsuleLimb, suitMat);
  leftArm.scale.set(0.88, 0.92, 0.88);
  leftArm.position.set(-0.46, 1.02, 0.04);
  leftArm.castShadow = true;
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Mesh(sharedCapsuleLimb, suitMat);
  rightArm.scale.set(0.88, 0.92, 0.88);
  rightArm.position.set(0.46, 1.02, 0.04);
  rightArm.castShadow = true;

  const weaponBarrel = new THREE.Mesh(sharedUnitBox, plateMat);
  weaponBarrel.scale.set(0.11, 0.13, 0.82);
  weaponBarrel.position.set(0.02, -0.22, 0.38);
  rightArm.add(weaponBarrel);

  const weaponGlowHex = primaryElement ? ELEMENT_GLOW_HEX[primaryElement] : accentHex;
  const weaponGlowMat = new THREE.MeshStandardMaterial({
    color: weaponGlowHex,
    emissive: weaponGlowHex,
    emissiveIntensity: 1.15,
    roughness: 0.2,
    metalness: 0.4,
  });
  const weaponTip = new THREE.Mesh(sharedUnitBox, weaponGlowMat);
  weaponTip.scale.set(0.08, 0.1, 0.3);
  weaponTip.position.set(0.02, -0.22, 0.82);
  rightArm.add(weaponTip);
  bodyPivot.add(rightArm);

  // 戰術頭盔＋頂脊＋職業色護目鏡
  const helmet = new THREE.Mesh(sharedUnitBox, plateMat);
  helmet.scale.set(0.46, 0.42, 0.48);
  helmet.position.set(0, 1.72, 0);
  helmet.castShadow = true;
  bodyPivot.add(helmet);

  const helmetCrest = new THREE.Mesh(sharedUnitBox, accentMat);
  helmetCrest.scale.set(0.12, 0.09, 0.44);
  helmetCrest.position.set(0, 1.95, -0.02);
  bodyPivot.add(helmetCrest);

  const visor = new THREE.Mesh(sharedUnitBox, visorMat);
  visor.scale.set(0.4, 0.14, 0.12);
  visor.position.set(0, 1.74, 0.22);
  bodyPivot.add(visor);

  // 背部潮蝕監測背包與發光核心
  const backpack = new THREE.Mesh(sharedUnitBox, plateMat);
  backpack.scale.set(0.46, 0.56, 0.24);
  backpack.position.set(0, 1.2, -0.3);
  backpack.castShadow = true;
  bodyPivot.add(backpack);

  const packCore = new THREE.Mesh(sharedOctaCore, packCoreMat);
  packCore.scale.set(0.45, 0.8, 0.45);
  packCore.position.set(0, 1.2, -0.44);
  bodyPivot.add(packCore);

  // 近戰短刃環繞特效群組
  const bladeRing = new THREE.Group();
  bladeRing.position.y = 1.05;
  const slashGeo = new THREE.RingGeometry(1.4, 2.2, 24, 1, -Math.PI * 0.4, Math.PI * 0.8);
  slashGeo.rotateX(-Math.PI / 2);
  const slashMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  bladeRing.add(new THREE.Mesh(slashGeo, slashMat));
  root.add(bladeRing);

  // 環繞力場光環
  const auraGeo = new THREE.RingGeometry(0.82, 1.0, 32);
  auraGeo.rotateX(-Math.PI / 2);
  const auraMat = new THREE.MeshBasicMaterial({
    color: 0xa855f7,
    transparent: true,
    opacity: 0.45,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const auraDisc = new THREE.Mesh(auraGeo, auraMat);
  auraDisc.position.y = 0.06;
  auraDisc.visible = false;
  root.add(auraDisc);

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    bladeRing,
    auraDisc,
    hitFlashMats: [suitMat, plateMat],
  };
}

const BOSS_PALETTE: Record<string, { skin: number; armor: number; glow: number }> = {
  husk_alpha: { skin: 0x482630, armor: 0x7c2d12, glow: 0xef4444 },
  skeleton_warlord: { skin: 0xd6d3d1, armor: 0x44403c, glow: 0xa855f7 },
  slime_core: { skin: 0x4d7c0f, armor: 0x365314, glow: 0xa3e635 },
  giant_ape: { skin: 0x451a03, armor: 0x92400e, glow: 0xf59e0b },
  frost_warlord: { skin: 0x1e3a5f, armor: 0x7dd3fc, glow: 0x38bdf8 },
  magma_matriarch: { skin: 0x3b1212, armor: 0x9a3412, glow: 0xf97316 },
  magma_overlord: { skin: 0x290e0e, armor: 0xb91c1c, glow: 0xfb923c },
  subsunken_sentinel: { skin: 0x164e63, armor: 0x334155, glow: 0x22d3ee },
  abyss_kraken: { skin: 0x2e1065, armor: 0x581c87, glow: 0xc084fc },
};

/** 建立四類感染者與九大區域首領多部件模型（全數複用靜態共用幾何體） */
export function createEnemyRig(
  archetype: EnemyArchetype,
  shadowMap: THREE.Texture,
  scale = 1,
  bossId?: string,
): EnemyRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const shadowR = archetype === 'boss' ? 2.1 : archetype === 'brute' ? 1.35 : 0.8;
  addContactShadow(root, shadowR * scale, shadowMap);

  const basePalette: Record<
    EnemyArchetype,
    { skin: number; armor: number; glow: number; h: number; w: number }
  > = {
    swarmer: { skin: 0x4d7c58, armor: 0x222c26, glow: 0xff3b3b, h: 1.05, w: 1.05 },
    charger: { skin: 0x9b3b3b, armor: 0x2d1616, glow: 0xf97316, h: 1.02, w: 0.92 },
    spitter: { skin: 0x5c7c3e, armor: 0x24331d, glow: 0xa3e635, h: 1.1, w: 1.18 },
    brute: { skin: 0x5a5055, armor: 0x7a8391, glow: 0xf59e0b, h: 1.5, w: 1.55 },
    boss: { skin: 0x482630, armor: 0x9a5b13, glow: 0xf43f5e, h: 2.3, w: 2.2 },
  };
  const cfg = { ...basePalette[archetype] };
  if (archetype === 'boss' && bossId && BOSS_PALETTE[bossId]) {
    cfg.skin = BOSS_PALETTE[bossId].skin;
    cfg.armor = BOSS_PALETTE[bossId].armor;
    cfg.glow = BOSS_PALETTE[bossId].glow;
  }

  const skinMat = new THREE.MeshStandardMaterial({
    color: cfg.skin,
    roughness: bossId === 'slime_core' ? 0.22 : 0.82,
    metalness: bossId === 'frost_warlord' ? 0.35 : 0.08,
    transparent: bossId === 'slime_core',
    opacity: bossId === 'slime_core' ? 0.82 : 1,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: cfg.armor,
    roughness: 0.36,
    metalness: 0.68,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: cfg.glow,
    emissive: cfg.glow,
    emissiveIntensity: 1.5,
    roughness: 0.18,
    metalness: 0.2,
  });

  // 圓角雙腿（具獨立參考供步態擺動）
  const leftLeg = new THREE.Mesh(sharedCapsuleLimb, armorMat);
  leftLeg.scale.set(0.95 * cfg.w, 0.9 * cfg.h, 0.95 * cfg.w);
  leftLeg.position.set(-0.18 * cfg.w, 0.31 * cfg.h, 0);
  bodyPivot.add(leftLeg);

  const rightLeg = new THREE.Mesh(sharedCapsuleLimb, armorMat);
  rightLeg.scale.set(0.95 * cfg.w, 0.9 * cfg.h, 0.95 * cfg.w);
  rightLeg.position.set(0.18 * cfg.w, 0.31 * cfg.h, 0);
  bodyPivot.add(rightLeg);

  // 軟泥核心專屬半透明凝膠球造型，其餘採駝背畸變人形骨架
  if (archetype === 'boss' && bossId === 'slime_core') {
    leftLeg.visible = false;
    rightLeg.visible = false;
    const dome = new THREE.Mesh(sharedSphereDome, skinMat);
    dome.scale.set(1.55, 1.25, 1.55);
    dome.position.set(0, 1.1, 0);
    dome.castShadow = true;
    bodyPivot.add(dome);

    const innerCore = new THREE.Mesh(sharedOctaCore, glowMat);
    innerCore.scale.setScalar(1.9);
    innerCore.position.set(0, 1.25, 0);
    bodyPivot.add(innerCore);
  } else {
    const torso = new THREE.Mesh(sharedUnitBox, skinMat);
    torso.scale.set(0.62 * cfg.w, 0.72 * cfg.h, 0.4 * cfg.w);
    torso.position.set(0, 0.94 * cfg.h, 0.05 * cfg.w);
    torso.rotation.x = archetype === 'charger' ? 0.34 : 0.16;
    torso.castShadow = archetype === 'boss' || archetype === 'brute';
    bodyPivot.add(torso);

    const head = new THREE.Mesh(sharedUnitBox, skinMat);
    head.scale.set(0.4 * cfg.w, 0.38 * cfg.h, 0.4 * cfg.w);
    head.position.set(0, 1.48 * cfg.h, 0.14 * cfg.w);
    bodyPivot.add(head);

    const eyes = new THREE.Mesh(sharedUnitBox, glowMat);
    eyes.scale.set(0.28 * cfg.w, 0.08 * cfg.h, 0.1 * cfg.w);
    eyes.position.set(0, 1.51 * cfg.h, 0.33 * cfg.w);
    bodyPivot.add(eyes);
  }

  // 前伸圓角雙臂
  const leftArm = new THREE.Mesh(sharedCapsuleLimb, skinMat);
  leftArm.scale.set(0.82 * cfg.w, 0.95 * cfg.h, 0.82 * cfg.w);
  leftArm.position.set(-0.44 * cfg.w, 1.04 * cfg.h, 0.22 * cfg.w);
  leftArm.rotation.x = -Math.PI * 0.35;
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Mesh(sharedCapsuleLimb, skinMat);
  rightArm.scale.set(0.82 * cfg.w, 0.95 * cfg.h, 0.82 * cfg.w);
  rightArm.position.set(0.44 * cfg.w, 1.04 * cfg.h, 0.22 * cfg.w);
  rightArm.rotation.x = -Math.PI * 0.35;
  bodyPivot.add(rightArm);

  // 原型與九大首領專屬辨識部件
  if (archetype === 'spitter') {
    const sac1 = new THREE.Mesh(sharedDodeca, glowMat);
    sac1.position.set(0, 1.15, -0.26);
    bodyPivot.add(sac1);
    const sac2 = new THREE.Mesh(sharedDodeca, glowMat);
    sac2.scale.setScalar(0.62);
    sac2.position.set(0.22, 1.3, -0.16);
    bodyPivot.add(sac2);
  } else if (archetype === 'charger') {
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(sharedConeSpike, glowMat);
      sp.scale.setScalar(0.85);
      sp.position.set(0, 0.85 + i * 0.22, -0.25);
      sp.rotation.x = -0.88;
      bodyPivot.add(sp);
    }
  } else if (archetype === 'brute' || (archetype === 'boss' && bossId !== 'slime_core')) {
    const shoulderL = new THREE.Mesh(sharedUnitBox, armorMat);
    shoulderL.scale.set(0.44 * cfg.w, 0.32 * cfg.h, 0.46 * cfg.w);
    shoulderL.position.set(-0.48 * cfg.w, 1.24 * cfg.h, 0.04);
    bodyPivot.add(shoulderL);

    const shoulderR = new THREE.Mesh(sharedUnitBox, armorMat);
    shoulderR.scale.set(0.44 * cfg.w, 0.32 * cfg.h, 0.46 * cfg.w);
    shoulderR.position.set(0.48 * cfg.w, 1.24 * cfg.h, 0.04);
    bodyPivot.add(shoulderR);

    const core = new THREE.Mesh(sharedOctaCore, glowMat);
    core.scale.setScalar(0.95 * cfg.w);
    core.position.set(0, 1.0 * cfg.h, 0.27 * cfg.w);
    bodyPivot.add(core);

    if (archetype === 'boss') {
      if (bossId === 'abyss_kraken') {
        for (let k = 0; k < 6; k++) {
          const a = (k / 6) * Math.PI * 2;
          const t = new THREE.Mesh(sharedTentacle, glowMat);
          t.position.set(Math.cos(a) * 1.15, 0.75, Math.sin(a) * 1.15);
          t.rotation.z = Math.cos(a) * 0.45;
          t.rotation.x = Math.sin(a) * 0.45;
          bodyPivot.add(t);
        }
      } else if (bossId === 'frost_warlord' || bossId === 'skeleton_warlord') {
        for (let k = -1; k <= 1; k++) {
          const crown = new THREE.Mesh(sharedConeSpike, glowMat);
          crown.scale.set(1.2, 1.7, 1.2);
          crown.position.set(k * 0.34, 1.85 * cfg.h, 0.14);
          crown.rotation.z = -k * 0.25;
          bodyPivot.add(crown);
        }
      } else if (bossId === 'subsunken_sentinel') {
        const dome = new THREE.Mesh(sharedSphereDome, armorMat);
        dome.scale.set(0.65, 0.65, 0.65);
        dome.position.set(0, 1.56 * cfg.h, 0.1);
        bodyPivot.add(dome);
      } else {
        const hornL = new THREE.Mesh(sharedConeSpike, armorMat);
        hornL.scale.set(1.4, 1.8, 1.4);
        hornL.position.set(-0.46, 1.82 * cfg.h, 0.14);
        hornL.rotation.z = 0.35;
        bodyPivot.add(hornL);

        const hornR = new THREE.Mesh(sharedConeSpike, armorMat);
        hornR.scale.set(1.4, 1.8, 1.4);
        hornR.position.set(0.46, 1.82 * cfg.h, 0.14);
        hornR.rotation.z = -0.35;
        bodyPivot.add(hornR);
      }
    }
  }

  bodyPivot.scale.setScalar(scale);

  // 世界空間血條（共用幾何體與材質）
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 1.94 * cfg.h * scale, 0);
  hpBarGroup.visible = false;

  const barScaleX = archetype === 'boss' ? 2.6 : 1.05;
  const barBg = new THREE.Mesh(sharedHpBarBgGeo, sharedHpBarBgMat);
  barBg.scale.x = barScaleX;
  hpBarGroup.add(barBg);

  const hpBarFill = new THREE.Mesh(sharedHpBarFillGeo, sharedHpBarFillMat);
  hpBarFill.scale.x = barScaleX;
  hpBarFill.position.z = 0.01;
  hpBarGroup.add(hpBarFill);
  root.add(hpBarGroup);

  return {
    archetype,
    bossId,
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    hitFlashMats: [skinMat, armorMat],
    hpBarFill,
    hpBarGroup,
    disposeUnique: () => {
      skinMat.dispose();
      armorMat.dispose();
      glowMat.dispose();
    },
  };
}

/** 敵人模型物件池（常規四類感染者死亡歸還複用，消除 0 GC 與材質重複建立） */
export class EnemyRigPool {
  private buckets: Record<string, EnemyRig[]> = {};

  public acquire(
    archetype: EnemyArchetype,
    shadowMap: THREE.Texture,
    scale = 1,
    bossId?: string,
  ): EnemyRig {
    // 首領採專屬造型不混入常規池
    if (archetype === 'boss') {
      return createEnemyRig('boss', shadowMap, scale, bossId);
    }
    const list = this.buckets[archetype];
    const reused = list?.pop();
    if (reused) {
      reused.root.visible = true;
      reused.root.scale.setScalar(1);
      reused.bodyPivot.rotation.set(0, 0, 0);
      reused.bodyPivot.position.set(0, 0, 0);
      reused.bodyPivot.scale.setScalar(scale);
      reused.leftLeg.rotation.set(0, 0, 0);
      reused.rightLeg.rotation.set(0, 0, 0);
      reused.leftArm.rotation.set(-Math.PI * 0.35, 0, 0);
      reused.rightArm.rotation.set(-Math.PI * 0.35, 0, 0);
      reused.hpBarGroup.visible = false;
      reused.hpBarFill.scale.x = 1.05;
      for (const m of reused.hitFlashMats) {
        m.emissive.setHex(0x000000);
        m.emissiveIntensity = 0;
      }
      return reused;
    }
    return createEnemyRig(archetype, shadowMap, scale);
  }

  public release(rig: EnemyRig) {
    if (rig.archetype === 'boss') {
      rig.disposeUnique();
      return;
    }
    rig.root.visible = false;
    const list = this.buckets[rig.archetype] ?? (this.buckets[rig.archetype] = []);
    if (list.length < 48) {
      list.push(rig);
    } else {
      rig.disposeUnique();
    }
  }

  public disposeAll() {
    for (const list of Object.values(this.buckets)) {
      for (const rig of list) rig.disposeUnique();
    }
    this.buckets = {};
  }
}

/** 建立單一戰區共用之 6 組掩體材質（取代每座掩體各自新建材質） */
export function createObstacleMaterialSet(
  hazardMap: THREE.Texture,
  accentHex: string,
): ObstacleMaterialSet {
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x5c636a, roughness: 0.88, metalness: 0.06 });
  const rustMetalMat = new THREE.MeshStandardMaterial({ color: 0x6b4738, roughness: 0.56, metalness: 0.58 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x262c33, roughness: 0.42, metalness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.85 });
  const hazardMat = new THREE.MeshStandardMaterial({ map: hazardMap, color: 0xffffff, roughness: 0.65, metalness: 0.15 });
  const crystalMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.55,
    roughness: 0.18,
    metalness: 0.35,
  });

  return {
    concreteMat,
    rustMetalMat,
    darkSteelMat,
    glassMat,
    hazardMat,
    crystalMat,
    dispose: () => {
      concreteMat.dispose();
      rustMetalMat.dispose();
      darkSteelMat.dispose();
      glassMat.dispose();
      hazardMat.dispose();
      crystalMat.dispose();
    },
  };
}

/** 建構複合廢墟場景掩體（全面複用共用材質與共用單位幾何體） */
export function createObstacleProp(
  kind: 'wreck_car' | 'barrier' | 'ruin_wall' | 'pillar' | 'crystal',
  hazardMap: THREE.Texture,
  accentHex: string,
  sharedMats?: ObstacleMaterialSet,
): { group: THREE.Group; halfW: number; halfD: number } {
  const group = new THREE.Group();
  const mats = sharedMats ?? createObstacleMaterialSet(hazardMap, accentHex);
  const { concreteMat, rustMetalMat, darkSteelMat, glassMat, hazardMat, crystalMat } = mats;

  if (kind === 'wreck_car') {
    const chassis = new THREE.Mesh(sharedUnitBox, rustMetalMat);
    chassis.scale.set(2.1, 0.72, 4.2);
    chassis.position.y = 0.68;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    group.add(chassis);

    const cabin = new THREE.Mesh(sharedUnitBox, darkSteelMat);
    cabin.scale.set(1.82, 0.62, 2.05);
    cabin.position.set(0, 1.32, -0.15);
    cabin.castShadow = true;
    group.add(cabin);

    const windshield = new THREE.Mesh(sharedUnitBox, glassMat);
    windshield.scale.set(1.66, 0.44, 0.12);
    windshield.position.set(0, 1.32, 0.88);
    windshield.rotation.x = -0.3;
    group.add(windshield);

    for (const [wx, wz] of [[-1.02, 1.25], [1.02, 1.25], [-1.02, -1.25], [1.02, -1.25]]) {
      const wheel = new THREE.Mesh(sharedWheelGeo, darkSteelMat);
      wheel.position.set(wx, 0.36, wz);
      group.add(wheel);
    }

    const bumper = new THREE.Mesh(sharedUnitBox, hazardMat);
    bumper.scale.set(2.15, 0.22, 0.28);
    bumper.position.set(0, 0.42, 2.15);
    group.add(bumper);

    return { group, halfW: 1.2, halfD: 2.25 };
  }

  if (kind === 'barrier') {
    const base = new THREE.Mesh(sharedUnitBox, concreteMat);
    base.scale.set(3.4, 0.42, 1.15);
    base.position.y = 0.21;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const upper = new THREE.Mesh(sharedUnitBox, concreteMat);
    upper.scale.set(3.32, 0.72, 0.66);
    upper.position.y = 0.76;
    upper.castShadow = true;
    group.add(upper);

    const strip = new THREE.Mesh(sharedUnitBox, hazardMat);
    strip.scale.set(3.36, 0.24, 0.7);
    strip.position.y = 0.94;
    group.add(strip);

    for (const px of [-1.2, 1.2]) {
      const post = new THREE.Mesh(sharedPostGeo, darkSteelMat);
      post.position.set(px, 1.32, 0);
      group.add(post);
    }

    return { group, halfW: 1.75, halfD: 0.65 };
  }

  if (kind === 'ruin_wall') {
    const wall = new THREE.Mesh(sharedUnitBox, concreteMat);
    wall.scale.set(4.2, 2.2, 0.85);
    wall.position.y = 1.1;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    const cap = new THREE.Mesh(sharedUnitBox, concreteMat);
    cap.scale.set(2.6, 0.75, 0.82);
    cap.position.set(-0.6, 2.45, 0);
    cap.castShadow = true;
    group.add(cap);

    const rubble = new THREE.Mesh(sharedUnitBox, rustMetalMat);
    rubble.scale.set(1.5, 0.55, 1.2);
    rubble.position.set(1.4, 0.275, 0.42);
    rubble.rotation.y = 0.35;
    group.add(rubble);

    const beam = new THREE.Mesh(sharedUnitBox, darkSteelMat);
    beam.scale.set(0.16, 1.5, 0.16);
    beam.position.set(1.1, 2.4, 0);
    beam.rotation.z = -0.32;
    group.add(beam);

    return { group, halfW: 2.15, halfD: 0.62 };
  }

  if (kind === 'crystal') {
    const plinth = new THREE.Mesh(sharedPlinthGeo, concreteMat);
    plinth.position.y = 0.275;
    plinth.receiveShadow = true;
    group.add(plinth);

    const spireMain = new THREE.Mesh(sharedConeSpike, crystalMat);
    spireMain.scale.set(5.5, 6.8, 5.5);
    spireMain.position.set(0, 2.1, 0);
    spireMain.castShadow = true;
    group.add(spireMain);

    const spireA = new THREE.Mesh(sharedConeSpike, crystalMat);
    spireA.scale.set(3.4, 4.5, 3.4);
    spireA.position.set(0.62, 1.35, 0.3);
    spireA.rotation.z = -0.32;
    group.add(spireA);

    const spireB = new THREE.Mesh(sharedConeSpike, crystalMat);
    spireB.scale.set(2.9, 3.6, 2.9);
    spireB.position.set(-0.55, 1.1, -0.35);
    spireB.rotation.z = 0.38;
    group.add(spireB);

    return { group, halfW: 1.45, halfD: 1.45 };
  }

  // pillar
  const colBase = new THREE.Mesh(sharedUnitBox, concreteMat);
  colBase.scale.set(1.9, 0.45, 1.9);
  colBase.position.y = 0.225;
  colBase.receiveShadow = true;
  group.add(colBase);

  const colShaft = new THREE.Mesh(sharedUnitBox, concreteMat);
  colShaft.scale.set(1.42, 4.4, 1.42);
  colShaft.position.y = 2.6;
  colShaft.castShadow = true;
  colShaft.receiveShadow = true;
  group.add(colShaft);

  const band = new THREE.Mesh(sharedUnitBox, hazardMat);
  band.scale.set(1.5, 0.45, 1.5);
  band.position.y = 1.4;
  group.add(band);

  const pipe = new THREE.Mesh(sharedPipeGeo, rustMetalMat);
  pipe.position.set(0.82, 2.3, 0);
  group.add(pipe);

  return { group, halfW: 1.0, halfD: 1.0 };
}
