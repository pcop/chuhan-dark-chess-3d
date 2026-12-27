# 系統架構設計

## 1. 分層架構

本專案採用「核心邏輯純化 + `App` 協調層」的單向分層設計。`src/game/` 不依賴 DOM、WebGL 或 Three.js，可直接於 Node.js 環境執行 Vitest 單元測試；所有跨模組協調（狀態推進、動畫等待、AI 觸發、音效播放、UI 更新）皆集中於 [`src/main.ts`](../src/main.ts) 的 `App` 類別。

```mermaid
flowchart TB
    subgraph Entry["協調層 (src/main.ts)"]
        App["App 控制器"]
    end

    subgraph GameLayer["純邏輯層 (src/game/)"]
        Types["types.ts (型別與常數)"]
        Rules["rules.ts (規則引擎)"]
        AI["ai.ts (AI 決策)"]
        Story["story.ts (角色與敘事)"]
    end

    subgraph RenderLayer["3D 渲染層 (src/three/)"]
        SceneMgr["sceneManager.ts (場景與鏡頭)"]
        Layout["boardLayout.ts (高度與座標)"]
        Terrain["terrain.ts (三套地形)"]
        Chibi["chibiFactory.ts (Q版角色)"]
        Textures["textures.ts (程式化貼圖)"]
        Highlights["highlights.ts (高亮與炮弧)"]
        Animator["animator.ts (動作與粒子)"]
        Gallery["galleryViewer.ts (圖鑑展示台)"]
    end

    subgraph UILayer["UI 覆蓋層 (src/ui/)"]
        HUD["hud.ts (HUD / 戰損 / 音效)"]
        Overlays["overlays.ts (大廳 / 短劇 / 結算 / 圖鑑)"]
        Bubbles["speechBubbles.ts (投影氣泡)"]
    end

    subgraph AudioLayer["音訊層 (src/audio/)"]
        Audio["audioEngine.ts (Web Audio BGM / SFX)"]
    end

    App --> Rules
    App --> AI
    App --> Story
    App --> SceneMgr
    App --> HUD
    App --> Overlays
    App --> Bubbles
    App --> Audio

    Rules --> Types
    AI --> Rules
    AI --> Types
    Story --> Types

    SceneMgr --> Terrain
    SceneMgr --> Chibi
    SceneMgr --> Highlights
    SceneMgr --> Animator
    SceneMgr --> Layout
    Terrain --> Layout
    Terrain --> Textures
    Chibi --> Textures
    Highlights --> Layout
    Gallery --> Chibi
    Gallery --> Rules

    HUD --> Rules
    HUD --> Story
    HUD --> Audio
    Overlays --> Story
    Overlays --> Gallery
    Bubbles -. "projectPieceHeadToScreen()" .-> SceneMgr
```

### 模組職責邊界

- **`src/game/`**：不可變狀態快照（`GameStateSnapshot`）與純函式規則轉移；透過 `applyMove` 同時回傳新狀態 `nextState` 與事件描述 `GameEvent`，讓表現層能據事件觸發正確動畫、鏡頭特寫、音效與吐槽台詞。
- **`src/three/`**：只負責依 `GameState` / `GameEvent` 更新 3D 視覺與動畫，不直接修改遊戲規則狀態；透過 `onTileClick` / `onTileHover` 回呼將使用者互動送回 `App`。
- **`src/ui/`**：以原生 DOM + CSS 構建覆蓋層，透過回呼通知 `App`。`SpeechBubbleManager` 以 `requestAnimationFrame` 持續向 `SceneManager.projectPieceHeadToScreen(pieceId)` 查詢頭頂螢幕座標，實現氣泡跟隨 3D 角色。
- **`src/audio/`**：封裝 `AudioContext` 解鎖、BGM 排程與音效合成，並自行讀寫 `localStorage`（鍵名 `chuhan-dark-chess-audio-v1`）。

---

## 2. 單回合執行與非同步流程

每一次落子（玩家點擊或 AI 決策）皆透過 `App.executeMove` 序列化執行，並以 `GameEvent` 驅動動畫與回饋：

