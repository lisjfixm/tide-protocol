/**
 * 《潮蝕協議》區域 3D 場景建構器（支援 GDD 第 8 章全部 8 張區域與三層邊界封鎖規則）
 */
import * as THREE from 'three';
import type { RegionDef } from '../data/types';
import { createHorrorVista, type HorrorVistaController } from './horrorVista';
import { createObstacleMaterialSet, createObstacleProp } from './models';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';

export interface ObstacleCollider {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
}

export interface BuiltRegionScene {
  group: THREE.Group;
  textures: ProceduralTextureSet;
  halfWidth: number;
  halfDepth: number;
  obstacles: ObstacleCollider[];
  keyLight: THREE.DirectionalLight;
  vista: HorrorVistaController;
  /** 可供輕微脈動的晶簇道具（純視覺，不參與碰撞） */
  crystalProps: THREE.Group[];
  dispose: () => void;
}

/** 確定性偽亂數（確保每張區域佈局固定、不重疊且出生點絕對開闊） */
function makeSeededRng(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

export function buildRegionScene(
  scene: THREE.Scene,
  region: RegionDef,
  maxAnisotropy: number,
  isSoftwareGl: boolean,
  highDetailVista = true,
): BuiltRegionScene {
  const group = new THREE.Group();
  const pal = region.palette;

  // 背景與地平線一致的指數灰霧（都市區域融入冷灰霧調，讓遠方高樓大廈自灰霧中浮現）
  const isUrban = !pal.indoor;
  const fogColor = new THREE.Color(pal.fog);
  if (isUrban && region.id === 'outskirts_line') {
    fogColor.lerp(new THREE.Color('#47525e'), 0.45);
  } else if (isUrban) {
    fogColor.lerp(new THREE.Color('#4b535c'), 0.25);
  }
  const skyColor = fogColor.clone().multiplyScalar(0.88);
  scene.background = skyColor;
  scene.fog = new THREE.FogExp2(fogColor.getHex(), pal.fogDensity * (isUrban ? 1.02 : 0.92));

  const textures = createProceduralTextures(pal.groundPrimary, pal.groundSecondary, maxAnisotropy);

  // 1. 暖主光 + 冷天空/地面半球補光 + 輪廓背光（至多 1 盞投陰影燈）
  const hemi = new THREE.HemisphereLight(pal.hemiSky, pal.hemiGround, pal.hemiIntensity);
  hemi.position.set(0, 40, 0);
  group.add(hemi);

  const keyLight = new THREE.DirectionalLight(pal.keyLight, pal.keyIntensity);
  keyLight.position.set(28, 42, 24);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.near = 4;
    keyLight.shadow.camera.far = 120;
    const d = 34;
    keyLight.shadow.camera.left = -d;
    keyLight.shadow.camera.right = d;
    keyLight.shadow.camera.top = d;
    keyLight.shadow.camera.bottom = -d;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  group.add(keyLight);
  group.add(keyLight.target);

  const rimLight = new THREE.DirectionalLight(pal.accentGlow, 0.55);
  rimLight.position.set(-26, 18, -32);
  group.add(rimLight);

  // 2. 延展式外圍地表（絕非懸空方盒），讓遠方高樓大廈與灰霧自然銜接地平線
  const CELL = 1.4;
  const halfWidth = (region.gridWidth * CELL) / 2;
  const halfDepth = (region.gridDepth * CELL) / 2;

  const groundMat = new THREE.MeshStandardMaterial({
    map: textures.groundMap,
    bumpMap: textures.groundBump,
    bumpScale: 0.08,
    roughnessMap: textures.groundRoughness,
    color: 0xffffff,
    roughness: 0.88,
    metalness: 0.05,
  });
  const outerGround = new THREE.Mesh(new THREE.PlaneGeometry(360, 360), groundMat);
  outerGround.rotation.x = -Math.PI / 2;
  outerGround.position.y = 0;
  outerGround.receiveShadow = true;
  group.add(outerGround);

  // 中央戰區警示框線（偏移 y = 0.025 避免共面 Z-fighting）
  const borderMat = new THREE.MeshBasicMaterial({
    color: pal.hazardColor,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
  });
  const stripT = 0.45;
  const northStrip = new THREE.Mesh(new THREE.PlaneGeometry(halfWidth * 2, stripT), borderMat);
  northStrip.rotation.x = -Math.PI / 2;
  northStrip.position.set(0, 0.025, -halfDepth);
  group.add(northStrip);

  const southStrip = northStrip.clone();
  southStrip.position.z = halfDepth;
  group.add(southStrip);

  const eastStrip = new THREE.Mesh(new THREE.PlaneGeometry(stripT, halfDepth * 2), borderMat);
  eastStrip.rotation.x = -Math.PI / 2;
  eastStrip.position.set(halfWidth, 0.025, 0);
  group.add(eastStrip);

  const westStrip = eastStrip.clone();
  westStrip.position.x = -halfWidth;
  group.add(westStrip);

  // 出生點冷灰戰術標記圓環（低調不搶戲，避免與琥珀色近戰揮斬重色）
  const spawnRing = new THREE.Mesh(
    new THREE.RingGeometry(2.75, 2.95, 36),
    new THREE.MeshBasicMaterial({
      color: 0x64748b,
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  spawnRing.rotation.x = -Math.PI / 2;
  spawnRing.position.y = 0.028;
  group.add(spawnRing);

  // 3. 區域內部掩體（全區共用單一 ObstacleMaterialSet，節省 95%+ 材質配置）
  const obstacleMats = createObstacleMaterialSet(textures.hazardMap, pal.accentGlow);
  const rng = makeSeededRng(region.index * 9173 + 31);
  const obstacles: ObstacleCollider[] = [];
  const crystalProps: THREE.Group[] = [];

  const propPool: ('wreck_car' | 'barrier' | 'ruin_wall' | 'pillar' | 'crystal')[] =
    region.id === 'crystal_nest'
      ? ['crystal', 'crystal', 'ruin_wall', 'pillar']
      : region.id === 'fallen_sewer' || region.id === 'flooded_metro' || region.id === 'geothermal_shaft'
        ? ['pillar', 'barrier', 'ruin_wall']
        : region.id === 'underground_garage'
          ? ['pillar', 'barrier', 'wreck_car', 'ruin_wall']
          : ['wreck_car', 'barrier', 'ruin_wall', 'pillar'];

  const targetObs = Math.min(22, region.obstacleCount);
  let placed = 0;
  let attempts = 0;
  while (placed < targetObs && attempts < 240) {
    attempts++;
    const px = (rng() * 2 - 1) * (halfWidth - 5.5);
    const pz = (rng() * 2 - 1) * (halfDepth - 5.5);
    // 確保出生點半徑 8.5m 內完全開闊
    if (Math.hypot(px, pz) < 8.5) continue;

    // 避免與現有掩體重疊（保留寬敞走位通道 >= 4.2m）
    let tooClose = false;
    for (const o of obstacles) {
      if (Math.hypot(px - o.x, pz - o.z) < 6.4) {
        tooClose = true;
        break;
      }
    }
    if (tooClose) continue;

    const kind = propPool[Math.floor(rng() * propPool.length)];
    const prop = createObstacleProp(kind, textures.hazardMap, pal.accentGlow, obstacleMats);
    const rotRight = Math.floor(rng() * 4) * (Math.PI / 2);
    prop.group.position.set(px, 0, pz);
    prop.group.rotation.y = rotRight;
    group.add(prop.group);
    if (kind === 'crystal') crystalProps.push(prop.group);

    const swap = Math.round(rotRight / (Math.PI / 2)) % 2 === 1;
    obstacles.push({
      x: px,
      z: pz,
      halfW: swap ? prop.halfD : prop.halfW,
      halfD: swap ? prop.halfW : prop.halfD,
    });
    placed++;
  }

  // 4. 外圍實體障景殘件（都市地圖會自動避開十字大道出入口，保留真實街口暢通；地下群落維持圍合障壁）
  const perimeterCount = 20;
  const perimeterKinds: ('wreck_car' | 'barrier' | 'ruin_wall' | 'pillar' | 'crystal')[] =
    region.id === 'crystal_nest'
      ? ['crystal', 'pillar', 'ruin_wall']
      : pal.indoor
        ? ['pillar', 'ruin_wall', 'barrier']
        : ['ruin_wall', 'wreck_car', 'barrier'];

  for (let i = 0; i < perimeterCount; i++) {
    const angle = (i / perimeterCount) * Math.PI * 2;
    const edgeX = Math.cos(angle) * (halfWidth + 5.2 + rng() * 3.0);
    const edgeZ = Math.sin(angle) * (halfDepth + 5.2 + rng() * 3.0);
    if (isUrban && (Math.abs(edgeX) < 8.8 || Math.abs(edgeZ) < 8.8)) {
      continue;
    }
    const kind = perimeterKinds[i % perimeterKinds.length];
    const prop = createObstacleProp(kind, textures.hazardMap, pal.accentGlow, obstacleMats);
    prop.group.position.set(edgeX, 0, edgeZ);
    prop.group.rotation.y = isUrban ? (Math.abs(edgeX) > Math.abs(edgeZ) ? 0 : Math.PI * 0.5) : angle + Math.PI * 0.5;
    group.add(prop.group);
    if (kind === 'crystal') crystalProps.push(prop.group);
  }

  // 5. 場景邊緣灰霧、都市遠距高樓大廈／地下結構剪影與可開關克制恐怖細節
  const vista = createHorrorVista(region, halfWidth, halfDepth, highDetailVista);
  group.add(vista.root);

  scene.add(group);

  const dispose = () => {
    scene.remove(group);
    // 遍歷場景群組回收其餘掩體/裝飾網格的幾何與材質（共用材質集稍后統一釋放，重複 dispose 無副作用）
    const disposedMats = new Set<THREE.Material>();
    const disposedGeos = new Set<THREE.BufferGeometry>();
    group.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry && !disposedGeos.has(mesh.geometry)) {
        disposedGeos.add(mesh.geometry);
        mesh.geometry.dispose();
      }
      const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
      const mats = Array.isArray(material) ? material : material ? [material] : [];
      for (const m of mats) {
        if (m && !disposedMats.has(m)) {
          disposedMats.add(m);
          m.dispose();
        }
      }
    });
    textures.dispose();
    vista.dispose();
    obstacleMats.dispose();
    // 釋放主燈陰影貼圖，避免切區域累積 RT 洩漏
    if (keyLight.shadow.map) {
      keyLight.shadow.map.dispose();
      keyLight.shadow.map = null;
    }
    scene.background = null;
    scene.fog = null;
  };

  return {
    group,
    textures,
    halfWidth,
    halfDepth,
    obstacles,
    keyLight,
    vista,
    crystalProps,
    dispose,
  };
}
