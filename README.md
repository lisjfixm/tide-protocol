# 潮蚀协议（Tide Erosion Protocol）

僵尸末世尸潮生存动作 RPG 实机原型。

## 技术栈

- React 19 + Vite 8 + TypeScript 7
- Three.js 0.187

## 本地运行

```bash
npm install
npm run dev      # http://localhost:3000
npm run lint     # tsc --noEmit
npm run build    # vite build
```

## 当前底座状态

- 已从旧作剥离剧情、角色、敌人、遗物、房间与旧 UI；仅保留可复用的 3D 渲染底座：渲染器与软 GPU 探测、PMREM 环境反射、三点布光、分组、零 GC 实例化粒子池、统一输入中枢、跟随相机与主循环。
- 地图、角色、HUD 与玩法按《潮蚀协议》GDD 后续重做。
