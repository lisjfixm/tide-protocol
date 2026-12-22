/**
 * 《潮蝕協議》v2.0.0 AAA 精雕程序化 3D 模型庫與物件池（底面中心歸零對齊地面）
 * - 全面採用倒角 ExtrudeGeometry、旋轉車削 LatheGeometry 與曲面管線 TubeGeometry 建構複合 10–24 部件模型
 * - 零扁平方塊玩具感：幸存者具分層彈道頭盔、弧面清漆護目鏡、斜角胸甲、關節護腿、外骨骼背包導管與複合脈衝步槍
 * - 四類感染者＋九大區域首領具解剖學駝背軀幹、肋骨脊刺、異化頭顱／下顎與三爪前肢，並套用生物肌理與裝甲 PBR 貼圖
 * - 戰場掩體升級為流線裝甲 SUV 殘骸、斜坡式紐澤西混凝土護欄、斷裂鋼筋混凝土廢牆、八角高架橋墩與六角稜柱晶簇
 * - 維持模組級共用幾何體快取＋EnemyRigPool 物件池＋ObstacleMaterialSet 共用材質集（零 GC、零 GPU 洩漏）
 */
import * as THREE from 'three';
import { RARITY_COLOR, type ElementType, type Rarity } from '../data/types';
import { createSharedModelPbrTextures, type SharedModelPbrTextures } from './textures';

export type EnemyArchetype = 'swarmer' | 'charger' | 'spitter' | 'brute' | 'boss';

export interface SurvivorRig {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  bladeRing: THREE.Group;
  auraDisc: THREE.Mesh;
  hitFlashMats: THREE.MeshStandardMaterial[];
  /** 發光核心材質（背包核心／武器輝光／面罩），由引擎驅動呼吸脈動 */
  coreMats: { mat: THREE.MeshStandardMaterial; base: number; amp: number; speed: number }[];
  /** 槍口火光（開火時短暫顯示，掛在步槍槍口） */
  muzzleFlash: THREE.Mesh;
  /** 僅釋放本實例獨有材質與環繞特效幾何（絕不釋放模組級共用幾何） */
  disposeUnique: () => void;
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
  /** 眼窩／胸腔核心發光材質，由引擎驅動呼吸脈動（狂暴時加劇） */
  glowMat: THREE.MeshStandardMaterial;
  /** 原型專屬發光件（如噴吐者酸囊）的脈動參數表，可選 */
  pulseMats?: { mat: THREE.MeshStandardMaterial; base: number; amp: number; speed: number }[];
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
  /** 僅釋放本實例獨有之材質（絕不釋放共用幾何體） */
  disposeUnique: () => void;
}

export interface ObstacleMaterialSet {
  concreteMat: THREE.MeshStandardMaterial;
  rustMetalMat: THREE.MeshStandardMaterial;
  darkSteelMat: THREE.MeshStandardMaterial;
  rubberMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshPhysicalMaterial;
  hazardMat: THREE.MeshStandardMaterial;
  beaconMat: THREE.MeshStandardMaterial;
  taillightMat: THREE.MeshStandardMaterial;
  crystalMat: THREE.MeshPhysicalMaterial;
  dispose: () => void;
}

// ==================== 惰性共用 PBR 紋理單例（相容 Node 單元測試無 DOM 環境） ====================
let cachedModelPbr: SharedModelPbrTextures | null = null;
function getModelPbr(): SharedModelPbrTextures | null {
  if (typeof document === 'undefined') return null;
  if (!cachedModelPbr) {
    cachedModelPbr = createSharedModelPbrTextures();
  }
  return cachedModelPbr;
}

// ==================== 精雕程序化幾何體建構輔助器（僅於模組載入時建立一次） ====================

function buildChestPlateGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.24, -0.24);
  s.lineTo(0.24, -0.24);
  s.lineTo(0.35, 0.08);
  s.lineTo(0.28, 0.28);
  s.lineTo(0.11, 0.30);
  s.lineTo(0.0, 0.24);
  s.lineTo(-0.11, 0.30);
  s.lineTo(-0.28, 0.28);
  s.lineTo(-0.35, 0.08);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.045,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function buildPauldronGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.15, -0.10);
  s.lineTo(0.16, -0.06);
  s.lineTo(0.19, 0.11);
  s.lineTo(0.04, 0.17);
  s.lineTo(-0.14, 0.12);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.28,
    bevelEnabled: true,
    bevelThickness: 0.04,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function buildHelmetDomeGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0.26),
    new THREE.Vector2(0.12, 0.25),
    new THREE.Vector2(0.21, 0.20),
    new THREE.Vector2(0.255, 0.11),
    new THREE.Vector2(0.265, 0.01),
    new THREE.Vector2(0.245, -0.10),
    new THREE.Vector2(0.19, -0.17),
    new THREE.Vector2(0.12, -0.19),
  ];
  return new THREE.LatheGeometry(pts, 18);
}

function buildVisorGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.20, -0.045);
  s.lineTo(0.0, -0.072);
  s.lineTo(0.20, -0.045);
  s.lineTo(0.22, 0.048);
  s.lineTo(0.0, 0.068);
  s.lineTo(-0.22, 0.048);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.018,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function buildRifleReceiverGeo(): THREE.ExtrudeGeometry {
  // 側面輪廓（Z 為槍口方向，Y 為上下高度），擠出後繞 Y 軸轉正
  const s = new THREE.Shape();
  s.moveTo(-0.34, -0.07); // 槍托底
  s.lineTo(-0.34, 0.08);  // 槍托頂
  s.lineTo(-0.14, 0.06);  // 握把背
  s.lineTo(-0.08, 0.10);  // 上機匣
  s.lineTo(0.46, 0.10);   // 護木前端
  s.lineTo(0.50, 0.04);   // 導氣口斜角
  s.lineTo(0.46, -0.04);  // 下護木
  s.lineTo(0.08, -0.04);
  s.lineTo(0.04, -0.12);  // 彈匣井
  s.lineTo(-0.06, -0.12);
  s.lineTo(-0.10, -0.03);
  s.lineTo(-0.20, -0.03);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 1,
  });
  geo.center();
  geo.rotateY(-Math.PI / 2); // 讓 +X 轉為 +Z 指向槍口前方
  return geo;
}

function buildOrganicTorsoGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.001, -0.38),
    new THREE.Vector2(0.18, -0.35),
    new THREE.Vector2(0.21, -0.16), // 腰部收窄
    new THREE.Vector2(0.28, 0.04),  // 下胸廓
    new THREE.Vector2(0.35, 0.22),  // 寬厚上背
    new THREE.Vector2(0.30, 0.34),  // 肩線
    new THREE.Vector2(0.14, 0.40),  // 頸基
    new THREE.Vector2(0.001, 0.41),
  ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.scale(1.0, 1.0, 0.72); // 前後略扁更符合人形解剖比例
  return geo;
}

function buildCurvedHornGeo(): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.08, 0.22, 0.04),
    new THREE.Vector3(0.12, 0.46, 0.14),
    new THREE.Vector3(0.05, 0.68, 0.24),
  ]);
  return new THREE.TubeGeometry(curve, 10, 0.065, 7, false);
}

function buildCurvedRibGeo(): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, -0.16),
    new THREE.Vector3(0.24, -0.02, -0.08),
    new THREE.Vector3(0.29, -0.05, 0.08),
    new THREE.Vector3(0.14, -0.07, 0.19),
  ]);
  return new THREE.TubeGeometry(curve, 8, 0.026, 6, false);
}

function buildSinuousTentacleGeo(): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.26, -0.18, 0.18),
    new THREE.Vector3(0.58, 0.04, 0.10),
    new THREE.Vector3(0.86, 0.36, -0.12),
    new THREE.Vector3(1.06, 0.68, -0.04),
  ]);
  return new THREE.TubeGeometry(curve, 14, 0.095, 7, false);
}

function buildConduitHoseGeo(): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.22, -0.22),
    new THREE.Vector3(0.18, 0.18, -0.26),
    new THREE.Vector3(0.24, 0.02, -0.14),
    new THREE.Vector3(0.16, -0.12, 0.02),
  ]);
  return new THREE.TubeGeometry(curve, 10, 0.028, 6, false);
}

/** 流線裝甲 SUV／轎車車體側面輪廓（含斜引擎蓋、擋風玻璃坡度、車頂與後廂倒角） */
function buildCarBodyGeo(): THREE.ExtrudeGeometry {
  // 2D X 軸將旋轉為車輛前後軸 Z（+X -> +Z 車頭），Y 軸為高度
  const s = new THREE.Shape();
  s.moveTo(-2.12, 0.32); // 後保險桿下緣
  s.lineTo(2.14, 0.32);  // 前底盤
  s.lineTo(2.18, 0.64);  // 前水箱護罩立面
  s.lineTo(2.04, 0.92);  // 前引擎蓋轉折
  s.lineTo(1.02, 1.02);  // 擋風玻璃下緣
  s.lineTo(0.46, 1.62);  // A 柱斜上
  s.lineTo(-1.08, 1.60); // 車頂
  s.lineTo(-1.66, 1.06); // C 柱斜下
  s.lineTo(-2.10, 0.96); // 後廂上緣
  s.lineTo(-2.16, 0.56); // 車尾立面
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 1.84,
    bevelEnabled: true,
    bevelThickness: 0.11,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  // 置中 X 寬度（原深度在 Z），保留 Y 高度落地對齊
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  const midZ = (bb.min.z + bb.max.z) / 2;
  const midX = (bb.min.x + bb.max.x) / 2;
  geo.translate(-midX, 0, -midZ);
  geo.rotateY(-Math.PI / 2); // 車頭面向 +Z
  return geo;
}

