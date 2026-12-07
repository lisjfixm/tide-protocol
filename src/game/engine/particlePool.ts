/**
 * 《潮蝕協議》零 GC InstancedMesh 粒子池與地面預警圓環池
 */
import * as THREE from 'three';

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  gravity: number;
  color: THREE.Color;
}

const _dummy = new THREE.Object3D();

export class ParticlePool {
  private readonly capacity: number;
  private readonly slots: ParticleSlot[];
  private cursor = 0;
  private activeCount = 0;
  public readonly mesh: THREE.InstancedMesh;

  constructor(capacity = 360) {
    this.capacity = capacity;
    this.slots = Array.from({ length: capacity }, () => ({
      active: false,
      x: 0,
      y: -999,
      z: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      age: 0,
      life: 1,
      size: 0.15,
      gravity: 9.8,
      color: new THREE.Color(0xffffff),
    }));

    const geo = new THREE.BoxGeometry(1, 1, 1);
    const mat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.frustumCulled = false;

    for (let i = 0; i < capacity; i++) {
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0.0001);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      this.mesh.setColorAt(i, this.slots[i].color);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public burst(
    x: number,
    y: number,
    z: number,
    count: number,
    colorHex: number,
    speed = 5,
    size = 0.18,
    life = 0.45,
    gravity = 11,
  ) {
    for (let i = 0; i < count; i++) {
      const idx = this.cursor;
      const slot = this.slots[idx];
      this.cursor = (this.cursor + 1) % this.capacity;
      if (!slot.active) this.activeCount += 1;

      const angle = Math.random() * Math.PI * 2;
      const spd = speed * (0.4 + Math.random() * 0.8);
      slot.active = true;
      slot.x = x;
      slot.y = y;
      slot.z = z;
      slot.vx = Math.cos(angle) * spd;
      slot.vy = (0.35 + Math.random() * 0.85) * speed * 0.7;
      slot.vz = Math.sin(angle) * spd;
      slot.age = 0;
      const safeLife = Number.isFinite(life) && life > 0.05 ? life : 0.45;
      slot.life = safeLife * (0.75 + Math.random() * 0.45);
      slot.size = size * (0.7 + Math.random() * 0.6);
      slot.gravity = gravity;
      slot.color.setHex(colorHex);
      this.mesh.setColorAt(idx, slot.color);
    }
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public update(dt: number) {
    if (this.activeCount === 0) return;
    let dirty = false;
    for (let i = 0; i < this.capacity; i++) {
      const s = this.slots[i];
      if (!s.active) continue;
      dirty = true;
      s.age += dt;
      if (s.age >= s.life) {
        s.active = false;
        this.activeCount = Math.max(0, this.activeCount - 1);
        _dummy.position.set(0, -999, 0);
        _dummy.scale.setScalar(0.0001);
        _dummy.updateMatrix();
        this.mesh.setMatrixAt(i, _dummy.matrix);
        continue;
      }
      s.vy -= s.gravity * dt;
      s.x += s.vx * dt;
      s.y = Math.max(0.06, s.y + s.vy * dt);
      s.z += s.vz * dt;
      const t = 1 - s.age / s.life;
      _dummy.position.set(s.x, s.y, s.z);
      _dummy.rotation.set(s.age * 6, s.age * 4, 0);
      _dummy.scale.setScalar(s.size * t);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
    }
    if (dirty) {
      this.mesh.instanceMatrix.needsUpdate = true;
    }
  }

  public clear() {
    this.activeCount = 0;
    for (let i = 0; i < this.capacity; i++) {
      this.slots[i].active = false;
      _dummy.position.set(0, -999, 0);
      _dummy.scale.setScalar(0.0001);
      _dummy.updateMatrix();
      this.mesh.setMatrixAt(i, _dummy.matrix);
      this.mesh.setColorAt(i, this.slots[i].color.setHex(0xffffff));
    }
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  public dispose() {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
