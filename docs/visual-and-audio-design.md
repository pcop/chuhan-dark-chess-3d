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

## 4. 日系黏土人 / 潮玩盲盒角色系統（`src/three/chibi/`）

角色系統由 `src/three/chibiFactory.ts` 統一 re-export，並拆分為 6 個模組，採模組級共用幾何與材質快取池（`geoCache` / `matCache`），避免 32 顆棋子重複配置 GPU 記憶體；`rig.dispose()` 僅釋放該角色私有的臉部、底座與棋徽材質，確保共用快取不被誤毀。

### 4.1 材質與光影質感（`materials.ts`）
- 啟用 Three.js `RoomEnvironment`（經 `PMREMGenerator` 烘焙）提供虛擬攝影棚環境反射，`SceneManager` 依地形動態調整 `environmentIntensity`（`valley: 0.62`、`chibi: 0.50`、`snow: 0.68`）。
- **皮膚 / 髮絲 / 木頭**：霧面溫潤 PVC（`MeshStandardMaterial`，`roughness: 0.68~0.82`）。
- **盔甲 / 金屬 / 徽章 / 漆件**：`MeshPhysicalMaterial` 搭配 `clearcoat` 清漆光澤（`0.55~0.85`），呈現潮玩盲盒的質感對比。
- **造型幾何**：使用 `LatheGeometry` 打造順滑梨形軀幹與復古銅砲，`RoundedBoxGeometry` 打造圓潤帽飾、道具與護具。

### 4.2 5 態高解析曲面臉部與道具貼圖（`faceTextures.ts`）
- 頭部前方掛載正向對齊 `+Z`（無鏡像）之透明曲面貼片（`SphereGeometry` 局部球冠），搭配 `polygonOffset` 避免 Z-fighting。
- 512×512 透明底 `CanvasTexture` 支援 5 種即時表情（`ExpressionState`）：
  - `normal`：7 兵種各自待機個性臉（自信挑眉、慈祥瞇眼、黑眼圈波浪嘴等）。
  - `attack`：怒目斜眉、瞳孔高光收斂發亮、張口吶喊。
  - `shocked`：縮點驚恐眼、冷汗 dread 線與驚叫嘴。
  - `sleepy`：放鬆 `u u` 閉眼加小泡泡（下班區摸魚打盹專用）。
  - `happy`：燦爛彎月笑眼與星光（翻開瞬間、招牌動作與勝利歡呼專用）。
- 額外生成專屬道具貼圖：黑將「凌晨 2 點群組 +1」手機、黑士「Q4 負成長潛力↑」平板、黑象「祖傳伺服器」LED 面板、黑馬「臨時改規格!」白板、紅兵「離職信」與黑卒「勞動申訴書」。

### 4.3 階級分層底座與正面銘牌（`pedestal.ts`）
- **Tier 3（Lv.6~7 帥/將/仕/士）**：三層高底座＋雙金屬光環＋四角寶石釘。
- **Tier 2（Lv.3~5 相/象/俥/車/傌/馬）**：雙層圓角底座＋腰環。
- **Tier 1（Lv.1~2 炮/包/兵/卒）**：精簡俐落薄座＋單邊框線。
- 正面（`+Z`）安裝微傾 28° 高對比棋字銘牌，搭配更鮮明的兵種縮放差（`general: 1.18` 至 `soldier: 0.88`），讓 `pure` 純 3D 模式不依賴頭頂棋徽也能秒認。

### 4.4 視覺狀態與顯示模式（`index.ts`）
- **視覺狀態 `PieceVisualState`**：`'hidden'`（暗棋圓盤）、`'board'`（盤面明子）、`'selected'`（選取跳躍待機）、`'break'`（下班區後仰打盹搖頭晃腳 + `sleepy` 表情）。
- **棋字顯示模式 `PieceDisplayMode`**：預設維持 `badge`（Q 版模型 + 頭頂 `THREE.Sprite` 棋徽）；另支援 `tactical`（平面 3D 雕刻象棋圓盤 + 俯視視角）與 `pure`（隱藏頭頂棋徽純賞玩，懸停/選取/目標時暫顯）。
- **雙腿關節與骨架**：補齊 `leftLeg` / `rightLeg` 關節，支援小碎步移動、選取跳躍、下班晃腳、勝利歡呼與表情切換。

