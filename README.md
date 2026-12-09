# 潮蚀协议 · Tide Erosion Protocol

僵尸末世尸潮生存动作 RPG 实机原型（v1.8.4）。技术栈：React 19 + Vite 8 + TypeScript 7 + Three.js 0.187。

## 设计文档

- GDD：[`docs/潮蚀协议_GDD.md`](docs/潮蚀协议_GDD.md)（玩法、数值、命名、区域、装备、怪物口径以 GDD 为准；标注〔待补〕的缺口保留待补，不臆造数字）。

## 本地运行

```bash
npm install
npm run dev      # 端口 3000
```

校验命令：

```bash
npm run lint    # tsc --noEmit
npm test        # 规则测试（node:test + tsx）
npm run build   # 生产构建
```

## 目录结构

```
src/
  App.tsx                     # 顶层挂载与流程编排
  components/                 # HUD、战术雷达、战区选择、模块抽取、技能树、补给箱、战术档案
  game/
    data/                     # 区域、武器、装备、模块、技能树、里程碑、每日合约、类型定义（口径对齐 GDD）
    engine/                   # 渲染器、场景搭建、模型、纹理、粒子池、输入、音频、主引擎
    logic/                    # 物理、空间网格、抽池、掉落、元进度与存档、属性、配装诊断、技能树布局、规则测试
```

## 开发口径

- 玩法、数值、命名、区域、装备、怪物口径以随附 GDD 为准；GDD 标注〔待补〕的缺口保留待补，不臆造数字。
- 保留现有 3D 渲染底座逻辑，在其上扩展；每阶段结束保持 `lint` 0 错、测试通过、`build` 成功。
- 提交到 `main`，提交信息说明本阶段完成的模块。

## 仓库

- 远端：https://github.com/lisjfixm/tide-protocol
- 默认分支：`main`
- 线上试玩（GitHub Pages）：https://lisjfixm.github.io/tide-protocol/
- 部署：构建产物发布到 `gh-pages` 分支（Pages 源分支 `gh-pages` / 根目录）；`main` 保留源码与开发配置。