/** 正統梯形斜坡紐澤西混凝土路障截面（寬底座＋斜坡腰線＋窄頂冠＋倒角） */
function buildJerseyBarrierGeo(): THREE.ExtrudeGeometry {
  // 2D 截面為 Z-Y 平面，擠出沿 X 長度 3.3m
  const s = new THREE.Shape();
  s.moveTo(-0.56, 0.0);
  s.lineTo(0.56, 0.0);
  s.lineTo(0.54, 0.18);
  s.lineTo(0.32, 0.42);
  s.lineTo(0.22, 1.10);
  s.lineTo(-0.22, 1.10);
  s.lineTo(-0.32, 0.42);
  s.lineTo(-0.54, 0.18);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 3.3,
    bevelEnabled: true,
    bevelThickness: 0.045,
    bevelSize: 0.035,
    bevelSegments: 2,
  });
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.translate(0, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  geo.rotateY(Math.PI / 2); // 讓長軸沿 X
  return geo;
}

/** 斷裂鋼筋混凝土廢墟牆體（不規則碎裂頂緣輪廓＋倒角） */
function buildRuinWallGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-2.1, 0.0);
  s.lineTo(2.1, 0.0);
  s.lineTo(2.05, 1.42);
  s.lineTo(1.52, 1.68);
  s.lineTo(1.08, 2.28);
  s.lineTo(0.42, 2.12);
  s.lineTo(-0.18, 2.74);
  s.lineTo(-0.96, 2.86);
  s.lineTo(-1.44, 2.38);
  s.lineTo(-2.06, 2.15);
  s.closePath();

  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.72,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.translate(0, -bb.min.y, -(bb.min.z + bb.max.z) / 2);
  return geo;
}

/** 六角稜柱異化生物晶體（寬底切面＋銳利金字塔尖端） */
function buildCrystalPrismGeo(): THREE.LatheGeometry {
  const pts = [
    new THREE.Vector2(0.001, 0.0),
    new THREE.Vector2(0.36, 0.0),
    new THREE.Vector2(0.42, 0.35),
    new THREE.Vector2(0.34, 1.65),
    new THREE.Vector2(0.18, 2.25),
    new THREE.Vector2(0.001, 2.75),
  ];
  return new THREE.LatheGeometry(pts, 6);
}

/** 扭曲外露建築鋼筋 */
function buildBentRebarGeo(): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0.06, 0.42, 0.04),
    new THREE.Vector3(-0.08, 0.85, 0.12),
    new THREE.Vector3(-0.22, 1.12, 0.24),
  ]);
  return new THREE.TubeGeometry(curve, 10, 0.028, 6, false);
}

/** 工業高架橋墩附掛彎折管線 */
function buildPillarConduitGeo(): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0.35, 0),
    new THREE.Vector3(0.12, 0.55, 0),
    new THREE.Vector3(0.14, 3.65, 0),
    new THREE.Vector3(0.0, 4.05, 0),
  ]);
  return new THREE.TubeGeometry(curve, 14, 0.075, 8, false);
}

/** 輪胎與凹陷輪框（車削旋轉體） */
function buildTireGeo(): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(0.40, 0.40, 0.30, 16);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

function buildRimGeo(): THREE.CylinderGeometry {
  const geo = new THREE.CylinderGeometry(0.24, 0.24, 0.33, 10);
  geo.rotateZ(Math.PI / 2);
  return geo;
}

/** 護腿脛甲（微收窄圓柱） */
function buildGreaveGeo(): THREE.CylinderGeometry {
  return new THREE.CylinderGeometry(0.105, 0.082, 0.38, 10);
}

/** 戰術重靴（倒角底座） */
function buildBootGeo(): THREE.ExtrudeGeometry {
  const s = new THREE.Shape();
  s.moveTo(-0.095, -0.11);
  s.lineTo(0.095, -0.11);
  s.lineTo(0.10, 0.14);
  s.lineTo(0.06, 0.19);
  s.lineTo(-0.06, 0.19);
  s.lineTo(-0.10, 0.14);
  s.closePath();
  const geo = new THREE.ExtrudeGeometry(s, {
    depth: 0.11,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.015,
    bevelSegments: 1,
  });
  geo.rotateX(Math.PI / 2);
  geo.computeBoundingBox();
  const bb = geo.boundingBox!;
  geo.translate(0, -bb.min.y, 0);
  return geo;
}

// ==================== 模組級共用幾何體快取（零重複配置、零 GPU 洩漏） ====================
const sharedShadowGeo = new THREE.CircleGeometry(1, 24);
sharedShadowGeo.rotateX(-Math.PI / 2);

const sharedHpBarBgGeo = new THREE.PlaneGeometry(1, 0.14);
const sharedHpBarFillGeo = new THREE.PlaneGeometry(0.96, 0.09);
const sharedHpBarBgMat = new THREE.MeshBasicMaterial({ color: 0x0b111b, side: THREE.DoubleSide });
const sharedHpBarFillMat = new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide });

const sharedUnitBox = new THREE.BoxGeometry(1, 1, 1);
const sharedCapsuleLimb = new THREE.CapsuleGeometry(0.095, 0.34, 4, 10);
const sharedTaperedLimb = new THREE.CylinderGeometry(0.09, 0.058, 0.44, 9);
const sharedClawGeo = new THREE.ConeGeometry(0.032, 0.24, 5);
sharedClawGeo.rotateX(Math.PI / 2);
const sharedConeSpike = new THREE.ConeGeometry(0.11, 0.48, 6);
const sharedDodeca = new THREE.DodecahedronGeometry(0.32, 0);
const sharedOctaCore = new THREE.OctahedronGeometry(0.24, 0);
const sharedSphereSmooth = new THREE.SphereGeometry(0.5, 16, 12);
const sharedCylinderUnit = new THREE.CylinderGeometry(0.5, 0.5, 1, 12);
const sharedOctPillarShaft = new THREE.CylinderGeometry(0.76, 0.82, 4.35, 8);
const sharedOctPlinthGeo = new THREE.CylinderGeometry(1.12, 1.24, 0.46, 8);
const sharedOctCapitalGeo = new THREE.CylinderGeometry(1.16, 0.84, 0.48, 8);
const sharedBasaltPlinthGeo = new THREE.CylinderGeometry(1.38, 1.72, 0.52, 7);

// 精雕複合幾何體快取
const sharedChestPlateGeo = buildChestPlateGeo();
const sharedPauldronGeo = buildPauldronGeo();
const sharedHelmetDomeGeo = buildHelmetDomeGeo();
const sharedVisorGeo = buildVisorGeo();
const sharedRifleReceiverGeo = buildRifleReceiverGeo();
const sharedOrganicTorsoGeo = buildOrganicTorsoGeo();
const sharedCurvedHornGeo = buildCurvedHornGeo();
const sharedCurvedRibGeo = buildCurvedRibGeo();
const sharedSinuousTentacleGeo = buildSinuousTentacleGeo();
const sharedConduitHoseGeo = buildConduitHoseGeo();
const sharedCarBodyGeo = buildCarBodyGeo();
const sharedJerseyBarrierGeo = buildJerseyBarrierGeo();
const sharedRuinWallGeo = buildRuinWallGeo();
const sharedCrystalPrismGeo = buildCrystalPrismGeo();
const sharedBentRebarGeo = buildBentRebarGeo();
const sharedPillarConduitGeo = buildPillarConduitGeo();
const sharedTireGeo = buildTireGeo();
const sharedRimGeo = buildRimGeo();
const sharedGreaveGeo = buildGreaveGeo();
const sharedBootGeo = buildBootGeo();

const shadowMatCache = new WeakMap<THREE.Texture, THREE.MeshBasicMaterial>();

