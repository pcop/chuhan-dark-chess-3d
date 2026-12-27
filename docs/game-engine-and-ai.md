# 遊戲規則引擎與 AI 設計

本文件說明 [`src/game/types.ts`](../src/game/types.ts)、[`src/game/rules.ts`](../src/game/rules.ts)、[`src/game/ai.ts`](../src/game/ai.ts) 與單元測試的實作細節。

---

## 1. 核心資料模型（`src/game/types.ts`）

### 1.1 棋盤與棋子

- 棋盤尺寸常數：`BOARD_ROWS = 4`、`BOARD_COLS = 8`、`FIFTY_MOVE_LIMIT = 50`。
- 座標 `BoardCoord`：`{ row: 0..3, col: 0..7 }`。
- 陣營 `Side`：`'red'`（霸王集團）與 `'black'`（漢王科技）。
- 棋子型別 `Piece`：
  - `id`: 唯一識別碼（格式 `${side}_${type}_${i}`）
  - `side`: 所屬陣營
  - `type`: 7 種兵種（`general` | `advisor` | `elephant` | `chariot` | `horse` | `cannon` | `soldier`）
  - `rank`: 階級（`1..7`）
  - `char`: 繁體中文棋字
  - `revealed`: 是否已翻開
  - `alive`: 是否存活（被吃後設為 `false`、`pos = null`）
  - `pos`: 盤面座標或 `null`

### 1.2 規則設定 `RuleConfig`

| 欄位 | 預設值 | 說明 |
| --- | --- | --- |
| `cannonCaptureFaceDown` | `false` | 炮可隔子吃暗棋（盲炸若炸中己方棋子會觸發 `wasFriendlyFire`） |
| `allowChainCapture` | `false` | 吃子後若該子仍有合法吃子目標，可選擇繼續連吃或 `end_chain` |
| `allowPvpUndo` | `true` | PvP 熱座模式是否允許悔棋 |
| `autoRotatePvpCamera` | `false` | PvP 換手時是否自動旋轉視角 180° |

### 1.3 動作、事件與狀態快照

- `MoveKind`: `'flip' | 'move' | 'capture' | 'end_chain'`。
- `Move`: `{ kind, from, to?, screenPos?, isBlindCannon? }`。
- `GameEvent`: 每次 `applyMove` 回傳的事件描述，供 3D 動畫、音效、鏡頭特寫與吐槽系統使用：
  - `wasFriendlyFire`、`wasFirstFlip`、`wasSoldierKillsGeneral`、`wasHighRankCannonKill`
  - `chainDepth`、`isKeyMoment`、`gameOver?: { winner, reason }`
- `GameStateSnapshot`: 完整可序列化的盤面快照（含 `board`、`pieces`、`currentTurn`、`playerSides`、`currentPlayerIndex`、`turnNumber`、`noProgressMoves`、`chainPieceId`、`chainCount`、`capturedOrder`、`winner`、`winReason`）。
- `GameState`: 繼承 `GameStateSnapshot` 並加上 `history: GameStateSnapshot[]` 作為悔棋堆疊。

---

## 2. 規則引擎（`src/game/rules.ts`）

### 2.1 兵種配置與階級表

| 兵種 (`PieceType`) | 紅方字 | 黑方字 | 階級 (`rank`) | 每方數量 (`PIECE_COUNTS`) |
| --- | --- | --- | --- | --- |
| `general` | 帥 | 將 | 7 | 1 |
| `advisor` | 仕 | 士 | 6 | 2 |
| `elephant` | 相 | 象 | 5 | 2 |
| `chariot` | 俥 | 車 | 4 | 2 |
| `horse` | 傌 | 馬 | 3 | 2 |
| `cannon` | 炮 | 包 | 2 | 2 |
| `soldier` | 兵 | 卒 | 1 | 5 |

合計每方 16 子、全盤 32 子。

### 2.2 初始化與洗牌

- `createInitialState(seed?)` 支援傳入可重現的種子數（線性同餘產生器 `s = (s * 1664525 + 1013904223) >>> 0`）；未傳入則使用 `Math.random`。
- 透過 Fisher-Yates 洗牌後依序填入 4×8 棋盤，所有棋子初始皆為 `revealed: false`、`currentTurn: null`、`playerSides: { p1: null, p2: null }`。

### 2.3 吃子與移動合法性

