<p align="center">
  <img src="assets/logo.svg" width="92" height="92" alt="Knowledge Space Logo" />
</p>

<h1 align="center">Knowledge Space</h1>

<p align="center">
  <strong>对标 Codex Space 体验的 Antigravity (AGY) 跨项目资料空间插件</strong><br/>
  侧栏可视化块编辑 · Mermaid 架构图实时渲染 · 高清截图灯箱与视频播放器 · 一键引用到对话 · Google Drive / OneDrive / iCloud / Dropbox 云端同步
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ja.md">日本語</a> ·
  <a href="README.zh-CN.md"><strong>简体中文</strong></a> ·
  <a href="README.zh-TW.md">繁體中文</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Antigravity-Plugin-2563EB?style=flat-square" alt="Antigravity Plugin" />
  <img src="https://img.shields.io/badge/Runtime-Zero%20Dependencies-16A34A?style=flat-square" alt="Zero Dependencies" />
  <img src="https://img.shields.io/badge/UI-EN%20%7C%20JA%20%7C%20ZH--CN%20%7C%20ZH--TW-6366F1?style=flat-square" alt="4 Languages" />
  <img src="https://img.shields.io/badge/License-MIT-slate?style=flat-square" alt="MIT License" />
</p>

---

## 简介

**Knowledge Space** 为 **Antigravity (AGY)** 带来对标 **Codex Space** 的跨项目多资料空间工作台。所有文档均以标准 Markdown 和纯 ASCII 路径 `_assets/` 文件夹形式存储，兼顾本地毫秒级读写、云盘多端同步与 AI Agent 同屏双向联动。

### 核心特性

- **AGY 级跨项目多空间工作台** — 在 Antigravity 右侧边栏统一管理多个项目/个人资料空间；Agent 新建或更新文档后可调用 `space_open` 自动同屏翻页。
- **所见即所得 + 源码双模编辑器** — 基于 TipTap 的块级编辑体验：支持 `/` 命令菜单、Callout 提示框（`[!NOTE]` `[!TIP]` `[!WARNING]`）、表格、待办清单、截图粘贴/拖入、目录树右键菜单（重命名/移动/移入回收站），以及无损 Markdown 源码切换。
- **富媒体与架构图精读** — 内置 Mermaid 实时 SVG 渲染与 500% 无损矢量放大、懒加载高清截图画廊与灯箱（滚轮缩放/拖拽/胶片切换）、分片流式加载的 MP4/WebM 视频播放器（倍速、±1s/±5s 逐秒步进、一键截取当前帧存入 `_assets/`）。
- **一键引用与 Spotlight 跨空间检索** — 选中段落、整页、截图或视频即可一键附加为 Antigravity 对话上下文胶囊（`引用` / `讨论`）；`Ctrl+K` 随时跨空间全文检索。
- **内置云端同步向导（整合 Google Drive 等）** — 自动检测 Windows / macOS 上的 **Google Drive 桌面版**、**OneDrive**、**iCloud Drive** 与 **Dropbox**，支持一键在云盘建新空间、一键扫描并挂载已有空间，并附带分步安装/代理提示与内置 `cloud-sync-setup` Agent 技能。
- **四语界面自由切换** — 顶栏随时切换 **English / 日本語 / 简体中文 / 繁體中文** 并自动持久化。
- **零依赖开箱即用** — 仓库预构建单文件 MCP 服务端（`server/bundle.mjs`）与单文件前端（`server/dist/app.html`），用户安装后无需执行 `npm install`。

---

## 快速安装

### 方式一：通过 Antigravity CLI / 插件市场安装（推荐）

```bash
agy plugin install tsuYu-pro/knowledge-space
```

或上架后直接在 Antigravity 的 **Plugins Manager** 中搜索 `Knowledge Space` 一键安装。

### 方式二：手动克隆到全局插件目录

```bash
# macOS / Linux
git clone https://github.com/tsuYu-pro/knowledge-space.git ~/.gemini/config/plugins/knowledge-space

# Windows (PowerShell)
git clone https://github.com/tsuYu-pro/knowledge-space.git "$HOME\.gemini\config\plugins\knowledge-space"
```

重启 Antigravity（或重新加载插件）即可使用（仅需 Node.js ≥ 18，无需 `npm install`）。

---

## 内置云端同步（Google Drive / OneDrive / iCloud / Dropbox）

1. 打开 Knowledge Space，点击左侧栏顶部的 **云朵图标**（或进入 **资料空间管理 → 云端同步** 标签页）。
2. 若本机已安装 **Google Drive 桌面版**（或 OneDrive / iCloud / Dropbox），界面会自动识别挂载盘符：
   - **在此云盘新建同步空间**：一键创建并开启云端自动双向同步。
   - **扫描云盘已有空间**：扫描云盘子目录中的已有笔记 / Codex Space，一键挂载。
3. 若尚未安装 Google Drive 桌面版，向导提供 3 步引导、官方下载入口与网络提示：
   - 💡 **代理提示**：Google Drive 桌面版自动跟随操作系统「系统代理」，无需开启全局 TUN 模式即可流畅同步。
4. 也可以直接在对话里对 Agent 说「帮我配置 Knowledge Space 的 Google Drive 同步」，自动触发内置 `cloud-sync-setup` 技能协助排查与挂载。

---

## MCP 工具列表

| 工具名 | 说明 |
| --- | --- |
| `space_open` | 在侧边栏打开 Knowledge Space 工作台（可指定 `spaceId` 与 `pagePath` 同屏定位）。 |
| `space_list_spaces` | 列出全部已挂载的资料空间及检测到的云端同步盘。 |
| `space_manage_spaces` | 新建、挂载、重命名、设为默认或移除资料空间。 |
| `space_list_pages` | 获取指定空间的完整目录与页面树。 |
| `space_search` | 单空间或跨空间全文检索。 |
| `space_read_page` | 读取页面正文、YAML frontmatter 与媒体资产清单。 |
| `space_create_page` | 新建普通页面或专题文件夹（`目录/README.md`）。 |
| `space_edit_page` | 局部替换（`find`/`replace`）、追加或整页更新，自动保留 frontmatter。 |
| `space_move_page` | 重命名、移动位置、移入 `_trash/` 回收站或永久删除。 |

---

## 常用快捷键

| 快捷键 | 功能 |
| --- | --- |
| `Ctrl+K` / `Cmd+K` | 呼出 Spotlight 快速检索与命令面板 |
| `Ctrl+S` / `Cmd+S` | 立即保存当前文档 |
| `Ctrl+\` / `Cmd+\` | 折叠 / 展开左侧目录树 |
| `Alt+←` / `Alt+→` | 浏览历史后退 / 前进 |
| `/`（编辑器内） | 呼出块级元素插入菜单 |
| `Ctrl+V` / 拖放文件 | 自动保存图片或视频至 `_assets/` 并嵌入 |
| 右键点击目录树或子页卡片 | 打开操作菜单（建子页、置顶、重命名/移动、引用、删除） |

---

## 从源码构建与测试

```bash
npm --prefix server install
npm --prefix ui install --legacy-peer-deps
npx --prefix ui tsc --noEmit
npm run build
npm test
```

---

## 作者与开源协议

由 **[Tsuyu](https://github.com/tsuYu-pro)**（梅雨）创作，基于 [MIT License](LICENSE) 开源。