```mermaid
sequenceDiagram
    participant User as 玩家 / AI
    participant App as App (main.ts)
    participant Rules as rules.ts
    participant Scene as SceneManager
    participant Anim as PieceAnimator
    participant Audio as AudioEngine
    participant UI as HUD / Bubbles

    User->>App: handleTileClick(coord) 或 runAITurn(session)
    App->>App: 檢查 inMatch / isBusy / skit.isOpen / isHumanTurn
    App->>Rules: applyMove(state, move, rules)
    Rules-->>App: { nextState, event }
    App->>Audio: 依 move.kind 播放前置 SFX (flip / move / charge / cannonFire)
    App->>Scene: animateEvent(event, nextState, onImpactSfx)
    Scene->>Anim: playFlip / playMove / playCapture
    Anim-->>Audio: 撞擊時機呼叫 onImpactSfx (hit / explosion / knockback...)
    Anim-->>Scene: 動畫 Promise 完成
    Scene-->>App: resolve
    App->>App: 檢查 matchSessionId 是否過期
    opt event.wasFirstFlip
        App->>Audio: playClockIn()
    end
    App->>UI: showEventBanter(event) 與 updateHud()
    alt 仍處於連吃且輪到玩家
        App->>Scene: 保持 chainPieceId 高亮與可續吃目標
    end
    alt state.winner !== null
        App->>Audio: playVictoryFanfare / playDefeatFanfare
        App->>UI: 延遲 620ms 顯示 SettlementModal
    else PvE 且輪到 AI (currentPlayerIndex === 1)
        App->>App: runAITurn(session)
        App->>AI: chooseAIMove(state, difficulty, rules)
        AI-->>App: aiMove
        App->>App: 遞迴呼叫 executeMove(aiMove)
    end
```

---

## 3. 狀態管理與防競態機制

由於 3D 動畫、AI 思考延遲（簡單/普通 `420ms`、困難 `560ms`）、結算延遲（`620ms`）與閒置吐槽計時器（`16000ms`）皆為非同步操作，`App` 採用以下防護避免狀態錯亂：

1. **`matchSessionId` 會話令牌**
   - 每當開始新對局（`startMatch`）、返回大廳（`returnToLobby`）或執行悔棋（`handleUndo`）時，`matchSessionId` 會遞增。
   - 在每個非同步 `await` 返回或 `setTimeout` 回呼執行前，皆比對區域變數 `session === this.matchSessionId`；若不符則直接中止後續副作用（避免舊局 AI 或動畫寫入新局）。
2. **`isBusy` 與 `isAiThinking` 互斥鎖**
   - `executeMove` 執行期間設定 `isBusy = true`，於 `finally` 區塊釋放（僅在 `session === this.matchSessionId` 時重設）。
   - `handleTileClick`、`handleEndChain`、`handleUndo`、`handleDrawOffer`、`handleResign` 皆會檢查 `!this.isBusy`。
   - `isAiThinking` 僅用於 HUD 顯示「AI 思考中」並停用悔棋與結束連吃按鈕。
3. **`idleTimer` 閒置提示管理**
   - 僅在對局進行中、非勝敗狀態且輪到人類玩家時啟動 16 秒倒數；一旦玩家操作、進入 AI 回合、返回大廳或遊戲結束即呼叫 `clearIdleTimer()`。
4. **Web Audio 瀏覽器自動播放解鎖**
   - `App` 建構時註冊一次性 `pointerdown` / `keydown` 監聽器，於使用者首次互動時呼叫 `audio.unlock()` 與 `audio.startBgm(this.config.terrain)`。

---

## 4. 互動輸入系統

### 4.1 滑鼠與 Raycasting 拾取

`SceneManager` 將滑鼠按鍵分工如下：
- **左鍵**：保留給選棋/翻棋/移動（`OrbitControls.mouseButtons.LEFT = null`），並於 `pointerup` 檢查位移 `hypot(dx, dy) <= 8` 才視為點擊，避免拖曳誤觸。
- **右鍵拖曳**：旋轉視角（`THREE.MOUSE.ROTATE`），同時對 `<canvas>` 停用右鍵選單（`contextmenu`）。
- **中鍵 / 滾輪**：縮放鏡頭（`THREE.MOUSE.DOLLY`，距離限制 `8.2` 至 `26`，極角限制 `0.25` 至 `0.44 * Math.PI`）。

`pickTile(clientX, clientY)` 採兩階段拾取策略：
1. 優先對 `terrainRig.tiles`（32 塊石板地磚）做 Raycast，命中則直接讀回 `userData.{row, col}`。
2. 若未直接點中地磚，再對 `piecesRoot.children` 做遞迴 Raycast，向上追溯 `userData.kind === 'piece'` 以取得對應棋子座標。
3. 浮動頭頂棋徽 `badgeSprite` 將 `raycast` 設為空函式（`() => {}`），確保滑鼠能穿透棋徽精準點擊後方地磚或角色。

### 4.2 鍵盤快捷鍵

| 按鍵 | 觸發條件 | 行為 |
| --- | --- | --- |
| `V` / `v` | `inMatch` | 循環切換 `badge` → `tactical` → `pure` |
| `T` / `t` | `inMatch` | 切換俯視視角（`toggleTopDownView`） |
| `R` / `r` | `inMatch` | 回正視角（`resetCamera`） |
| `Escape` | 任意 | 取消目前選取與高亮（`clearSelection`） |
| `Enter` / `Space` | `skit.isOpen()` | 阻擋預設滾動並推進開場短劇下一句 |
