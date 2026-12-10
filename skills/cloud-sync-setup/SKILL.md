---
name: cloud-sync-setup
description: >-
  Set up automatic cloud sync (Google Drive Desktop, OneDrive, iCloud Drive,
  or Dropbox) for Knowledge Space, scan existing cloud-synced Spaces on a new
  machine, or import Markdown vaults from Codex Space, Obsidian, or Notion.
  Use when the user asks to configure Google Drive sync, sync notes across
  devices, migrate a knowledge base, or troubleshoot Drive mount/proxy issues.
---

# Knowledge Space — Cloud Sync & Migration Setup

Knowledge Space stores every Space as plain, portable Markdown files and
`_assets/` media folders on disk. Mounting a folder inside **Google Drive
Desktop** (or OneDrive, iCloud Drive, or Dropbox) gives instant, zero-vendor-lock-in
cross-device cloud sync while keeping local reads at millisecond speed via
Knowledge Space's persistent index cache.

## Step 1: Detect Existing Cloud Drives

1. Call `space_list_spaces` first — its structured result includes
   `cloudDrives` (automatically detected Google Drive, OneDrive, iCloud Drive,
   and Dropbox mount paths on Windows and macOS).
2. If a Google Drive (or preferred cloud drive) is already mounted:
   - **To mount an existing Space from another device**: inspect subdirectories
     under the detected cloud root (or tell the user to click **Space Manager →
     Cloud Sync → Scan Cloud Drive** in the Knowledge Space UI), then call
     `space_manage_spaces` with `action: "add"`.
   - **To create a brand-new cloud-synced Space**: call `space_manage_spaces`
     with `action: "create"`, `name`, and `rootPath: "<cloudRoot>/<SpaceName>"`.
   - Call `space_open` on the new or mounted Space so the user immediately sees
     the green **Cloud Sync Live** indicator.

## Step 2: Guide Google Drive Desktop Installation (If Not Detected)

If `cloudDrives` contains no Google Drive mount:

1. Direct the user to download the official **Google Drive for Desktop**
   installer from `https://www.google.com/drive/download/`.
   - **Windows**: mounts as `G:\My Drive` (localized: `G:\我的云端硬盘` /
     `G:\我的雲端硬碟` / `G:\マイドライブ`).
   - **macOS**: mounts under `~/Library/CloudStorage/GoogleDrive-<account>/My Drive`.
2. **Sync mode recommendation**:
   - **Stream files** works out of the box (Knowledge Space caches the page tree
     and search index locally, and lazy-loads media on demand).
   - Optionally mark the Space folder **"Available offline"** in Google Drive for
     instant offline access to large images and videos.
3. **Proxy / Network tip (Windows & macOS)**:
   - Google Drive for Desktop automatically respects the **OS System Proxy**
     (HTTP/HTTPS proxy). Users behind a proxy do **not** need TUN/VPN mode once
     System Proxy is enabled.
4. After sign-in completes, click **Re-scan Cloud Drives** inside Knowledge Space
   (**Space Manager → Cloud Sync**) or re-run `space_list_spaces` to verify the
   mount immediately — no Antigravity restart required.

## Step 3: Importing Existing Knowledge Bases

- **Obsidian Vault**: Mount the vault folder directly with
  `space_manage_spaces(action: "add")`. `.obsidian/` is automatically ignored.
- **Notion Export**: Export as **Markdown & CSV** (include subpages), unzip into
  your Google Drive folder, and mount it as a Space.
- **Codex Space / Local Docs**: Place exported Markdown pages and `_assets/`
  folders under your cloud folder and mount it. Keep `_assets/` filenames
  ASCII-safe (no spaces or `%XX` percent-encoding) for maximum compatibility
  across Antigravity, VS Code, Obsidian, and GitHub.
