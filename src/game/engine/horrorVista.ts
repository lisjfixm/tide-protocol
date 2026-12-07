/**
 * 《潮蝕協議》遠景與都市街區建構器
 * 設計原則：
 * 1. 地表都市區域（!region.palette.indoor：城郊防線、高架廢區、封鎖城區）：
 *    - 建構貫通東西與南北的正交都市大道、十字路口、斑馬線、人行道與街邊路燈，向場景邊緣灰霧延伸，絕不把主角圍死在圓環高牆內。
 *    - 建築依照街區象限正交排列於道路兩側（面向街道而非圍繞圓心），結合 1–2 層街邊店鋪（便利商店、藥局、五金行、珈琲館、維修廠，含遮雨棚與中文招牌）、4–6 層商住混合公寓（陽台、水塔）、中型商辦百貨與遠處退縮的摩天高樓大廈。
 *    - 恐怖細節（高解析 2D 剪影動畫）點綴於少數暗化店面櫥窗與高樓霧窗內，尺度克制、融霧低亮，支援即時開關。
 * 2. 地下／洞窟區域（region.palette.indoor === true）：
 *    - 不出現城市街道、店鋪或摩天樓，改以對應群落之地下封閉岩壁、隧道拱墩、裂槽與晶柱圍合。
 */
import * as THREE from 'three';
import type { RegionDef } from '../data/types';

export interface HorrorVistaController {
  root: THREE.Group;
  detailGroup: THREE.Group;
  setDetailEnabled: (enabled: boolean) => void;
  update: (dt: number, elapsed: number) => void;
  dispose: () => void;
}

/** 判斷區域是否屬於地表都市（僅都市區域出現街道、店鋪與遠方高樓大廈） */
export function isUrbanCityRegion(region: RegionDef): boolean {
  return !region.palette.indoor;
}

type VignetteKind = 'glass_hands' | 'blinds_struggle' | 'corridor_stalk';

interface CanvasVignetteTrack {
  kind: VignetteKind;
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  texture: THREE.CanvasTexture;
  phaseOffset: number;
}

interface MistBillboard {
  mesh: THREE.Mesh;
  baseX: number;
  baseY: number;
  baseZ: number;
  driftRadius: number;
  driftSpeed: number;
  phase: number;
}

interface BeaconProp {
  mat: THREE.MeshBasicMaterial;
  phase: number;
}

interface FlickerSignOrLamp {
  mat: THREE.MeshBasicMaterial;
  haloMat?: THREE.MeshBasicMaterial;
  seed: number;
  onColor: THREE.Color;
  offColor: THREE.Color;
}

interface DistantSmokeWisp {
  mesh: THREE.Mesh;
  baseY: number;
  maxRise: number;
  speed: number;
  phase: number;
}

