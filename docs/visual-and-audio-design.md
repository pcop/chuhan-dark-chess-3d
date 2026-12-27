# 3D 視覺、音效與敘事 UI 設計

本文件說明 `src/three/`、`src/audio/`、`src/game/story.ts` 與 `src/ui/` 的視覺、音訊與使用者介面設計。

---

## 1. 空間座標與確定性地形（`src/three/boardLayout.ts`）

- 棋格常數：`TILE_SIZE = 1.68`、`TILE_GAP = 0.08`、`BOARD_WIDTH = 13.44`、`BOARD_DEPTH = 6.72`。
- **`getTerrainHeight(x, z, theme)`**：為地形網格、石板地磚、河流、橋樑、道具與下班區共用的確定性高度函式，確保所有物件精準貼地不浮空：
  - 棋盤內部保有細微自然起伏（`micro`）。
  - `x = 0` 處刻劃楚漢河道凹槽（`valley: -0.26`、`chibi: -0.34`、`snow: -0.18`），棋盤覆蓋區內略微壓平以保持地磚整齊。
  - 左右兩側 `|x| ≈ 9.4` 處壓平為「下班摸魚區」平台（高度約 `0.18`）。
  - 外圍抬升為山谷/熔岩峭壁/雪峰，但壓低前方鏡頭視線側（`z > halfD + 1.5`）以免遮擋棋盤。
- **`boardToWorld(row, col, theme)`**：將 `(row, col)` 轉換至石板頂面（地面高度 `+ 0.16`）。
- **`getBreakAreaSlot(side, index, theme)`**：為紅方（左側 `xBase = -8.6`）與黑方（右側 `xBase = 8.6`）各規劃 2×8 共 16 個整齊座位。

---

## 2. 三套 3D 主題地形（`src/three/terrain.ts`）

| 主題 (`TerrainTheme`) | 名稱 | 天空與霧效 | 河道與環境粒子 | BGM 風格 |
| --- | --- | --- | --- | --- |
| `valley` | 翠綠山谷 | 藍天漸層、`FogExp2` 淡藍霧 | 流動清溪、95 顆金黃花粉/微風粒子 | 竹笛古箏（輕快五聲音階） |
| `chibi` | 赤壁熔岩谷 | 暗紅暮空、火山灰霧 + 3 盞閃爍熔岩點光源 | 發光岩漿河、150 顆上升火星（Additive） | 戰鼓琵琶（急促節奏） |
| `snow` | 雪原古關 | 冰藍晴空、霜白霧效 | 冰封溪流、150 顆飄落雪花 | 古琴風鈴（空靈慢板） |

共用場地元件：
- 自訂 GLSL `ShaderMaterial` 天空漸層球。
- 96×80 細分頂點著色（Vertex Color）地面網格 + 程式化凹凸貼圖。
- 棋盤南北兩側雙木橋、木石棋盤外框、32 塊棋格石板。
- 兩座軍帳、旗幟（隨時間輕微飄擺）、樹木、巨岩與兩側含木棧道、地毯、招牌與遮陽傘的「紅方/黑方下班區」。
- 主題切換時呼叫 `TerrainRig.dispose()` 釋放舊幾何體與材質資源。

---

## 3. 程式化貼圖快取（`src/three/textures.ts`）

所有貼圖皆以離屏 `<canvas>` 動態繪製為 `THREE.CanvasTexture`，並透過模組級 `Map<string, THREE.CanvasTexture>` 快取避免重複繪製：

| 產生函式 | 尺寸 / 用途 |
| --- | --- |
| `getGroundTexture(theme)` | 512×512 地形表面紋理（草地/火山岩與熔岩裂紋/雪地） |
| `getBumpTexture(theme)` | 256×256 灰階凹凸貼圖（線性色彩空間） |
| `getTileTexture(theme, alt)` | 256×256 雙色交替石板紋理與邊框角標 |
| `getRiverTexture(theme)` | 256×256 可捲動 `offset.y` 的河水/岩漿/冰河貼圖 |
| `getHiddenDiscTexture()` | 256×256 暗棋木紋金邊「暗」字圓盤貼圖 |
| `getOverheadBadgeTexture(char, side, rank, state)` | 256×256 頭頂浮動棋徽，支援 `normal` / `selected`（金光）/ `target`（紅光）三態 |
| `getTacticalDiscTexture(char, side, rank)` | 256×256 戰術扁平 3D 雕刻象棋圓盤 |
| `getArmorTexture(side, type)` | 256×256 西裝領帶 + 員工識別證 + 鱗甲下擺複合胸甲貼圖 |
| `getNameplateTexture(char, side, rank)` | 256×160 名牌貼圖 |
| `getSignTexture(text, bgColor, textColor)` | 256×96 下班區木牌告示貼圖 |

---

## 4. Q 版角色模型與顯示模式（`src/three/chibiFactory.ts`）

- **視覺狀態 `PieceVisualState`**：`'hidden'`（暗棋圓盤）、`'board'`（盤面明子）、`'selected'`（選取跳躍待機）、`'break'`（下班區後仰摸魚）。
- **棋字顯示模式 `PieceDisplayMode`**：
  - `badge`（預設）：顯示 Q 版 3D 模型 + 頭頂 `THREE.Sprite` 浮動棋徽（`depthTest: false`，可透過 `selected`/`target`/懸停即時放大與發光）。
  - `tactical`：切換為經典平面 3D 雕刻象棋圓盤，並自動移動鏡頭至俯視角度。
  - `pure`：隱藏浮動棋徽以純粹賞玩角色；僅在滑鼠懸停、選取或作為可吃目標時暫時浮現棋徽。
