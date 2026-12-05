/**
 * 《潮蝕協議》AAA 程序化 PBR CanvasTexture 材質庫
 * - 零外部檔案依賴、全數於記憶體動態生成
 * - 色彩貼圖一律採 THREE.SRGBColorSpace，法線／凹凸／粗糙度資料貼圖維持線性空間
 * - 提供地表濕瀝青 PBR、戰術槍鋼裝甲 PBR、澆鑄風化混凝土 PBR、焦黑車體鏽蝕金屬 PBR 與感染體生物肌理 PBR
 */
import * as THREE from 'three';

export interface ProceduralTextureSet {
  groundMap: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  groundRoughness: THREE.CanvasTexture;
  hazardMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

export interface SharedModelPbrTextures {
  armorMap: THREE.CanvasTexture;
  armorBump: THREE.CanvasTexture;
  concreteMap: THREE.CanvasTexture;
  concreteBump: THREE.CanvasTexture;
  rustMetalMap: THREE.CanvasTexture;
  rustMetalBump: THREE.CanvasTexture;
  bioSkinMap: THREE.CanvasTexture;
  bioSkinBump: THREE.CanvasTexture;
  dispose: () => void;
}

function hash2d(x: number, y: number, seed: number): number {
  const n = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
  return n - Math.floor(n);
}

/** 建立地表濕瀝青／戰區地面之色彩、凹凸與粗糙度（含局部積水低粗糙反光斑塊）貼圖 */
export function createProceduralTextures(
  primaryHex: string,
  secondaryHex: string,
  maxAnisotropy: number,
): ProceduralTextureSet {
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  // 1. 高細節地表色彩貼圖（瀝青顆粒＋混凝土伸縮縫＋油漬與局部暗潮水窪＋風化裂紋）
  const size = 512;
  const gCanvas = document.createElement('canvas');
  gCanvas.width = size;
  gCanvas.height = size;
  const ctx = gCanvas.getContext('2d')!;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, size, size);

