<p align="center">
  <img src="assets/logo.svg" width="92" height="92" alt="Knowledge Space Logo" />
</p>

<h1 align="center">Knowledge Space</h1>

<p align="center">
  <strong>Codex Space-inspired multi-space Markdown workspace for Antigravity (AGY)</strong><br/>
  Side-pane visual editor · Live Mermaid diagrams · HD Lightbox &amp; Video Player · 1-Click Chat Citation · Google Drive / OneDrive / iCloud / Dropbox Sync
</p>

<p align="center">
  <a href="README.md"><strong>English</strong></a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.zh-CN.md">简体中文</a> ·
  <a href="README.zh-TW.md">繁體中文</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Antigravity-Plugin-2563EB?style=flat-square" alt="Antigravity Plugin" />
  <img src="https://img.shields.io/badge/Runtime-Zero%20Dependencies-16A34A?style=flat-square" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/UI-EN%20%7C%20JA%20%7C%20ZH--CN%20%7C%20ZH--TW-6366F1?style=flat-square" alt="4 Languages" />
  <img src="https://img.shields.io/badge/License-MIT-slate?style=flat-square" alt="MIT License" />
</p>

---

## Overview

**Knowledge Space** brings a **Codex Space-like** cross-project knowledge base directly into **Antigravity (AGY)**. Every Space is stored as plain Markdown files and clean ASCII `_assets/` folders on your disk or synced cloud drive—giving you instant local speed, zero vendor lock-in, and seamless two-way collaboration with your AI agent.

### Highlights

- **Cross-Project Multi-Space Workbench** — Manage multiple Spaces across projects or personal wikis inside Antigravity's side pane, with automatic sync when the Agent creates or edits pages (`space_open`).
- **Rich Visual & Source Dual Editor** — TipTap block editor with `/` slash menu, callout alerts (`[!NOTE]`, `[!TIP]`, `[!WARNING]`), tables, task lists, paste/drop screenshots, right-click tree context menu, and lossless Markdown source toggle.
- **Interactive Media & Diagrams** — Live Mermaid SVG renderer with lossless 500% zoom lightbox, lazy-loaded HD screenshot viewer with filmstrip & pan/zoom, and chunked MP4/WebM video player with speed control, ±1s/±5s frame stepping, and 1-click keyframe capture into `_assets/`.
- **Agent-Native Citation & Search** — Select any paragraph, page, image, or video to attach it directly into Antigravity's chat context (`Cite` / `Ask`). Press `Ctrl+K` for instant full-text Spotlight search across one or all Spaces.
- **Built-in Cloud Sync Wizard** — Automatically detects **Google Drive for Desktop**, **OneDrive**, **iCloud Drive**, and **Dropbox** on Windows & macOS, scans existing synced folders for 1-click mounting, and includes a guided setup wizard + bundled `cloud-sync-setup` Agent Skill.
- **4-Language UI** — Switch live between **English**, **日本語**, **简体中文**, and **繁體中文** from the top bar (persisted automatically).
- **Zero-Dependency Install** — Ships with a self-contained bundled MCP server (`server/bundle.mjs`) and single-file MCP App UI (`server/dist/app.html`). No `npm install` or build step required for end users.

---

## Quick Install

### Option 1: Antigravity CLI / Marketplace (Recommended)

```bash
agy plugin install tsuYu-pro/knowledge-space
```

Or install directly from the **Antigravity Plugins Manager** once published to the Marketplace.

### Option 2: Manual Install

Clone directly into your Antigravity global plugins directory:

```bash
# macOS / Linux
git clone https://github.com/tsuYu-pro/knowledge-space.git ~/.gemini/config/plugins/knowledge-space

# Windows (PowerShell)
git clone https://github.com/tsuYu-pro/knowledge-space.git "$HOME\.gemini\config\plugins\knowledge-space"
```

Restart Antigravity (or reload plugins). Because `server/bundle.mjs` and `server/dist/app.html` are pre-bundled, it works out of the box with Node.js ≥ 18 and **zero `npm install`**.