/** 生成無硬邊的柔和徑向灰霧貼圖 */
function createSoftMistTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const puffs = [
    { x: 128, y: 138, r: 108, a: 0.42 },
    { x: 86, y: 146, r: 78, a: 0.3 },
    { x: 172, y: 144, r: 82, a: 0.28 },
    { x: 124, y: 102, r: 72, a: 0.22 },
  ];
  for (const p of puffs) {
    const g = ctx.createRadialGradient(p.x, p.y, 4, p.x, p.y, p.r);
    g.addColorStop(0, `rgba(220, 226, 232, ${p.a})`);
    g.addColorStop(0.55, `rgba(192, 200, 210, ${p.a * 0.45})`);
    g.addColorStop(1, 'rgba(170, 178, 188, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 繪製高密度摩天大廈與商辦大樓外牆貼圖 */
function createSkyscraperFacadeTexture(variant: number, regionTintHex: string): THREE.CanvasTexture {
  const w = 256;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  const paletteHex = variant === 0 ? '#1c222a' : variant === 1 ? '#222830' : '#262321';
  const baseCol = new THREE.Color(paletteHex);
  baseCol.lerp(new THREE.Color(regionTintHex), 0.2);
  ctx.fillStyle = `#${baseCol.getHexString()}`;
  ctx.fillRect(0, 0, w, h);

  const cols = variant === 1 ? 8 : 6;
  const rows = 22;
  const colW = w / cols;
  const rowH = h / rows;

  for (let i = 0; i < 32; i++) {
    const sx = (i * 53 + variant * 19) % w;
    const sy = (i * 89) % (h - 80);
    ctx.fillStyle = 'rgba(8, 10, 14, 0.24)';
    ctx.fillRect(sx, sy, 2 + (i % 4), 48 + ((i * 29) % 120));
  }

  for (let r = 0; r < rows; r++) {
    ctx.fillStyle = 'rgba(10, 13, 18, 0.52)';
    ctx.fillRect(0, r * rowH, w, 3);

    for (let c = 0; c < cols; c++) {
      const padX = 5;
      const padY = 5;
      const wx = c * colW + padX;
      const wy = r * rowH + padY;
      const ww = colW - padX * 2;
      const wh = rowH - padY * 1.5;

      const hash = ((r * 37 + c * 73 + variant * 101) >>> 0) % 97;
      if (hash === 7 || hash === 41) {
        ctx.fillStyle = 'rgba(164, 150, 122, 0.28)';
      } else if (hash === 19) {
        ctx.fillStyle = 'rgba(130, 154, 170, 0.24)';
      } else if (hash === 63) {
        ctx.fillStyle = 'rgba(138, 62, 54, 0.22)';
      } else if (hash % 5 === 0) {
        ctx.fillStyle = '#0c1015';
      } else {
        ctx.fillStyle = '#141a22';
      }
      ctx.fillRect(wx, wy, ww, wh);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 繪製老式住商混合公寓外牆貼圖（磁磚／紅磚底色、老窗格與空調暗痕） */
function createApartmentFacadeTexture(wallHex: string, overgrown: boolean): THREE.CanvasTexture {
  const w = 256;
  const h = 256;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, w, h);

  // 細微磁磚水平分隔線
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  for (let y = 0; y < h; y += 16) {
    ctx.fillRect(0, y, w, 1.5);
  }
  // 垂直水漬
  for (let i = 0; i < 18; i++) {
    ctx.fillStyle = 'rgba(12, 14, 16, 0.22)';
    ctx.fillRect((i * 43) % w, (i * 29) % (h - 50), 4 + (i % 4), 38 + (i % 55));
  }

  const cols = 4;
  const rows = 5;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const wx = 18 + c * 58;
      const wy = 14 + r * 48;
      const ww = 34;
      const wh = 28;

      ctx.fillStyle = '#0c0f14';
      ctx.fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
      const hVal = (r * 13 + c * 29) % 17;
      ctx.fillStyle = hVal === 3 ? 'rgba(190, 152, 96, 0.28)' : hVal === 9 ? '#1c242e' : '#101419';
      ctx.fillRect(wx, wy, ww, wh);

      // 窗框中柱
      ctx.fillStyle = '#1f252d';
      ctx.fillRect(wx + ww / 2 - 1, wy, 2, wh);
      // 下方鐵窗／冷氣口痕跡
      ctx.fillStyle = '#2b323b';
      ctx.fillRect(wx + 2, wy + wh + 2, 18, 6);
    }
  }

  if (overgrown) {
    ctx.fillStyle = 'rgba(54, 83, 46, 0.45)';
    for (let i = 0; i < 10; i++) {
      ctx.fillRect((i * 49) % (w - 16), 30 + (i * 31) % (h - 60), 10 + (i % 12), 45 + (i % 40));
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

/** 繪製傳統街邊店鋪一樓立面（含櫥窗、半拉下捲門與塗鴉／破損痕） */
function createShopfrontTexture(accentHex: string, shutterHalfClosed: boolean): THREE.CanvasTexture {
  const w = 256;
  const h = 128;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // 騎樓柱與外牆底
  ctx.fillStyle = '#252a32';
  ctx.fillRect(0, 0, w, h);

  // 兩側結構柱
  ctx.fillStyle = '#333a44';
  ctx.fillRect(0, 0, 18, h);
  ctx.fillRect(w - 18, 0, 18, h);

  // 上方招牌背板條
  ctx.fillStyle = '#151920';
  ctx.fillRect(18, 8, w - 36, 22);
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.72;
  ctx.fillRect(20, 10, w - 40, 4);
  ctx.globalAlpha = 1;

  // 左側玻璃落地櫥窗 + 右側店門
  const glassX = 24;
  const glassY = 38;
  const glassW = 136;
  const glassH = 84;
  ctx.fillStyle = '#0e151c';
  ctx.fillRect(glassX, glassY, glassW, glassH);

  // 室內陳列貨架微弱反光剪影
  ctx.fillStyle = 'rgba(130, 152, 168, 0.14)';
  ctx.fillRect(glassX + 10, glassY + 24, 34, 54);
  ctx.fillRect(glassX + 54, glassY + 28, 34, 50);
  ctx.fillRect(glassX + 98, glassY + 20, 28, 58);

  // 鐵捲門（部分下拉）
  const shutterH = shutterHalfClosed ? 44 : 18;
  ctx.fillStyle = '#3b424c';
  ctx.fillRect(glassX - 2, glassY, glassW + 4, shutterH);
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  for (let sy = glassY + 5; sy < glassY + shutterH; sy += 6) {
    ctx.fillRect(glassX - 2, sy, glassW + 4, 2);
  }

  // 右側雙開玻璃店門
  const doorX = 170;
  ctx.fillStyle = '#121922';
  ctx.fillRect(doorX, 38, 62, 86);
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 3;
  ctx.strokeRect(doorX, 38, 62, 86);
  ctx.beginPath();
  ctx.moveTo(doorX + 31, 38);
  ctx.lineTo(doorX + 31, 124);
  ctx.stroke();

  // 玻璃裂紋
  ctx.strokeStyle = 'rgba(203, 213, 225, 0.26)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(glassX + 18, glassY + 48);
  ctx.lineTo(glassX + 62, glassY + 76);
  ctx.lineTo(glassX + 86, glassY + 62);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 繪製街邊店鋪舊化招牌貼圖（如「24H 潮汐便利店」、「中央藥局」、「永盛五金」等） */
function createShopSignTexture(title: string, bgHex: string, textHex: string, subText: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 256, 64);

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 3;
  ctx.strokeRect(3, 3, 250, 58);

  // 舊化污漬角
  ctx.fillStyle = 'rgba(10, 12, 16, 0.35)';
  ctx.fillRect(0, 0, 44, 64);
  ctx.fillRect(216, 0, 40, 64);

  ctx.fillStyle = textHex;
  ctx.font = 'bold 24px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 128, 25);

  ctx.fillStyle = 'rgba(226, 232, 240, 0.72)';
  ctx.font = 'bold 11px monospace';
  ctx.fillText(subText, 128, 48);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** 繪製地下混凝土／岩壁紋理（用於非都市區域外圍圍護） */
function createSubterraneanWallTexture(primaryHex: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const base = new THREE.Color(primaryHex).multiplyScalar(0.65);
  ctx.fillStyle = `#${base.getHexString()}`;
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  for (let y = 0; y < 256; y += 32) {
    ctx.fillRect(0, y, 256, 3);
  }
  for (let i = 0; i < 28; i++) {
    const x = (i * 41) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.22)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(x, 0, 3 + (i % 5), 256);
  }
  ctx.fillStyle = accentHex;
  ctx.globalAlpha = 0.08;
  ctx.fillRect(0, 180, 256, 12);
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function drawLimb(
  ctx: CanvasRenderingContext2D,
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  width: number,
) {
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x0, y0);
  ctx.lineTo(x1, y1);
  ctx.stroke();
}

/** 更新 2D 窗內細緻恐怖剪影畫面（克制、自然、融霧） */
function renderHorrorVignetteFrame(track: CanvasVignetteTrack, elapsed: number) {
  const { ctx, canvas, kind, phaseOffset } = track;
  const W = canvas.width;
  const H = canvas.height;
  const t = elapsed + phaseOffset;

  const subtleDim =
    Math.sin(t * 9.1) * Math.sin(t * 3.7) > 0.86 ? 0.52 : 0.88 + Math.sin(t * 1.4) * 0.1;

  ctx.clearRect(0, 0, W, H);

  if (kind === 'glass_hands') {
    const bg = ctx.createRadialGradient(W * 0.48, H * 0.38, 8, W * 0.5, H * 0.55, W * 0.68);
    bg.addColorStop(0, `rgba(148, 134, 102, ${0.72 * subtleDim})`);
    bg.addColorStop(0.65, `rgba(74, 72, 62, ${0.58 * subtleDim})`);
    bg.addColorStop(1, 'rgba(18, 22, 26, 0.92)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const sway = Math.sin(t * 0.65) * 7;
    const headTilt = Math.sin(t * 0.95) * 0.16;
    const dragCycle = (t * 0.24) % 1;
    const palmDrop = dragCycle < 0.6 ? dragCycle * 28 : (1 - dragCycle) * 42;

    ctx.save();
    ctx.fillStyle = 'rgba(9, 11, 14, 0.86)';
    ctx.strokeStyle = 'rgba(9, 11, 14, 0.86)';

    const cx = W * 0.48 + sway;
    ctx.beginPath();
    ctx.moveTo(cx - 34, H + 4);
    ctx.quadraticCurveTo(cx - 32, H * 0.54, cx - 16, H * 0.44);
    ctx.quadraticCurveTo(cx + 4, H * 0.36, cx + 22, H * 0.48);
    ctx.quadraticCurveTo(cx + 34, H * 0.62, cx + 30, H + 4);
    ctx.closePath();
    ctx.fill();

    ctx.save();
    ctx.translate(cx - 2, H * 0.34);
    ctx.rotate(headTilt);
    ctx.beginPath();
    ctx.ellipse(0, 0, 14, 17, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const handX = cx - 34 + Math.sin(t * 0.7) * 4;
    const handY = H * 0.34 + palmDrop;
    drawLimb(ctx, cx - 18, H * 0.52, handX + 10, handY + 26, 11);
    drawLimb(ctx, handX + 10, handY + 26, handX, handY, 9);
    ctx.fillStyle = 'rgba(4, 6, 8, 0.95)';
    ctx.beginPath();
    ctx.ellipse(handX, handY, 7, 9, -0.25, 0, Math.PI * 2);
    ctx.fill();
    for (let f = -2; f <= 2; f++) {
      drawLimb(ctx, handX + f * 2, handY - 2, handX + f * 3.6, handY - 12 + Math.abs(f) * 2.2, 2.3);
    }

    const handRX = cx + 36;
    const handRY = H * 0.48 + Math.cos(t * 0.8) * 10;
    drawLimb(ctx, cx + 18, H * 0.52, handRX - 6, handRY + 18, 10);
    drawLimb(ctx, handRX - 6, handRY + 18, handRX, handRY, 8);
    ctx.restore();
  } else if (kind === 'blinds_struggle') {
    const pulse = 0.64 + 0.24 * Math.sin(t * 1.9);
    const bg = ctx.createRadialGradient(W * 0.52, H * 0.42, 6, W * 0.5, H * 0.5, W * 0.65);
    bg.addColorStop(0, `rgba(148, 42, 38, ${0.74 * pulse * subtleDim})`);
    bg.addColorStop(0.62, `rgba(72, 22, 22, ${0.58 * pulse})`);
    bg.addColorStop(1, 'rgba(14, 12, 14, 0.94)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const cyc = (t * 0.14) % 1;
    let fallT = 0;
    if (cyc < 0.22) fallT = 0;
    else if (cyc < 0.44) {
      const u = (cyc - 0.22) / 0.22;
      fallT = u * u * (3 - 2 * u);
    } else if (cyc < 0.86) fallT = 1;
    else fallT = 1 - (cyc - 0.86) / 0.14;

    const struggle = cyc >= 0.44 && cyc < 0.86 ? Math.sin(t * 6.2) : Math.sin(t * 2.1) * 0.3;

    ctx.save();
    ctx.fillStyle = 'rgba(7, 6, 8, 0.9)';
    ctx.strokeStyle = 'rgba(7, 6, 8, 0.9)';

    const vx = W * (0.38 - fallT * 0.08);
    const vy = H * (0.56 + fallT * 0.28);
    ctx.save();
    ctx.translate(vx, vy);
    ctx.rotate(-0.15 - fallT * 1.15 + struggle * 0.05);
    ctx.beginPath();
    ctx.ellipse(0, 8, 13, 26, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(0, -24, 11, 0, Math.PI * 2);
    ctx.fill();
    drawLimb(ctx, 8, -10, 26 + struggle * 5, -24 - struggle * 4, 7.5);
    drawLimb(ctx, -6, -8, 16, -28 + struggle * 5, 7);
    ctx.restore();

    const ax = W * (0.68 - fallT * 0.2);
    const ay = H * (0.52 + fallT * 0.2);
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(-0.22 - fallT * 0.62 + struggle * 0.08);
    ctx.beginPath();
    ctx.ellipse(0, 6, 15, 28, 0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-6, -25, 11, 13, -0.3, 0, Math.PI * 2);
    ctx.fill();
    drawLimb(ctx, -10, -10, -34, 4 + struggle * 6, 8.5);
    drawLimb(ctx, -6, -4, -28, 18 - struggle * 5, 8);
    ctx.restore();
    ctx.restore();

    ctx.fillStyle = 'rgba(10, 12, 15, 0.56)';
    for (let y = 6; y < H; y += 11) {
      ctx.fillRect(0, y, W, 4);
    }
  } else {
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, `rgba(116, 138, 152, ${0.58 * subtleDim})`);
    bg.addColorStop(0.7, `rgba(56, 68, 78, ${0.48 * subtleDim})`);
    bg.addColorStop(1, 'rgba(16, 20, 26, 0.9)');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    const p = (t * 0.09) % 1;
    const drawWalker = (normX: number, scale: number, hunch: number, bobSpeed: number) => {
      if (normX < -0.18 || normX > 1.18) return;
      const x = normX * W;
      const y = H * 0.72 + Math.abs(Math.sin(t * bobSpeed)) * 4.5;
      ctx.save();
      ctx.translate(x, y);
      ctx.scale(scale, scale);
      ctx.fillStyle = 'rgba(8, 11, 15, 0.84)';
      ctx.strokeStyle = 'rgba(8, 11, 15, 0.84)';

      ctx.beginPath();
      ctx.ellipse(hunch * 6, -18, 11, 24, hunch * 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.arc(hunch * 13, -46, 9.5, 0, Math.PI * 2);
      ctx.fill();

      const swing = Math.sin(t * bobSpeed) * 9;
      drawLimb(ctx, hunch * 6, -30, hunch * 18 + 12, -16 + swing * 0.5, 6.5);
      drawLimb(ctx, hunch * 2, -28, -4 + swing * 0.4, -4, 6);
      drawLimb(ctx, -3, 2, -6 - swing, 34, 7.5);
      drawLimb(ctx, 4, 2, 8 + swing, 34, 7.5);
      ctx.restore();
    };

    drawWalker(p * 1.45 - 0.1, 0.92, 0.35, 3.2);
    drawWalker((p - 0.24) * 1.35 - 0.1, 0.88, 0.58, 2.6);
    drawWalker((p - 0.38) * 1.35 - 0.1, 0.82, 0.48, 2.9);
  }

  const vignette = ctx.createRadialGradient(W * 0.5, H * 0.5, W * 0.18, W * 0.5, H * 0.5, W * 0.62);
  vignette.addColorStop(0, 'rgba(0,0,0,0)');
  vignette.addColorStop(1, 'rgba(8, 11, 15, 0.58)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, W, H);

  ctx.strokeStyle = '#090c10';
  ctx.lineWidth = 10;
  ctx.strokeRect(0, 0, W, H);
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(W * 0.33, 0);
  ctx.lineTo(W * 0.33, H);
  ctx.moveTo(W * 0.67, 0);
  ctx.lineTo(W * 0.67, H);
  ctx.moveTo(0, H * 0.52);
  ctx.lineTo(W, H * 0.52);
  ctx.stroke();

  track.texture.needsUpdate = true;
}

/** 建構都市街道網絡（真正貫通東西／南北大道、外環支線、人行道、斑馬線與路燈） */
function buildUrbanRoadNetwork(
  root: THREE.Group,
  detailGroup: THREE.Group,
  region: RegionDef,
  halfWidth: number,
  halfDepth: number,
  mistTex: THREE.CanvasTexture,
): FlickerSignOrLamp[] {
  const lamps: FlickerSignOrLamp[] = [];
  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x1b2027,
    roughness: 0.92,
    metalness: 0.06,
  });
  const sidewalkMat = new THREE.MeshStandardMaterial({
    color: 0x3b424c,
    roughness: 0.88,
    metalness: 0.05,
  });
  const curbMat = new THREE.MeshStandardMaterial({
    color: 0x525b68,
    roughness: 0.85,
    metalness: 0.08,
  });
  const yellowLineMat = new THREE.MeshBasicMaterial({
    color: 0xb48426,
    transparent: true,
    opacity: 0.62,
    depthWrite: false,
  });
  const whiteLineMat = new THREE.MeshBasicMaterial({
    color: 0xcbd5e1,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });

  const aveWidth = 13.6;
  const roadLen = 330;

  // 1. 主南北大道（沿 Z 軸貫通中央戰場並延伸至兩端灰霧）與主東西大道（沿 X 軸貫通）
  const nsRoad = new THREE.Mesh(new THREE.PlaneGeometry(aveWidth, roadLen), roadMat);
  nsRoad.rotation.x = -Math.PI / 2;
  nsRoad.position.y = 0.011;
  nsRoad.receiveShadow = true;
  root.add(nsRoad);

  const ewRoad = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, aveWidth), roadMat);
  ewRoad.rotation.x = -Math.PI / 2;
  ewRoad.position.y = 0.012;
  ewRoad.receiveShadow = true;
  root.add(ewRoad);

  // 2. 外環東西／南北橫街（形成清晰街區十字與巷道間隔，絕不形成封閉圓牆）
  const ringOffsetX = halfWidth + 9.5;
  const ringOffsetZ = halfDepth + 9.5;
  const sideRoadW = 9.5;
  for (const sx of [-ringOffsetX, ringOffsetX]) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(sideRoadW, roadLen), roadMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(sx, 0.01, 0);
    root.add(r);
  }
  for (const sz of [-ringOffsetZ, ringOffsetZ]) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, sideRoadW), roadMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(0, 0.01, sz);
    root.add(r);
  }

  // 更遠一層外區平行街道（將中層街區與遠距摩天樓分隔開）
  const outerCrossX = halfWidth + 40;
  const outerCrossZ = halfDepth + 40;
  for (const sx of [-outerCrossX, outerCrossX]) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(10.5, roadLen), roadMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(sx, 0.009, 0);
    root.add(r);
  }
  for (const sz of [-outerCrossZ, outerCrossZ]) {
    const r = new THREE.Mesh(new THREE.PlaneGeometry(roadLen, 10.5), roadMat);
    r.rotation.x = -Math.PI / 2;
    r.position.set(0, 0.009, sz);
    root.add(r);
  }

  // 3. 道路雙黃線與車道虛線（於十字路口斑馬線外側起筆，保留中央路口潔淨交會感）
  const startOffsetZ = halfDepth + 4.8;
  const startOffsetX = halfWidth + 4.8;
  const drawDashedRun = (
    axis: 'x' | 'z',
    offset: number,
    start: number,
    end: number,
    step: number,
    dashLen: number,
    mat: THREE.Material,
    w = 0.16,
  ) => {
    const minClear = axis === 'z' ? startOffsetZ : startOffsetX;
    for (let pos = start; pos <= end; pos += step) {
      if (Math.abs(pos) < minClear) continue;
      const geo =
        axis === 'z'
          ? new THREE.PlaneGeometry(w, dashLen)
          : new THREE.PlaneGeometry(dashLen, w);
      const m = new THREE.Mesh(geo, mat);
      m.rotation.x = -Math.PI / 2;
      m.position.set(axis === 'z' ? offset : pos, 0.018, axis === 'z' ? pos : offset);
      root.add(m);
    }
  };

  // 中央雙黃實線段（沿兩條主大道向外延伸）
  const lineLenZ = Math.max(40, 150 - startOffsetZ);
  const lineLenX = Math.max(40, 150 - startOffsetX);
  for (const sign of [-1, 1]) {
    for (const laneShift of [-0.22, 0.22]) {
      const segZ = new THREE.Mesh(new THREE.PlaneGeometry(0.14, lineLenZ), yellowLineMat);
      segZ.rotation.x = -Math.PI / 2;
      segZ.position.set(laneShift, 0.017, sign * (startOffsetZ + lineLenZ / 2));
      root.add(segZ);

      const segX = new THREE.Mesh(new THREE.PlaneGeometry(lineLenX, 0.14), yellowLineMat);
      segX.rotation.x = -Math.PI / 2;
      segX.position.set(sign * (startOffsetX + lineLenX / 2), 0.017, laneShift);
      root.add(segX);
    }
  }
  // 白色分隔虛線
  drawDashedRun('z', -3.4, -145, 145, 6.5, 2.8, whiteLineMat);
  drawDashedRun('z', 3.4, -145, 145, 6.5, 2.8, whiteLineMat);
  drawDashedRun('x', -3.4, -145, 145, 6.5, 2.8, whiteLineMat);
  drawDashedRun('x', 3.4, -145, 145, 6.5, 2.8, whiteLineMat);

  // 斑馬線（四個主大道出城口）
  for (const sign of [-1, 1]) {
    for (let s = -4.8; s <= 4.8; s += 1.6) {
      const cwZ = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 2.8), whiteLineMat);
      cwZ.rotation.x = -Math.PI / 2;
      cwZ.position.set(s, 0.019, sign * (halfDepth + 2.4));
      root.add(cwZ);

      const cwX = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.7), whiteLineMat);
      cwX.rotation.x = -Math.PI / 2;
      cwX.position.set(sign * (halfWidth + 2.4), 0.019, s);
      root.add(cwX);
    }
  }

  // 4. 四個街區象限的水泥人行道與路緣石（精準托住店鋪與街區底座，絕不與橫街重疊或侵入戰區）
  const aveEdge = aveWidth / 2; // 6.8m
  const swStartZ = ringOffsetZ + sideRoadW / 2 + 0.6;
  const swLenZ = 64;
  const swWidthNS = Math.max(22, halfWidth + 4);
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      // 南北大道兩側商街人行道
      const swNS = new THREE.Mesh(new THREE.BoxGeometry(swWidthNS, 0.16, swLenZ), sidewalkMat);
      swNS.position.set(sx * (aveEdge + swWidthNS / 2), 0.08, sz * (swStartZ + swLenZ / 2));
      root.add(swNS);

      // 東西大道兩側商街人行道
      const swStartX = ringOffsetX + sideRoadW / 2 + 0.6;
      const swEW = new THREE.Mesh(new THREE.BoxGeometry(swLenZ, 0.16, swWidthNS), sidewalkMat);
      swEW.position.set(sx * (swStartX + swLenZ / 2), 0.08, sz * (aveEdge + swWidthNS / 2));
      root.add(swEW);

      // 轉角路緣石柱
      const cornerCurb = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.24, 2.6), curbMat);
      cornerCurb.position.set(sx * (aveEdge + 1.3), 0.12, sz * (swStartZ + 1.3));
      root.add(cornerCurb);
    }
  }

  // 5. 高架廢區專屬：外圍斷裂高架橋柱與殘破橋面（沿西側／北側延伸，增強地形記憶點）
  if (region.id === 'overpass_ruins') {
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x3b3834, roughness: 0.9, metalness: 0.12 });
    for (let i = -3; i <= 3; i++) {
      if (Math.abs(i) === 0) continue; // 中央大道上方保留斷口！
      const zPos = i * 24;
      const pier = new THREE.Mesh(new THREE.BoxGeometry(2.6, 8.5, 2.6), curbMat);
      pier.position.set(-(halfWidth + 24), 4.25, zPos);
      root.add(pier);

      const deck = new THREE.Mesh(new THREE.BoxGeometry(10.5, 1.4, 21), deckMat);
      deck.position.set(-(halfWidth + 24), 9.0, zPos);
      deck.rotation.z = i === 1 ? -0.14 : 0;
      root.add(deck);
    }
  }

  // 6. 沿主大道兩側人行道邊緣整齊排列的街燈（面對路面，可隨細節開關）
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2a3038, roughness: 0.65, metalness: 0.6 });
  const lampPositions: { x: number; z: number; faceX: number }[] = [
    { x: -7.5, z: -(swStartZ + 6), faceX: 1 },
    { x: 7.5, z: -(swStartZ + 22), faceX: -1 },
    { x: -7.5, z: swStartZ + 8, faceX: 1 },
    { x: 7.5, z: swStartZ + 24, faceX: -1 },
    { x: -(ringOffsetX + 12), z: -7.5, faceX: 0 },
    { x: -(ringOffsetX + 28), z: 7.5, faceX: 0 },
    { x: ringOffsetX + 14, z: 7.5, faceX: 0 },
  ];

  lampPositions.forEach((lp, idx) => {
    const post = new THREE.Group();
    post.position.set(lp.x, 0, lp.z);
    if (lp.faceX === 1) post.rotation.y = Math.PI / 2;
    else if (lp.faceX === -1) post.rotation.y = -Math.PI / 2;
    else post.rotation.y = lp.z < 0 ? 0 : Math.PI;

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 6.2, 6), poleMat);
    pole.position.y = 3.1;
    pole.rotation.z = idx % 2 === 0 ? 0.04 : -0.05;
    post.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.11, 1.8), poleMat);
    arm.position.set(0, 6.05, 0.8);
    post.add(arm);

    const onColor = new THREE.Color(idx % 3 === 0 ? 0xd9864e : 0xa3b3c4);
    const offColor = new THREE.Color(0x282c32);
    const mat = new THREE.MeshBasicMaterial({ color: onColor.clone(), fog: true });
    const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.14, 0.24), mat);
    bulb.position.set(0, 5.95, 1.55);
    post.add(bulb);

    const haloMat = new THREE.MeshBasicMaterial({
      map: mistTex,
      color: onColor.clone(),
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
    });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 3.6), haloMat);
    halo.position.set(0, 5.65, 1.55);
    post.add(halo);

    detailGroup.add(post);
    lamps.push({ mat, haloMat, seed: idx * 2.9 + 0.4, onColor, offColor });
  });

  return lamps;
}

