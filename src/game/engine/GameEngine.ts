import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { CoreSettings, EngineCallbacks, EngineSnapshot } from '../types';

// 预分配临时对象，避免渲染循环内产生 GC（沿用旧作零 GC 习惯）
const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _scale = new THREE.Vector3();
const _color = new THREE.Color();

const PARTICLE_CAP = 128;

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  size: number;
  life: number;
  maxLife: number;
  color: THREE.Color;
  gravity: number;
}

/**
 * 原型底座引擎。
 * 保留旧作验证过的 3D 逻辑：渲染器 / 软 GPU 探测、PMREM 环境反射、三点布光、
 * 分组（场景 / 实体 / 特效）、零 GC 实例化粒子池、统一输入中枢、缩放与失焦保护、
 * 跟随相机（trauma / kick / 偏移）、时钟驱动的主循环。
 * 旧作的敌人 AI、残影、房间生成、剧情与遗物逻辑已剥离，后续按潮蚀协议 GDD 重建。
 */
export class CoreEngine {
  private container: HTMLDivElement;
  private callbacks: EngineCallbacks;
  private settings: CoreSettings;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;

  private roomGroup = new THREE.Group();
  private entityGroup = new THREE.Group();
  private fxGroup = new THREE.Group();

  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private accentPointLight: THREE.PointLight;

  private particles: ParticleSlot[] = [];
  private particleCursor = 0;
  private particleMesh: THREE.InstancedMesh;

  // 玩家占位体（角色模型后续重做）
  private playerRig: THREE.Group;
  private playerBody!: THREE.Mesh;
  private playerX = 0;
  private playerZ = 4;
  private playerRotY = Math.PI;
  private playerVx = 0;
  private playerVz = 0;
  private playerHp = 100;
  private readonly maxHp = 100;
  private gaitPhase = 0;

  // 场地边界（米）；地图后续重做，先给一块安全活动区
  private readonly halfW = 16;
  private readonly halfD = 16;

  // 相机手感
  private cameraTrauma = 0;
  private cameraKickX = 0;
  private cameraKickZ = 0;
  private camPos = new THREE.Vector3(0, 9, 14);
  private camLook = new THREE.Vector3(0, 1, 0);

  // 输入中枢
  private keysHeld = new Set<string>();
  private keysJustPressed = new Set<string>();
  private mouseNdcX = 0;
  private mouseNdcY = 0;
  private mouseLeftDown = false;

  private raycaster = new THREE.Raycaster();
  private groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  private frameId = 0;
  private disposed = false;
  private lastTimeMs = 0;
  private runTimeSec = 0;
  private snapshotAccum = 0;

  private isSoftwareGl: boolean;

  constructor(
    container: HTMLDivElement,
    callbacks: EngineCallbacks,
    initialSettings: CoreSettings,
  ) {
    this.container = container;
    this.callbacks = callbacks;
    this.settings = { ...initialSettings };

    // 探测软件渲染（沿用旧作判断口径）
    this.isSoftwareGl = (() => {
      const probe = document.createElement('canvas').getContext('webgl2');
      if (!probe) return true;
      const ext = probe.getExtension('WEBGL_debug_renderer_info');
      const param = ext ? ext.UNMASKED_RENDERER_WEBGL : probe.RENDERER;
      const gpu = String(probe.getParameter(param));
      probe.getExtension('WEBGL_lose_context')?.loseContext();
      return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    })();

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    container.innerHTML = '';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x101318);
    this.scene.fog = new THREE.Fog(0x101318, 28, 70);

    this.camera = new THREE.PerspectiveCamera(
      52,
      (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight),
      0.2,
      160,
    );

