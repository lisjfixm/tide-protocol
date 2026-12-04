/**
 * 《潮蝕協議》多部件程序化 3D 模型建構器（3–12 部件 THREE.Group，底面中心歸零對齊地面）
 * 涵蓋：幸存者英雄、四類感染者、區域首領與廢墟場景掩體
 */
import * as THREE from 'three';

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
  root: THREE.Group;
  bodyPivot: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  hitFlashMats: THREE.MeshStandardMaterial[];
  hpBarFill: THREE.Mesh;
  hpBarGroup: THREE.Group;
}

const sharedShadowGeo = new THREE.CircleGeometry(1, 20);
sharedShadowGeo.rotateX(-Math.PI / 2);

function addContactShadow(parent: THREE.Group, radius: number, shadowMap: THREE.Texture) {
  const mat = new THREE.MeshBasicMaterial({
    map: shadowMap,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const disc = new THREE.Mesh(sharedShadowGeo, mat);
  disc.scale.setScalar(radius);
  disc.position.y = 0.025;
  parent.add(disc);
}

/** 10 部件戰術裝甲「幸存者」模型（底面中心於 y=0） */
export function createSurvivorRig(shadowMap: THREE.Texture): SurvivorRig {
  const root = new THREE.Group();
  addContactShadow(root, 0.95, shadowMap);

  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  // 材質具明顯粗糙度與金屬度對比（>= 0.25）
  const suitMat = new THREE.MeshStandardMaterial({ color: 0x2a313a, roughness: 0.82, metalness: 0.15 });
  const plateMat = new THREE.MeshStandardMaterial({ color: 0x62707d, roughness: 0.34, metalness: 0.72 });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xe0912a,
    emissive: 0xb45309,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.5,
  });
  const visorMat = new THREE.MeshStandardMaterial({
    color: 0x38bdf8,
    emissive: 0x0ea5e9,
    emissiveIntensity: 1.15,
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

  // 雙腿（含戰術靴底座）
  const legGeo = new THREE.BoxGeometry(0.24, 0.72, 0.26);
  const leftLeg = new THREE.Mesh(legGeo, suitMat);
  leftLeg.position.set(-0.2, 0.36, 0);
  leftLeg.castShadow = true;
  bodyPivot.add(leftLeg);

  const rightLeg = new THREE.Mesh(legGeo, suitMat);
  rightLeg.position.set(0.2, 0.36, 0);
  rightLeg.castShadow = true;
  bodyPivot.add(rightLeg);

  // 軀幹與戰術胸甲
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.78, 0.4), suitMat);
  torso.position.set(0, 1.08, 0);
  torso.castShadow = true;
  bodyPivot.add(torso);

  const chestPlate = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.52, 0.46), plateMat);
  chestPlate.position.set(0, 1.16, 0.02);
  chestPlate.castShadow = true;
  bodyPivot.add(chestPlate);

  // 不對稱肩甲
  const pauldronGeo = new THREE.BoxGeometry(0.28, 0.24, 0.36);
  const leftPauldron = new THREE.Mesh(pauldronGeo, accentMat);
  leftPauldron.position.set(-0.46, 1.36, 0);
  leftPauldron.rotation.z = 0.2;
  leftPauldron.castShadow = true;
  bodyPivot.add(leftPauldron);

  const rightPauldron = new THREE.Mesh(pauldronGeo, plateMat);
  rightPauldron.position.set(0.46, 1.36, 0);
  rightPauldron.rotation.z = -0.2;
  rightPauldron.castShadow = true;
  bodyPivot.add(rightPauldron);

  // 雙臂
  const armGeo = new THREE.BoxGeometry(0.2, 0.62, 0.22);
  const leftArm = new THREE.Mesh(armGeo, suitMat);
  leftArm.position.set(-0.46, 1.0, 0.04);
  leftArm.castShadow = true;
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, suitMat);
  rightArm.position.set(0.46, 1.0, 0.04);
  rightArm.castShadow = true;
  // 右手持握戰術軍刃／步槍骨架，明確指示角色朝向
  const weaponBarrel = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.72), plateMat);
  weaponBarrel.position.set(0.02, -0.22, 0.34);
  rightArm.add(weaponBarrel);
  const weaponTip = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 0.24), accentMat);
  weaponTip.position.set(0.02, -0.22, 0.72);
  rightArm.add(weaponTip);
  bodyPivot.add(rightArm);

  // 頭盔與發光戰術護目鏡
  const helmet = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 0.48), plateMat);
  helmet.position.set(0, 1.72, 0);
  helmet.castShadow = true;
  bodyPivot.add(helmet);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.14, 0.1), visorMat);
  visor.position.set(0, 1.74, 0.22);
  bodyPivot.add(visor);

  // 背部潮蝕監測背包與緩存核心燈條
  const backpack = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.24), plateMat);
  backpack.position.set(0, 1.18, -0.3);
  backpack.castShadow = true;
  bodyPivot.add(backpack);

  const packCore = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.34, 10), packCoreMat);
  packCore.position.set(0, 1.18, -0.43);
  bodyPivot.add(packCore);

  // 近戰短刃環繞特效群組（平時淡隱，攻擊時亮起揮斬）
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
  const slashMesh = new THREE.Mesh(slashGeo, slashMat);
  bladeRing.add(slashMesh);
  root.add(bladeRing);

  // 環繞力場光環視覺圓盤（僅裝備環繞力場時顯示）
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