/** 建立 1–2 層街邊店鋪（含一樓落地櫥窗、鐵捲門、突出雨棚與中文商店招牌） */
function createStreetShopBuilding(
  opts: {
    w: number;
    d: number;
    floors: 1 | 2;
    shopTitle: string;
    shopSub: string;
    signBg: string;
    signText: string;
    awningHex: string;
    shutterHalf: boolean;
    overgrown: boolean;
  },
  shopTex: THREE.Texture,
  signTex: THREE.Texture,
  upperMat: THREE.Material,
  detailGroup: THREE.Group,
  worldPos: THREE.Vector3,
  rotY: number,
  flickerSigns: FlickerSignOrLamp[],
  vignetteTrack?: CanvasVignetteTrack,
): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(worldPos);
  g.rotation.y = rotY;

  const groundH = 4.2;
  const totalH = opts.floors === 2 ? 7.6 : groundH;

  const baseMat = new THREE.MeshStandardMaterial({ color: 0x252a33, roughness: 0.9, metalness: 0.12 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(opts.w, totalH, opts.d), opts.floors === 2 ? upperMat : baseMat);
  body.position.y = totalH / 2;
  g.add(body);

  // 一樓店面立面貼圖面（朝向 +Z 街道方向）
  const frontMat = new THREE.MeshStandardMaterial({ map: shopTex, roughness: 0.72, metalness: 0.18 });
  const frontFace = new THREE.Mesh(new THREE.PlaneGeometry(opts.w * 0.94, groundH * 0.94), frontMat);
  frontFace.position.set(0, groundH / 2, opts.d / 2 + 0.03);
  g.add(frontFace);

  // 突出門前遮雨棚
  const awningMat = new THREE.MeshStandardMaterial({
    color: opts.awningHex,
    roughness: 0.75,
    metalness: 0.15,
  });
  const awning = new THREE.Mesh(new THREE.BoxGeometry(opts.w * 0.92, 0.24, 1.9), awningMat);
  awning.position.set(0, 3.25, opts.d / 2 + 0.95);
  awning.rotation.x = 0.22;
  g.add(awning);

  // 屋頂女兒牆與空調外機／排氣管
  const parapet = new THREE.Mesh(new THREE.BoxGeometry(opts.w + 0.2, 0.55, opts.d + 0.2), baseMat);
  parapet.position.y = totalH + 0.25;
  g.add(parapet);

  const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.0, 1.1), upperMat);
  acUnit.position.set(-opts.w * 0.24, totalH + 0.8, -opts.d * 0.15);
  g.add(acUnit);

  // 商店橫式招牌（放入 detailGroup，其中部分保留微弱閃爍舊招牌氛圍）
  const dWrap = new THREE.Group();
  dWrap.position.copy(worldPos);
  dWrap.rotation.y = rotY;

  const signMat = new THREE.MeshBasicMaterial({ map: signTex, color: 0xd1d5db, fog: true });
  const signBoard = new THREE.Mesh(new THREE.BoxGeometry(Math.min(opts.w * 0.8, 7.2), 1.35, 0.24), signMat);
  signBoard.position.set(0, 4.15, opts.d / 2 + 0.28);
  signBoard.rotation.z = opts.shutterHalf ? -0.04 : 0.02;
  dWrap.add(signBoard);

  flickerSigns.push({
    mat: signMat,
    seed: worldPos.x * 0.37 + worldPos.z * 0.19,
    onColor: new THREE.Color(0xd8dde4),
    offColor: new THREE.Color(0x4b525c),
  });

  // 路邊自動販賣機 / 報刊箱
  const vendorMat = new THREE.MeshStandardMaterial({ color: 0x1e3a5f, roughness: 0.55, metalness: 0.35 });
  const vendor = new THREE.Mesh(new THREE.BoxGeometry(1.15, 2.05, 0.85), vendorMat);
  vendor.position.set(opts.w * 0.36, 1.02, opts.d / 2 + 0.52);
  dWrap.add(vendor);

  // 若配置了店內恐怖櫥窗剪影，貼附於一樓店面櫥窗
  if (vignetteTrack) {
    const winMat = new THREE.MeshBasicMaterial({
      map: vignetteTrack.texture,
      transparent: true,
      opacity: 0.78,
      fog: true,
    });
    const win = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 1.85), winMat);
    win.position.set(-opts.w * 0.14, 1.65, opts.d / 2 + 0.07);
    dWrap.add(win);
  }

  detailGroup.add(dWrap);
  return g;
}

