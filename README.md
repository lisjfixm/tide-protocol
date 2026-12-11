# 潮蝕協議 · Tide Erosion Protocol

殭屍末世屍潮生存動作 RPG 實機原型（v1.8.4）。技術棧：React 19 + Vite 8 + TypeScript 7 + Three.js 0.187。

## 設計文件

- GDD：[`docs/潮蚀协议_GDD.md`](docs/潮蚀协议_GDD.md)（玩法、數值、命名、區域、裝備、怪物口徑以 GDD 為準；標註〔待補〕的缺口保留待補，不臆造數字）。

## 本機執行

```bash
npm install
npm run dev      # 連接埠 3000
```

校驗指令：

```bash
npm run lint    # tsc --noEmit 型別檢查
npm test        # 規則單元測試（node:test + tsx）
npm run build   # 正式環境靜態建置
```

## 目錄結構

```text
src/
  App.tsx                     # 頂層掛載與流程編排
  components/                 # HUD、戰術雷達、戰區選擇、模組抽取、技能樹、補給箱、戰術檔案
  game/
    data/                     # 區域、武器、裝備、模組、技能樹、里程碑、每日合約、型別定義（口徑對齊 GDD）
    engine/                   # 渲染器、場景搭建、模型、紋理、粒子池、輸入、音訊、主引擎
    logic/                    # 物理、空間網格、抽池、掉落、元進度與存檔、屬性、配裝診斷、技能樹佈局、規則測試
```

## 開發口徑

- 玩法、數值、命名、區域、裝備、怪物口徑以隨附 GDD 為準；GDD 標註〔待補〕的缺口保留待補，不臆造數字。
- 保留既有 3D 渲染底座邏輯並在其上擴充；每階段結束維持 `lint` 零錯誤、測試全數通過、`build` 成功。
- 提交至 `main`，提交訊息清楚標明本階段完成的模組。

## 倉庫與線上試玩

- 遠端倉庫：<https://github.com/lisjfixm/tide-protocol>
- 預設分支：`main`
- 線上試玩（GitHub Pages）：<https://lisjfixm.github.io/tide-protocol/>
- 部署方式：建置產物發布至 `gh-pages` 分支（Pages 來源分支 `gh-pages` / 根目錄）；`main` 保留原始碼與開發配置。
