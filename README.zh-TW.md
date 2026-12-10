<p align="center">
  <img src="assets/logo.svg" width="92" height="92" alt="Knowledge Space Logo" />
</p>

<h1 align="center">Knowledge Space</h1>

<p align="center">
  <strong>靈感源自 Codex Space 的 Antigravity (AGY) 跨專案資料空間外掛</strong><br/>
  側邊欄視覺化區塊編輯 · Mermaid 架構圖即時渲染 · 高畫質截圖燈箱與影片播放器 · 一鍵引用至對話 · Google Drive / OneDrive / iCloud / Dropbox 雲端同步
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.zh-TW.md"><strong>繁體中文</strong></a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Antigravity-Plugin-2563EB?style=flat-square" alt="Antigravity Plugin" />
  <img src="https://img.shields.io/badge/Runtime-Zero%20Dependencies-16A34A?style=flat-square" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/UI-EN%20%7C%20JA%20%7C%20ZH--CN%20%7C%20ZH--TW-6366F1?style=flat-square" alt="4 Languages" />
  <img src="https://img.shields.io/badge/License-MIT-slate?style=flat-square" alt="MIT License" />
</p>

---

## 簡介

**Knowledge Space** 為 **Antigravity (AGY)** 帶來媲美 **Codex Space** 的跨專案多資料空間工作台。所有筆記均以標準 Markdown 與純 ASCII 路徑的 `_assets/` 資料夾儲存，兼具本機毫秒級讀取速度、多裝置雲端同步與 AI Agent 即時聯動體驗。

### 核心亮點

- **AGY 級跨專案多空間工作台** — 於 Antigravity 右側邊欄統一管理多個專案或個人知識庫；Agent 建立或更新頁面後可透過 `space_open` 自動同屏跳轉。
- **視覺化與原始碼雙模式編輯器** — 基於 TipTap 的區塊編輯器：支援 `/` 斜線指令選單、重點提示框（`[!NOTE]` `[!TIP]` `[!WARNING]`）、表格、待辦清單、截圖貼上／拖曳、目錄樹右鍵選單（重新命名／移動／移至垃圾桶）及無損 Markdown 原始碼切換。
- **架構圖與影音精讀體驗** — 內建 Mermaid 即時 SVG 渲染與 500% 無損縮放、延遲載入高畫質截圖畫廊與燈箱，以及支援倍速播放、±1秒／±5秒步進與一鍵擷取影格存入 `_assets/` 的 MP4/WebM 影片播放器。
- **Agent 原生引用與跨空間搜尋** — 選取段落、整頁、截圖或影片即可一鍵附加為 Antigravity 對話上下文；隨時按下 `Ctrl+K` 跨空間全文檢索。
- **內建雲端同步設定精靈** — 自動偵測 Windows / macOS 上的 **Google Drive 電腦版**、**OneDrive**、**iCloud Drive** 與 **Dropbox**，支援一鍵建立同步空間、掃描並掛載現有資料夾，並內附 `cloud-sync-setup` Agent 技能。
- **四語介面即時切換** — 頂部工具列隨時切換 **English / 日本語 / 简体中文 / 繁體中文**，設定自動保存。
- **零相依開箱即用** — 預先封裝單一伺服器檔（`server/bundle.mjs`）與單檔前端（`server/dist/app.html`），安裝後無須執行 `npm install`。

---

## 快速安裝

### 方式一：透過 Antigravity CLI / 外掛市集安裝（推薦）

```bash
agy plugin install tsuYu-pro/knowledge-space
```

或於 Antigravity 的 **Plugins Manager** 中直接搜尋安裝。

### 方式二：手動安裝至全域外掛資料夾

```bash
# macOS / Linux
git clone https://github.com/tsuYu-pro/knowledge-space.git ~/.gemini/config/plugins/knowledge-space

# Windows (PowerShell)
git clone https://github.com/tsuYu-pro/knowledge-space.git "$HOME\.gemini\config\plugins\knowledge-space"
```

重新啟動 Antigravity（或重新載入外掛）即可使用（僅需 Node.js ≥ 18，無須 `npm install`）。

---

## 內建雲端同步（Google Drive / OneDrive / iCloud / Dropbox）

1. 開啟 Knowledge Space，點擊左側欄頂端的 **雲端圖示**（或進入 **資料空間管理 → 雲端同步** 分頁）。
2. 若已安裝 **Google Drive 電腦版**（或 OneDrive / iCloud / Dropbox），將自動偵測同步路徑：
   - **在此雲端建立同步空間** — 一鍵建立並自動跨裝置雙向同步。
   - **掃描現有雲端空間** — 自動列出雲端內的筆記／Codex Space 資料夾，一鍵掛載。
3. 尚未安裝時，精靈內建三步驟引導、官方下載連結與代理伺服器提示（**Google Drive 電腦版自動遵循作業系統代理設定，無須開啟 TUN 模式**）。
4. 亦可直接在對話中請 Agent 協助設定雲端同步，自動啟用內建 `cloud-sync-setup` 技能。

---

## MCP 工具一覽

| 工具名稱 | 功能說明 |
| --- | --- |
| `space_open` | 於側邊欄開啟 Knowledge Space 工作台（可指定 `spaceId` 與 `pagePath`）。 |
| `space_list_spaces` | 列出全部已掛載的資料空間與偵測到的雲端硬碟。 |
| `space_manage_spaces` | 新增、掛載、重新命名、設為預設或移除資料空間。 |
| `space_list_pages` | 取得空間內完整的目錄與頁面樹狀結構。 |
| `space_search` | 單一空間或跨空間全文檢索。 |
| `space_read_page` | 讀取頁面內文、YAML frontmatter 與媒體清單。 |
| `space_create_page` | 新增一般頁面或專題資料夾（`資料夾/README.md`）。 |
| `space_edit_page` | 局部取代（`find`/`replace`）、附加或整頁更新，自動保留 frontmatter。 |
| `space_move_page` | 重新命名、移動位置、移至 `_trash/` 垃圾桶或永久刪除。 |

---

## 快捷鍵

| 快捷鍵 | 功能 |
| --- | --- |
| `Ctrl+K` / `Cmd+K` | 開啟 Spotlight 快速搜尋與指令面板 |
| `Ctrl+S` / `Cmd+S` | 立即儲存目前頁面 |
| `Ctrl+\` / `Cmd+\` | 收合／展開左側目錄樹 |
| `Alt+←` / `Alt+→` | 瀏覽紀錄上一頁／下一頁 |
| `/`（編輯器內） | 呼叫區塊指令選單 |
| `Ctrl+V` / 拖曳檔案 | 自動儲存截圖或影片至 `_assets/` 並插入 |
| 右鍵點擊目錄樹或卡片 | 開啟右鍵選單（新增子頁、釘選、重新命名／移動、引用、刪除） |

---

## 從原始碼建置與測試

```bash
npm --prefix server install
npm --prefix ui install --legacy-peer-deps
npx --prefix ui tsc --noEmit
npm run build
npm test
```

---

## 作者與授權條款

由 **[Tsuyu](https://github.com/tsuYu-pro)**（梅雨）開發，採用 [MIT License](LICENSE) 授權釋出。