/** 建構 4–7 層住商混合公寓（一樓小店鋪 + 上層陽台 + 屋頂水塔） */
function createMixedApartmentBuilding(
  w: number,
  h: number,
  d: number,
  facadeMat: THREE.Material,
  shopTex: THREE.Texture,
  signTex: THREE.Texture,
  awningHex: string,
  worldPos: THREE.Vector3,
  rotY: number,
  detailGroup: THREE.Group,
  vignetteTrack?: CanvasVignetteTrack,
): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(worldPos);
  g.rotation.y = rotY;

  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1b2028, roughness: 0.88, metalness: 0.18 });
  const hull = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), facadeMat);
  hull.position.y = h / 2;
  g.add(hull);

  // 一樓商鋪底座
  const shopFace = new THREE.Mesh(
    new THREE.PlaneGeometry(w * 0.92, 3.8),
    new THREE.MeshStandardMaterial({ map: shopTex, roughness: 0.75, metalness: 0.16 }),
  );
  shopFace.position.set(0, 2.0, d / 2 + 0.03);
  g.add(shopFace);

  const awning = new THREE.Mesh(
    new THREE.BoxGeometry(w * 0.92, 0.22, 1.75),
    new THREE.MeshStandardMaterial({ color: awningHex, roughness: 0.75 }),
  );
  awning.position.set(0, 3.65, d / 2 + 0.88);
  awning.rotation.x = 0.2;
  g.add(awning);

  // 突出的樓層陽台混凝土板
  const floors = Math.floor((h - 4) / 3.4);
  for (let f = 1; f < Math.min(floors, 5); f += 2) {
    const balc = new THREE.Mesh(new THREE.BoxGeometry(w * 0.62, 0.24, 1.25), trimMat);
    balc.position.set(-w * 0.12, 4.2 + f * 3.4, d / 2 + 0.6);
    g.add(balc);
  }

  // 屋頂水塔與女兒牆
  const tankMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.45, metalness: 0.58 });
  const tank = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.1, 2.6, 10), tankMat);
  tank.position.set(w * 0.22, h + 1.8, -d * 0.15);
  g.add(tank);

  // 懸掛直式／橫式商店招牌 + 選擇性中層窗內剪影（detailGroup）
  const dWrap = new THREE.Group();
  dWrap.position.copy(worldPos);
  dWrap.rotation.y = rotY;

  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(Math.min(w * 0.65, 6.2), 1.2, 0.22),
    new THREE.MeshBasicMaterial({ map: signTex, color: 0xcbd5e1, fog: true }),
  );
  signBoard.position.set(0, 4.45, d / 2 + 0.25);
  dWrap.add(signBoard);

  if (vignetteTrack) {
    const win = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 1.55),
      new THREE.MeshBasicMaterial({
        map: vignetteTrack.texture,
        transparent: true,
        opacity: 0.72,
        fog: true,
      }),
    );
    win.position.set(w * 0.18, Math.min(h - 3.2, 10.2), d / 2 + 0.08);
    dWrap.add(win);
  }

  detailGroup.add(dWrap);
  return g;
}

