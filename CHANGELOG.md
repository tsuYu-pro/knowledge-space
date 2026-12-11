# Changelog

All notable changes to **Wiki Space** will be documented in this file.

## [1.1.0] - 2026-12-11

### Changed
- Renamed plugin and repository from **Knowledge Space** (`knowledge-space`) to **Wiki Space** (`wiki-space`) across manifest, MCP server, UI, rules, skills, and 4-language documentation.

## [1.0.0] - 2026-12-10

### Added
- **Multi-Space Workbench for Antigravity (AGY)**: Codex Space-inspired cross-project Markdown workspace rendered inside Antigravity's side pane via MCP Apps (`ui://wiki-space/app.html`).
- **Integrated Cloud Sync Wizard**: Cross-platform (Windows & macOS) auto-detection for Google Drive for Desktop, OneDrive, iCloud Drive, and Dropbox, 1-click cloud folder scanning & mounting, 3-step Google Drive setup guide, and bundled `cloud-sync-setup` Agent Skill.
- **4-Language UI & Documentation**: Full live localization in English (`en`), Japanese (`ja`), Simplified Chinese (`zh-CN`), and Traditional Chinese (`zh-TW`) with persisted preference.
- **Rich Block & Source Editor**: TipTap editor with `/` slash commands, GitHub/Notion callouts, tables, task checklists, clipboard paste & drag-and-drop media upload (ASCII-safe `_assets/` paths), and lossless Markdown source mode.
- **Interactive Media & Diagrams**: Live Mermaid SVG rendering with 500% zoom lightbox, lazy-loaded HD screenshot gallery & lightbox, and chunked MP4/WebM video player with playback speed, ±1s/±5s stepping, and 1-click keyframe capture.
- **Context Menu & Modals**: Custom right-click & `···` menus for pages and folders (create subpage, pin, rename/move, cite, soft-delete to `_trash/`, or permanent delete) compatible with sandboxed MCP App iframes.
- **Zero-Dependency Packaging**: Pre-bundled `server/bundle.mjs` and single-file `server/dist/app.html` (< 4 MiB) for instant install via `agy plugin install`.