- **非炮吃子 `canCapture(attacker, defender)`**：
  1. 雙方必須皆存活、皆已翻開且不同陣營。
  2. 攻擊方不可為 `cannon`（炮永不貼臉吃子）。
  3. 特例：`soldier` 可吃 `general`；`general` **不可**吃 `soldier`。
  4. 其餘情況須滿足 `attacker.rank >= defender.rank`。
- **一般移動與近戰吃子**：上下左右四正交方向（`ORTHO_DIRS`）一格，空格產生 `move`，敵棋符合 `canCapture` 產生 `capture`。
- **炮跳吃**：沿上下左右四射線掃描，遇到第一個非空格子記錄為炮台 `screenPos`（明子、暗子、己方、敵方皆可）；繼續往同方向掃描遇到的**下一個**非空格子即為唯一可攻擊目標：
  - 若目標已翻開且為敵方：產生 `capture`（`isBlindCannon: false`）。
  - 若目標未翻開且 `rules.cannonCaptureFaceDown === true`：產生 `capture`（`isBlindCannon: true`）。
  - 無論能否攻擊，遇到第二個棋子即停止該射線掃描。

### 2.4 狀態轉移 `applyMove` 與終局判定

`applyMove(state, move, rules, recordHistory = true)` 為純函式，會先透過 `getAllLegalMoves` 驗證合法性，並回傳深拷貝更新的 `nextState` 與 `event`：

1. **翻棋（`flip`）**：目標設為 `revealed = true`、`noProgressMoves = 0`。若 `currentTurn === null`（首翻），設定 `wasFirstFlip = true`、`playerSides = { p1: actor.side, p2: oppositeSide(actor.side) }` 並將回合交給對手。
2. **移動（`move`）**：移至目標空格、`noProgressMoves += 1`、換手。
3. **吃子（`capture`）**：
   - 若為盲炮，先將被吃子翻開以呈現誤殺/擊殺揭曉。
   - 標記 `wasFriendlyFire`（目標與攻擊方同陣營）、`wasSoldierKillsGeneral`、`wasHighRankCannonKill`（炮吃 `rank >= 4`）。
   - 被吃子移出棋盤並加入 `capturedOrder[defender.side]`，`noProgressMoves = 0`。
   - 若尚未有人被全滅、開啟 `allowChainCapture`、非誤傷友軍、且攻擊子在新位置仍有可吃目標，則進入連吃狀態（`chainPieceId = actor.id`、`chainCount += 1`，保留同玩家回合）；否則換手並重設連吃狀態。
4. **結束連吃（`end_chain`）**：清除 `chainPieceId` 與 `chainCount` 並換手。
5. **關鍵時刻旗標 `isKeyMoment`**：當符合 `wasSoldierKillsGeneral`、`wasHighRankCannonKill`、`wasFriendlyFire`、`chainDepth >= 2` 或 `gameOver` 時為 `true`。
6. **終局判定 `checkPostTurnGameOver`**：
   - 雙方全滅 → `draw`（`eliminated`）
   - 一方全滅 → 對手勝（`eliminated`）
   - `noProgressMoves >= FIFTY_MOVE_LIMIT`（50）→ `draw`（`fifty_move_rule`）
   - 已定色且非連吃狀態下，輪到方 `getAllLegalMoves` 為空 → 對手勝（`no_moves`）
   - 另有 `resignGame`（`resigned`）與 `agreeDraw`（`draw_agreed`）。

### 2.5 悔棋 `undoMove`

- 連吃中途的步數不重複推入 `history`（避免破壞回合邊界）。
- **PvP**：彈出最後 1 個快照（退回上一個回合）。
- **PvE**：連續彈出快照直到還原最近一個 `currentPlayerIndex === 0 && chainPieceId === null` 的人類玩家回合。

---

## 3. AI 決策引擎（`src/game/ai.ts`）

### 3.1 動態子力估值

基礎子力權重 `BASE_MATERIAL`：

| 兵種 | `general` | `advisor` | `elephant` | `chariot` | `horse` | `cannon` | `soldier` |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 基礎分 | 900 | 460 | 260 | 170 | 110 | 280 | 85 |

