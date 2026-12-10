<p align="center">
  <img src="assets/logo.svg" width="92" height="92" alt="Knowledge Space Logo" />
</p>

<h1 align="center">Knowledge Space</h1>

<p align="center">
  <strong>Codex Space にインスパイアされた、Antigravity (AGY) 向けマルチスペース・ナレッジワークスペース</strong><br/>
  サイドペイン内蔵エディタ · Mermaid 図リアルタイム描画 · 高解像度ライトボックス＆動画プレイヤー · ワンクリック引用 · クラウド自動同期
</p>

<p align="center">
  <a href="README.md">English</a> ·
  <a href="README.ja.md"><strong>日本語</strong></a> ·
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

## はじめに

こんにちは、開発者の **Tsuyu（梅雨）** です。
**Knowledge Space** は、Codex Space の軽快なドキュメント執筆・参照体験にインスパイアされ、**Antigravity (AGY)** のために制作したクロスプロジェクト対応のナレッジスペース・プラグインです。

すべてのドキュメントはローカルまたはクラウドドライブ上の標準 Markdown と ASCII 名の `_assets/` フォルダとして保存されるため、ベンダーロックインがなく、ローカル並みの高速レスポンスと AI エージェントとの双方向連携を両立できます。

### 主な機能

- **プロジェクト横断のマルチスペース管理** — 複数の資料スペースを Antigravity のサイドペインで一元管理。エージェントが新規作成・更新したページへ自動でページ切り替え（`space_open`）できます。
- **ビジュアル＆ソース両対応ブロックエディタ** — `/` スラッシュメニュー、コールアウト（`[!NOTE]` `[!TIP]` `[!WARNING]`）、テーブル、チェックリスト、スクショの貼り付け／ドロップ、右クリックメニュー（名前変更・移動・ゴミ箱）、Markdown ソース切替に対応。
- **図・画像・動画の快適な閲覧体験** — Mermaid ダイアグラムのリアルタイム SVG 描画＆最大 500% ズーム、遅延読み込みの高解像度画像ライトボックス、さらに倍速再生・±1秒コマ送り・現在フレームの PNG キャプチャに対応した MP4/WebM 動画プレイヤーを内蔵。
- **エージェント連携（引用＆高速検索）** — ページ全体・選択した段落・スクリーンショット・動画をワンクリックでチャットコンテキストへ引用可能。`Ctrl+K` の Spotlight 検索で全スペースを瞬時に横断検索できます。
- **クラウド同期セットアップ・ウィザード内蔵** — Windows / macOS 上の **Google Drive パソコン版**、**OneDrive**、**iCloud Drive**、**Dropbox** を自動検出し、1クリックで同期スペースの作成や既存スペースのスキャン＆追加が可能。専用エージェントスキル `cloud-sync-setup` も同梱しています。
- **4言語 UI リアルタイム切替** — トップバーから **English / 日本語 / 简体中文 / 繁體中文** をいつでも切り替え可能（設定は自動保存）。
- **ゼロ依存パッケージ** — ビルド済みの単一サーバーバンドル（`server/bundle.mjs`）と単一 HTML UI（`server/dist/app.html`）を同梱しているため、導入時に `npm install` は一切不要です。

---

## クイックインストール

### 方法 1：Antigravity CLI / Marketplace（推奨）

```bash
agy plugin install tsuYu-pro/knowledge-space
```

または Antigravity の **Plugins Manager** から検索して追加してください。

### 方法 2：手動インストール

Antigravity のグローバル・プラグインディレクトリへ直接クローンします：

```bash
# macOS / Linux
git clone https://github.com/tsuYu-pro/knowledge-space.git ~/.gemini/config/plugins/knowledge-space

# Windows (PowerShell)
git clone https://github.com/tsuYu-pro/knowledge-space.git "$HOME\.gemini\config\plugins\knowledge-space"
```

Antigravity を再起動（またはプラグインを再読み込み）するだけで利用開始できます（Node.js 18 以上対応、`npm install` 不要）。

---

## クラウド同期（Google Drive / OneDrive / iCloud / Dropbox）

Knowledge Space のデータは純粋な Markdown＋`_assets/` フォルダ構成のため、デスクトップ同期ドライブ内に配置するだけで複数端末間の自動同期が完結します。

1. サイドバー上部の **クラウドアイコン**（または **スペース管理 → クラウド同期** タブ）を開きます。
2. **Google Drive パソコン版**（または OneDrive / iCloud / Dropbox）が検出されている場合：
   - **ここに同期スペースを作成** — 1クリックで自動同期対応の新しいスペースを作成。
   - **既存スペースをスキャン** — クラウド上の既存ドキュメント／Codex Space フォルダを検出してワンクリック追加。
3. 未導入の場合も、ウィザード内の 3 ステップ案内から公式クライアントを導入し、**「クラウドドライブを再検出」** を押すだけで接続できます。
   - 💡 **プロキシ環境でのヒント**：Google Drive パソコン版は OS のシステムプロキシ設定を自動で引き継ぐため、TUN モードをオンにしなくても同期可能です。
4. チャット欄で「Google Drive のクラウド同期を設定して」と頼めば、同梱スキル `cloud-sync-setup` が対話的にサポートします。

---

## MCP ツール一覧

| ツール名 | 役割 |
| --- | --- |
| `space_open` | サイドペインで Knowledge Space を開く（`spaceId` / `pagePath` で指定ページへ即遷移）。 |
| `space_list_spaces` | 登録済みスペース一覧と検出済みクラウドドライブ情報を取得。 |
| `space_manage_spaces` | スペースの新規作成・既存フォルダ追加・名前変更・既定設定・登録解除。 |
| `space_list_pages` | スペース内のディレクトリ・ページツリーを取得。 |
| `space_search` | 単一スペースまたは全スペース横断の全文検索。 |
| `space_read_page` | ページの本文・メタデータ・添付メディア一覧を読み取り。 |
| `space_create_page` | 新規ページまたはサブページを持てるトピックフォルダ（`フォルダ/README.md`）を作成。 |
| `space_edit_page` | YAML frontmatter を保持したまま部分置換（`find`/`replace`）・追記・全文更新。 |
| `space_move_page` | ページ／フォルダの名前変更・移動・ゴミ箱（`_trash/`）移動・完全削除。 |

---

## キーボードショートカット

| ショートカット | 動作 |
| --- | --- |
| `Ctrl+K` / `Cmd+K` | Spotlight 高速検索・コマンドパレット |
| `Ctrl+S` / `Cmd+S` | 現在のページを即時保存 |
| `Ctrl+\` / `Cmd+\` | 左サイドバーの表示切替 |
| `Alt+←` / `Alt+→` | 閲覧履歴の戻る／進む |
| `/`（エディタ内） | ブロック挿入スラッシュメニュー |
| `Ctrl+V` / ドラッグ＆ドロップ | 画像・動画を `_assets/` に保存して埋め込み |
| 右クリック（ツリー／カード） | コンテキストメニュー（サブページ作成・ピン留め・移動・引用・削除） |

---

## ソースからビルド・テスト

```bash
npm --prefix server install
npm --prefix ui install --legacy-peer-deps
npx --prefix ui tsc --noEmit
npm run build
npm test
```

---

## 制作者・ライセンス

Created by **[Tsuyu](https://github.com/tsuYu-pro)** (梅雨).
[MIT License](LICENSE) のもとで公開されています。