/** 建構都市四象限街區：店鋪排、商住混合公寓、加油站空地、商辦與遠距摩天高樓（面向街道，非圓環圍堵） */
function buildUrbanCityBlocks(
  root: THREE.Group,
  detailGroup: THREE.Group,
  region: RegionDef,
  halfWidth: number,
  halfDepth: number,
  mistTex: THREE.CanvasTexture,
  disposableTextures: THREE.Texture[],
): {
  vignettes: CanvasVignetteTrack[];
  beacons: BeaconProp[];
  flickers: FlickerSignOrLamp[];
  smokeWisps: DistantSmokeWisp[];
} {
  const pal = region.palette;
  const overgrown = region.id === 'quarantine_district';
  const isSuburbanOutskirts = region.id === 'outskirts_line';

  // 材質與紋理庫
  const skyMats = [0, 1, 2].map((v) => {
    const tex = createSkyscraperFacadeTexture(v, pal.fog);
    tex.repeat.set(1, 2.2);
    disposableTextures.push(tex);
    return new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.85, metalness: 0.22 });
  });

  const aptPalettes = ['#3a332f', '#323840', '#3d3932'];
  const aptMats = aptPalettes.map((hex) => {
    const tex = createApartmentFacadeTexture(hex, overgrown);
    tex.repeat.set(1, 1.4);
    disposableTextures.push(tex);
    return new THREE.MeshStandardMaterial({ map: tex, color: 0xffffff, roughness: 0.9, metalness: 0.1 });
  });

  const shopSpecs = [
    { title: '24H 潮汐便利店', sub: 'MART · OPEN 24H', bg: '#163547', text: '#f8fafc', awning: '#0e7490', accent: '#38bdf8', half: false },
    { title: '中央急救藥局', sub: 'PHARMACY · Rx', bg: '#183b2c', text: '#ecfccb', awning: '#15803d', accent: '#84cc16', half: true },
    { title: '老街深夜珈琲', sub: 'ROASTERY & CAFE', bg: '#3b2418', text: '#fde68a', awning: '#92400e', accent: '#f59e0b', half: false },
    { title: '永盛五金建材', sub: 'HARDWARE SUPPLY', bg: '#332b24', text: '#fed7aa', awning: '#b45309', accent: '#fb923c', half: true },
    { title: '新華電器修理', sub: 'REPAIR & PARTS', bg: '#222638', text: '#e0e7ff', awning: '#3730a3', accent: '#818cf8', half: false },
    { title: '夜市炭火食堂', sub: 'DINER · NO.42', bg: '#42191c', text: '#fecaca', awning: '#991b1b', accent: '#ef4444', half: true },
  ];

  const shopTextures = shopSpecs.map((s) => {
    const facade = createShopfrontTexture(s.accent, s.half);
    const sign = createShopSignTexture(s.title, s.bg, s.text, s.sub);
    disposableTextures.push(facade, sign);
    return { ...s, facade, sign };
  });

  const farTowerMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.fog).multiplyScalar(0.74),
    roughness: 0.92,
    metalness: 0.14,
  });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x171c23, roughness: 0.9, metalness: 0.25 });
  const spireMat = new THREE.MeshStandardMaterial({ color: 0x262d36, roughness: 0.6, metalness: 0.65 });

  // 3 軌 2D 細緻恐怖窗景（點綴於少數店鋪櫥窗或高樓中層窗）
  const vignetteKinds: VignetteKind[] = ['glass_hands', 'blinds_struggle', 'corridor_stalk'];
  const vignettes: CanvasVignetteTrack[] = vignetteKinds.map((kind, idx) => {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 144;
    const ctx = canvas.getContext('2d')!;
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    disposableTextures.push(texture);
    const track: CanvasVignetteTrack = { kind, canvas, ctx, texture, phaseOffset: idx * 4.7 };
    renderHorrorVignetteFrame(track, 0);
    return track;
  });

  const beacons: BeaconProp[] = [];
  const flickers: FlickerSignOrLamp[] = [];
  const smokeWisps: DistantSmokeWisp[] = [];

  // 計算街區起始坐標（避開外環道路 ringOffset + 5m 與中央主大道 |x| < 12, |z| < 12）
  const blockInX = halfWidth + 19.5;
  const blockInZ = halfDepth + 19.5;
  const aveSideX = 13.4; // 沿南北大道兩側街邊座標
  const aveSideZ = 13.4; // 沿東西大道兩側街邊座標

  // Helper：擺放街邊店鋪或混合公寓（嚴格沿街道方向正交擺放，不面朝圓心）
  let shopIdx = 0;
  const placeLot = (
    kind: 'shop1' | 'shop2' | 'apt' | 'depot' | 'office',
    x: number,
    z: number,
    rotY: number,
    withVignette = false,
  ) => {
    const sp = shopTextures[shopIdx % shopTextures.length];
    shopIdx++;
    const vTrack = withVignette ? vignettes[shopIdx % vignettes.length] : undefined;

    if (kind === 'shop1' || kind === 'shop2') {
      const w = 10.5 + (shopIdx % 3) * 1.6;
      const d = 8.5;
      const shop = createStreetShopBuilding(
        {
          w,
          d,
          floors: kind === 'shop2' ? 2 : 1,
          shopTitle: sp.title,
          shopSub: sp.sub,
          signBg: sp.bg,
          signText: sp.text,
          awningHex: sp.awning,
          shutterHalf: sp.half,
          overgrown,
        },
        sp.facade,
        sp.sign,
        aptMats[shopIdx % aptMats.length],
        detailGroup,
        new THREE.Vector3(x, 0, z),
        rotY,
        flickers,
        vTrack,
      );
      root.add(shop);
    } else if (kind === 'apt') {
      const w = 12.0 + (shopIdx % 3) * 1.8;
      const d = 10.5;
      const h = 15.5 + (shopIdx % 4) * 3.8;
      const apt = createMixedApartmentBuilding(
        w,
        h,
        d,
        aptMats[shopIdx % aptMats.length],
        sp.facade,
        sp.sign,
        sp.awning,
        new THREE.Vector3(x, 0, z),
        rotY,
        detailGroup,
        vTrack,
      );
      root.add(apt);
    } else if (kind === 'depot') {
      // 城郊加油站／路邊棚屋（提供開闊矮視野，打破高樓單調感）
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotY;
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(12, 0.65, 8),
        new THREE.MeshStandardMaterial({ color: 0x3b424c, roughness: 0.8 }),
      );
      roof.position.set(0, 4.4, 2);
      g.add(roof);
      for (const px of [-4.2, 4.2]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.6, 4.4, 0.6), trimMat);
        col.position.set(px, 2.2, 2);
        g.add(col);
      }
      const booth = new THREE.Mesh(
        new THREE.BoxGeometry(7.5, 3.6, 4.5),
        aptMats[1],
      );
      booth.position.set(0, 1.8, -2.5);
      g.add(booth);
      root.add(g);
    } else {
      // 中型商業辦公／百貨大樓（8–12 層）
      const w = 14.5;
      const d = 13.5;
      const h = 28 + (shopIdx % 4) * 4.5;
      const g = new THREE.Group();
      g.position.set(x, 0, z);
      g.rotation.y = rotY;
      const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), skyMats[shopIdx % skyMats.length]);
      body.position.y = h / 2;
      g.add(body);
      const podium = new THREE.Mesh(
        new THREE.BoxGeometry(w + 1.4, 5.2, d + 1.4),
        new THREE.MeshStandardMaterial({ color: 0x20262f, roughness: 0.85 }),
      );
      podium.position.y = 2.6;
      g.add(podium);
      const shopFace = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.85, 4.0),
        new THREE.MeshStandardMaterial({ map: sp.facade, roughness: 0.72 }),
      );
      shopFace.position.set(0, 2.2, d / 2 + 0.74);
      g.add(shopFace);
      root.add(g);
    }
  };

  // ==================== 1. 沿「南北主大道」與「東西主大道」兩側排列真實店鋪與商住樓 ====================
  // 每個方向 2 排街區，嚴格面向馬路（+X/-X/+Z/-Z），中央大道永遠暢通
  // (A) 沿南北主大道兩側（面向大道 X = 0，左排面朝 +X (Math.PI/2)，右排面朝 -X (-Math.PI/2)）
  const nsPositions = [
    blockInZ + 2,
    blockInZ + 17,
    blockInZ + 33,
    -(blockInZ + 2),
    -(blockInZ + 17),
    -(blockInZ + 33),
  ];
  nsPositions.forEach((zPos, i) => {
    // 西側街面（面朝 +X）
    const kindL = isSuburbanOutskirts && i === 0
      ? 'depot'
      : i % 3 === 0
        ? 'shop1'
        : i % 3 === 1
          ? 'apt'
          : 'shop2';
    placeLot(kindL, -aveSideX, zPos, Math.PI / 2, i === 1 || i === 4);

    // 東側街面（面朝 -X）
    const kindR = i % 3 === 0 ? 'shop2' : i % 3 === 1 ? 'shop1' : 'apt';
    placeLot(kindR, aveSideX, zPos, -Math.PI / 2, i === 2);
  });

  // (B) 沿東西主大道兩側（面向大道 Z = 0，北排面朝 +Z (0)，南排面朝 -Z (Math.PI)）
  const ewPositions = [
    blockInX + 2,
    blockInX + 17,
    blockInX + 33,
    -(blockInX + 2),
    -(blockInX + 17),
    -(blockInX + 33),
  ];
  ewPositions.forEach((xPos, i) => {
    const kindN = i % 3 === 0 ? 'shop1' : i % 3 === 1 ? 'apt' : 'office';
    placeLot(kindN, xPos, -aveSideZ, 0, i === 0 || i === 3);

    const kindS = isSuburbanOutskirts && i === 2 ? 'depot' : i % 2 === 0 ? 'shop2' : 'apt';
    placeLot(kindS, xPos, aveSideZ, Math.PI, i === 5);
  });

  // (C) 內街區轉角與第二進建築（商住公寓與中型商辦，刻意留出十字巷弄缺口與低矮街景視線）
  const cornerBlocks: { x: number; z: number; rotY: number; kind: 'apt' | 'office' | 'shop2' }[] = [
    { x: blockInX + 14, z: -(blockInZ + 14), rotY: 0, kind: 'office' },
    { x: -(blockInX + 14), z: -(blockInZ + 14), rotY: Math.PI / 2, kind: 'apt' },
    { x: blockInX + 14, z: blockInZ + 14, rotY: -Math.PI / 2, kind: 'apt' },
    { x: -(blockInX + 14), z: blockInZ + 14, rotY: Math.PI, kind: 'office' },
    // 再外一格轉角
    { x: blockInX + 31, z: -(blockInZ + 15), rotY: -Math.PI / 2, kind: 'apt' },
    { x: -(blockInX + 31), z: -(blockInZ + 15), rotY: Math.PI / 2, kind: 'shop2' },
    { x: blockInX + 15, z: -(blockInZ + 31), rotY: 0, kind: 'apt' },
    { x: -(blockInX + 15), z: -(blockInZ + 31), rotY: 0, kind: 'office' },
  ];
  for (const cb of cornerBlocks) {
    // 城郊防線省去部分厚重商辦以保持開闊天際
    if (isSuburbanOutskirts && cb.kind === 'office' && cb.z > 0) continue;
    placeLot(cb.kind, cb.x, cb.z, cb.rotY, false);
  }

  // ==================== 2. 遠距高樓大廈（按外區街區座標正交矗立，立於灰霧深處，不堵死街道視線） ====================
  const skyscraperSpots: { x: number; z: number; w: number; d: number; h: number; farSil?: boolean; vignette?: VignetteKind }[] = [
    // 東北城區摩天樓群
    { x: halfWidth + 54, z: -(halfDepth + 52), w: 14, d: 13, h: 58, vignette: 'blinds_struggle' },
    { x: halfWidth + 74, z: -(halfDepth + 34), w: 16, d: 14, h: 74 },
    { x: halfWidth + 36, z: -(halfDepth + 68), w: 15, d: 14, h: 66, vignette: 'corridor_stalk' },
    { x: halfWidth + 78, z: -(halfDepth + 72), w: 18, d: 16, h: 92, farSil: true },

    // 西北城區摩天樓群
    { x: -(halfWidth + 54), z: -(halfDepth + 52), w: 15, d: 13, h: 62, vignette: 'glass_hands' },
    { x: -(halfWidth + 72), z: -(halfDepth + 28), w: 14, d: 14, h: 70 },
    { x: -(halfWidth + 32), z: -(halfDepth + 72), w: 16, d: 15, h: 80, farSil: true },
    { x: -(halfWidth + 78), z: -(halfDepth + 74), w: 18, d: 17, h: 98, farSil: true },

    // 東南城區摩天樓群
    { x: halfWidth + 54, z: halfDepth + 52, w: 14, d: 14, h: 56, vignette: 'blinds_struggle' },
    { x: halfWidth + 74, z: halfDepth + 30, w: 15, d: 14, h: 72 },
    { x: halfWidth + 32, z: halfDepth + 72, w: 16, d: 15, h: 78, farSil: true },

    // 西南城區摩天樓群
    { x: -(halfWidth + 54), z: halfDepth + 52, w: 15, d: 13, h: 60, vignette: 'glass_hands' },
    { x: -(halfWidth + 72), z: halfDepth + 32, w: 16, d: 14, h: 76 },
    { x: -(halfWidth + 32), z: halfDepth + 74, w: 17, d: 15, h: 84, farSil: true },
  ];

  skyscraperSpots.forEach((sp, i) => {
    // 城郊防線較空曠，跳過幾棟過於密集的遠樓，凸顯郊區→市中心天際線層次
    if (isSuburbanOutskirts && i % 4 === 2) return;

    const tower = new THREE.Group();
    tower.position.set(sp.x, 0, sp.z);
    // 按城市街廓方向（0 或 Math.PI/2），不向中心傾斜旋轉
    tower.rotation.y = (i % 2) * (Math.PI / 2);

    const mat = sp.farSil ? farTowerMat : skyMats[i % skyMats.length];
    const body = new THREE.Mesh(new THREE.BoxGeometry(sp.w, sp.h, sp.d), mat);
    body.position.y = sp.h / 2;
    tower.add(body);

    const upperH = 10 + (i % 3) * 4;
    const upper = new THREE.Mesh(new THREE.BoxGeometry(sp.w * 0.7, upperH, sp.d * 0.7), mat);
    upper.position.y = sp.h + upperH / 2;
    tower.add(upper);

    if (!sp.farSil && i % 2 === 0) {
      const spireH = 11 + (i % 3) * 4;
      const spire = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.24, spireH, 6), spireMat);
      spire.position.set(sp.w * 0.14, sp.h + upperH + spireH / 2, 0);
      tower.add(spire);

      const bMat = new THREE.MeshBasicMaterial({ color: 0xdc2626, fog: true });
      const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.34, 6, 6), bMat);
      beacon.position.set(sp.w * 0.14, sp.h + upperH + spireH, 0);
      const bWrap = new THREE.Group();
      bWrap.position.copy(tower.position);
      bWrap.rotation.copy(tower.rotation);
      bWrap.add(beacon);
      detailGroup.add(bWrap);
      beacons.push({ mat: bMat, phase: i * 1.3 });
    }

    root.add(tower);

    // 克制尺幅的高樓霧窗恐怖細節
    if (sp.vignette) {
      const track = vignettes.find((v) => v.kind === sp.vignette) ?? vignettes[0];
      const dWrap = new THREE.Group();
      dWrap.position.copy(tower.position);
      // 讓該扇窗朝向較近的主大道
      dWrap.lookAt(0, 18, 0);

      const win = new THREE.Mesh(
        new THREE.PlaneGeometry(3.1, 1.75),
        new THREE.MeshBasicMaterial({
          map: track.texture,
          transparent: true,
          opacity: 0.72,
          fog: true,
        }),
      );
      win.position.set(0, 18 + (i % 3) * 4, sp.d / 2 + 0.18);
      dWrap.add(win);
      detailGroup.add(dWrap);
    }
  });

  // ==================== 3. 遠方灰煙縷（柔邊漸層，升騰於遠處街區上方） ====================
  const smokeMat = new THREE.MeshBasicMaterial({
    map: mistTex,
    color: 0x282e36,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: true,
  });
  const smokePlane = new THREE.PlaneGeometry(15, 15);
  const origins = [
    [-(halfWidth + 32), -(halfDepth + 32)],
    [halfWidth + 34, -(halfDepth + 28)],
    [halfWidth + 30, halfDepth + 32],
  ];
  for (let s = 0; s < origins.length; s++) {
    const [sx, sz] = origins[s];
    for (let k = 0; k < 3; k++) {
      const wisp = new THREE.Mesh(smokePlane, smokeMat);
      wisp.position.set(sx + (k - 1) * 2.5, 8 + k * 9, sz);
      wisp.lookAt(0, 14, 0);
      detailGroup.add(wisp);
      smokeWisps.push({
        mesh: wisp,
        baseY: 7,
        maxRise: 34,
        speed: 1.05 + s * 0.2,
        phase: k * 11 + s * 4.2,
      });
    }
  }

  return { vignettes, beacons, flickers, smokeWisps };
}