---

## Built-in Cloud Sync (Google Drive / OneDrive / iCloud / Dropbox)

Knowledge Space stores plain Markdown + `_assets/` folders, so placing a Space inside any desktop cloud drive gives you effortless cross-device cloud sync while keeping millisecond local I/O.

1. Open Knowledge Space and click the **Cloud** icon in the sidebar header (or go to **Manage Spaces → Cloud Sync**).
2. If **Google Drive for Desktop** (or OneDrive / iCloud / Dropbox) is already installed, it is detected automatically:
   - **Create Synced Space Here** — creates a new cloud-backed Space in 1 click.
   - **Scan Existing Spaces** — lists folders on your cloud drive and lets you mount existing docs/Codex Spaces in 1 click.
3. If Google Drive Desktop is not yet installed, the **Cloud Sync** tab provides a 3-step setup guide with a direct download link, OS mount paths (`G:\My Drive` on Windows, `~/Library/CloudStorage/GoogleDrive-*/My Drive` on macOS), and proxy tips (**Google Drive Desktop follows your OS System Proxy automatically — TUN mode is not required**).
4. You can also ask Antigravity directly: *"Help me set up Google Drive cloud sync for Knowledge Space"* to invoke the bundled `cloud-sync-setup` skill.

---

## MCP Tools

Knowledge Space exposes both Agent-callable MCP tools and internal App-only tools:

| Tool | Description |
| --- | --- |
| `space_open` | Open the Knowledge Space interactive workbench in Antigravity's side pane (optionally targeting a specific `spaceId` and `pagePath`). |
| `space_list_spaces` | List all registered Spaces along with detected cloud drives and page counts. |
| `space_manage_spaces` | Create, mount, rename, set default, or unregister Spaces. |
| `space_list_pages` | Inspect the full hierarchical page/folder tree of a Space. |
| `space_search` | Full-text search across one or all Spaces. |
| `space_read_page` | Read a page's Markdown content, metadata, and media inventory. |
| `space_create_page` | Create a new page or folder topic (`Folder/README.md`). |
| `space_edit_page` | Patch (`find`/`replace`), append, or replace a page while preserving YAML frontmatter. |
| `space_move_page` | Rename, move, archive to `_trash/`, or permanently delete a page or folder. |

---

## Keyboard Shortcuts

| Shortcut | Action |
| --- | --- |
| `Ctrl+K` / `Cmd+K` | Open Spotlight quick search & command palette |
| `Ctrl+S` / `Cmd+S` | Force save current page immediately |
| `Ctrl+\` / `Cmd+\` | Toggle sidebar tree |
| `Alt+←` / `Alt+→` | Navigate back / forward in page history |
| `/` (in editor) | Open block slash command menu |
| `Ctrl+V` / Drag & Drop | Save image or video into `_assets/` and embed |
| Right-click (tree / card) | Open page/folder context menu (new subpage, pin, rename/move, cite, delete) |

---

## Storage Layout

```text
My Space/
├── README.md                 # Space home page
├── Architecture/
│   ├── README.md             # Topic folder page
│   └── Data Flow.md          # Nested subpage
├── _assets/                  # Pure ASCII filenames (safe across cloud sync & file viewers)
│   └── architecture/
│       ├── 20261210_screenshot.png
│       └── demo.mp4
└── _trash/                   # Soft-deleted items (recoverable)
```

Registry & UI preferences (pinned pages, recent history, active language) are stored cleanly inside Antigravity's `${PLUGIN_DATA}/spaces.json`.

---

## Build from Source

```bash
# 1. Install dependencies
npm --prefix server install
npm --prefix ui install --legacy-peer-deps

# 2. Type-check & build single-file UI + zero-dep server bundle
npx --prefix ui tsc --noEmit
npm run build

# 3. Run full manifest, privacy & zero-dependency MCP smoke tests
npm test
```

---

## Author & License

Crafted with care by **[Tsuyu](https://github.com/tsuYu-pro)** (梅雨).
Released under the [MIT License](LICENSE).