function getSharedShadowMat(shadowMap: THREE.Texture): THREE.MeshBasicMaterial {
  let mat = shadowMatCache.get(shadowMap);
  if (!mat) {
    mat = new THREE.MeshBasicMaterial({
      map: shadowMap,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    shadowMatCache.set(shadowMap, mat);
  }
  return mat;
}

function addContactShadow(parent: THREE.Group, radius: number, shadowMap: THREE.Texture) {
  const disc = new THREE.Mesh(sharedShadowGeo, getSharedShadowMat(shadowMap));
  disc.scale.setScalar(radius);
  disc.position.y = 0.02;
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

/** 建構幸存者單側關節腿部（髖關節為軸心，含大腿護甲＋膝蓋護盾＋車削脛甲＋重型作戰靴，精準落地 y=0） */
function buildArticulatedSurvivorLeg(
  suitMat: THREE.Material,
  plateMat: THREE.Material,
  darkTrimMat: THREE.Material,
  accentMat: THREE.Material,
  side: -1 | 1,
): THREE.Group {
  const hipPivot = new THREE.Group();
  hipPivot.position.set(side * 0.19, 0.78, 0);

  // 大腿內襯與側面防彈插板
  const thigh = new THREE.Mesh(sharedCapsuleLimb, suitMat);
  thigh.scale.set(1.12, 0.92, 1.15);
  thigh.position.set(0, -0.20, 0);
  thigh.castShadow = true;
  hipPivot.add(thigh);

  const thighPlate = new THREE.Mesh(sharedUnitBox, plateMat);
  thighPlate.scale.set(0.06, 0.24, 0.17);
  thighPlate.position.set(side * 0.105, -0.19, 0.01);
  thighPlate.rotation.z = side * -0.08;
  hipPivot.add(thighPlate);

  // 斜角戰術護膝
  const kneePad = new THREE.Mesh(sharedPauldronGeo, darkTrimMat);
  kneePad.scale.set(0.48, 0.56, 0.36);
  kneePad.position.set(0, -0.39, 0.09);
  kneePad.rotation.x = 0.22;
  hipPivot.add(kneePad);

  // 車削裝甲脛甲
  const greave = new THREE.Mesh(sharedGreaveGeo, plateMat);
  greave.position.set(0, -0.57, -0.01);
  greave.castShadow = true;
  hipPivot.add(greave);

  const shinStripe = new THREE.Mesh(sharedUnitBox, accentMat);
  shinStripe.scale.set(0.04, 0.24, 0.04);
  shinStripe.position.set(0, -0.56, 0.095);
  hipPivot.add(shinStripe);

  // 落地重型防滑戰術靴（最底緣精準位於 y = -0.78 -> 世界座標 y = 0）
  const boot = new THREE.Mesh(sharedBootGeo, darkTrimMat);
  boot.position.set(0, -0.78, 0.02);
  boot.castShadow = true;
  hipPivot.add(boot);

  return hipPivot;
}

/** 建構幸存者手持複合科幻脈衝步槍（機匣＋通氣槍管護木＋槍口制退器＋全像瞄具＋發光元素導軌） */
function buildTacticalPulseRifle(
  plateMat: THREE.Material,
  darkTrimMat: THREE.Material,
  weaponGlowMat: THREE.Material,
): THREE.Group {
  const rifle = new THREE.Group();

  // 倒角雕刻槍身機匣與槍托
  const receiver = new THREE.Mesh(sharedRifleReceiverGeo, darkTrimMat);
  receiver.castShadow = true;
  rifle.add(receiver);

  // 金屬上導軌護木
  const shroud = new THREE.Mesh(sharedUnitBox, plateMat);
  shroud.scale.set(0.095, 0.068, 0.52);
  shroud.position.set(0, 0.045, 0.26);
  rifle.add(shroud);

  // 圓柱精密槍管＋開槽槍口制退器
  const barrel = new THREE.Mesh(sharedCylinderUnit, darkTrimMat);
  barrel.scale.set(0.055, 0.42, 0.055);
  barrel.rotation.x = Math.PI / 2;
  barrel.position.set(0, 0.032, 0.62);
  rifle.add(barrel);

  const muzzleBrake = new THREE.Mesh(sharedUnitBox, plateMat);
  muzzleBrake.scale.set(0.068, 0.072, 0.13);
  muzzleBrake.position.set(0, 0.032, 0.82);
  rifle.add(muzzleBrake);

  // 全像紅點反射瞄具
  const opticMount = new THREE.Mesh(sharedUnitBox, darkTrimMat);
  opticMount.scale.set(0.064, 0.075, 0.18);
  opticMount.position.set(0, 0.135, 0.05);
  rifle.add(opticMount);

  const opticLens = new THREE.Mesh(sharedUnitBox, weaponGlowMat);
  opticLens.scale.set(0.05, 0.045, 0.02);
  opticLens.position.set(0, 0.14, 0.14);
  rifle.add(opticLens);

  // 傾斜彈匣
  const mag = new THREE.Mesh(sharedUnitBox, plateMat);
  mag.scale.set(0.058, 0.22, 0.088);
  mag.position.set(0, -0.15, 0.05);
  mag.rotation.x = 0.22;
  rifle.add(mag);

  // 雙側發光元素電磁導軌
  for (const sx of [-0.052, 0.052]) {
    const rail = new THREE.Mesh(sharedUnitBox, weaponGlowMat);
    rail.scale.set(0.016, 0.028, 0.48);
    rail.position.set(sx, 0.04, 0.34);
    rifle.add(rail);
  }

  return rifle;
}

/**
 * AAA 精雕外骨骼先鋒「幸存者」模型（20+ 複合部件，外觀即時聯動職業護目鏡、護甲稀有度與主武器元素）
 */
export function createSurvivorRig(
  shadowMap: THREE.Texture,
  activeClassId = 'scavenger',
  armorRarity?: Rarity,
  primaryElement?: ElementType,
): SurvivorRig {
  const root = new THREE.Group();
  addContactShadow(root, 0.96, shadowMap);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const pbr = getModelPbr();
  const visorHex = CLASS_VISOR_HEX[activeClassId] ?? 0x38bdf8;
  const accentHex =
    armorRarity && armorRarity !== 'common'
      ? new THREE.Color(RARITY_COLOR[armorRarity]).getHex()
      : 0xd98a26;
  const weaponGlowHex = primaryElement ? ELEMENT_GLOW_HEX[primaryElement] : accentHex;

  // 高度對比 PBR 材質組（霧面凱夫拉 0.86 vs 拉絲槍鋼 0.28 vs 清漆面罩 0.08）
  const suitMat = new THREE.MeshStandardMaterial({
    color: 0x1a2028,
    roughness: 0.88,
    metalness: 0.14,
  });
  const plateMat = new THREE.MeshStandardMaterial({
    color: 0x5c6b7a,
    map: pbr?.armorMap ?? null,
    bumpMap: pbr?.armorBump ?? null,
    bumpScale: 0.032,
    roughness: 0.28,
    metalness: 0.82,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x262f3a,
    map: pbr?.armorMap ?? null,
    bumpMap: pbr?.armorBump ?? null,
    bumpScale: 0.022,
    roughness: 0.44,
    metalness: 0.68,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.14,
    roughness: 0.26,
    metalness: 0.74,
  });
  const visorMat = new THREE.MeshPhysicalMaterial({
    color: visorHex,
    emissive: visorHex,
    emissiveIntensity: 1.35,
    roughness: 0.08,
    metalness: 0.65,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const packCoreMat = new THREE.MeshStandardMaterial({
    color: 0x84cc16,
    emissive: 0x65a30d,
    emissiveIntensity: 1.15,
    roughness: 0.18,
    metalness: 0.35,
  });
  const weaponGlowMat = new THREE.MeshStandardMaterial({
    color: weaponGlowHex,
    emissive: weaponGlowHex,
    emissiveIntensity: 1.35,
    roughness: 0.16,
    metalness: 0.42,
  });

  // 1. 髖關節複合雙腿（具護膝、脛甲與防滑作戰靴）
  const leftLeg = buildArticulatedSurvivorLeg(suitMat, plateMat, darkTrimMat, accentMat, -1);
  const rightLeg = buildArticulatedSurvivorLeg(suitMat, plateMat, darkTrimMat, accentMat, 1);
  bodyPivot.add(leftLeg, rightLeg);

  // 2. 戰術腰帶、骨盆護檔與彈藥掛包
  const pelvis = new THREE.Mesh(sharedUnitBox, suitMat);
  pelvis.scale.set(0.50, 0.24, 0.34);
  pelvis.position.set(0, 0.84, 0);
  pelvis.castShadow = true;
  bodyPivot.add(pelvis);

  const belt = new THREE.Mesh(sharedUnitBox, darkTrimMat);
  belt.scale.set(0.56, 0.10, 0.39);
  belt.position.set(0, 0.90, 0);
  bodyPivot.add(belt);

  const groinGuard = new THREE.Mesh(sharedPauldronGeo, plateMat);
  groinGuard.scale.set(0.62, 0.72, 0.44);
  groinGuard.position.set(0, 0.80, 0.17);
  groinGuard.rotation.x = 0.18;
  bodyPivot.add(groinGuard);

  for (const sx of [-0.26, 0.26]) {
    const pouch = new THREE.Mesh(sharedUnitBox, darkTrimMat);
    pouch.scale.set(0.11, 0.15, 0.15);
    pouch.position.set(sx, 0.88, 0.10);
    bodyPivot.add(pouch);
  }

  // 3. 倒角雕刻 V 型收腰胸甲＋防彈領圈＋戰術彈匣掛袋＋胸口遙測核心
  const chestPlate = new THREE.Mesh(sharedChestPlateGeo, plateMat);
  chestPlate.scale.set(0.86, 0.94, 0.88);
  chestPlate.position.set(0, 1.24, 0.02);
  chestPlate.castShadow = true;
  bodyPivot.add(chestPlate);

  const collar = new THREE.Mesh(sharedCylinderUnit, darkTrimMat);
  collar.scale.set(0.34, 0.12, 0.34);
  collar.position.set(0, 1.53, 0.01);
  bodyPivot.add(collar);

  // 胸前戰術三連彈匣掛袋（強化軍規幹員質感）
  for (const mx of [-0.14, 0, 0.14]) {
    const chestPouch = new THREE.Mesh(sharedUnitBox, darkTrimMat);
    chestPouch.scale.set(0.095, 0.15, 0.08);
    chestPouch.position.set(mx, 1.12, 0.22);
    bodyPivot.add(chestPouch);
  }

  const sternumBezel = new THREE.Mesh(sharedUnitBox, darkTrimMat);
  sternumBezel.scale.set(0.22, 0.12, 0.07);
  sternumBezel.position.set(0, 1.32, 0.21);
  bodyPivot.add(sternumBezel);

  const sternumCore = new THREE.Mesh(sharedUnitBox, accentMat);
  sternumCore.scale.set(0.16, 0.055, 0.08);
  sternumCore.position.set(0, 1.32, 0.22);
  bodyPivot.add(sternumCore);

  // 4. 貼合式分層肩甲（緊貼肩窩絕不懸浮）＋左肩戰術信標燈
  const leftPauldron = new THREE.Mesh(sharedPauldronGeo, accentMat);
  leftPauldron.scale.set(0.82, 0.86, 0.84);
  leftPauldron.position.set(-0.37, 1.39, 0.01);
  leftPauldron.rotation.z = 0.26;
  leftPauldron.castShadow = true;
  bodyPivot.add(leftPauldron);

  const rightPauldron = new THREE.Mesh(sharedPauldronGeo, plateMat);
  rightPauldron.scale.set(0.82, 0.86, 0.84);
  rightPauldron.position.set(0.37, 1.39, 0.01);
  rightPauldron.rotation.z = -0.26;
  rightPauldron.castShadow = true;
  bodyPivot.add(rightPauldron);

  const shoulderStrobe = new THREE.Mesh(sharedUnitBox, visorMat);
  shoulderStrobe.scale.set(0.055, 0.045, 0.09);
  shoulderStrobe.position.set(-0.40, 1.50, 0.04);
  bodyPivot.add(shoulderStrobe);

  // 5. 肩關節複合雙臂（護肘＋護腕＋右手戰術戒備脈衝步槍）
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.38, 1.35, 0.02);
  const lUpper = new THREE.Mesh(sharedCapsuleLimb, suitMat);
  lUpper.scale.set(0.80, 0.70, 0.80);
  lUpper.position.set(0, -0.16, 0);
  lUpper.castShadow = true;
  leftArm.add(lUpper);
  const lGauntlet = new THREE.Mesh(sharedGreaveGeo, plateMat);
  lGauntlet.scale.set(0.80, 0.76, 0.80);
  lGauntlet.position.set(0.03, -0.39, 0.07);
  lGauntlet.rotation.x = -0.36;
  leftArm.add(lGauntlet);
  const lHand = new THREE.Mesh(sharedDodeca, darkTrimMat);
  lHand.scale.setScalar(0.22);
  lHand.position.set(0.05, -0.53, 0.14);
  leftArm.add(lHand);
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.38, 1.35, 0.02);
  const rUpper = new THREE.Mesh(sharedCapsuleLimb, suitMat);
  rUpper.scale.set(0.80, 0.70, 0.80);
  rUpper.position.set(0, -0.16, 0);
  rUpper.castShadow = true;
  rightArm.add(rUpper);
  const rGauntlet = new THREE.Mesh(sharedGreaveGeo, plateMat);
  rGauntlet.scale.set(0.80, 0.76, 0.80);
  rGauntlet.position.set(-0.02, -0.37, 0.12);
  rGauntlet.rotation.x = -0.62;
  rightArm.add(rGauntlet);
  const rifle = buildTacticalPulseRifle(plateMat, darkTrimMat, weaponGlowMat);
  rifle.position.set(-0.06, -0.42, 0.36);
  rifle.rotation.set(-0.06, -0.14, 0);
  // 槍口火光（加法混合短閃，預設隱藏）
  const muzzleFlashMat = new THREE.MeshBasicMaterial({
    color: 0xffd27a,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const muzzleFlash = new THREE.Mesh(sharedOctaCore, muzzleFlashMat);
  muzzleFlash.position.set(0, 0.032, 0.95);
  muzzleFlash.rotation.set(0.4, 0.3, 0);
  muzzleFlash.visible = false;
  rifle.add(muzzleFlash);
  rightArm.add(rifle);
  bodyPivot.add(rightArm);

  // 6. 車削球面彈道頭盔＋下顎呼吸護面＋全景清漆護目鏡＋耳側通訊組件＋頂脊感測器
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 1.75, 0.02);

  const helmetDome = new THREE.Mesh(sharedHelmetDomeGeo, plateMat);
  helmetDome.castShadow = true;
  headGroup.add(helmetDome);

  const chinGuard = new THREE.Mesh(sharedUnitBox, darkTrimMat);
  chinGuard.scale.set(0.32, 0.13, 0.24);
  chinGuard.position.set(0, -0.12, 0.14);
  headGroup.add(chinGuard);

  const visor = new THREE.Mesh(sharedVisorGeo, visorMat);
  visor.position.set(0, 0.02, 0.20);
  headGroup.add(visor);

  const helmetCrest = new THREE.Mesh(sharedUnitBox, accentMat);
  helmetCrest.scale.set(0.09, 0.075, 0.36);
  helmetCrest.position.set(0, 0.25, -0.02);
  headGroup.add(helmetCrest);

  for (const sx of [-0.25, 0.25]) {
    const earPod = new THREE.Mesh(sharedCylinderUnit, darkTrimMat);
    earPod.scale.set(0.11, 0.08, 0.11);
    earPod.rotation.z = Math.PI / 2;
    earPod.position.set(sx, 0.0, -0.02);
    headGroup.add(earPod);
  }
  bodyPivot.add(headGroup);

  // 7. 外骨骼潮蝕監測背包＋雙氣瓶＋發光八面核心＋雙側能源導管＋通訊天線
  const backpack = new THREE.Mesh(sharedChestPlateGeo, darkTrimMat);
  backpack.scale.set(0.68, 0.88, 0.56);
  backpack.position.set(0, 1.24, -0.27);
  backpack.castShadow = true;
  bodyPivot.add(backpack);

  for (const sx of [-0.15, 0.15]) {
    const tank = new THREE.Mesh(sharedCylinderUnit, plateMat);
    tank.scale.set(0.14, 0.44, 0.14);
    tank.position.set(sx, 1.24, -0.35);
    bodyPivot.add(tank);

    const hose = new THREE.Mesh(sharedConduitHoseGeo, darkTrimMat);
    hose.scale.x = sx < 0 ? -1 : 1;
    hose.position.set(0, 1.22, -0.08);
    bodyPivot.add(hose);
  }

  const packCore = new THREE.Mesh(sharedOctaCore, packCoreMat);
  packCore.scale.set(0.42, 0.72, 0.42);
  packCore.position.set(0, 1.25, -0.42);
  bodyPivot.add(packCore);

  const antenna = new THREE.Mesh(sharedCylinderUnit, plateMat);
  antenna.scale.set(0.024, 0.48, 0.024);
  antenna.position.set(-0.20, 1.66, -0.30);
  antenna.rotation.x = -0.18;
  bodyPivot.add(antenna);

  // 8. 近戰短刃環繞揮斬特效群組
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

  // 9. 環繞力場光環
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

  const uniqueMats: THREE.Material[] = [
    suitMat,
    plateMat,
    darkTrimMat,
    accentMat,
    visorMat,
    packCoreMat,
    weaponGlowMat,
    slashMat,
    auraMat,
    muzzleFlashMat,
  ];

  return {
    root,
    bodyPivot,
    leftLeg,
    rightLeg,
    leftArm,
    rightArm,
    bladeRing,
    auraDisc,
    hitFlashMats: [suitMat, plateMat, darkTrimMat],
    coreMats: [
      { mat: packCoreMat, base: 1.15, amp: 0.38, speed: 4.6 },
      { mat: weaponGlowMat, base: 1.35, amp: 0.32, speed: 3.8 },
      { mat: visorMat, base: 1.35, amp: 0.18, speed: 2.6 },
      { mat: accentMat, base: 0.14, amp: 0.08, speed: 3.1 },
    ],
    muzzleFlash,
    disposeUnique: () => {
      for (const m of uniqueMats) m.dispose();
      slashGeo.dispose();
      auraGeo.dispose();
    },
  };
}

const BOSS_PALETTE: Record<string, { skin: number; armor: number; glow: number }> = {
  husk_alpha: { skin: 0x522833, armor: 0x7c2d12, glow: 0xef4444 },
  skeleton_warlord: { skin: 0xd6d3d1, armor: 0x3b3834, glow: 0xa855f7 },
  slime_core: { skin: 0x4d7c0f, armor: 0x365314, glow: 0xa3e635 },
  giant_ape: { skin: 0x4b2410, armor: 0x92400e, glow: 0xf59e0b },
  frost_warlord: { skin: 0x1e3a5f, armor: 0x7dd3fc, glow: 0x38bdf8 },
  magma_matriarch: { skin: 0x3d1414, armor: 0x9a3412, glow: 0xf97316 },
  magma_overlord: { skin: 0x2b1010, armor: 0xb91c1c, glow: 0xfb923c },
  subsunken_sentinel: { skin: 0x164e63, armor: 0x475569, glow: 0x22d3ee },
  abyss_kraken: { skin: 0x2e1065, armor: 0x581c87, glow: 0xc084fc },
};

/** 建構感染者關節腿部（含骨節膝蓋與利爪足底） */
function buildInfectedLeg(
  skinMat: THREE.Material,
  armorMat: THREE.Material,
  w: number,
  h: number,
  side: -1 | 1,
): THREE.Group {
  const hip = new THREE.Group();
  hip.position.set(side * 0.19 * w, 0.62 * h, 0);

  const upper = new THREE.Mesh(sharedTaperedLimb, skinMat);
  upper.scale.set(1.15 * w, 0.78 * h, 1.15 * w);
  upper.position.set(0, -0.17 * h, 0.04 * w);
  upper.rotation.x = -0.22;
  hip.add(upper);

  const lower = new THREE.Mesh(sharedTaperedLimb, armorMat);
  lower.scale.set(0.95 * w, 0.78 * h, 0.95 * w);
  lower.position.set(0, -0.45 * h, 0.02 * w);
  lower.rotation.x = 0.16;
  hip.add(lower);

  const foot = new THREE.Mesh(sharedBootGeo, armorMat);
  foot.scale.set(1.05 * w, 0.85 * h, 1.15 * w);
  foot.position.set(0, -0.62 * h, 0.05 * w);
  hip.add(foot);

  return hip;
}

/** 建構感染者三爪利肢（自然弓肘前撲姿態，絕不僵直上舉） */
function buildInfectedArm(
  skinMat: THREE.Material,
  boneMat: THREE.Material,
  w: number,
  h: number,
  side: -1 | 1,
  heavy = false,
): THREE.Group {
  const shoulder = new THREE.Group();
  shoulder.position.set(side * 0.37 * w, 1.15 * h, 0.06 * w);
  shoulder.rotation.x = -Math.PI * 0.22;

  const upper = new THREE.Mesh(sharedTaperedLimb, skinMat);
  upper.scale.set((heavy ? 1.28 : 0.90) * w, 0.78 * h, (heavy ? 1.28 : 0.90) * w);
  upper.position.set(0, -0.18 * h, 0.02 * w);
  upper.rotation.x = 0.14;
  shoulder.add(upper);

  const forearm = new THREE.Mesh(sharedTaperedLimb, heavy ? boneMat : skinMat);
  forearm.scale.set((heavy ? 1.40 : 0.82) * w, 0.84 * h, (heavy ? 1.40 : 0.82) * w);
  forearm.position.set(-side * 0.04 * w, -0.42 * h, 0.14 * w);
  forearm.rotation.x = -0.34;
  shoulder.add(forearm);

  // 三根內收掠食骨爪
  for (let c = -1; c <= 1; c++) {
    const claw = new THREE.Mesh(sharedClawGeo, boneMat);
    claw.scale.set(w * (heavy ? 1.35 : 0.92), h * (heavy ? 1.2 : 0.9), w * (heavy ? 1.42 : 1.0));
    claw.position.set((-side * 0.04 + c * 0.045) * w, -0.52 * h, 0.30 * w);
    claw.rotation.x = 0.25;
    claw.rotation.y = c * 0.18;
    shoulder.add(claw);
  }

  return shoulder;
}

/** 建立 AAA 解剖級四類感染者與九大區域首領多部件模型（全數複用靜態共用幾何體） */
export function createEnemyRig(
  archetype: EnemyArchetype,
  shadowMap: THREE.Texture,
  scale = 1,
  bossId?: string,
): EnemyRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const shadowR = archetype === 'boss' ? 2.25 : archetype === 'brute' ? 1.42 : 0.84;
  addContactShadow(root, shadowR * scale, shadowMap);

  const basePalette: Record<
    EnemyArchetype,
    { skin: number; armor: number; glow: number; h: number; w: number }
  > = {
    swarmer: { skin: 0x3b4d42, armor: 0x1c2220, glow: 0xff3b3b, h: 1.05, w: 1.02 },
    charger: { skin: 0x6b2826, armor: 0x261414, glow: 0xf97316, h: 1.06, w: 0.98 },
    spitter: { skin: 0x455a34, armor: 0x1e2a19, glow: 0xa3e635, h: 1.10, w: 1.14 },
    brute: { skin: 0x484048, armor: 0x566270, glow: 0xf59e0b, h: 1.52, w: 1.55 },
    boss: { skin: 0x4a222c, armor: 0x7c4316, glow: 0xf43f5e, h: 2.32, w: 2.20 },
  };
  const cfg = { ...basePalette[archetype] };
  if (archetype === 'boss' && bossId && BOSS_PALETTE[bossId]) {
    cfg.skin = BOSS_PALETTE[bossId].skin;
    cfg.armor = BOSS_PALETTE[bossId].armor;
    cfg.glow = BOSS_PALETTE[bossId].glow;
  }

  const pbr = getModelPbr();
  const isSlime = archetype === 'boss' && bossId === 'slime_core';
  const isFrost = archetype === 'boss' && bossId === 'frost_warlord';

  const skinMat = new THREE.MeshStandardMaterial({
    color: cfg.skin,
    map: isSlime ? null : (pbr?.bioSkinMap ?? null),
    bumpMap: isSlime ? null : (pbr?.bioSkinBump ?? null),
    bumpScale: 0.055,
    roughness: isSlime ? 0.14 : isFrost ? 0.34 : 0.72,
    metalness: isFrost ? 0.32 : 0.10,
    transparent: isSlime,
    opacity: isSlime ? 0.78 : 1,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: cfg.armor,
    map: pbr?.armorMap ?? null,
    bumpMap: pbr?.armorBump ?? null,
    bumpScale: 0.032,
    roughness: 0.38,
    metalness: 0.70,
  });
  const boneMat = new THREE.MeshStandardMaterial({
    color: archetype === 'boss' && bossId === 'skeleton_warlord' ? 0xc8c2b8 : 0x5c5349,
    roughness: 0.74,
    metalness: 0.12,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: cfg.glow,
    emissive: cfg.glow,
    emissiveIntensity: 1.65,
    roughness: 0.14,
    metalness: 0.25,
  });

  // 1. 關節雙腿（髖關節樞紐）
  const leftLeg = buildInfectedLeg(skinMat, armorMat, cfg.w, cfg.h, -1);
  const rightLeg = buildInfectedLeg(skinMat, armorMat, cfg.w, cfg.h, 1);
  bodyPivot.add(leftLeg, rightLeg);

  // 2. 軟泥核心專屬凝膠巨體，其餘建構雕塑級駝背解剖軀幹＋頭顱＋肋骨脊柱
  if (isSlime) {
    leftLeg.visible = false;
    rightLeg.visible = false;

    const outerGel = new THREE.Mesh(sharedSphereSmooth, skinMat);
    outerGel.scale.set(2.9, 2.25, 2.9);
    outerGel.position.set(0, 1.08, 0);
    outerGel.castShadow = true;
    bodyPivot.add(outerGel);

    const innerCore = new THREE.Mesh(sharedOctaCore, glowMat);
    innerCore.scale.setScalar(2.2);
    innerCore.position.set(0, 1.24, 0);
    bodyPivot.add(innerCore);

    // 凝膠內浮游碎骨與觸鬚
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const node = new THREE.Mesh(sharedDodeca, boneMat);
      node.scale.setScalar(0.55);
      node.position.set(Math.cos(a) * 0.85, 0.75 + (i % 2) * 0.5, Math.sin(a) * 0.85);
      node.rotation.set(i, i * 0.7, 0);
      bodyPivot.add(node);
    }
  } else {
    // 雕塑級收腰寬背有機軀幹
    const torso = new THREE.Mesh(sharedOrganicTorsoGeo, skinMat);
    torso.scale.set(cfg.w, cfg.h, cfg.w);
    torso.position.set(0, 0.96 * cfg.h, 0.05 * cfg.w);
    torso.rotation.x = archetype === 'charger' ? 0.42 : 0.20;
    torso.castShadow = archetype === 'boss' || archetype === 'brute';
    bodyPivot.add(torso);

    // 肋骨外露弧線（三對對稱骨肋，塑造強烈末世生化壓迫感）
    for (let r = 0; r < 3; r++) {
      for (const sx of [-1, 1]) {
        const rib = new THREE.Mesh(sharedCurvedRibGeo, boneMat);
        rib.scale.set(sx * cfg.w * 0.96, cfg.h * 0.9, cfg.w * 0.96);
        rib.position.set(0, (0.84 + r * 0.14) * cfg.h, 0.06 * cfg.w);
        bodyPivot.add(rib);
      }
    }

    // 駝背頸椎骨節
    for (let v = 0; v < 3; v++) {
      const spine = new THREE.Mesh(sharedConeSpike, boneMat);
      spine.scale.set(0.48 * cfg.w, 0.45 * cfg.h, 0.48 * cfg.w);
      spine.position.set(0, (1.10 + v * 0.13) * cfg.h, (-0.18 + v * 0.03) * cfg.w);
      spine.rotation.x = -1.05;
      bodyPivot.add(spine);
    }

    // 雕塑級感染者頭顱（削瘦骨相＋陰翳下顎＋雙獨立深陷發光眼窩）
    const headGroup = new THREE.Group();
    headGroup.position.set(0, 1.44 * cfg.h, 0.19 * cfg.w);
    headGroup.rotation.x = archetype === 'charger' ? 0.24 : 0.12;

    const cranium = new THREE.Mesh(sharedSphereSmooth, skinMat);
    cranium.scale.set(0.38 * cfg.w, 0.43 * cfg.h, 0.46 * cfg.w);
    headGroup.add(cranium);

    const browRidge = new THREE.Mesh(sharedPauldronGeo, skinMat);
    browRidge.scale.set(0.72 * cfg.w, 0.28 * cfg.h, 0.42 * cfg.w);
    browRidge.position.set(0, 0.07 * cfg.h, 0.17 * cfg.w);
    headGroup.add(browRidge);

    const mandible = new THREE.Mesh(sharedSphereSmooth, armorMat);
    mandible.scale.set(0.24 * cfg.w, 0.16 * cfg.h, 0.26 * cfg.w);
    mandible.position.set(0, -0.14 * cfg.h, 0.12 * cfg.w);
    headGroup.add(mandible);

    // 雙獨立深陷發光眼窩
    for (const ex of [-0.08, 0.08]) {
      const eye = new THREE.Mesh(sharedSphereSmooth, glowMat);
      eye.scale.set(0.08 * cfg.w, 0.048 * cfg.h, 0.065 * cfg.w);
      eye.position.set(ex * cfg.w, 0.02 * cfg.h, 0.21 * cfg.w);
      headGroup.add(eye);
    }
    bodyPivot.add(headGroup);
  }

  // 3. 關節三爪前肢
  const isHeavy = archetype === 'brute' || archetype === 'boss';
  const leftArm = buildInfectedArm(skinMat, isHeavy ? armorMat : boneMat, cfg.w, cfg.h, -1, isHeavy);
  const rightArm = buildInfectedArm(skinMat, isHeavy ? armorMat : boneMat, cfg.w, cfg.h, 1, isHeavy);
  bodyPivot.add(leftArm, rightArm);

  // 4. 四大原型＋九大區域首領專屬 3A 特徵件
  const extraUniqueMats: THREE.Material[] = [];
  const pulseMats: { mat: THREE.MeshStandardMaterial; base: number; amp: number; speed: number }[] = [];
  if (archetype === 'spitter') {
    const sacMat = new THREE.MeshPhysicalMaterial({
      color: cfg.glow,
      emissive: cfg.glow,
      emissiveIntensity: 1.1,
      roughness: 0.12,
      metalness: 0.1,
      clearcoat: 1.0,
    });
    extraUniqueMats.push(sacMat);
    pulseMats.push({ mat: sacMat, base: 1.1, amp: 0.5, speed: 3.2 });
    const sacMain = new THREE.Mesh(sharedSphereSmooth, sacMat);
    sacMain.scale.set(0.76, 0.68, 0.72);
    sacMain.position.set(0, 1.16, -0.26);
    bodyPivot.add(sacMain);

    for (const [sx, sy, sz, sc] of [
      [0.24, 1.32, -0.16, 0.44],
      [-0.22, 1.04, -0.22, 0.38],
      [0.0, 1.36, 0.22, 0.26],
    ]) {
      const sac = new THREE.Mesh(sharedSphereSmooth, sacMat);
      sac.scale.setScalar(sc);
      sac.position.set(sx, sy, sz);
      bodyPivot.add(sac);
    }
  } else if (archetype === 'charger') {
    // 裝甲脊背＋雙向前衝撞彎角
    const carapace = new THREE.Mesh(sharedChestPlateGeo, armorMat);
    carapace.scale.set(1.15, 1.12, 0.75);
    carapace.position.set(0, 1.14, -0.14);
    carapace.rotation.x = 0.45;
    bodyPivot.add(carapace);

    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(sharedCurvedHornGeo, boneMat);
      horn.scale.set(sx * 0.85, 0.85, 0.85);
      horn.position.set(sx * 0.20, 1.48, 0.18);
      horn.rotation.x = 0.55;
      bodyPivot.add(horn);
    }
    for (let i = 0; i < 3; i++) {
      const vent = new THREE.Mesh(sharedConeSpike, glowMat);
      vent.scale.setScalar(0.68);
      vent.position.set(0, 0.90 + i * 0.21, -0.32);
      vent.rotation.x = -0.95;
      bodyPivot.add(vent);
    }
  } else if (archetype === 'brute' || (archetype === 'boss' && !isSlime)) {
    // 倒角防暴重型肩甲＋胸腔不穩定能源核心
    for (const sx of [-1, 1]) {
      const pauldron = new THREE.Mesh(sharedPauldronGeo, armorMat);
      pauldron.scale.set(1.55 * cfg.w, 1.55 * cfg.h, 1.45 * cfg.w);
      pauldron.position.set(sx * 0.50 * cfg.w, 1.26 * cfg.h, 0.04 * cfg.w);
      pauldron.rotation.z = sx * -0.30;
      pauldron.castShadow = true;
      bodyPivot.add(pauldron);
    }

    const coreBezel = new THREE.Mesh(sharedCylinderUnit, armorMat);
    coreBezel.scale.set(0.42 * cfg.w, 0.14 * cfg.w, 0.42 * cfg.w);
    coreBezel.rotation.x = Math.PI / 2;
    coreBezel.position.set(0, 1.02 * cfg.h, 0.24 * cfg.w);
    bodyPivot.add(coreBezel);

    const core = new THREE.Mesh(sharedOctaCore, glowMat);
    core.scale.setScalar(0.88 * cfg.w);
    core.position.set(0, 1.02 * cfg.h, 0.28 * cfg.w);
    bodyPivot.add(core);

    if (archetype === 'brute') {
      // 暴徒肩部刺出扭曲建築鋼筋
      const rebar = new THREE.Mesh(sharedBentRebarGeo, armorMat);
      rebar.scale.setScalar(0.85);
      rebar.position.set(-0.55, 1.65, -0.08);
      rebar.rotation.z = 0.48;
      bodyPivot.add(rebar);
    }

    if (archetype === 'boss') {
      if (bossId === 'abyss_kraken') {
        for (let k = 0; k < 8; k++) {
          const a = (k / 8) * Math.PI * 2;
          const t = new THREE.Mesh(sharedSinuousTentacleGeo, k % 2 === 0 ? skinMat : glowMat);
          t.scale.setScalar(1.35);
          t.position.set(Math.cos(a) * 0.65, 0.52, Math.sin(a) * 0.65);
          t.rotation.y = -a;
          bodyPivot.add(t);
        }
      } else if (bossId === 'frost_warlord') {
        for (let k = -2; k <= 2; k++) {
          const spire = new THREE.Mesh(sharedCrystalPrismGeo, k === 0 ? glowMat : armorMat);
          spire.scale.set(0.32, 0.46 - Math.abs(k) * 0.06, 0.32);
          spire.position.set(k * 0.26, 1.68 * cfg.h, 0.16);
          spire.rotation.z = -k * 0.24;
          bodyPivot.add(spire);
        }
      } else if (bossId === 'skeleton_warlord') {
        for (let k = -1; k <= 1; k++) {
          const crown = new THREE.Mesh(sharedCurvedHornGeo, glowMat);
          crown.scale.set(k === 0 ? 1.15 : 0.95, 1.25, 1.15);
          crown.position.set(k * 0.28, 1.65 * cfg.h, 0.18);
          crown.rotation.z = -k * 0.28;
          bodyPivot.add(crown);
        }
      } else if (bossId === 'subsunken_sentinel') {
        const divingHelm = new THREE.Mesh(sharedHelmetDomeGeo, armorMat);
        divingHelm.scale.setScalar(2.65);
        divingHelm.position.set(0, 1.54 * cfg.h, 0.18);
        bodyPivot.add(divingHelm);
        const porthole = new THREE.Mesh(sharedCylinderUnit, glowMat);
        porthole.scale.set(0.55, 0.16, 0.55);
        porthole.rotation.x = Math.PI / 2;
        porthole.position.set(0, 1.52 * cfg.h, 0.82);
        bodyPivot.add(porthole);
        for (const sx of [-0.55, 0.55]) {
          const ballast = new THREE.Mesh(sharedCylinderUnit, armorMat);
          ballast.scale.set(0.55, 1.75, 0.55);
          ballast.position.set(sx, 1.15 * cfg.h, -0.62);
          bodyPivot.add(ballast);
        }
      } else {
        // 異變巨骸 / 熔王 / 熔岩巨母 / 巨猿：巨型雙彎角＋背脊發光骨棘
        for (const sx of [-1, 1]) {
          const horn = new THREE.Mesh(sharedCurvedHornGeo, boneMat);
          horn.scale.set(sx * 1.65, 1.75, 1.65);
          horn.position.set(sx * 0.34, 1.62 * cfg.h, 0.16);
          horn.rotation.z = sx * -0.25;
          bodyPivot.add(horn);
        }
        for (let s = 0; s < 3; s++) {
          const crest = new THREE.Mesh(sharedCrystalPrismGeo, glowMat);
          crest.scale.set(0.28, 0.36, 0.28);
          crest.position.set(0, (1.15 + s * 0.22) * cfg.h, -0.45);
          crest.rotation.x = -0.85;
          bodyPivot.add(crest);
        }
      }
    }
  }

  bodyPivot.scale.setScalar(scale);

  // 世界空間血條
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, 1.98 * cfg.h * scale, 0);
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
    glowMat,
    pulseMats,
    hpBarFill,
    hpBarGroup,
    disposeUnique: () => {
      skinMat.dispose();
      armorMat.dispose();
      boneMat.dispose();
      glowMat.dispose();
      for (const m of extraUniqueMats) m.dispose();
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
      reused.leftArm.rotation.set(-Math.PI * 0.22, 0, 0);
      reused.rightArm.rotation.set(-Math.PI * 0.22, 0, 0);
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

/** 建立單一戰區共用之 AAA PBR 掩體材質集（具澆鑄混凝土、鏽蝕車體、清漆車窗與工業槍鋼紋理） */
export function createObstacleMaterialSet(
  hazardMap: THREE.Texture,
  accentHex: string,
): ObstacleMaterialSet {
  const pbr = getModelPbr();

  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x8b929a,
    map: pbr?.concreteMap ?? null,
    bumpMap: pbr?.concreteBump ?? null,
    bumpScale: 0.045,
    roughness: 0.90,
    metalness: 0.05,
  });
  const rustMetalMat = new THREE.MeshStandardMaterial({
    color: 0xb8c2cc,
    map: pbr?.rustMetalMap ?? null,
    bumpMap: pbr?.rustMetalBump ?? null,
    bumpScale: 0.036,
    roughness: 0.52,
    metalness: 0.64,
  });
  const darkSteelMat = new THREE.MeshStandardMaterial({
    color: 0x2a323b,
    map: pbr?.armorMap ?? null,
    bumpMap: pbr?.armorBump ?? null,
    bumpScale: 0.025,
    roughness: 0.36,
    metalness: 0.80,
  });
  const rubberMat = new THREE.MeshStandardMaterial({
    color: 0x171a1f,
    roughness: 0.94,
    metalness: 0.04,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x101c2a,
    roughness: 0.10,
    metalness: 0.68,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });
  const hazardMat = new THREE.MeshStandardMaterial({
    map: hazardMap,
    color: 0xffffff,
    roughness: 0.62,
    metalness: 0.18,
  });
  const beaconMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    emissive: 0xf59e0b,
    emissiveIntensity: 1.4,
    roughness: 0.18,
    metalness: 0.25,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0x991b1b,
    emissive: 0xdc2626,
    emissiveIntensity: 0.65,
    roughness: 0.22,
    metalness: 0.25,
  });
  const crystalMat = new THREE.MeshPhysicalMaterial({
    color: accentHex,
    emissive: accentHex,
    emissiveIntensity: 0.62,
    roughness: 0.12,
    metalness: 0.30,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  return {
    concreteMat,
    rustMetalMat,
    darkSteelMat,
    rubberMat,
    glassMat,
    hazardMat,
    beaconMat,
    taillightMat,
    crystalMat,
    dispose: () => {
      concreteMat.dispose();
      rustMetalMat.dispose();
      darkSteelMat.dispose();
      rubberMat.dispose();
      glassMat.dispose();
      hazardMat.dispose();
      beaconMat.dispose();
      taillightMat.dispose();
      crystalMat.dispose();
    },
  };
}

/** 建構 AAA 複合戰場掩體（流線裝甲 SUV 殘骸、梯形紐澤西護欄、斷裂鋼筋牆、八角橋墩、六角稜柱晶簇） */
export function createObstacleProp(
  kind: 'wreck_car' | 'barrier' | 'ruin_wall' | 'pillar' | 'crystal',
  hazardMap: THREE.Texture,
  accentHex: string,
  sharedMats?: ObstacleMaterialSet,
): { group: THREE.Group; halfW: number; halfD: number } {
  const group = new THREE.Group();
  const mats = sharedMats ?? createObstacleMaterialSet(hazardMap, accentHex);
  const {
    concreteMat,
    rustMetalMat,
    darkSteelMat,
    rubberMat,
    glassMat,
    hazardMat,
    beaconMat,
    taillightMat,
    crystalMat,
  } = mats;

  if (kind === 'wreck_car') {
    // 1. 一體成型斜引擎蓋＋A/C 柱流線 SUV 車體（倒角 ExtrudeGeometry）
    const body = new THREE.Mesh(sharedCarBodyGeo, rustMetalMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // 2. 深色強化底盤護板與四輪防撞輪拱
    const undercarriage = new THREE.Mesh(sharedUnitBox, darkSteelMat);
    undercarriage.scale.set(1.86, 0.22, 4.18);
    undercarriage.position.set(0, 0.34, 0);
    group.add(undercarriage);

    // 3. 傾斜清漆前後擋風玻璃與左右車窗
    const windshield = new THREE.Mesh(sharedUnitBox, glassMat);
    windshield.scale.set(1.66, 0.66, 0.08);
    windshield.position.set(0, 1.32, 0.78);
    windshield.rotation.x = -0.68;
    group.add(windshield);

    const rearGlass = new THREE.Mesh(sharedUnitBox, glassMat);
    rearGlass.scale.set(1.60, 0.60, 0.08);
    rearGlass.position.set(0, 1.33, -1.36);
    rearGlass.rotation.x = 0.72;
    group.add(rearGlass);

    for (const sx of [-0.99, 0.99]) {
      const sideWindow = new THREE.Mesh(sharedUnitBox, glassMat);
      sideWindow.scale.set(0.06, 0.44, 1.64);
      sideWindow.position.set(sx, 1.30, -0.28);
      group.add(sideWindow);

      const mirror = new THREE.Mesh(sharedUnitBox, darkSteelMat);
      mirror.scale.set(0.18, 0.12, 0.14);
      mirror.position.set(sx * 1.12, 1.12, 0.66);
      group.add(mirror);
    }

    // 4. 引擎蓋散熱百葉、側門防撞條、車頂戰術行李架與廢棄封鎖警示燈條
    const hoodVent = new THREE.Mesh(sharedUnitBox, darkSteelMat);
    hoodVent.scale.set(0.92, 0.06, 0.42);
    hoodVent.position.set(0, 1.02, 1.45);
    hoodVent.rotation.x = 0.08;
    group.add(hoodVent);

    for (const sx of [-1.02, 1.02]) {
      const sideTrim = new THREE.Mesh(sharedUnitBox, darkSteelMat);
      sideTrim.scale.set(0.06, 0.10, 2.25);
      sideTrim.position.set(sx, 0.66, 0);
      group.add(sideTrim);

      const bPillar = new THREE.Mesh(sharedUnitBox, darkSteelMat);
      bPillar.scale.set(0.08, 0.52, 0.14);
      bPillar.position.set(sx * 0.99, 1.32, -0.26);
      group.add(bPillar);
    }

    for (const rx of [-0.68, 0.68]) {
      const rackRail = new THREE.Mesh(sharedUnitBox, darkSteelMat);
      rackRail.scale.set(0.07, 0.08, 1.38);
      rackRail.position.set(rx, 1.72, -0.32);
      group.add(rackRail);
    }
    for (const rz of [-0.88, 0.24]) {
      const crossBar = new THREE.Mesh(sharedUnitBox, darkSteelMat);
      crossBar.scale.set(1.42, 0.05, 0.07);
      crossBar.position.set(0, 1.75, rz);
      group.add(crossBar);
    }

    // 應急防線封鎖車頂燈架
    const lightBarBase = new THREE.Mesh(sharedUnitBox, darkSteelMat);
    lightBarBase.scale.set(1.16, 0.09, 0.22);
    lightBarBase.position.set(0, 1.75, 0.14);
    group.add(lightBarBase);
    const lightBarBeacon = new THREE.Mesh(sharedUnitBox, beaconMat);
    lightBarBeacon.scale.set(0.42, 0.08, 0.18);
    lightBarBeacon.position.set(-0.30, 1.80, 0.14);
    group.add(lightBarBeacon);

    // 5. 四輪複合橡膠輪胎＋深凹金屬輪框（精準接地 y=0）
    for (const [wx, wz] of [[-1.02, 1.32], [1.02, 1.32], [-1.02, -1.32], [1.02, -1.32]]) {
      const tire = new THREE.Mesh(sharedTireGeo, rubberMat);
      tire.position.set(wx, 0.40, wz);
      tire.castShadow = true;
      group.add(tire);

      const rim = new THREE.Mesh(sharedRimGeo, darkSteelMat);
      rim.position.set(wx, 0.40, wz);
      group.add(rim);
    }

    // 6. 水箱護罩、微亮破碎車頭燈、車尾警示紅燈條與前防撞推桿
    const grille = new THREE.Mesh(sharedUnitBox, darkSteelMat);
    grille.scale.set(1.22, 0.26, 0.12);
    grille.position.set(0, 0.68, 2.20);
    group.add(grille);

    const headLightL = new THREE.Mesh(sharedUnitBox, beaconMat);
    headLightL.scale.set(0.32, 0.15, 0.10);
    headLightL.position.set(-0.74, 0.72, 2.18);
    group.add(headLightL);

    const headLightR = new THREE.Mesh(sharedUnitBox, glassMat);
    headLightR.scale.set(0.32, 0.15, 0.10);
    headLightR.position.set(0.74, 0.72, 2.18);
    group.add(headLightR);

    for (const tx of [-0.72, 0.72]) {
      const tail = new THREE.Mesh(sharedUnitBox, taillightMat);
      tail.scale.set(0.38, 0.14, 0.08);
      tail.position.set(tx, 0.78, -2.18);
      group.add(tail);
    }

    const pushBar = new THREE.Mesh(sharedUnitBox, hazardMat);
    pushBar.scale.set(2.14, 0.20, 0.24);
    pushBar.position.set(0, 0.46, 2.26);
    group.add(pushBar);

    return { group, halfW: 1.2, halfD: 2.28 };
  }

  if (kind === 'barrier') {
    // 1. 正統斜坡梯形紐澤西混凝土路障本體（澆鑄混凝土 PBR）
    const body = new THREE.Mesh(sharedJerseyBarrierGeo, concreteMat);
    body.castShadow = true;
    body.receiveShadow = true;
    group.add(body);

    // 2. 兩側鋼鐵連接鉤耳與底部叉車排水缺口暗槽
    const strip = new THREE.Mesh(sharedUnitBox, hazardMat);
    strip.scale.set(3.38, 0.24, 0.50);
    strip.position.set(0, 0.84, 0);
    group.add(strip);

    for (const px of [-1.22, 0, 1.22]) {
      const post = new THREE.Mesh(sharedCylinderUnit, darkSteelMat);
      post.scale.set(0.08, 0.52, 0.08);
      post.position.set(px, 1.36, 0);
      group.add(post);
    }

    // 頂部橫向防護鋼管＋封鎖區琥珀色警示信標燈
    const topRail = new THREE.Mesh(sharedUnitBox, darkSteelMat);
    topRail.scale.set(2.68, 0.06, 0.06);
    topRail.position.set(0, 1.54, 0);
    group.add(topRail);

    const beaconBase = new THREE.Mesh(sharedCylinderUnit, darkSteelMat);
    beaconBase.scale.set(0.18, 0.10, 0.18);
    beaconBase.position.set(1.22, 1.62, 0);
    group.add(beaconBase);

    const beaconLight = new THREE.Mesh(sharedCylinderUnit, beaconMat);
    beaconLight.scale.set(0.13, 0.14, 0.13);
    beaconLight.position.set(1.22, 1.72, 0);
    group.add(beaconLight);

    return { group, halfW: 1.75, halfD: 0.65 };
  }

  if (kind === 'ruin_wall') {
    // 1. 不規則碎裂頂緣鋼筋混凝土牆體
    const wall = new THREE.Mesh(sharedRuinWallGeo, concreteMat);
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    // 2. 雙側立面結構扶壁柱
    for (const bx of [-1.45, 0.35]) {
      const buttress = new THREE.Mesh(sharedUnitBox, concreteMat);
      buttress.scale.set(0.46, 1.85, 1.06);
      buttress.position.set(bx, 0.925, 0);
      buttress.castShadow = true;
      buttress.receiveShadow = true;
      group.add(buttress);
    }

    // 3. 斷口處多根彎折扭曲外露鋼筋（TubeGeometry）
    for (const [rx, ry, rz, rotY] of [
      [-0.85, 2.65, 0.06, 0.3],
      [-0.25, 2.52, -0.05, 1.8],
      [0.95, 2.08, 0.04, -0.7],
      [1.55, 1.52, -0.06, 2.4],
    ]) {
      const rebar = new THREE.Mesh(sharedBentRebarGeo, darkSteelMat);
      rebar.scale.setScalar(0.75);
      rebar.position.set(rx, ry, rz);
      rebar.rotation.y = rotY;
      group.add(rebar);
    }

    // 4. 牆腳崩落多面體碎石塊群＋鏽蝕鐵板殘骸（精準貼地 y >= 0）
    for (const [dx, dy, dz, sc] of [
      [1.35, 0.24, 0.56, 1.0],
      [0.72, 0.19, 0.62, 0.80],
      [-1.18, 0.22, -0.54, 0.90],
      [-0.38, 0.15, 0.58, 0.64],
    ]) {
      const chunk = new THREE.Mesh(sharedDodeca, concreteMat);
      chunk.scale.set(sc * 1.15, sc * 0.72, sc);
      chunk.position.set(dx, dy, dz);
      chunk.rotation.set(0, dx * 2.1 + dz, 0);
      chunk.receiveShadow = true;
      group.add(chunk);
    }

    const plate = new THREE.Mesh(sharedUnitBox, rustMetalMat);
    plate.scale.set(1.25, 0.12, 0.85);
    plate.position.set(1.22, 0.36, 0.52);
    plate.rotation.set(0.18, 0.45, -0.14);
    group.add(plate);

    return { group, halfW: 2.15, halfD: 0.65 };
  }

  if (kind === 'crystal') {
    // 1. 多面玄武岩斷裂底座
    const plinth = new THREE.Mesh(sharedBasaltPlinthGeo, concreteMat);
    plinth.position.y = 0.26;
    plinth.receiveShadow = true;
    group.add(plinth);

    // 2. 六角稜柱異化主晶簇＋衛星斜晶
    const spireMain = new THREE.Mesh(sharedCrystalPrismGeo, crystalMat);
    spireMain.scale.set(1.42, 1.55, 1.42);
    spireMain.position.set(0, 0.36, 0);
    spireMain.castShadow = true;
    group.add(spireMain);

    for (const [cx, cz, sx, sy, rx, rz] of [
      [0.58, 0.32, 0.92, 1.05, 0.22, -0.34],
      [-0.56, -0.28, 0.82, 0.92, -0.26, 0.38],
      [0.24, -0.58, 0.68, 0.74, -0.36, -0.18],
      [-0.34, 0.54, 0.62, 0.64, 0.38, 0.24],
    ]) {
      const shard = new THREE.Mesh(sharedCrystalPrismGeo, crystalMat);
      shard.scale.set(sx, sy, sx);
      shard.position.set(cx, 0.32, cz);
      shard.rotation.set(rx, cx * 2, rz);
      shard.castShadow = true;
      group.add(shard);
    }

    return { group, halfW: 1.45, halfD: 1.45 };
  }

  // pillar：重型八角高架橋墩／地下隧道結構柱（階梯柱基＋八角柱身＋柱頭冠＋鋼鐵抱箍＋彎折工務管線）
  const colBase = new THREE.Mesh(sharedOctPlinthGeo, concreteMat);
  colBase.position.y = 0.23;
  colBase.receiveShadow = true;
  colBase.castShadow = true;
  group.add(colBase);

  const colShaft = new THREE.Mesh(sharedOctPillarShaft, concreteMat);
  colShaft.position.y = 2.60;
  colShaft.castShadow = true;
  colShaft.receiveShadow = true;
  group.add(colShaft);

  const colCapital = new THREE.Mesh(sharedOctCapitalGeo, concreteMat);
  colCapital.position.y = 4.72;
  colCapital.castShadow = true;
  group.add(colCapital);

  // 工業黃黑警示環帶＋雙鋼鐵加固抱箍
  const band = new THREE.Mesh(sharedCylinderUnit, hazardMat);
  band.scale.set(1.66, 0.44, 1.66);
  band.position.y = 1.42;
  group.add(band);

  for (const cy of [1.14, 1.70, 3.45]) {
    const collar = new THREE.Mesh(sharedCylinderUnit, darkSteelMat);
    collar.scale.set(1.70, 0.10, 1.70);
    collar.position.y = cy;
    group.add(collar);
  }

  // 雙側工業管線與電氣配電盒
  const pipe = new THREE.Mesh(sharedPillarConduitGeo, rustMetalMat);
  pipe.position.set(0.76, 0, 0.12);
  group.add(pipe);

  const pipe2 = new THREE.Mesh(sharedPillarConduitGeo, darkSteelMat);
  pipe2.scale.setScalar(0.72);
  pipe2.position.set(0.74, 0.35, -0.18);
  group.add(pipe2);

  const junctionBox = new THREE.Mesh(sharedUnitBox, darkSteelMat);
  junctionBox.scale.set(0.24, 0.42, 0.34);
  junctionBox.position.set(0.84, 1.95, 0);
  group.add(junctionBox);

  const boxLed = new THREE.Mesh(sharedUnitBox, beaconMat);
  boxLed.scale.set(0.05, 0.08, 0.14);
  boxLed.position.set(0.96, 2.04, 0);
  group.add(boxLed);

  return { group, halfW: 1.02, halfD: 1.02 };
}