  // 大尺度板塊色差與路基接縫
  ctx.fillStyle = secondaryHex;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      const h = hash2d(x, y, 11);
      ctx.globalAlpha = 0.14 + h * 0.18;
      ctx.fillRect(x * 128 + 2, y * 128 + 2, 124, 124);
    }
  }
  ctx.globalAlpha = 1;

  // 細密瀝青骨料顆粒（明暗微粒）
  for (let i = 0; i < 4200; i++) {
    const px = (i * 73 + Math.floor(i / 13) * 19) % size;
    const py = (i * 197 + Math.floor(i / 7) * 31) % size;
    const r = 1 + (i % 2);
    const kind = i % 5;
    ctx.fillStyle =
      kind === 0
        ? 'rgba(255,255,255,0.06)'
        : kind === 1
          ? 'rgba(0,0,0,0.14)'
          : 'rgba(20,24,30,0.08)';
    ctx.fillRect(px, py, r, r);
  }

  // 局部暗色潮濕水窪（配合下方粗糙度貼圖產生 3A 濕地高光倒影）
  const puddles = [
    { x: 112, y: 148, rx: 68, ry: 44, rot: 0.35 },
    { x: 368, y: 342, rx: 74, ry: 46, rot: -0.4 },
    { x: 392, y: 98, rx: 46, ry: 32, rot: 0.2 },
  ];
  for (const p of puddles) {
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(p.rot);
    const g = ctx.createRadialGradient(0, 0, 8, 0, 0, p.rx);
    g.addColorStop(0, 'rgba(6, 10, 16, 0.34)');
    g.addColorStop(0.65, 'rgba(8, 12, 18, 0.22)');
    g.addColorStop(1, 'rgba(8, 12, 18, 0)');
    ctx.fillStyle = g;
    ctx.scale(1, p.ry / p.rx);
    ctx.beginPath();
    ctx.arc(0, 0, p.rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 伸縮縫與微亮邊緣高光（呈現板塊倒角深度）
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    ctx.strokeStyle = 'rgba(0,0,0,0.44)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(p + 2, 0);
    ctx.lineTo(p + 2, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p + 2);
    ctx.lineTo(size, p + 2);
    ctx.stroke();
  }

  // 多分支地表龜裂
  ctx.strokeStyle = 'rgba(0,0,0,0.52)';
  ctx.lineWidth = 1.6;
  const cracks = [
    [36, 18, 72, 64, 60, 118, 84, 152],
    [286, 144, 338, 188, 384, 174, 424, 240],
    [126, 304, 164, 358, 146, 434, 178, 476],
    [348, 376, 408, 418, 468, 402],
  ];
  for (const pts of cracks) {
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let j = 2; j < pts.length; j += 2) {
      ctx.lineTo(pts[j], pts[j + 1]);
    }
    ctx.stroke();
  }

  const groundMap = new THREE.CanvasTexture(gCanvas);
  groundMap.colorSpace = THREE.SRGBColorSpace;
  groundMap.wrapS = THREE.RepeatWrapping;
  groundMap.wrapT = THREE.RepeatWrapping;
  groundMap.repeat.set(18, 18);
  groundMap.anisotropy = aniso;

  // 2. 對應高對比灰階凹凸貼圖（線性空間）
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 256;
  bCanvas.height = 256;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#848484';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2800; i++) {
    const v = 96 + ((i * 29) % 62);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect((i * 53) % 256, (i * 113) % 256, 2, 2);
  }
  bCtx.strokeStyle = '#282828';
  bCtx.lineWidth = 2.5;
  for (let i = 0; i <= 4; i++) {
    const p = i * 64;
    bCtx.beginPath();
    bCtx.moveTo(p, 0);
    bCtx.lineTo(p, 256);
    bCtx.stroke();
    bCtx.beginPath();
    bCtx.moveTo(0, p);
    bCtx.lineTo(256, p);
    bCtx.stroke();
  }
  const groundBump = new THREE.CanvasTexture(bCanvas);
  groundBump.wrapS = THREE.RepeatWrapping;
  groundBump.wrapT = THREE.RepeatWrapping;
  groundBump.repeat.set(18, 18);
  groundBump.anisotropy = aniso;

  // 3. 地表粗糙度貼圖（線性空間：乾燥瀝青高粗糙 0.88，潮濕水窪低粗糙 0.20 以反射環境光）
  const rCanvas = document.createElement('canvas');
  rCanvas.width = 256;
  rCanvas.height = 256;
  const rCtx = rCanvas.getContext('2d')!;
  rCtx.fillStyle = '#e2e2e2';
  rCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1200; i++) {
    const v = 198 + ((i * 37) % 44);
    rCtx.fillStyle = `rgb(${v},${v},${v})`;
    rCtx.fillRect((i * 61) % 256, (i * 97) % 256, 3, 3);
  }
  for (const p of puddles) {
    rCtx.save();
    rCtx.translate(p.x * 0.5, p.y * 0.5);
    rCtx.rotate(p.rot);
    const g = rCtx.createRadialGradient(0, 0, 4, 0, 0, p.rx * 0.5);
    g.addColorStop(0, 'rgba(38, 38, 38, 0.95)');
    g.addColorStop(0.7, 'rgba(72, 72, 72, 0.72)');
    g.addColorStop(1, 'rgba(226, 226, 226, 0)');
    rCtx.fillStyle = g;
    rCtx.scale(1, p.ry / p.rx);
    rCtx.beginPath();
    rCtx.arc(0, 0, p.rx * 0.5, 0, Math.PI * 2);
    rCtx.fill();
    rCtx.restore();
  }
  const groundRoughness = new THREE.CanvasTexture(rCanvas);
  groundRoughness.wrapS = THREE.RepeatWrapping;
  groundRoughness.wrapT = THREE.RepeatWrapping;
  groundRoughness.repeat.set(18, 18);
  groundRoughness.anisotropy = aniso;

  // 4. 工業黃黑警示條紋（含舊化磨損與螺栓孔）
  const hCanvas = document.createElement('canvas');
  hCanvas.width = 256;
  hCanvas.height = 64;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.fillStyle = '#d99526';
  hCtx.fillRect(0, 0, 256, 64);
  hCtx.fillStyle = '#181c22';
  for (let x = -64; x < 320; x += 32) {
    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.lineTo(x + 16, 0);
    hCtx.lineTo(x + 36, 64);
    hCtx.lineTo(x + 20, 64);
    hCtx.closePath();
    hCtx.fill();
  }
  // 邊緣磨損刮痕與污漬
  for (let i = 0; i < 160; i++) {
    hCtx.fillStyle = i % 2 === 0 ? 'rgba(18,22,26,0.34)' : 'rgba(255,236,196,0.12)';
    hCtx.fillRect((i * 47) % 256, (i * 23) % 64, 3 + (i % 5), 2);
  }
  hCtx.fillStyle = 'rgba(12, 16, 20, 0.34)';
  hCtx.fillRect(0, 0, 256, 7);
  hCtx.fillRect(0, 57, 256, 7);

  const hazardMap = new THREE.CanvasTexture(hCanvas);
  hazardMap.colorSpace = THREE.SRGBColorSpace;
  hazardMap.wrapS = THREE.RepeatWrapping;
  hazardMap.wrapT = THREE.RepeatWrapping;
  hazardMap.anisotropy = aniso;

  // 5. 角色與物件腳底接觸陰影（深實核心＋柔和羽化）
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 128;
  sCanvas.height = 128;
  const sCtx = sCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.72)');
  grad.addColorStop(0.45, 'rgba(0, 0, 0, 0.42)');
  grad.addColorStop(0.78, 'rgba(0, 0, 0, 0.14)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(sCanvas);

  return {
    groundMap,
    groundBump,
    groundRoughness,
    hazardMap,
    contactShadowMap,
    dispose: () => {
      groundMap.dispose();
      groundBump.dispose();
      groundRoughness.dispose();
      hazardMap.dispose();
      contactShadowMap.dispose();
    },
  };
}

