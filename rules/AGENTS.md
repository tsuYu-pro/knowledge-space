# Knowledge Space

The **Knowledge Space** global plugin (a Codex Space-inspired multi-space Markdown workspace for Antigravity / AGY) is active via the `knowledge_space` MCP toolset.

## Guidelines

1. **Discover & Search Knowledge**:
   - Call `space_list_spaces` to view all registered local and cloud-synced Spaces (Google Drive, OneDrive, iCloud, Dropbox, or local folders).
   - Call `space_list_pages` to inspect the page hierarchy, `space_search` for indexed full-text search across one or all Spaces, and `space_read_page` to read full Markdown content.
2. **Keep the User in Sync (Side Panel Navigation)**:
   - Whenever the user asks to open Knowledge Space, or after creating/updating an important design doc or note they should review, call `space_open` (passing `spaceId` and `pagePath`) so the Knowledge Space UI opens directly to that page.
3. **Create & Edit Pages Cleanly**:
   - Use `space_create_page` to create new pages (set `asFolder: true` to create `<Title>/README.md` for topic folders with subpages).
   - Prefer `space_edit_page` (`find`/`replace`, `append`, or full `markdown` update) to preserve YAML frontmatter and relative `_assets/` links.
   - Use `space_move_page` to rename or reorganize pages across folders.
4. **Cloud Sync Onboarding**:
   - When the user asks to sync Spaces to Google Drive, OneDrive, iCloud, or Dropbox (or migrate from Codex Space / Obsidian / Notion), activate the `cloud-sync-setup` skill and use `space_manage_spaces` to mount or create cloud-backed Spaces.
