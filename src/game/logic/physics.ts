/**
 * 《潮蝕協議》純函數 3D 平面碰撞與相機相對移動計算模組
 * 負責：相機相對移動向量、圓-方盒（Circle vs AABB）零穿模推擠、怪物互相分離、怪物與玩家實體碰撞、安全出生點檢驗
 */

export interface BoxCollider2D {
  x: number;
  z: number;
  halfW: number;
  halfD: number;
}

export interface CircleBody2D {
  x: number;
  z: number;
  radius: number;
  mass: number;
}

/**
 * 將搖桿／鍵盤輸入向量 (ax, az)（az = -1 代表向前、ax = +1 代表向右）
 * 依當前軌道相機偏航角 cameraYaw（弧度）轉換為世界 XZ 平面移動方向
 */
export function computeCameraRelativeMove(
  axisX: number,
  axisZ: number,
  cameraYaw: number,
): { x: number; z: number } {
  const len = Math.hypot(axisX, axisZ);
  if (len < 1e-4) return { x: 0, z: 0 };

  const nx = len > 1 ? axisX / len : axisX;
  const nz = len > 1 ? axisZ / len : axisZ;

  // 相機位於 (+sin(yaw), +cos(yaw)) 方向望向玩家，故相機前方為 (-sin(yaw), -cos(yaw))，右方為 (cos(yaw), -sin(yaw))
  const sinY = Math.sin(cameraYaw);
  const cosY = Math.cos(cameraYaw);
  const fwdX = -sinY;
  const fwdZ = -cosY;
  const rightX = cosY;
  const rightZ = -sinY;

  return {
    x: rightX * nx + fwdX * -nz,
    z: rightZ * nx + fwdZ * -nz,
  };
}

/**
 * 精確解析單一圓體與所有矩形掩體（AABB）的碰撞，確保實體絕不穿模；
 * 回傳修正後座標與是否接觸到掩體（用於怪物沿牆繞行轉向）
 */
export function resolveCircleObstacles(
  x: number,
  z: number,
  radius: number,
  obstacles: readonly BoxCollider2D[],
): { x: number; z: number; collided: boolean; normalX: number; normalZ: number } {
  let rx = x;
  let rz = z;
  let collided = false;
  let accNx = 0;
  let accNz = 0;

  // 兩輪解算以處理角落雙掩體夾擠；若首輪零碰撞即提早結束
  for (let pass = 0; pass < 2; pass++) {
    let passCollided = false;
    for (const o of obstacles) {
      const minX = o.x - o.halfW;
      const maxX = o.x + o.halfW;
      const minZ = o.z - o.halfD;
      const maxZ = o.z + o.halfD;

      const closestX = Math.max(minX, Math.min(maxX, rx));
      const closestZ = Math.max(minZ, Math.min(maxZ, rz));
      const dx = rx - closestX;
      const dz = rz - closestZ;
      const distSq = dx * dx + dz * dz;

      if (distSq < radius * radius) {
        collided = true;
        passCollided = true;
        if (distSq > 1e-8) {
          const dist = Math.sqrt(distSq);
          const nx = dx / dist;
          const nz = dz / dist;
          const push = radius - dist + 0.002;
          rx += nx * push;
          rz += nz * push;
          accNx += nx;
          accNz += nz;
        } else {
          // 圓心已深入矩形內部：沿最近邊界直接推出
          const leftPen = Math.abs(rx - minX);
          const rightPen = Math.abs(maxX - rx);
          const topPen = Math.abs(rz - minZ);
          const botPen = Math.abs(maxZ - rz);
          const minPen = Math.min(leftPen, rightPen, topPen, botPen);
          if (minPen === leftPen) {
            rx = minX - radius - 0.002;
            accNx -= 1;
          } else if (minPen === rightPen) {
            rx = maxX + radius + 0.002;
            accNx += 1;
          } else if (minPen === topPen) {
            rz = minZ - radius - 0.002;
            accNz -= 1;
          } else {
            rz = maxZ + radius + 0.002;
            accNz += 1;
          }
        }
      }
    }
    if (!passCollided) break;
  }

  const nLen = Math.hypot(accNx, accNz);
  return {
    x: rx,
    z: rz,
    collided,
    normalX: nLen > 1e-4 ? accNx / nLen : 0,
    normalZ: nLen > 1e-4 ? accNz / nLen : 0,
  };
}