### 4.5 紅黑雙陣營 14 位專屬角色（`archetypes.ts`）

| 兵種 | 紅方：霸王集團（金紅古風商務） | 黑方：漢王科技（玄青科技新創古風） |
| --- | --- | --- |
| **帥 / 將** | 帝王冕冠、珠簾、毛領披風（`cape`）、畫大餅權杖 | 流線科技冠冕、單耳藍牙、立領賽博披風（`cape`）、發光「+1」手機權杖 |
| **仕 / 士** | 展腳幞頭、金絲圓眼鏡、玉珮、KPI 寫字板、雞毛撢子 | 窄翼科技官帽、方框金屬眼鏡、發光 PPT 平板、雷射簡報筆 |
| **相 / 象** | 玉佩包頭巾、白鬍念珠、冒煙保溫杯（`steamPuffs`）、太極杖 | 玉簪道士髻、白鬍、冒煙人蔘茶壺（`steamPuffs`）、祖傳伺服器主機箱（`glowPanels`） |
| **俥 / 車** | 紅纓翼盔、木輪金框戰車（`wheels`）、方天畫戟 | 護目戰盔、霓虹青光圈戰車（`wheels`）、科技能量長槍 |
| **傌 / 馬** | 絨毛馬耳兜帽、耳麥、鑄鐵黑鍋、彩色便利貼 | 馬尾戰帽、單片 AR 鏡片、黑鍋盾牌、「臨時改規格」白板 |
| **炮 / 包** | 鴨舌帽、反光護目鏡、`Lathe` 銅砲、引線火花（`fuseSpark`） | 連帽兜帽、發光護目鏡、天線背包、電磁狙擊砲（`chargeRings`） |
| **兵 / 卒** | 刺蝟頭、紅金頭帶（`headbandTails`）、離職信、冰美式 | 反戴鴨舌帽、青色頭帶（`headbandTails`）、勞動申訴書、能量飲料罐 |

### 4.6 3D 圖鑑攝影棚展台（`src/three/galleryViewer.ts`）
- 內建 `RoomEnvironment` 柔光反射與雙層金屬/青光展示圓台。
- 支援 360° 水平拖曳、上下傾角調整與滾輪縮放（距離 `2.7~6.2`）。
- 提供 5 態表情即時預覽鈕（待機／攻擊／驚嚇／摸魚／勝利）與招牌動作演出。

---

## 5. 動畫、高亮與運鏡

- **`src/three/highlights.ts`**：
  - 懸停白環、選取旋轉八角金環、移動翠綠脈動環、吃子紅色（盲炮橘色）脈動環。
  - 炮跳吃路徑使用 `THREE.QuadraticBezierCurve3` + `TubeGeometry` 繪製 3D 拋物線弧，跨越 `screenPos`。
- **`src/three/animator.ts`**：
  - `playFlip`（0.56s）：起跳旋轉暗棋 → 爆出金色煙 puff → 切換 Q 版角色以 `happy` 表情彈性落地揮手。
  - `playMove`（0.36s）：面向移動方向，雙腿與雙臂交替擺動小碎步前進。
  - `playCapture`（攻擊方切 `attack`，目標切 `shocked`）：
    - 盲炮會先執行 `playFlip` 揭曉目標。
    - **兵剋帥專屬演出**：延長特寫焦點、蓄力高跳揮信暴擊，爆發金色粒子與彩色紙屑（`spawnConfetti`）及強烈震動。
    - **炮擊專屬演出**：架砲前傾 → 後座力後傾回彈；紅方射出橘金砲彈、黑方射出霓虹青電磁能量彈。
    - **近戰專屬演出**：後拉蓄力 → 跨步揮砍武器撞擊爆發粒子。
    - **擊飛至下班區（`launchToBreakArea`）**：目標保持 `shocked` 表情與四肢驚慌亂揮飛進下班區，落地轉為 `break`（`sleepy` 打盹）。
- **`src/three/sceneManager.ts`**：
  - 使用 `ACESFilmicToneMapping`（`exposure = 1.08`）、`PCFSoftShadowMap`（`2048×2048` 陰影貼圖）、最大 DPR 限制為 `2`，並於分出勝負時觸發存活勝方棋子的 `triggerVictory()` 歡呼動畫。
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
