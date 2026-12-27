# 開發、建置與 GitHub Pages 部署

本文件說明本機開發流程、Vite 建置設定與推送至 `main` 分支自動發布至 GitHub Pages 的 CI/CD 管線。

---

## 1. 開發環境與常用指令

- **Node.js**：建議 `22`（與 GitHub Actions CI 環境一致）
- **套件管理**：`npm`（鎖定版本於 `package-lock.json`）

| 指令 | 實際執行 | 說明 |
| --- | --- | --- |
| `npm ci` | 依 lockfile 乾淨安裝 | CI 與重現環境建議使用 |
| `npm run dev` | `vite` | 啟動本機開發伺服器（埠號 `5173`） |
| `npm test` | `vitest run` | 執行 `src/game/__tests__/` 所有單元測試 |
| `npm run build` | `tsc --noEmit && vite build` | 先執行嚴格 TypeScript 型別檢查，再輸出靜態檔至 `dist/` |
| `npm run preview` | `vite preview` | 在本機預覽 `dist/` 打包結果 |

---

## 2. Vite 建置設定（`vite.config.ts`）

```ts
export default defineConfig({
  base: './',
  server: { port: 5173, open: false },
  build: {
    target: 'es2022',
    outDir: 'dist',
    sourcemap: false,
  },
});
```

- **為何使用 `base: './'`**：GitHub Pages 專案站台會部署於子路徑 `/chuhan-dark-chess-3d/`，使用相對路徑能確保 `dist/index.html` 正確載入 `./assets/...`，同時也相容任何子目錄託管或本機預覽。
- **零外部靜態資源依賴**：貼圖與音效皆由程式即時生成，因此打包後僅產生 `index.html`、CSS 與 JS bundle。

---

## 3. GitHub Actions CI/CD 管線

工作流程檔案位於 [`.github/workflows/deploy-pages.yml`](../.github/workflows/deploy-pages.yml)。

```mermaid
flowchart LR
    Trigger["Push to main / workflow_dispatch"] --> Checkout["actions/checkout@v4"]
    Checkout --> SetupNode["setup-node@v4 (Node 22 + npm cache)"]
    SetupNode --> Install["npm ci"]
    Install --> Test["npm test (Vitest)"]
    Test --> Build["npm run build (tsc + vite)"]
    Build --> ConfigPages["actions/configure-pages@v5"]
    ConfigPages --> Upload["actions/upload-pages-artifact@v3 (./dist)"]
    Upload --> Deploy["deploy job: actions/deploy-pages@v4"]
    Deploy --> Live["https://pcop.github.io/chuhan-dark-chess-3d/"]
```

### 關鍵設定說明

1. **觸發條件**：
   - `push` 至 `main` 分支時自動執行。
   - `workflow_dispatch` 支援於 GitHub Actions 介面手動重新部署。
2. **權限 (`permissions`)**：
   - `contents: read`：讀取原始碼。
   - `pages: write` 與 `id-token: write`：GitHub Pages OIDC 部署所需最小權限。
3. **併發控制 (`concurrency`)**：
   - `group: "pages"`、`cancel-in-progress: false`，確保部署中不會被新提交強行中斷。
4. **品質把關**：
   - `npm test` 或 `tsc --noEmit` 若任一失敗，不會上傳 artifact 也不會覆蓋線上已發布版本。

---

## 4. GitHub Pages 首次啟用設定

1. 前往 GitHub Repository **Settings → Pages**。
2. 在 **Build and deployment → Source** 選擇 **GitHub Actions**。
   （亦可使用 CLI 啟用：`gh api --method POST repos/pcop/chuhan-dark-chess-3d/pages -f build_type=workflow`）
3. 推送到 `main` 分支或手動觸發 workflow，等待 **Deploy to GitHub Pages** 完成後即可開啟：
   `https://pcop.github.io/chuhan-dark-chess-3d/`

---

## 5. 常見排錯

- **Workflow 推送被拒（HTTP 403 / missing `workflow` scope）**：
  - 請確認 `git remote -v` 使用 SSH（`git@github.com:pcop/chuhan-dark-chess-3d.git`），或替 HTTPS token 補上 `workflow` scope。
- **`deploy` job 出現 `Get Pages site failed` / 404**：
  - 代表尚未將 Pages Source 設為 **GitHub Actions**；啟用後在 Actions 頁面重新執行該 workflow 即可。
- **線上版出現資源 404**：
  - 確認 `vite.config.ts` 保留 `base: './'`，且 `dist/index.html` 中 script/link 路徑皆以 `./assets/` 開頭。
- **本機開發或 CI 型別錯誤**：
  - 先執行 `npm test && npm run build`，`tsconfig.json` 已啟用 `strict`、`noUnusedLocals`、`noUnusedParameters`，未使用的區域變數或參數會阻擋建置。
