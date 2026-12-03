/**
 * 潮蚀协议（Tide Erosion Protocol）核心类型。
 * 旧作的角色 / 敌人 / 遗物 / 房间 / 剧情数据已剥离，此处仅保留新原型底座所需的最小结构。
 */

export interface CoreSettings {
  /** 相机震动强度 0–150 */
  cameraShake: number;
  muted: boolean;
  masterVolume: number;
  damageNumbers: 'all' | 'crit' | 'off';
}

export interface EngineSnapshot {
  playerX: number;
  playerZ: number;
  playerRotY: number;
  hp: number;
  maxHp: number;
  runTimeSec: number;
}

export interface EngineCallbacks {
  onSnapshot?: (snapshot: EngineSnapshot) => void;
}
