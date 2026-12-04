/**
 * 《潮蝕協議》程序化 CanvasTexture 材質庫（零外部檔案依賴、SRGBColorSpace 與最大各向異性）
 */
import * as THREE from 'three';

export interface ProceduralTextureSet {
  groundMap: THREE.CanvasTexture;
  groundBump: THREE.CanvasTexture;
  hazardMap: THREE.CanvasTexture;
  contactShadowMap: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(
  primaryHex: string,
  secondaryHex: string,
  maxAnisotropy: number,
): ProceduralTextureSet {
  // 1. 都市廢墟裂紋地面貼圖（混凝土板塊 + 裂縫 + 塵灰雜點）
  const size = 512;
  const gCanvas = document.createElement('canvas');
  gCanvas.width = size;
  gCanvas.height = size;
  const ctx = gCanvas.getContext('2d')!;

  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, size, size);

  // 細微混凝土板塊分隔
  ctx.fillStyle = secondaryHex;
  ctx.globalAlpha = 0.28;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      if ((x + y) % 2 === 0) {
        ctx.fillRect(x * 128 + 3, y * 128 + 3, 122, 122);
      }
    }
  }
  ctx.globalAlpha = 1;

  // 隨機風化斑點
  for (let i = 0; i < 1800; i++) {
    const px = ((i * 73) % size);
    const py = ((i * 197 + Math.floor(i / 7) * 31) % size);
    const r = 1 + (i % 3);
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(px, py, r, r);
  }

  // 板塊縫隙線
  ctx.strokeStyle = 'rgba(0,0,0,0.34)';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 4; i++) {
    const p = i * 128;
    ctx.beginPath();
    ctx.moveTo(p, 0);
    ctx.lineTo(p, size);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, p);
    ctx.lineTo(size, p);
    ctx.stroke();
  }

  // 風化裂縫
  ctx.strokeStyle = 'rgba(0,0,0,0.42)';
  ctx.lineWidth = 1.5;
  const cracks = [
    [40, 20, 75, 68, 62, 118],
    [290, 150, 340, 190, 385, 175, 420, 240],
    [130, 310, 165, 360, 148, 430],
    [350, 380, 410, 420, 465, 405],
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
  groundMap.anisotropy = Math.min(8, maxAnisotropy);

  // 2. 對應灰階凹凸貼圖（線性空間）
  const bCanvas = document.createElement('canvas');
  bCanvas.width = 256;
  bCanvas.height = 256;
  const bCtx = bCanvas.getContext('2d')!;
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 1600; i++) {
    const v = 105 + ((i * 29) % 45);
    bCtx.fillStyle = `rgb(${v},${v},${v})`;
    bCtx.fillRect((i * 53) % 256, (i * 113) % 256, 2, 2);
  }
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 2;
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

  // 3. 工業黃黑警示條紋（路障／防線設施）
  const hCanvas = document.createElement('canvas');
  hCanvas.width = 256;
  hCanvas.height = 64;
  const hCtx = hCanvas.getContext('2d')!;
  hCtx.fillStyle = '#d4912a';
  hCtx.fillRect(0, 0, 256, 64);
  hCtx.fillStyle = '#1f2328';
  for (let x = -64; x < 320; x += 32) {
    hCtx.beginPath();
    hCtx.moveTo(x, 0);
    hCtx.lineTo(x + 16, 0);
    hCtx.lineTo(x + 36, 64);
    hCtx.lineTo(x + 20, 64);
    hCtx.closePath();
    hCtx.fill();
  }
  // 舊化刮痕
  hCtx.fillStyle = 'rgba(20, 24, 28, 0.25)';
  hCtx.fillRect(0, 0, 256, 8);
  hCtx.fillRect(0, 56, 256, 8);

  const hazardMap = new THREE.CanvasTexture(hCanvas);
  hazardMap.colorSpace = THREE.SRGBColorSpace;
  hazardMap.wrapS = THREE.RepeatWrapping;
  hazardMap.wrapT = THREE.RepeatWrapping;
  hazardMap.anisotropy = Math.min(8, maxAnisotropy);

  // 4. 角色與物件腳底接觸陰影（柔邊徑向漸層）
  const sCanvas = document.createElement('canvas');
  sCanvas.width = 128;
  sCanvas.height = 128;
  const sCtx = sCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.62)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.28)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 128, 128);
  const contactShadowMap = new THREE.CanvasTexture(sCanvas);

  return {
    groundMap,
    groundBump,
    hazardMap,
    contactShadowMap,
    dispose: () => {
      groundMap.dispose();
      groundBump.dispose();
      hazardMap.dispose();
      contactShadowMap.dispose();
    },
  };
}