/** 建立四類感染者與區域首領多部件模型（每種具備明確剪影與色碼區隔） */
export function createEnemyRig(
  archetype: EnemyArchetype,
  shadowMap: THREE.Texture,
  scale = 1,
): EnemyRig {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  root.add(bodyPivot);

  const shadowR = archetype === 'boss' ? 2.1 : archetype === 'brute' ? 1.35 : 0.8;
  addContactShadow(root, shadowR * scale, shadowMap);

  const paletteMap: Record<
    EnemyArchetype,
    { skin: number; armor: number; glow: number; h: number; w: number }
  > = {
    swarmer: { skin: 0x4d7c58, armor: 0x222c26, glow: 0xff3b3b, h: 1.05, w: 1.05 },
    charger: { skin: 0x9b3b3b, armor: 0x2d1616, glow: 0xf97316, h: 1.02, w: 0.92 },
    spitter: { skin: 0x5c7c3e, armor: 0x24331d, glow: 0xa3e635, h: 1.1, w: 1.18 },
    brute: { skin: 0x5a5055, armor: 0x7a8391, glow: 0xf59e0b, h: 1.5, w: 1.55 },
    boss: { skin: 0x482630, armor: 0x9a5b13, glow: 0xf43f5e, h: 2.3, w: 2.2 },
  };
  const cfg = paletteMap[archetype];

  const skinMat = new THREE.MeshStandardMaterial({
    color: cfg.skin,
    roughness: 0.84,
    metalness: 0.08,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: cfg.armor,
    roughness: 0.38,
    metalness: 0.65,
  });
  const glowMat = new THREE.MeshStandardMaterial({
    color: cfg.glow,
    emissive: cfg.glow,
    emissiveIntensity: 1.45,
    roughness: 0.18,
    metalness: 0.2,
  });

  // 雙腿
  const legGeo = new THREE.BoxGeometry(0.22 * cfg.w, 0.58 * cfg.h, 0.22 * cfg.w);
  const legL = new THREE.Mesh(legGeo, armorMat);
  legL.position.set(-0.18 * cfg.w, 0.29 * cfg.h, 0);
  bodyPivot.add(legL);
  const legR = new THREE.Mesh(legGeo, armorMat);
  legR.position.set(0.18 * cfg.w, 0.29 * cfg.h, 0);
  bodyPivot.add(legR);

  // 駝背軀幹
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.62 * cfg.w, 0.72 * cfg.h, 0.38 * cfg.w),
    skinMat,
  );
  torso.position.set(0, 0.92 * cfg.h, 0.05 * cfg.w);
  torso.rotation.x = archetype === 'charger' ? 0.32 : 0.16;
  torso.castShadow = archetype === 'boss' || archetype === 'brute';
  bodyPivot.add(torso);

  // 頭部與雙眼
  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.4 * cfg.w, 0.38 * cfg.h, 0.4 * cfg.w),
    skinMat,
  );
  head.position.set(0, 1.46 * cfg.h, 0.14 * cfg.w);
  bodyPivot.add(head);

  const eyes = new THREE.Mesh(
    new THREE.BoxGeometry(0.28 * cfg.w, 0.08 * cfg.h, 0.08 * cfg.w),
    glowMat,
  );
  eyes.position.set(0, 1.49 * cfg.h, 0.33 * cfg.w);
  bodyPivot.add(eyes);

  // 前伸雙臂（攻擊揮擊節點）
  const armGeo = new THREE.BoxGeometry(0.18 * cfg.w, 0.62 * cfg.h, 0.18 * cfg.w);
  const leftArm = new THREE.Mesh(armGeo, skinMat);
  leftArm.position.set(-0.42 * cfg.w, 1.04 * cfg.h, 0.24 * cfg.w);
  leftArm.rotation.x = -Math.PI * 0.35;
  bodyPivot.add(leftArm);

  const rightArm = new THREE.Mesh(armGeo, skinMat);
  rightArm.position.set(0.42 * cfg.w, 1.04 * cfg.h, 0.24 * cfg.w);
  rightArm.rotation.x = -Math.PI * 0.35;
  bodyPivot.add(rightArm);

  // 依種類加入高辨識剪影特徵部件
  if (archetype === 'spitter') {
    const sac1 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.32, 0), glowMat);
    sac1.position.set(0, 1.15, -0.24);
    bodyPivot.add(sac1);
    const sac2 = new THREE.Mesh(new THREE.DodecahedronGeometry(0.2, 0), glowMat);
    sac2.position.set(0.22, 1.28, -0.15);
    bodyPivot.add(sac2);
  } else if (archetype === 'charger') {
    const spikeGeo = new THREE.ConeGeometry(0.1, 0.45, 5);
    for (let i = 0; i < 3; i++) {
      const sp = new THREE.Mesh(spikeGeo, glowMat);
      sp.position.set(0, 0.85 + i * 0.22, -0.24);
      sp.rotation.x = -0.85;
      bodyPivot.add(sp);
    }
  } else if (archetype === 'brute' || archetype === 'boss') {
    const shoulderL = new THREE.Mesh(
      new THREE.BoxGeometry(0.42 * cfg.w, 0.32 * cfg.h, 0.46 * cfg.w),
      armorMat,
    );
    shoulderL.position.set(-0.46 * cfg.w, 1.24 * cfg.h, 0.04);
    bodyPivot.add(shoulderL);
    const shoulderR = shoulderL.clone();
    shoulderR.position.x = 0.46 * cfg.w;
    bodyPivot.add(shoulderR);

    const core = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.24 * cfg.w, 0),
      glowMat,
    );
    core.position.set(0, 1.0 * cfg.h, 0.26 * cfg.w);
    bodyPivot.add(core);

    if (archetype === 'boss') {
      const hornGeo = new THREE.ConeGeometry(0.18, 0.95, 6);
      const hornL = new THREE.Mesh(hornGeo, armorMat);
      hornL.position.set(-0.45, 1.82 * cfg.h, 0.14);
      hornL.rotation.z = 0.35;
      bodyPivot.add(hornL);
      const hornR = hornL.clone();
      hornR.position.x = 0.45;
      hornR.rotation.z = -0.35;
      bodyPivot.add(hornR);
    }
  }

  bodyPivot.scale.setScalar(scale);

  // 頭頂簡潔世界空間血條（僅受傷後顯示，首領由上方 Boss Bar 呈現）
  const hpBarGroup = new THREE.Group();
  hpBarGroup.position.set(0, (1.92 * cfg.h) * scale, 0);
  hpBarGroup.visible = false;

  const barW = archetype === 'boss' ? 2.6 : 1.05;
  const barBg = new THREE.Mesh(
    new THREE.PlaneGeometry(barW, 0.14),
    new THREE.MeshBasicMaterial({ color: 0x0f172a, side: THREE.DoubleSide }),
  );
  hpBarGroup.add(barBg);

  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(barW - 0.04, 0.09),
    new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }),
  );
  hpBarFill.position.z = 0.01;
  hpBarGroup.add(hpBarFill);
  root.add(hpBarGroup);

  return {
    root,
    bodyPivot,
    leftArm,
    rightArm,
    hitFlashMats: [skinMat, armorMat],
    hpBarFill,
    hpBarGroup,
  };
}

