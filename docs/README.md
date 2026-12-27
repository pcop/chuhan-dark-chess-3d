# 楚漢社畜暗棋 3D — 系統設計文件

本目錄存放《楚漢社畜暗棋 3D》的系統設計與工程文件，所有內容皆嚴格對應目前程式碼實作。

## 文件導覽

| 文件 | 說明 |
| --- | --- |
| [architecture.md](./architecture.md) | 系統分層架構、模組相依、單回合非同步流程、狀態防競態機制與輸入系統 |
| [game-engine-and-ai.md](./game-engine-and-ai.md) | 資料模型、台灣暗棋規則引擎、規則變體、動態子力估值、翻棋/盲炮期望值與 Alpha-Beta AI |
| [visual-and-audio-design.md](./visual-and-audio-design.md) | 確定性地形高度、三套 3D 場景、程式化貼圖快取、Q 版角色與動畫、Web Audio 合成引擎、敘事與 UI |
| [development-and-deployment.md](./development-and-deployment.md) | 本機開發環境、Vite 建置設定、GitHub Actions 自動部署流程與排錯指南 |

## 技術棧

| 類別 | 技術 / 版本 | 用途 |
| --- | --- | --- |
| 語言 | TypeScript `^5.7.3` | 嚴格型別（`strict: true`）開發 |
| 3D 引擎 | Three.js `^0.172.0` | WebGL 場景、地形、Q 版角色、光影、粒子與 OrbitControls |
| 建置工具 | Vite `^6.0.7` | 開發伺服器與靜態資源打包（`base: './'`） |
| 測試框架 | Vitest `^2.1.8` | 規則引擎與 AI 決策單元測試 |
| 音效系統 | Web Audio API（原生） | 零外部音檔之五聲音階 BGM 排程與程序化 SFX |
| CI/CD | GitHub Actions + GitHub Pages | 推送 `main` 自動測試、建置並發布至靜態站台 |

## 專案目錄結構

```text
.
├── .github/
│   └── workflows/
│       └── deploy-pages.yml      # GitHub Pages 自動測試、建置與部署工作流程
├── docs/                         # 系統設計文件（本目錄）
│   ├── README.md
│   ├── architecture.md
│   ├── game-engine-and-ai.md
│   ├── visual-and-audio-design.md
│   └── development-and-deployment.md
├── index.html                    # 單頁應用入口 HTML
├── package.json                  # 相依套件與 npm scripts
├── tsconfig.json                 # TypeScript 編譯設定（strict 模式）
├── vite.config.ts                # Vite 設定（base: './'、outDir: 'dist'）
└── src/
    ├── main.ts                   # App 主控制器，協調遊戲邏輯、3D 場景、音效與 UI
    ├── vite-env.d.ts             # Vite 客戶端型別宣告
    ├── styles/
    │   └── main.css              # 全域與 HUD / Modal / 氣泡樣式
    ├── game/                     # 純邏輯層（不依賴 DOM 與 Three.js）
    │   ├── types.ts              # 資料型別與預設規則常數
    │   ├── rules.ts              # 暗棋規則引擎、合法步生成、狀態轉移與悔棋
    │   ├── ai.ts                 # 三階 AI（隨機/1-ply/3-ply Alpha-Beta + 期望值）
    │   ├── story.ts              # 職場角色圖鑑、AI 人設、地形文案、短劇與吐槽台詞
    │   └── __tests__/
    │       ├── rules.test.ts     # 規則引擎單元測試（8 項）
    │       └── ai.test.ts        # AI 決策單元測試（3 項）
    ├── three/                    # Three.js 3D 渲染與互動層
    │   ├── boardLayout.ts        # 棋盤常數、確定性高度函式與座標轉換
    │   ├── textures.ts           # CanvasTexture 程式化貼圖生成與快取
    │   ├── terrain.ts            # 三套主題地形、GLSL 天空球、河流、木橋、下班區與粒子
    │   ├── chibiFactory.ts       # 向後相容 re-export 入口（轉發至 chibi/）
    │   ├── chibi/                # 日系黏土人 / 潮玩盲盒角色系統
    │   │   ├── types.ts          # 視覺狀態、5 態表情、次級動畫鉤子與 PieceRig 型別
    │   │   ├── materials.ts      # 共用幾何/材質快取池與 PVC/清漆材質工廠
    │   │   ├── faceTextures.ts   # 512px 曲面臉部 5 態貼圖、銘牌與專屬道具貼圖
    │   │   ├── pedestal.ts       # 3 階分層收藏底座與正面微傾 28° 棋字銘牌
    │   │   ├── archetypes.ts     # 紅黑雙陣營 14 位社畜武將專屬造型與道具
    │   │   └── index.ts          # PieceRig 組裝、雙腿骨架、表情切換與安全 dispose()
    │   ├── highlights.ts         # 選取/懸停/合法步光環與 3D 炮跳弧線
    │   ├── animator.ts           # 翻棋、碎步移動、兵剋帥甩信暴擊、炮擊後座力與擊飛
    │   ├── sceneManager.ts       # Renderer、RoomEnvironment、Camera、Raycasting 與主迴圈
    │   └── galleryViewer.ts      # 社畜武將 3D 圖鑑攝影棚展台（5 態表情與縮放）
    ├── audio/
    │   └── audioEngine.ts        # Web Audio 五聲音階 BGM 排程器與 15 種 SFX
    └── ui/
        ├── hud.ts                # 頂部/底部 HUD、戰損表抽屜、音效設定與懸停資訊卡
        ├── overlays.ts           # 大廳、開場短劇、結算考績與 3D 圖鑑視窗
        └── speechBubbles.ts      # 3D 角色頭頂螢幕投影對話氣泡管理器
```