/** 生成角色裝甲、澆鑄混凝土、鏽蝕車體與生物肌理專用之共用 PBR 貼圖組 */
export function createSharedModelPbrTextures(): SharedModelPbrTextures {
  // ---- A. 戰術拉絲槍鋼裝甲（面板接縫＋微鉚釘＋邊緣磨白＋金屬拉絲） ----
  const aCol = document.createElement('canvas');
  const aBmp = document.createElement('canvas');
  aCol.width = aBmp.width = 256;
  aCol.height = aBmp.height = 256;
  const ac = aCol.getContext('2d')!;
  const ab = aBmp.getContext('2d')!;

  ac.fillStyle = '#c8d0d8';
  ac.fillRect(0, 0, 256, 256);
  ab.fillStyle = '#808080';
  ab.fillRect(0, 0, 256, 256);

  // 水平金屬拉絲紋
  for (let y = 0; y < 256; y += 2) {
    const shade = 186 + Math.floor(hash2d(y, 1, 3) * 34);
    ac.fillStyle = `rgb(${shade},${shade + 4},${shade + 8})`;
    ac.fillRect(0, y, 256, 1);
    const bv = 118 + Math.floor(hash2d(y, 2, 3) * 20);
    ab.fillStyle = `rgb(${bv},${bv},${bv})`;
    ab.fillRect(0, y, 256, 1);
  }
  // 裝甲板塊接縫與微高光倒角
  const seams = [64, 128, 192];
  for (const s of seams) {
    ac.fillStyle = 'rgba(20, 26, 34, 0.55)';
    ac.fillRect(0, s, 256, 2);
    ac.fillRect(s, 0, 2, 256);
    ac.fillStyle = 'rgba(255, 255, 255, 0.22)';
    ac.fillRect(0, s + 2, 256, 1);
    ac.fillRect(s + 2, 0, 1, 256);

    ab.fillStyle = '#202020';
    ab.fillRect(0, s, 256, 3);
    ab.fillRect(s, 0, 3, 256);
    ab.fillStyle = '#c8c8c8';
    ab.fillRect(0, s + 3, 256, 1);
  }
  // 戰術螺栓／鉚釘點陣
  for (let y = 12; y < 256; y += 64) {
    for (let x = 12; x < 256; x += 64) {
      for (const [ox, oy] of [[0, 0], [40, 0], [0, 40], [40, 40]]) {
        ac.fillStyle = '#525c68';
        ac.beginPath();
        ac.arc(x + ox, y + oy, 2.2, 0, Math.PI * 2);
        ac.fill();
        ab.fillStyle = '#d8d8d8';
        ab.beginPath();
        ab.arc(x + ox, y + oy, 2.2, 0, Math.PI * 2);
        ab.fill();
      }
    }
  }
  // 細微戰鬥刮痕
  ac.strokeStyle = 'rgba(245, 250, 255, 0.32)';
  ac.lineWidth = 1;
  for (let i = 0; i < 24; i++) {
    const sx = (i * 47) % 240;
    const sy = (i * 83) % 240;
    ac.beginPath();
    ac.moveTo(sx, sy);
    ac.lineTo(sx + 10 + (i % 14), sy + ((i % 3) - 1) * 5);
    ac.stroke();
  }

  const armorMap = new THREE.CanvasTexture(aCol);
  armorMap.colorSpace = THREE.SRGBColorSpace;
  armorMap.wrapS = armorMap.wrapT = THREE.RepeatWrapping;
  const armorBump = new THREE.CanvasTexture(aBmp);
  armorBump.wrapS = armorBump.wrapT = THREE.RepeatWrapping;

  // ---- B. 澆鑄風化混凝土（模板接縫＋拉桿孔＋水漬垂流＋粗骨料孔洞） ----
  const cCol = document.createElement('canvas');
  const cBmp = document.createElement('canvas');
  cCol.width = cBmp.width = 256;
  cCol.height = cBmp.height = 256;
  const cc = cCol.getContext('2d')!;
  const cb = cBmp.getContext('2d')!;

  cc.fillStyle = '#9aa1a8';
  cc.fillRect(0, 0, 256, 256);
  cb.fillStyle = '#808080';
  cb.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 3400; i++) {
    const x = (i * 59) % 256;
    const y = (i * 107 + Math.floor(i / 11) * 13) % 256;
    const v = 115 + ((i * 23) % 58);
    cc.fillStyle = `rgb(${v},${v + 2},${v + 4})`;
    cc.fillRect(x, y, 2, 2);
    const bv = 86 + ((i * 31) % 80);
    cb.fillStyle = `rgb(${bv},${bv},${bv})`;
    cb.fillRect(x, y, 2, 2);
  }
  // 垂直雨水污漬
  for (let i = 0; i < 22; i++) {
    const x = (i * 37) % 256;
    const h = 42 + ((i * 29) % 140);
    const grad = cc.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(30, 34, 38, 0.42)');
    grad.addColorStop(1, 'rgba(30, 34, 38, 0)');
    cc.fillStyle = grad;
    cc.fillRect(x, (i * 19) % 90, 4 + (i % 6), h);
  }
  // 模板接縫與對拉螺栓圓孔
  cc.strokeStyle = 'rgba(28, 32, 36, 0.45)';
  cc.lineWidth = 2;
  cb.strokeStyle = '#303030';
  cb.lineWidth = 2.5;
  for (const p of [0, 128]) {
    cc.beginPath();
    cc.moveTo(0, p);
    cc.lineTo(256, p);
    cc.stroke();
    cb.beginPath();
    cb.moveTo(0, p);
    cb.lineTo(256, p);
    cb.stroke();
  }
  for (const py of [36, 92, 164, 220]) {
    for (const px of [44, 128, 212]) {
      cc.fillStyle = 'rgba(24, 28, 32, 0.58)';
      cc.beginPath();
      cc.arc(px, py, 3.2, 0, Math.PI * 2);
      cc.fill();
      cb.fillStyle = '#181818';
      cb.beginPath();
      cb.arc(px, py, 3.5, 0, Math.PI * 2);
      cb.fill();
    }
  }

  const concreteMap = new THREE.CanvasTexture(cCol);
  concreteMap.colorSpace = THREE.SRGBColorSpace;
  concreteMap.wrapS = concreteMap.wrapT = THREE.RepeatWrapping;
  const concreteBump = new THREE.CanvasTexture(cBmp);
  concreteBump.wrapS = concreteBump.wrapT = THREE.RepeatWrapping;

  // ---- C. 風化戰術車體塗裝與接縫鏽蝕（深霧灰藍漆面＋方向性接縫流鏽＋刮漆底漆＋焦痕，絕無圓點斑） ----
  const rCol = document.createElement('canvas');
  const rBmp = document.createElement('canvas');
  rCol.width = rBmp.width = 256;
  rCol.height = rBmp.height = 256;
  const rc = rCol.getContext('2d')!;
  const rb = rBmp.getContext('2d')!;

  // 基礎戰術霧面車漆（帶細微金屬珠光顆粒）
  rc.fillStyle = '#4e5862';
  rc.fillRect(0, 0, 256, 256);
  rb.fillStyle = '#848484';
  rb.fillRect(0, 0, 256, 256);

  // 細密漆面風化與微塵刷紋
  for (let y = 0; y < 256; y += 2) {
    const v = 72 + Math.floor(hash2d(y, 3, 9) * 18);
    rc.fillStyle = `rgb(${v},${v + 7},${v + 14})`;
    rc.fillRect(0, y, 256, 2);
  }
  for (let i = 0; i < 1800; i++) {
    const x = (i * 71) % 256;
    const y = (i * 131 + Math.floor(i / 9) * 7) % 256;
    rc.fillStyle = i % 3 === 0 ? 'rgba(18,22,26,0.22)' : 'rgba(195,205,215,0.06)';
    rc.fillRect(x, y, 2, 1);
  }
  // 鈑金接縫與沿縫流下的垂直氧化鏽漬（真實車體雨水鏽蝕條紋）
  const panelXs = [12, 128, 244];
  const panelYs = [86, 178];
  for (const px of panelXs) {
    rc.fillStyle = 'rgba(12, 15, 20, 0.72)';
    rc.fillRect(px, 0, 2, 256);
    rb.fillStyle = '#242424';
    rb.fillRect(px, 0, 3, 256);
    for (let k = 0; k < 5; k++) {
      const sy = (k * 53 + px) % 210;
      const sh = 24 + (k * 13) % 44;
      const rg = rc.createLinearGradient(0, sy, 0, sy + sh);
      rg.addColorStop(0, 'rgba(132, 66, 36, 0.52)');
      rg.addColorStop(1, 'rgba(132, 66, 36, 0)');
      rc.fillStyle = rg;
      rc.fillRect(px - 4, sy, 10, sh);
    }
  }
  for (const py of panelYs) {
    rc.fillStyle = 'rgba(14, 18, 22, 0.65)';
    rc.fillRect(0, py, 256, 2);
    rb.fillStyle = '#282828';
    rb.fillRect(0, py, 256, 2);
    const rg = rc.createLinearGradient(0, py, 0, py + 26);
    rg.addColorStop(0, 'rgba(116, 58, 32, 0.44)');
    rg.addColorStop(1, 'rgba(116, 58, 32, 0)');
    rc.fillStyle = rg;
    rc.fillRect(0, py + 2, 256, 24);
  }
  // 細長金屬擦傷刮痕
  rc.strokeStyle = 'rgba(180, 190, 200, 0.28)';
  rc.lineWidth = 1;
  rb.strokeStyle = '#c8c8c8';
  rb.lineWidth = 1;
  for (let i = 0; i < 18; i++) {
    const sx = (i * 43) % 220;
    const sy = (i * 61) % 235;
    rc.beginPath();
    rc.moveTo(sx, sy);
    rc.lineTo(sx + 18 + (i % 16), sy + ((i % 3) - 1) * 4);
    rc.stroke();
    rb.beginPath();
    rb.moveTo(sx, sy);
    rb.lineTo(sx + 18 + (i % 16), sy + ((i % 3) - 1) * 4);
    rb.stroke();
  }

  const rustMetalMap = new THREE.CanvasTexture(rCol);
  rustMetalMap.colorSpace = THREE.SRGBColorSpace;
  rustMetalMap.wrapS = rustMetalMap.wrapT = THREE.RepeatWrapping;
  const rustMetalBump = new THREE.CanvasTexture(rBmp);
  rustMetalBump.wrapS = rustMetalBump.wrapT = THREE.RepeatWrapping;

  // ---- D. 感染體生物肌理與血管脈絡（灰白可染色基調＋暗脈＋疤痕肌束） ----
  const sCol = document.createElement('canvas');
  const sBmp = document.createElement('canvas');
  sCol.width = sBmp.width = 256;
  sCol.height = sBmp.height = 256;
  const sc = sCol.getContext('2d')!;
  const sb = sBmp.getContext('2d')!;

  sc.fillStyle = '#bcc2ba';
  sc.fillRect(0, 0, 256, 256);
  sb.fillStyle = '#7e7e7e';
  sb.fillRect(0, 0, 256, 256);

  // 肌束纖維與病變斑紋
  for (let i = 0; i < 36; i++) {
    const y = (i * 17) % 256;
    sc.strokeStyle = i % 2 === 0 ? 'rgba(28, 20, 24, 0.34)' : 'rgba(218, 224, 214, 0.16)';
    sc.lineWidth = 3 + (i % 4);
    sc.beginPath();
    sc.moveTo(0, y);
    sc.bezierCurveTo(85, y + ((i % 3) - 1) * 14, 170, y - ((i % 3) - 1) * 14, 256, y);
    sc.stroke();

    sb.strokeStyle = i % 2 === 0 ? '#444444' : '#b8b8b8';
    sb.lineWidth = 3;
    sb.beginPath();
    sb.moveTo(0, y);
    sb.bezierCurveTo(85, y + ((i % 3) - 1) * 14, 170, y - ((i % 3) - 1) * 14, 256, y);
    sb.stroke();
  }
  // 皮下血管與潮蝕裂脈
  sc.strokeStyle = 'rgba(20, 10, 14, 0.56)';
  sc.lineWidth = 1.6;
  sb.strokeStyle = '#d4d4d4';
  sb.lineWidth = 2;
  for (let i = 0; i < 16; i++) {
    let vx = (i * 41) % 256;
    let vy = (i * 67) % 256;
    sc.beginPath();
    sb.beginPath();
    sc.moveTo(vx, vy);
    sb.moveTo(vx, vy);
    for (let s = 0; s < 5; s++) {
      vx += ((i + s) % 2 === 0 ? 1 : -1) * (10 + s * 5);
      vy += 12 + (i % 8);
      sc.lineTo(vx, vy);
      sb.lineTo(vx, vy);
    }
    sc.stroke();
    sb.stroke();
  }

  const bioSkinMap = new THREE.CanvasTexture(sCol);
  bioSkinMap.colorSpace = THREE.SRGBColorSpace;
  bioSkinMap.wrapS = bioSkinMap.wrapT = THREE.RepeatWrapping;
  const bioSkinBump = new THREE.CanvasTexture(sBmp);
  bioSkinBump.wrapS = bioSkinBump.wrapT = THREE.RepeatWrapping;

  return {
    armorMap,
    armorBump,
    concreteMap,
    concreteBump,
    rustMetalMap,
    rustMetalBump,
    bioSkinMap,
    bioSkinBump,
    dispose: () => {
      armorMap.dispose();
      armorBump.dispose();
      concreteMap.dispose();
      concreteBump.dispose();
      rustMetalMap.dispose();
      rustMetalBump.dispose();
      bioSkinMap.dispose();
      bioSkinBump.dispose();
    },
  };
}