/** 建立場景邊緣灰霧帶（於邊界線外柔化地平線銜接） */
function buildPerimeterMistBand(
  parent: THREE.Group,
  region: RegionDef,
  halfWidth: number,
  halfDepth: number,
  mistTex: THREE.CanvasTexture,
  isUrban: boolean,
): MistBillboard[] {
  const mistBillboards: MistBillboard[] = [];

  const mistColor = new THREE.Color(isUrban ? '#76808b' : region.palette.fog);
  if (isUrban) {
    mistColor.lerp(new THREE.Color(region.palette.fog), 0.3);
  } else {
    mistColor.lerp(new THREE.Color('#6b7280'), 0.35);
  }

  const planeGeo = new THREE.PlaneGeometry(1, 1);

  if (isUrban) {
    // 都市地圖：灰霧主要盤踞於外圍街區端點與邊緣地帶，不在主大道近端直接遮擋視野
    const outerSpots = 24;
    const mat = new THREE.MeshBasicMaterial({
      map: mistTex,
      color: mistColor,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      side: THREE.DoubleSide,
      fog: true,
    });
    for (let i = 0; i < outerSpots; i++) {
      const angle = (i / outerSpots) * Math.PI * 2 + 0.15;
      const distX = halfWidth + 16 + (i % 3) * 8;
      const distZ = halfDepth + 16 + (i % 3) * 8;
      const bx = Math.cos(angle) * distX;
      const bz = Math.sin(angle) * distZ;
      const by = 4.6 + (i % 3) * 1.4;

      const mesh = new THREE.Mesh(planeGeo, mat);
      mesh.scale.set(28 + (i % 3) * 6, 12 + (i % 2) * 4, 1);
      mesh.position.set(bx, by, bz);
      mesh.lookAt(0, by * 0.5, 0);
      parent.add(mesh);

      mistBillboards.push({
        mesh,
        baseX: bx,
        baseY: by,
        baseZ: bz,
        driftRadius: 1.6,
        driftSpeed: 0.25 + (i % 3) * 0.08,
        phase: i * 1.1,
      });
    }
  } else {
    const rings = [
      { count: 20, offset: 5.5, width: 24, height: 10, baseY: 3.8, opacity: 0.28 },
      { count: 16, offset: 15, width: 34, height: 16, baseY: 6.2, opacity: 0.34 },
    ];
    for (let rIdx = 0; rIdx < rings.length; rIdx++) {
      const ring = rings[rIdx];
      const mat = new THREE.MeshBasicMaterial({
        map: mistTex,
        color: mistColor,
        transparent: true,
        opacity: ring.opacity,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: true,
      });
      for (let i = 0; i < ring.count; i++) {
        const angle = (i / ring.count) * Math.PI * 2 + rIdx * 0.23;
        const bx = Math.cos(angle) * (halfWidth + ring.offset);
        const bz = Math.sin(angle) * (halfDepth + ring.offset);
        const by = ring.baseY + (i % 3) * 0.6;
        const mesh = new THREE.Mesh(planeGeo, mat);
        mesh.scale.set(ring.width, ring.height, 1);
        mesh.position.set(bx, by, bz);
        mesh.lookAt(0, by * 0.55, 0);
        parent.add(mesh);
        mistBillboards.push({
          mesh,
          baseX: bx,
          baseY: by,
          baseZ: bz,
          driftRadius: 1.2,
          driftSpeed: 0.22,
          phase: i * 1.2 + rIdx,
        });
      }
    }
  }

  return mistBillboards;
}

