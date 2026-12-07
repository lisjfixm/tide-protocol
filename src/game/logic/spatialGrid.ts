/**
 * 《潮蝕協議》零 GC 空間雜湊格網（Section 39）
 * 用於高波次與無盡超載模式加速敵人近鄰檢索、範圍判定與投射物命中檢測
 */

export interface SpatialPoint {
  x: number;
  z: number;
  radius: number;
}

export class SpatialHashGrid<T extends SpatialPoint> {
  private readonly cellSize: number;
  private readonly invCell: number;
  private readonly buckets = new Map<number, T[]>();
  private readonly usedKeys: number[] = [];

  constructor(cellSize = 4.5) {
    this.cellSize = Math.max(1, cellSize);
    this.invCell = 1 / this.cellSize;
  }

  private hashCell(cx: number, cz: number): number {
    // 支援座標範圍 [-4096..4095] 之無碰撞整數鍵；超出範圍時夾取避免負偏移造成鍵碰撞
    const ox = Math.max(0, Math.min(8191, cx + 4096));
    const oz = Math.max(0, Math.min(8191, cz + 4096));
    return (ox << 13) | oz;
  }

  public clear(): void {
    for (let i = 0; i < this.usedKeys.length; i++) {
      const arr = this.buckets.get(this.usedKeys[i]);
      if (arr) arr.length = 0;
    }
    this.usedKeys.length = 0;
  }

  public insert(item: T): void {
    const cx = Math.floor(item.x * this.invCell);
    const cz = Math.floor(item.z * this.invCell);
    const key = this.hashCell(cx, cz);
    let bucket = this.buckets.get(key);
    if (!bucket) {
      bucket = [];
      this.buckets.set(key, bucket);
    }
    if (bucket.length === 0) {
      this.usedKeys.push(key);
    }
    bucket.push(item);
  }

  /** 檢索以 (x, z) 為圓心、searchRadius 為半徑內可能相交的所有候選單位 */
  public queryRadius(x: number, z: number, searchRadius: number, out: T[]): T[] {
    out.length = 0;
    const pad = searchRadius + 2.2; // 涵蓋大型首領半徑
    const minCx = Math.floor((x - pad) * this.invCell);
    const maxCx = Math.floor((x + pad) * this.invCell);
    const minCz = Math.floor((z - pad) * this.invCell);
    const maxCz = Math.floor((z + pad) * this.invCell);

    for (let cx = minCx; cx <= maxCx; cx++) {
      for (let cz = minCz; cz <= maxCz; cz++) {
        const bucket = this.buckets.get(this.hashCell(cx, cz));
        if (!bucket || bucket.length === 0) continue;
        for (let i = 0; i < bucket.length; i++) {
          out.push(bucket[i]);
        }
      }
    }
    return out;
  }
}