`dynamicPieceValue(piece, enemyGeneralAlive, aliveTotal)` 會依盤面動態調整：
- **兵 / 卒**：敵方帥/將仍存活時價值提高至 `135`（保有逆襲威脅）；敵方帥/將已下班時降回 `70`。
- **炮 / 包**：隨盤面總存子數遞減（`Math.round(160 + (aliveTotal / 32) * 190)`），反映殘局缺乏炮台時火力下降的特性。

### 3.2 盤面靜態評估 `evaluateBoard`

- 終局分數：勝 `100000 - turnNumber`、負 `-100000 + turnNumber`、和 `-200`。
- 未翻棋子按基礎估值乘以 `0.92`。
- 威脅偵測（`isPieceThreatenedBy`，檢查相鄰非炮攻擊與四方向炮線）：己方明子受威脅扣 `val * 0.42`；敵方明子受威脅加 `val * 0.34`。
- 中心位置獎勵：己方明子獲得 `(5 - centerDist) * 2` 分（中心 `(1.5, 3.5)`）。
- 殘局追擊加分：當未翻棋數為 `0` 且領先分數 `> 80` 時，依可吃/炮擊目標的最小曼哈頓距離給予 `(12 - minChaseDist) * 6` 加分，避免優勢局面拖入 50 步和局。

### 3.3 期望值估分（翻棋與盲炮）

AI 透過 `getUnrevealedPool(state)` 統計所有尚未翻開的棋子集合，計算精確剩餘母體平均期望值：

- **翻棋 `scoreFlipMove`**：對未翻池內每顆候選子模擬翻出至 `(row, col)`：
  - 若為己方子：檢查相鄰明敵是否會反吃（扣 `val * 0.65`），否則給予 `+val * 0.08 + bestTarget * 0.25`。
  - 若為敵方子：檢查己方相鄰明子是否能立即吃掉（加 `val * 0.6`），並扣除我方受反殺風險（`risksOurPiece * 0.45`）。
  - 另加基礎探索偏好 `+12`；若該格位於敵方明炮的砲擊線上則扣 `38` 分。
- **盲炮 `scoreBlindCannonMove`**：對未翻池每顆候選子計算：
  - 敵方子：`+val * 0.95`
  - 己方子（誤殺懲罰）：`-val * 1.15`

### 3.4 三階難度實作

| 難度 (`AIDifficulty`) | 角色名稱 | 演算法與行為 |
| --- | --- | --- |
| `easy` | 實習菜鳥阿明 | 連吃時 45% 機率直接 `end_chain`；有非盲炮吃子時 45% 機率挑選其一；其餘隨機選擇合法步。 |
| `normal` | 爆肝組長老王 | 1-ply 評估：翻棋走 `scoreFlipMove`（隨機抖動 ±17.5）、盲炮走 `scoreBlindCannonMove`（±20）、一般步走 `applyMove` 後 `evaluateBoard`（±14）；兵/卒吃帥/將額外加 `320`。 |
| `hard` | 腹黑總監曹董 | 根節點展開所有合法步（依非盲吃子 > 移動 > 盲炮 > 翻棋排序）：翻棋與盲炮以期望值估分；確定性步呼叫 `alphaBeta(nextState, 2, ...)`（連吃狀態保留深度不減 1，共達 3-ply）；兵/卒吃帥/將額外加 `260`，並加入極小確定性座標平手打破項。 |

---

## 4. 單元測試（`src/game/__tests__/`）

執行 `npm test`（Vitest）共包含 **11 項測試案例**：

### `rules.test.ts`（8 項）
1. 4×8 棋盤初始化 32 顆暗棋（紅 16、黑 16，皆未翻開且未定色）。
2. 首翻定陣營並將回合交給對手。
3. 完整吃子階級（含兵剋帥、帥不能吃兵、炮不能貼臉吃子）。
4. 炮隔一子（明或暗子作炮台）跳吃水平與垂直敵子。
5. 盲炮吃暗子與誤殺友軍（`wasFriendlyFire`、`isKeyMoment`、不觸發連吃）。
6. 連吃模式限制後續僅能續吃或 `end_chain`，手動結束後正確換手。
7. 50 步無進展自動判和（`fifty_move_rule`）。
8. 全滅判定與 PvP / PvE 悔棋行為正確性。

### `ai.test.ts`（3 項）
1. 三種難度在開局與中盤含變體規則下皆必定回傳合法步。
2. 困難 AI 在兵可吃帥時主動執行該吃子動作。
3. 困難 AI 在連吃中能正確決定續吃免費目標。