/** 建構複合 4–7 部件廢墟場景物件（車輛殘骸、混凝土防撞墩、塌牆、管柱、晶簇） */
export function createObstacleProp(
  kind: 'wreck_car' | 'barrier' | 'ruin_wall' | 'pillar' | 'crystal',
  hazardMap: THREE.Texture,
  accentHex: string,
): { group: THREE.Group; halfW: number; halfD: number } {
  const group = new THREE.Group();
  const concreteMat = new THREE.MeshStandardMaterial({ color: 0x5c636a, roughness: 0.88, metalness: 0.06 });
  const rustMetalMat = new THREE.MeshStandardMaterial({ color: 0x6b4738, roughness: 0.56, metalness: 0.58 });
  const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x262c33, roughness: 0.42, metalness: 0.72 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.15, metalness: 0.85 });
  const hazardMat = new THREE.MeshStandardMaterial({ map: hazardMap, color: 0xffffff, roughness: 0.65, metalness: 0.15 });

  if (kind === 'wreck_car') {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.72, 4.2), rustMetalMat);
    chassis.position.y = 0.68;
    chassis.castShadow = true;
    chassis.receiveShadow = true;
    group.add(chassis);

    const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.62, 2.05), darkSteelMat);
    cabin.position.set(0, 1.32, -0.15);
    cabin.castShadow = true;
    group.add(cabin);

    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.44, 0.12), glassMat);
    windshield.position.set(0, 1.32, 0.88);
    windshield.rotation.x = -0.3;
    group.add(windshield);

    const wheelGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.28, 12);
    wheelGeo.rotateZ(Math.PI / 2);
    for (const [wx, wz] of [[-1.02, 1.25], [1.02, 1.25], [-1.02, -1.25], [1.02, -1.25]]) {
      const wheel = new THREE.Mesh(wheelGeo, darkSteelMat);
      wheel.position.set(wx, 0.36, wz);
      group.add(wheel);
    }

    const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.22, 0.28), hazardMat);
    bumper.position.set(0, 0.42, 2.15);
    group.add(bumper);

    return { group, halfW: 1.2, halfD: 2.25 };
  }

  if (kind === 'barrier') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.42, 1.15), concreteMat);
    base.position.y = 0.21;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    const upper = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.72, 0.66), concreteMat);
    upper.position.y = 0.76;
    upper.castShadow = true;
    group.add(upper);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(3.36, 0.24, 0.7), hazardMat);
    strip.position.y = 0.94;
    group.add(strip);

    const postGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.5, 6);
    for (const px of [-1.2, 1.2]) {
      const post = new THREE.Mesh(postGeo, darkSteelMat);
      post.position.set(px, 1.32, 0);
      group.add(post);
    }

    return { group, halfW: 1.75, halfD: 0.65 };
  }

  if (kind === 'ruin_wall') {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 0.85), concreteMat);
    wall.position.y = 1.1;
    wall.castShadow = true;
    wall.receiveShadow = true;
    group.add(wall);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.75, 0.82), concreteMat);
    cap.position.set(-0.6, 2.45, 0);
    cap.castShadow = true;
    group.add(cap);

    const rubble = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.55, 1.2), rustMetalMat);
    rubble.position.set(1.4, 0.275, 0.42);
    rubble.rotation.y = 0.35;
    group.add(rubble);

    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.5, 0.16), darkSteelMat);
    beam.position.set(1.1, 2.4, 0);
    beam.rotation.z = -0.32;
    group.add(beam);

    return { group, halfW: 2.15, halfD: 0.62 };
  }

  if (kind === 'crystal') {
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 1.75, 0.55, 7), concreteMat);
    plinth.position.y = 0.275;
    plinth.receiveShadow = true;
    group.add(plinth);

    const crystalMat = new THREE.MeshStandardMaterial({
      color: accentHex,
      emissive: accentHex,
      emissiveIntensity: 0.55,
      roughness: 0.18,
      metalness: 0.35,
    });
    const spireMain = new THREE.Mesh(new THREE.ConeGeometry(0.68, 3.6, 6), crystalMat);
    spireMain.position.set(0, 2.1, 0);
    spireMain.castShadow = true;
    group.add(spireMain);

    const spireA = new THREE.Mesh(new THREE.ConeGeometry(0.42, 2.4, 6), crystalMat);
    spireA.position.set(0.62, 1.35, 0.3);
    spireA.rotation.z = -0.32;
    group.add(spireA);

    const spireB = new THREE.Mesh(new THREE.ConeGeometry(0.36, 1.9, 6), crystalMat);
    spireB.position.set(-0.55, 1.1, -0.35);
    spireB.rotation.z = 0.38;
    group.add(spireB);

    return { group, halfW: 1.45, halfD: 1.45 };
  }

  // pillar
  const colBase = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.45, 1.9), concreteMat);
  colBase.position.y = 0.225;
  colBase.receiveShadow = true;
  group.add(colBase);

  const colShaft = new THREE.Mesh(new THREE.BoxGeometry(1.42, 4.4, 1.42), concreteMat);
  colShaft.position.y = 2.6;
  colShaft.castShadow = true;
  colShaft.receiveShadow = true;
  group.add(colShaft);

  const band = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 1.5), hazardMat);
  band.position.y = 1.4;
  group.add(band);

  const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.2, 10), rustMetalMat);
  pipe.position.set(0.82, 2.3, 0);
  group.add(pipe);

  return { group, halfW: 1.0, halfD: 1.0 };
}