- **7 大兵種造型與次級動畫（`AnimHooks`）**：
  - **帥 / 將**：冕冠珠簾、毛領披風（`cape` 隨風擺動）與畫大餅權杖。
  - **仕 / 士**：展腳幞頭、圓框眼鏡、玉珮、KPI 長條圖寫字板與雞毛撢子。
  - **相 / 象**：包頭玉佩、白鬍、念珠、冒煙巨型保溫杯（`steamPuffs` 粒子上升）與太極拐杖。
  - **俥 / 車**：戰盔羽翎、輻條戰車（`wheels` 轉動）、保險桿盾牌與方天畫戟。
  - **傌 / 馬**：馬頭兜帽、耳麥綠燈、平底黑鍋與便利貼需求單。
  - **炮 / 包**：工程師帽、反光護目鏡、天線背包、銅製小砲與閃爍引線火花（`fuseSpark`）。
  - **兵 / 卒**：刺蝟髮型、飄動頭帶（`headbandTails`）、黑眼圈汗滴、背後長槍、火漆離職信與冰美式。
- **角色圖鑑展示台（`src/three/galleryViewer.ts`）**：獨立 `WebGLRenderer` 與旋轉圓台，支援滑鼠拖曳 360° 旋轉檢視並觸發招牌動作（`triggerEmote`）。

---

## 5. 動畫、高亮與運鏡

- **`src/three/highlights.ts`**：
  - 懸停白環、選取旋轉八角金環、移動翠綠脈動環、吃子紅色（盲炮橘色）脈動環。
  - 炮跳吃路徑使用 `THREE.QuadraticBezierCurve3` + `TubeGeometry` 繪製 3D 拋物線弧，跨越 `screenPos`。
- **`src/three/animator.ts`**：
  - `playFlip`（0.54s）：起跳高速旋轉暗棋 → 爆出金色煙 puff → 切換為 Q 版角色並彈性落地。
  - `playMove`（0.32s）：面向移動方向、拋物線跨步前傾落地。
  - `playCapture`：
    - 盲炮會先執行 `playFlip` 揭曉目標。
    - 炮擊：沿二次貝茲曲線發射橘黃砲彈飛越炮台 → 撞擊爆發火花、觸發震動 → 攻擊方進格、目標擊飛至下班區。
    - 近戰：後拉蓄力 → 加速衝撞 → 爆發粒子與震動 → 目標旋轉拋飛至下班區。
    - 若為 `isKeyMoment`，呼叫鏡頭特寫 `focusKeyMoment` 並在 1.35 秒後平滑拉回。
- **`src/three/sceneManager.ts`**：
  - 使用 `ACESFilmicToneMapping`（`exposure = 1.08`）、`PCFSoftShadowMap`（`2048×2048` 陰影貼圖）、最大 DPR 限制為 `2`。
  - 大廳背景模式會緩慢環繞預覽地形與棋盤（`orbitPreview`）。
  - 支援俯視視角切換（`toggleTopDownView`）、180° 轉向（`toggleRotate180`）與 PvP 自動轉向（`setCameraSideIndex`）。

---

## 6. 零外部素材 Web Audio 引擎（`src/audio/audioEngine.ts`）

- **音樂排程**：使用 `setInterval(..., 60)` 搭配 `lookahead = 0.22s` 排程未來音符，避免瀏覽器計時抖動。三套主題各有獨立 32 步五聲音階旋律與步長：
  - `valley`：步長 `0.24s`，古箏三角波 + 竹笛泛音 + 正弦低音 + 木魚。
  - `chibi`：步長 `0.19s`，太鼓戰鼓 + 木魚 + 鋸齒/三角波琵琶撥弦。
  - `snow`：步長 `0.34s`，空靈雙頻古琴 + 長音低頻 + 高頻風鈴。
- **音量管理與持久化**：分離 `bgmGain`、`sfxGain` 與 `masterGain`，設定即時存入 `localStorage` 鍵 `chuhan-dark-chess-audio-v1`。
- **15 種程序化音效（SFX）**：
  - 介面：`playUiClick`、`playSelect`、`playUndo`
  - 棋步：`playFlip`、`playClockIn`（首翻打卡雙音叮咚）、`playMove`、`playCharge`
  - 戰鬥：`playHit`、`playCannonFire`（含砲彈下降哨音）、`playExplosion`、`playKnockback`（滑音哨飛進下班區）
  - 特殊事件：`playFriendlyFire`（滑稽不和諧 wah-wah）、`playSoldierKillsGeneral`（銅鑼與勝利短樂）、`playVictoryFanfare`、`playDefeatFanfare`

---

## 7. 敘事與 UI 系統

- **`src/game/story.ts`**：定義霸王集團與漢王科技共 14 名社畜武將的職稱、口頭禪、黑歷史與剋星說明；提供 3 名 AI 人設、3 套地形介紹、開場短劇（`getIntroSkit`）、事件吐槽（`getBanterForEvent`）、悔棋/閒置台詞與結算考績（`getSettlementSummary`）。
- **`src/ui/hud.ts`**：頂部回合/剩餘子力/和平步數與音效開關，底部操作列（連吃時動態浮現「結束連吃」按鈕）、階級與戰損表抽屜、音效設定彈窗、懸停棋子資訊卡。
- **`src/ui/overlays.ts`**：大廳（模式、難度、地形即時預覽、規則開關）、開場短劇對話框、HR 蓋章結算視窗、3D 圖鑑視窗。
- **`src/ui/speechBubbles.ts`**：同時最多顯示 2 個吐槽氣泡，透過 `projectPieceHeadToScreen` 投影至螢幕並 clamp 防出界；無目標角色時自動退回右側固定角標顯示。