    // 环境反射（沿用旧作 PMREM RoomEnvironment）
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 三点布光
    this.hemiLight = new THREE.HemisphereLight(0x5c6882, 0x241a14, 0.95);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xffa65c, 2.2);
    this.keyLight.position.set(14, 24, 14);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(1024, 1024);
    this.keyLight.shadow.camera.left = -24;
    this.keyLight.shadow.camera.right = 24;
    this.keyLight.shadow.camera.top = 24;
    this.keyLight.shadow.camera.bottom = -24;
    this.keyLight.shadow.camera.near = 2;
    this.keyLight.shadow.camera.far = 65;
    this.keyLight.shadow.bias = -0.0005;
    this.keyLight.shadow.normalBias = 0.02;
    this.scene.add(this.keyLight);

    this.accentPointLight = new THREE.PointLight(0xff7728, 2.4, 26, 1.5);
    this.accentPointLight.position.set(0, 4.5, 0);
    this.scene.add(this.accentPointLight);

    this.scene.add(this.roomGroup);
    this.scene.add(this.entityGroup);
    this.scene.add(this.fxGroup);

    // 零 GC 实例化粒子池
    const pGeo = new THREE.OctahedronGeometry(0.14, 0);
    const pMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.particleMesh = new THREE.InstancedMesh(pGeo, pMat, PARTICLE_CAP);
    this.particleMesh.frustumCulled = false;
    this.particleMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    for (let i = 0; i < PARTICLE_CAP; i++) {
      this.particles.push({
        active: false,
        x: 0,
        y: -100,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        size: 0.001,
        life: 0,
        maxLife: 1,
        color: new THREE.Color(0xff9238),
        gravity: 0,
      });
      _m4.makeScale(0, 0, 0);
      this.particleMesh.setMatrixAt(i, _m4);
      this.particleMesh.setColorAt(i, _color.setHex(0xff9238));
    }
    this.particleMesh.instanceMatrix.needsUpdate = true;
    if (this.particleMesh.instanceColor) this.particleMesh.instanceColor.needsUpdate = true;
    this.fxGroup.add(this.particleMesh);

    this.playerRig = this.buildPlaceholderPlayer();
    this.entityGroup.add(this.playerRig);

    this.buildGround();

    this.bindEvents();
    this.lastTimeMs = performance.now();
    this.scheduleNextFrame();
  }

  // === 场景搭建（占位，后续地图 / 角色重做时替换）===

  private buildGround(): void {
    const floorGeo = new THREE.PlaneGeometry(this.halfW * 2, this.halfD * 2);
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.95, metalness: 0.05 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.roomGroup.add(floor);

    const grid = new THREE.GridHelper(this.halfW * 2, 16, 0x3d434c, 0x32363d);
    grid.position.y = 0.01;
    this.roomGroup.add(grid);

    // 边界围边（占位障景，后续按场景换成实体掩体 / 墙体）
    const wallMat = new THREE.MeshStandardMaterial({ color: 0x383d45, roughness: 0.9 });
    const wallH = 1.2;
    const t = 0.4;
    const mkWall = (w: number, d: number, x: number, z: number) => {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(w, wallH, d), wallMat);
      wall.position.set(x, wallH / 2, z);
      wall.castShadow = true;
      wall.receiveShadow = true;
      this.roomGroup.add(wall);
    };
    mkWall(this.halfW * 2 + t, t, 0, -this.halfD);
    mkWall(this.halfW * 2 + t, t, 0, this.halfD);
    mkWall(t, this.halfD * 2, -this.halfW, 0);
    mkWall(t, this.halfD * 2, this.halfW, 0);
  }

  private buildPlaceholderPlayer(): THREE.Group {
    const rig = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({ color: 0x6f9fb8, roughness: 0.7, metalness: 0.1 });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.1, 0.45), bodyMat);
    body.position.y = 0.75;
    body.castShadow = true;
    this.playerBody = body;
    rig.add(body);

    const head = new THREE.Mesh(
      new THREE.BoxGeometry(0.42, 0.42, 0.42),
      new THREE.MeshStandardMaterial({ color: 0xd8c3a5, roughness: 0.8 }),
    );
    head.position.y = 1.55;
    head.castShadow = true;
    rig.add(head);

    rig.position.set(this.playerX, 0, this.playerZ);
    rig.rotation.y = this.playerRotY;
    return rig;
  }

  // === 输入事件（沿用旧作绑定口径）===

  private bindEvents(): void {
    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    document.addEventListener('visibilitychange', this.handleVisibilityChange);

    const dom = this.renderer.domElement;
    dom.addEventListener('pointermove', this.handlePointerMove);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    dom.addEventListener('pointerup', this.handlePointerUp);
    dom.addEventListener('contextmenu', this.handleContextMenu);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
  }

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.renderer.render(this.scene, this.camera);
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
  };

  private clearInput = (): void => {
    this.keysHeld.clear();
    this.keysJustPressed.clear();
    this.mouseLeftDown = false;
  };

  private handleWindowBlur = (): void => {
    this.clearInput();
  };

  private handleVisibilityChange = (): void => {
    if (document.hidden) this.clearInput();
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    const code = e.code;
    if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Tab'].includes(code)) {
      e.preventDefault();
    }
    if (!this.keysHeld.has(code)) this.keysJustPressed.add(code);
    this.keysHeld.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keysHeld.delete(e.code);
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    this.mouseNdcX = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.mouseNdcY = -(((e.clientY - rect.top) / rect.height) * 2 - 1);
  };

  private handlePointerDown = (e: PointerEvent): void => {
    this.handlePointerMove(e);
    if (e.button === 0) this.mouseLeftDown = true;
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.button === 0) this.mouseLeftDown = false;
  };

  // === 公共 API ===

  public updateSettings(next: CoreSettings): void {
    this.settings = { ...next };
  }

  public getSnapshot(): EngineSnapshot {
    return {
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerRotY: this.playerRotY,
      hp: this.playerHp,
      maxHp: this.maxHp,
      runTimeSec: this.runTimeSec,
    };
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    document.removeEventListener('visibilitychange', this.handleVisibilityChange);

    const dom = this.renderer.domElement;
    dom.removeEventListener('pointermove', this.handlePointerMove);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    dom.removeEventListener('pointerup', this.handlePointerUp);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);

    this.scene.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        const mat = obj.material;
        if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
        else mat.dispose();
      }
    });
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // === 主循环 ===

  private scheduleNextFrame(): void {
    this.frameId = requestAnimationFrame(this.tick);
  }

  private tick = (nowMs: number): void => {
    if (this.disposed) return;
    const dt = Math.min(0.05, Math.max(0.001, (nowMs - this.lastTimeMs) / 1000));
    this.lastTimeMs = nowMs;
    this.runTimeSec += dt;

    this.updatePlayer(dt);
    this.updateCamera(dt);
    this.updateParticles(dt);

    // 快照节流（沿用旧作 HUD 推送节奏）
    this.snapshotAccum += dt;
    if (this.snapshotAccum >= 0.1) {
      this.snapshotAccum = 0;
      this.callbacks.onSnapshot?.(this.getSnapshot());
    }

    this.keysJustPressed.clear();
    this.renderer.render(this.scene, this.camera);
    this.scheduleNextFrame();
  };

  private updatePlayer(dt: number): void {
    const speed = 5.2;
    let mx = 0;
    let mz = 0;
    if (this.keysHeld.has('KeyW') || this.keysHeld.has('ArrowUp')) mz -= 1;
    if (this.keysHeld.has('KeyS') || this.keysHeld.has('ArrowDown')) mz += 1;
    if (this.keysHeld.has('KeyA') || this.keysHeld.has('ArrowLeft')) mx -= 1;
    if (this.keysHeld.has('KeyD') || this.keysHeld.has('ArrowRight')) mx += 1;

    const moving = mx !== 0 || mz !== 0;
    if (moving) {
      const len = Math.hypot(mx, mz);
      mx /= len;
      mz /= len;
      this.playerVx = mx * speed;
      this.playerVz = mz * speed;
      this.playerX += this.playerVx * dt;
      this.playerZ += this.playerVz * dt;

      // 场地边界钳制
      this.playerX = THREE.MathUtils.clamp(this.playerX, -this.halfW + 0.6, this.halfW - 0.6);
      this.playerZ = THREE.MathUtils.clamp(this.playerZ, -this.halfD + 0.6, this.halfD - 0.6);

      const targetRot = Math.atan2(mx, mz);
      this.playerRotY = this.lerpAngle(this.playerRotY, targetRot, Math.min(1, dt * 12));
      this.gaitPhase += dt * 10;
      this.playerBody.position.y = 0.75 + Math.abs(Math.sin(this.gaitPhase)) * 0.06;
    } else {
      this.playerVx = 0;
      this.playerVz = 0;
      this.playerBody.position.y += (0.75 - this.playerBody.position.y) * Math.min(1, dt * 10);
    }

    this.playerRig.position.set(this.playerX, 0, this.playerZ);
    this.playerRig.rotation.y = this.playerRotY;
  }

  private updateCamera(dt: number): void {
    // 跟随相机：位于玩家身后，俯视跟随
    const camOffset = _v1.set(0, 9.5, 13);
    const desired = _v2.set(this.playerX + camOffset.x, camOffset.y, this.playerZ + camOffset.z);

    // trauma 衰减（沿用旧作手感字段）
    this.cameraTrauma = Math.max(0, this.cameraTrauma - dt * 2.2);
    this.cameraKickX *= Math.max(0, 1 - dt * 6);
    this.cameraKickZ *= Math.max(0, 1 - dt * 6);

    const shake = this.cameraTrauma * this.settings.cameraShake * 0.06;
    this.camPos.lerp(desired, Math.min(1, dt * 5));
    this.camera.position.set(
      this.camPos.x + this.cameraKickX + (shake > 0 ? (Math.random() - 0.5) * shake : 0),
      this.camPos.y,
      this.camPos.z + this.cameraKickZ + (shake > 0 ? (Math.random() - 0.5) * shake : 0),
    );

    this.camLook.lerp(_v1.set(this.playerX, 1, this.playerZ), Math.min(1, dt * 6));
    this.camera.lookAt(this.camLook);
  }

  private updateParticles(dt: number): void {
    let dirty = false;
    for (let i = 0; i < PARTICLE_CAP; i++) {
      const p = this.particles[i];
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.active = false;
        p.size = 0.001;
        _m4.makeScale(0, 0, 0);
        this.particleMesh.setMatrixAt(i, _m4);
        dirty = true;
        continue;
      }
      p.vy -= p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      const t = p.life / p.maxLife;
      _m4.compose(
        _v1.set(p.x, p.y, p.z),
        _q.identity(),
        _scale.setScalar(p.size * t),
      );
      this.particleMesh.setMatrixAt(i, _m4);
      dirty = true;
    }
    if (dirty) {
      this.particleMesh.instanceMatrix.needsUpdate = true;
    }
  }

  private lerpAngle(a: number, b: number, t: number): number {
    let diff = (b - a) % (Math.PI * 2);
    if (diff > Math.PI) diff -= Math.PI * 2;
    if (diff < -Math.PI) diff += Math.PI * 2;
    return a + diff * t;
  }
}