/** 生成都市雨後瀝青大道專用 PBR 貼圖（細密瀝青骨料＋車轍輪跡＋焦油修補裂縫＋微濕粗糙度反射） */
export function createAsphaltRoadTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
} {
  const size = 256;
  const col = document.createElement('canvas');
  const bmp = document.createElement('canvas');
  const rgh = document.createElement('canvas');
  col.width = bmp.width = rgh.width = size;
  col.height = bmp.height = rgh.height = size;
  const cc = col.getContext('2d')!;
  const bc = bmp.getContext('2d')!;
  const rc = rgh.getContext('2d')!;

  cc.fillStyle = '#242a32';
  cc.fillRect(0, 0, size, size);
  bc.fillStyle = '#808080';
  bc.fillRect(0, 0, size, size);
  rc.fillStyle = '#d4d4d4';
  rc.fillRect(0, 0, size, size);

  // 雙側車轍深色壓痕（沿道路縱向，略具濕滑低粗糙）
  for (const tx of [56, 104, 152, 200]) {
    const g = cc.createLinearGradient(tx - 16, 0, tx + 16, 0);
    g.addColorStop(0, 'rgba(10,14,18,0)');
    g.addColorStop(0.5, 'rgba(10,14,18,0.28)');
    g.addColorStop(1, 'rgba(10,14,18,0)');
    cc.fillStyle = g;
    cc.fillRect(tx - 16, 0, 32, size);

    const rg = rc.createLinearGradient(tx - 16, 0, tx + 16, 0);
    rg.addColorStop(0, 'rgba(120,120,120,0)');
    rg.addColorStop(0.5, 'rgba(84,84,84,0.72)');
    rg.addColorStop(1, 'rgba(120,120,120,0)');
    rc.fillStyle = rg;
    rc.fillRect(tx - 16, 0, 32, size);
  }

  // 瀝青細密礦物骨料顆粒
  for (let i = 0; i < 3600; i++) {
    const x = (i * 53 + Math.floor(i / 17) * 11) % size;
    const y = (i * 101 + Math.floor(i / 7) * 13) % size;
    cc.fillStyle = i % 4 === 0 ? 'rgba(210,220,232,0.08)' : 'rgba(8,10,14,0.16)';
    cc.fillRect(x, y, 2, 2);
    const bv = 96 + ((i * 29) % 64);
    bc.fillStyle = `rgb(${bv},${bv},${bv})`;
    bc.fillRect(x, y, 2, 2);
  }

  // 焦油修補裂縫
  cc.strokeStyle = 'rgba(10, 12, 16, 0.72)';
  cc.lineWidth = 2.2;
  rc.strokeStyle = '#3c3c3c';
  rc.lineWidth = 3;
  for (const pts of [
    [22, 14, 58, 72, 46, 134, 78, 198],
    [182, 40, 210, 96, 194, 168, 224, 240],
  ]) {
    cc.beginPath();
    rc.beginPath();
    cc.moveTo(pts[0], pts[1]);
    rc.moveTo(pts[0], pts[1]);
    for (let j = 2; j < pts.length; j += 2) {
      cc.lineTo(pts[j], pts[j + 1]);
      rc.lineTo(pts[j], pts[j + 1]);
    }
    cc.stroke();
    rc.stroke();
  }

  const map = new THREE.CanvasTexture(col);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 42);

  const bumpMap = new THREE.CanvasTexture(bmp);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 42);

  const roughnessMap = new THREE.CanvasTexture(rgh);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(2, 42);

  return {
    map,
    bumpMap,
    roughnessMap,
    dispose: () => {
      map.dispose();
      bumpMap.dispose();
      roughnessMap.dispose();
    },
  };
}