/**
 * 怪物間多輪實體互斥分離（避免尸潮彼此重疊穿模；依質量比例分配位移，首領不被小怪推開）
 */
export function separateCircleBodies(bodies: CircleBody2D[], passes = 2): void {
  const n = bodies.length;
  if (n < 2) return;

  for (let pass = 0; pass < passes; pass++) {
    let anyMoved = false;
    for (let i = 0; i < n; i++) {
      const a = bodies[i];
      for (let j = i + 1; j < n; j++) {
        const b = bodies[j];
        const dx = b.x - a.x;
        const dz = b.z - a.z;
        const minDist = (a.radius + b.radius) * 1.03;
        const distSq = dx * dx + dz * dz;
        if (distSq >= minDist * minDist) continue;

        let nx = 1;
        let nz = 0;
        let dist = 0;
        if (distSq > 1e-6) {
          dist = Math.sqrt(distSq);
          nx = dx / dist;
          nz = dz / dist;
        } else {
          // 兩者完全重疊時依索引給出穩定切分方向
          const angle = ((i * 7 + j * 13) % 16) * (Math.PI / 8);
          nx = Math.cos(angle);
          nz = Math.sin(angle);
        }

        const overlap = minDist - dist;
        const invMassA = 1 / Math.max(0.1, a.mass);
        const invMassB = 1 / Math.max(0.1, b.mass);
        const invSum = invMassA + invMassB;
        const shareA = invMassA / invSum;
        const shareB = invMassB / invSum;

        a.x -= nx * overlap * shareA;
        a.z -= nz * overlap * shareA;
        b.x += nx * overlap * shareB;
        b.z += nz * overlap * shareB;
        anyMoved = true;
      }
    }
    if (!anyMoved) break;
  }
}

/**
 * 防止地面怪物穿透玩家身軀（當玩家起跳越過怪物頭頂時不阻擋）
 */
export function resolveEnemyPlayerSeparation(
  enemyX: number,
  enemyZ: number,
  enemyRadius: number,
  playerX: number,
  playerZ: number,
  playerRadius: number,
  playerY: number,
): { x: number; z: number } {
  if (playerY >= 1.35) {
    return { x: enemyX, z: enemyZ };
  }
  const dx = enemyX - playerX;
  const dz = enemyZ - playerZ;
  const minDist = enemyRadius + playerRadius;
  const distSq = dx * dx + dz * dz;
  if (distSq >= minDist * minDist) {
    return { x: enemyX, z: enemyZ };
  }
  const dist = Math.sqrt(Math.max(1e-6, distSq));
  const nx = distSq > 1e-6 ? dx / dist : 1;
  const nz = distSq > 1e-6 ? dz / dist : 0;
  return {
    x: playerX + nx * minDist,
    z: playerZ + nz * minDist,
  };
}

/**
 * 確保敵人出生點絕不落在掩體內部或超出安全邊界
 */
export function findSafeSpawnPoint(
  desiredX: number,
  desiredZ: number,
  radius: number,
  obstacles: readonly BoxCollider2D[],
  halfWidth: number,
  halfDepth: number,
): { x: number; z: number } {
  const maxW = Math.max(2, halfWidth - radius - 0.8);
  const maxD = Math.max(2, halfDepth - radius - 0.8);
  const clampedX = Math.max(-maxW, Math.min(maxW, desiredX));
  const clampedZ = Math.max(-maxD, Math.min(maxD, desiredZ));
  const resolved = resolveCircleObstacles(clampedX, clampedZ, radius + 0.35, obstacles);
  return {
    x: Math.max(-maxW, Math.min(maxW, resolved.x)),
    z: Math.max(-maxD, Math.min(maxD, resolved.z)),
  };
}