/** 建構非都市（地下／洞窟／隧道／晶巢）外圍封閉結構剪影 */
function buildSubterraneanVista(
  root: THREE.Group,
  detailGroup: THREE.Group,
  region: RegionDef,
  halfWidth: number,
  halfDepth: number,
  mistTex: THREE.CanvasTexture,
  disposableTextures: THREE.Texture[],
): { lamps: FlickerSignOrLamp[] } {
  const pal = region.palette;
  const wallTex = createSubterraneanWallTexture(pal.groundPrimary, pal.accentGlow);
  wallTex.repeat.set(3, 2);
  disposableTextures.push(wallTex);

  const wallMat = new THREE.MeshStandardMaterial({
    map: wallTex,
    color: 0xffffff,
    roughness: 0.92,
    metalness: 0.14,
  });
  const darkRockMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(pal.groundPrimary).multiplyScalar(0.55),
    roughness: 0.95,
    metalness: 0.08,
  });

  const lamps: FlickerSignOrLamp[] = [];
  const segmentCount = 16;

  if (region.id === 'crystal_nest') {
    const crystalMat = new THREE.MeshStandardMaterial({
      color: 0x5b21b6,
      emissive: 0x6d28d9,
      emissiveIntensity: 0.35,
      roughness: 0.3,
      metalness: 0.4,
    });
    for (let i = 0; i < segmentCount; i++) {
      const a = (i / segmentCount) * Math.PI * 2;
      const rx = halfWidth + 20 + (i % 3) * 4.5;
      const rz = halfDepth + 20 + ((i + 1) % 3) * 4.5;
      const h = 24 + (i % 4) * 7;

      const cliff = new THREE.Mesh(new THREE.ConeGeometry(7.5 + (i % 3) * 2, h, 6), darkRockMat);
      cliff.position.set(Math.cos(a) * rx, h * 0.42, Math.sin(a) * rz);
      cliff.rotation.y = i * 0.9;
      root.add(cliff);

      if (i % 2 === 0) {
        const spireH = 14 + (i % 3) * 5;
        const spire = new THREE.Mesh(new THREE.OctahedronGeometry(2.6, 0), crystalMat);
        spire.scale.set(1, spireH / 5, 1);
        spire.position.set(Math.cos(a + 0.12) * (rx - 4), spireH * 0.45, Math.sin(a + 0.12) * (rz - 4));
        spire.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.18;
        detailGroup.add(spire);
      }
    }
  } else if (region.id === 'geothermal_shaft') {
    const glowMat = new THREE.MeshBasicMaterial({
      color: 0xc2410c,
      transparent: true,
      opacity: 0.35,
      fog: true,
    });
    for (let i = 0; i < segmentCount; i++) {
      const a = (i / segmentCount) * Math.PI * 2;
      const rx = halfWidth + 19 + (i % 3) * 3.8;
      const rz = halfDepth + 19 + (i % 3) * 3.8;
      const h = 28 + (i % 4) * 6;

      const rockWall = new THREE.Mesh(new THREE.BoxGeometry(24, h, 8), darkRockMat);
      rockWall.position.set(Math.cos(a) * rx, h * 0.45, Math.sin(a) * rz);
      rockWall.lookAt(0, h * 0.45, 0);
      root.add(rockWall);

      if (i % 3 === 0) {
        const fissure = new THREE.Mesh(new THREE.PlaneGeometry(1.1, h * 0.55), glowMat);
        fissure.position.set(Math.cos(a) * (rx - 4.2), h * 0.28, Math.sin(a) * (rz - 4.2));
        fissure.lookAt(0, h * 0.28, 0);
        detailGroup.add(fissure);
      }
    }
  } else {
    const accentColor = new THREE.Color(pal.accentGlow);
    const offColor = new THREE.Color(0x1f262c);

    for (let i = 0; i < segmentCount; i++) {
      const a = (i / segmentCount) * Math.PI * 2;
      const rx = halfWidth + 18 + (i % 2) * 3.5;
      const rz = halfDepth + 18 + (i % 2) * 3.5;
      const h = 16 + (i % 3) * 3.5;

      const bulkhead = new THREE.Group();
      bulkhead.position.set(Math.cos(a) * rx, 0, Math.sin(a) * rz);
      bulkhead.lookAt(0, 0, 0);

      const wall = new THREE.Mesh(new THREE.BoxGeometry(26, h, 4.5), wallMat);
      wall.position.y = h / 2;
      bulkhead.add(wall);

      const pier = new THREE.Mesh(new THREE.BoxGeometry(3.2, h + 1.5, 6.4), darkRockMat);
      pier.position.set(-8.5, (h + 1.5) / 2, 0.9);
      bulkhead.add(pier);

      root.add(bulkhead);

      if (i % 3 === 0) {
        const lWrap = new THREE.Group();
        lWrap.position.copy(bulkhead.position);
        lWrap.rotation.copy(bulkhead.rotation);

        const mat = new THREE.MeshBasicMaterial({ color: accentColor.clone(), fog: true });
        const bulb = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.24, 0.24), mat);
        bulb.position.set(0, 7.2, 2.5);
        lWrap.add(bulb);

        const haloMat = new THREE.MeshBasicMaterial({
          map: mistTex,
          color: accentColor.clone(),
          transparent: true,
          opacity: 0.16,
          depthWrite: false,
          side: THREE.DoubleSide,
          fog: true,
        });
        const halo = new THREE.Mesh(new THREE.PlaneGeometry(4.2, 4.2), haloMat);
        halo.position.set(0, 7.2, 2.65);
        lWrap.add(halo);

        detailGroup.add(lWrap);
        lamps.push({ mat, haloMat, seed: i * 2.3, onColor: accentColor, offColor });
      }
    }
  }

  return { lamps };
}

/** 建構完整遠景與場景邊緣灰霧系統 */
export function createHorrorVista(
  region: RegionDef,
  halfWidth: number,
  halfDepth: number,
  initialDetailEnabled: boolean,
): HorrorVistaController {
  const root = new THREE.Group();
  const detailGroup = new THREE.Group();
  detailGroup.visible = initialDetailEnabled;
  root.add(detailGroup);

  const disposableTextures: THREE.Texture[] = [];
  const mistTex = createSoftMistTexture();
  disposableTextures.push(mistTex);

  const isUrban = isUrbanCityRegion(region);

  const mistBillboards = buildPerimeterMistBand(
    root,
    region,
    halfWidth,
    halfDepth,
    mistTex,
    isUrban,
  );

  let vignettes: CanvasVignetteTrack[] = [];
  let beacons: BeaconProp[] = [];
  let flickers: FlickerSignOrLamp[] = [];
  let smokeWisps: DistantSmokeWisp[] = [];

  if (isUrban) {
    const roadLamps = buildUrbanRoadNetwork(
      root,
      detailGroup,
      region,
      halfWidth,
      halfDepth,
      mistTex,
    );
    const urban = buildUrbanCityBlocks(
      root,
      detailGroup,
      region,
      halfWidth,
      halfDepth,
      mistTex,
      disposableTextures,
    );
    vignettes = urban.vignettes;
    beacons = urban.beacons;
    flickers = [...roadLamps, ...urban.flickers];
    smokeWisps = urban.smokeWisps;
  } else {
    const sub = buildSubterraneanVista(
      root,
      detailGroup,
      region,
      halfWidth,
      halfDepth,
      mistTex,
      disposableTextures,
    );
    flickers = sub.lamps;
  }

  let detailEnabled = initialDetailEnabled;
  let vignetteAccum = 0;

  const setDetailEnabled = (enabled: boolean) => {
    detailEnabled = enabled;
    detailGroup.visible = enabled;
  };

  const update = (dt: number, elapsed: number) => {
    for (const m of mistBillboards) {
      const ox = Math.sin(elapsed * m.driftSpeed + m.phase) * m.driftRadius;
      const oy = Math.cos(elapsed * 0.4 + m.phase) * 0.45;
      m.mesh.position.set(m.baseX + ox, m.baseY + oy, m.baseZ);
      m.mesh.lookAt(0, (m.baseY + oy) * 0.5, 0);
    }

    if (!detailEnabled) return;

    if (vignettes.length > 0) {
      vignetteAccum += dt;
      if (vignetteAccum >= 0.065) {
        vignetteAccum = 0;
        for (const track of vignettes) {
          renderHorrorVignetteFrame(track, elapsed);
        }
      }
    }

    for (const b of beacons) {
      const lit = Math.sin(elapsed * 1.4 + b.phase) > 0.45;
      b.mat.color.setHex(lit ? 0xdc2626 : 0x3b1212);
    }

    for (const f of flickers) {
      const t = elapsed + f.seed;
      const dip = Math.sin(t * 7.7) * Math.cos(t * 3.1) > 0.78;
      if (f.haloMat) f.haloMat.opacity = dip ? 0.04 : 0.14;
      f.mat.color.copy(dip ? f.offColor : f.onColor);
    }

    for (const w of smokeWisps) {
      const h = (elapsed * w.speed + w.phase) % w.maxRise;
      w.mesh.position.y = w.baseY + h;
      const sc = 0.8 + (h / w.maxRise) * 1.45;
      w.mesh.scale.setScalar(sc);
    }
  };

  const dispose = () => {
    // 遍歷整個 vista（含 detailGroup）回收幾何體與材質，切區域時不殘留 GPU 資源
    const disposedMats = new Set<THREE.Material>();
    const disposedGeos = new Set<THREE.BufferGeometry>();
    root.traverse((obj) => {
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
    for (const tex of disposableTextures) {
      tex.dispose();
    }
  };

  return {
    root,
    detailGroup,
    setDetailEnabled,
    update,
    dispose,
  };
}
