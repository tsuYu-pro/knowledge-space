import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ListToolsRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import {
  SpaceRegistry,
  archivePage,
  createPage,
  deriveFoldersFromTree,
  detectCloudDriveRoot,
  detectCloudDrives,
  detectSpaceCloudProvider,
  loadMediaChunk,
  loadMediaSingle,
  readPage,
  renameOrMovePage,
  resolveInternalLink,
  saveAsset,
  savePage,
  scanCloudDriveSpaces,
} from './spaces.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

function parseArg(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  const prefix = `${flag}=`;
  const hit = process.argv.find((a) => a.startsWith(prefix));
  if (hit) return hit.slice(prefix.length);
  return fallback;
}

const DATA_DIR = parseArg(
  '--data-dir',
  process.env.PLUGIN_DATA ||
    process.env.KNOWLEDGE_SPACE_DATA_DIR ||
    path.join(os.homedir(), '.gemini', 'antigravity', 'plugin_data', 'knowledge-space'),
);
const defaultAppHtml = fs.existsSync(path.join(__dirname, 'dist', 'app.html'))
  ? path.join(__dirname, 'dist', 'app.html')
  : path.join(__dirname, '..', 'dist', 'app.html');
const APP_HTML_PATH = parseArg(
  '--app-html',
  process.env.KNOWLEDGE_SPACE_APP_HTML || defaultAppHtml,
);

const APP_URI = 'ui://knowledge-space/app.html';
const registry = new SpaceRegistry(DATA_DIR);

let cachedHtml = null;
let cachedHtmlMtime = 0;
function readAppHtml() {
  if (fs.existsSync(APP_HTML_PATH)) {
    const st = fs.statSync(APP_HTML_PATH);
    if (!cachedHtml || st.mtimeMs !== cachedHtmlMtime) {
      cachedHtml = fs.readFileSync(APP_HTML_PATH, 'utf8');
      cachedHtmlMtime = st.mtimeMs;
    }
    return cachedHtml;
  }
  return `<!doctype html><html><body style="font-family:sans-serif;padding:24px;"><h2>Antigravity Space UI bundle missing</h2><p>Expected: ${APP_HTML_PATH}</p></body></html>`;
}

function findFirstPageNode(nodes) {
  for (const n of nodes || []) {
    if (n.pagePath) return n;
    const child = findFirstPageNode(n.children);
    if (child) return child;
  }
  return null;
}

function pickInitialPage(space, requestedPath, tree) {
  const opts = { treeNodes: tree.nodes, indexCache: registry.cache };
  if (requestedPath) {
    try {
      return readPage(space, requestedPath, opts);
    } catch {
      // fall through
    }
  }
  const last = registry.getLastOpened();
  if (last?.spaceId === space.id && last?.pagePath) {
    try {
      return readPage(space, last.pagePath, opts);
    } catch {
      // fall through
    }
  }
  for (const fallback of ['README.md', '00_INDEX.md']) {
    try {
      return readPage(space, fallback, opts);
    } catch {
      // ignore
    }
  }
  const firstNode = findFirstPageNode(tree.nodes);
  if (firstNode?.pagePath) {
    try {
      return readPage(space, firstNode.pagePath, opts);
    } catch {
      // ignore
    }
  }
  return null;
}

function buildBootstrapPayload(spaceId, pagePath, highlight, { forceRefresh = false } = {}) {
  const activeSpace = registry.getSpace(spaceId || registry.getLastOpened()?.spaceId);
  const tree = registry.cache.getTreeFast(activeSpace, { forceRefresh });
  registry.updateCachedPageCount(activeSpace.id, tree.pageCount);
  const cloud = detectCloudDrives();
  const spaces = registry.listSpaces(cloud.drives);
  const folders = deriveFoldersFromTree(activeSpace, tree.nodes);
  const page = pickInitialPage(activeSpace, pagePath, tree);
  if (page) {
    registry.setLastOpened(activeSpace.id, page.pagePath, page.title);
  }
  const primaryCloud = cloud.drives.find((d) => d.provider === 'google_drive')?.path || cloud.drives[0]?.path || null;
  return {
    spaces,
    activeSpaceId: activeSpace.id,
    activeSpaceName: activeSpace.name,
    activeSpaceRoot: activeSpace.rootPath,
    activeCloudProvider: detectSpaceCloudProvider(activeSpace.rootPath, cloud.drives),
    cloudDriveRoot: primaryCloud,
    cloudDrives: cloud.drives,
    platform: cloud.platform,
    language: registry.getLanguage(),
    tree: tree.nodes,
    pageCount: tree.pageCount,
    fromCache: Boolean(tree.fromCache),
    folders,
    pinned: registry.getPinned(activeSpace.id),
    recent: registry.getRecent(activeSpace.id),
    page,
    highlight: highlight || null,
  };
}

const TOOLS = [
  // 1. Primary UI entrypoint (side panel + left sidebar full-page + model-callable!)
  {
    name: 'space_open',
    title: 'Knowledge Space',
    description:
      'Open Knowledge Space in the side panel (or jump directly to a specific space and page so the user can view, edit, and cite Markdown docs, diagrams, screenshots, and videos beside the conversation).',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: {
          type: 'string',
          description: 'Optional space ID or name. Omit to open the active/default space.',
        },
        pagePath: {
          type: 'string',
          description: 'Optional relative Markdown path within the space (e.g. "README.md" or "docs/architecture.md").',
        },
        highlight: {
          type: 'string',
          description: 'Optional keyword or heading to highlight when opening the page.',
        },
      },
    },
    _meta: {
      ui: { resourceUri: APP_URI },
      'com.google.antigravity/ui': {
        entrypoints: [
          { type: 'aux_pane', title: 'Knowledge Space' },
          { type: 'global', title: 'Knowledge Space' },
        ],
      },
    },
  },
  // 2. Model-callable knowledge tools
  {
    name: 'space_list_spaces',
    title: 'List Spaces',
    description: 'List all registered Antigravity Space workspaces (local or cloud-synced folders) across AGY.',
    inputSchema: { type: 'object', properties: {} },
  },
  {
    name: 'space_manage_spaces',
    title: 'Manage Spaces',
    description:
      'Add an existing folder as a Space, create a new Space folder (e.g. under Google Drive), rename, set default, or unregister a Space (never deletes files on disk).',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          type: 'string',
          enum: ['add', 'create', 'rename', 'set_default', 'remove'],
        },
        spaceId: { type: 'string' },
        name: { type: 'string' },
        rootPath: { type: 'string' },
      },
      required: ['action'],
    },
  },
  {
    name: 'space_list_pages',
    title: 'List Pages in Space',
    description: 'Return the hierarchical directory tree of pages in an Antigravity Space.',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: { type: 'string', description: 'Space ID or name (defaults to default space).' },
      },
    },
  },
  {
    name: 'space_search',
    title: 'Search Space',
    description: 'Full-text and title search across one or all Antigravity Spaces.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { type: 'string', description: 'Search keywords.' },
        spaceId: { type: 'string', description: 'Optional space ID/name. Omit to search all spaces.' },
        limit: { type: 'number', description: 'Max results (default 20).' },
      },
      required: ['query'],
    },
  },
  {
    name: 'space_read_page',
    title: 'Read Space Page',
    description: 'Read the full Markdown content, title, headings, and metadata of a page in an Antigravity Space.',
    inputSchema: {
      type: 'object',
      properties: {
        pagePath: { type: 'string', description: 'Relative path of the page (e.g. "README.md").' },
        spaceId: { type: 'string', description: 'Optional space ID or name.' },
      },
      required: ['pagePath'],
    },
  },
  {
    name: 'space_create_page',
    title: 'Create Space Page',
    description: 'Create a new Markdown page (or folder-page with README.md) inside an Antigravity Space.',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        parentFolder: { type: 'string', description: 'Relative parent folder path (empty for root).' },
        markdown: { type: 'string', description: 'Initial Markdown body.' },
        asFolder: { type: 'boolean', description: 'If true, create <title>/README.md so it can hold subpages.' },
        spaceId: { type: 'string' },
      },
      required: ['title'],
    },
  },
  {
    name: 'space_edit_page',
    title: 'Edit Space Page',
    description:
      'Update an existing page in an Antigravity Space. Supports full body replacement (markdown), targeted search-and-replace (find + replace), or appending (append). Preserves YAML frontmatter.',
    inputSchema: {
      type: 'object',
      properties: {
        pagePath: { type: 'string' },
        spaceId: { type: 'string' },
        title: { type: 'string', description: 'Optional new page title.' },
        markdown: { type: 'string', description: 'Replace the full body Markdown.' },
        find: { type: 'string', description: 'Exact substring to replace (used with replace).' },
        replace: { type: 'string', description: 'Replacement string (used with find).' },
        append: { type: 'string', description: 'Markdown section to append to the end of the page.' },
      },
      required: ['pagePath'],
    },
  },
  {
    name: 'space_move_page',
    title: 'Rename or Move Space Page',
    description: 'Rename or move a page/folder-page within an Antigravity Space.',
    inputSchema: {
      type: 'object',
      properties: {
        pagePath: { type: 'string' },
        newTitle: { type: 'string' },
        targetFolder: { type: 'string' },
        spaceId: { type: 'string' },
      },
      required: ['pagePath'],
    },
  },

  // 3. App-only high-bandwidth tools (hidden from model, called by the UI iframe)
  {
    name: 'app_bootstrap',
    title: 'App Bootstrap',
    description: 'Load spaces, cached tree, pinned/recent items, and initial page for the Space UI.',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: { type: 'string' },
        pagePath: { type: 'string' },
        forceRefresh: { type: 'boolean' },
      },
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_read_page',
    title: 'App Read Page',
    description: 'Read page text, media metadata, subpages, and outline (fast, zero binary blocking).',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: { type: 'string' },
        pagePath: { type: 'string' },
      },
      required: ['pagePath'],
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_load_media',
    title: 'App Load Media',
    description: 'Lazily load a single screenshot/image by relative path with server LRU caching.',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: { type: 'string' },
        pagePath: { type: 'string' },
        src: { type: 'string' },
      },
      required: ['pagePath', 'src'],
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_load_media_chunk',
    title: 'App Load Media Chunk',
    description: 'Stream a video or large media file in chunks for HTML5 blob playback.',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: { type: 'string' },
        pagePath: { type: 'string' },
        src: { type: 'string' },
        offset: { type: 'number' },
        length: { type: 'number' },
      },
      required: ['pagePath', 'src'],
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_toggle_pin',
    title: 'App Toggle Pin',
    description: 'Pin or unpin a page to the Space favorites strip.',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: { type: 'string' },
        pagePath: { type: 'string' },
        title: { type: 'string' },
      },
      required: ['pagePath'],
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_save_page',
    title: 'App Save Page',
    description: 'Save page edits from the Space UI to disk.',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: { type: 'string' },
        pagePath: { type: 'string' },
        title: { type: 'string' },
        bodyMarkdown: { type: 'string' },
        frontmatterRaw: { type: 'string' },
        rawFullMarkdown: { type: 'string' },
      },
      required: ['pagePath'],
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_create_page',
    title: 'App Create Page',
    description: 'Create a page from the Space UI and return refreshed tree + page.',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: { type: 'string' },
        parentFolder: { type: 'string' },
        title: { type: 'string' },
        asFolder: { type: 'boolean' },
      },
      required: ['title'],
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_rename_or_move',
    title: 'App Rename or Move Page',
    description: 'Rename or move a page or folder from the Space UI.',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: { type: 'string' },
        pagePath: { type: 'string' },
        folderPath: { type: 'string' },
        newTitle: { type: 'string' },
        targetFolder: { type: 'string' },
      },
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_archive_page',
    title: 'App Archive or Delete Page',
    description: 'Move a page or folder safely to _trash/ (or permanently delete when permanent=true).',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: { type: 'string' },
        pagePath: { type: 'string' },
        folderPath: { type: 'string' },
        permanent: { type: 'boolean' },
        keepPagePath: { type: 'string' },
      },
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_search',
    title: 'App Search',
    description: 'Instant indexed full-text search across active or all spaces.',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: { type: 'string' },
        query: { type: 'string' },
        allSpaces: { type: 'boolean' },
      },
      required: ['query'],
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_resolve_link',
    title: 'App Resolve Link',
    description: 'Resolve a relative Markdown link inside a space.',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: { type: 'string' },
        fromPagePath: { type: 'string' },
        href: { type: 'string' },
      },
      required: ['fromPagePath', 'href'],
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_save_asset',
    title: 'App Save Asset',
    description: 'Save a pasted, dropped, or picked image/video into _assets/ and return relative link.',
    inputSchema: {
      type: 'object',
      properties: {
        spaceId: { type: 'string' },
        pagePath: { type: 'string' },
        filename: { type: 'string' },
        base64Data: { type: 'string' },
        mimeType: { type: 'string' },
      },
      required: ['pagePath', 'base64Data'],
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_manage_spaces',
    title: 'App Manage Spaces',
    description: 'Add, create, rename, set default, or remove spaces from the Space UI.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', enum: ['add', 'create', 'rename', 'set_default', 'remove'] },
        spaceId: { type: 'string' },
        name: { type: 'string' },
        rootPath: { type: 'string' },
      },
      required: ['action'],
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_detect_cloud',
    title: 'App Detect Cloud Drives',
    description: 'Re-scan local Google Drive, OneDrive, iCloud Drive, and Dropbox mount paths.',
    inputSchema: { type: 'object', properties: {} },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_scan_cloud_spaces',
    title: 'App Scan Cloud Drive Spaces',
    description: 'List existing folders inside a cloud drive root so users can mount synced Spaces in one click.',
    inputSchema: {
      type: 'object',
      properties: {
        cloudPath: { type: 'string' },
      },
      required: ['cloudPath'],
    },
    _meta: { ui: { visibility: ['app'] } },
  },
  {
    name: 'app_set_language',
    title: 'App Set UI Language',
    description: 'Persist the preferred UI language (auto, en, ja, zh-CN, zh-TW).',
    inputSchema: {
      type: 'object',
      properties: {
        language: { type: 'string', enum: ['auto', 'en', 'ja', 'zh-CN', 'zh-TW'] },
      },
      required: ['language'],
    },
    _meta: { ui: { visibility: ['app'] } },
  },
];

function formatTreeText(nodes, depth = 0) {
  const lines = [];
  for (const n of nodes) {
    const indent = '  '.repeat(depth);
    const suffix = n.pagePath ? ` (${n.pagePath})` : ` [${n.folderPath}/]`;
    lines.push(`${indent}- ${n.title}${suffix}`);
    if (n.children?.length) {
      lines.push(...formatTreeText(n.children, depth + 1));
    }
  }
  return lines;
}

const server = new Server(
  { name: 'knowledge-space', version: '1.0.0' },
  { capabilities: { tools: {}, resources: {} } },
);

server.setRequestHandler(ListResourcesRequestSchema, async () => ({
  resources: [
    {
      uri: APP_URI,
      name: 'Knowledge Space App',
      description: 'Codex Space-inspired multi-space Markdown workspace with cloud sync wizard, media lightbox, video player, and Mermaid diagrams.',
      mimeType: 'text/html;profile=mcp-app',
      _meta: {
        ui: {
          prefersBorder: false,
        },
      },
    },
  ],
}));

server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
  if (request.params.uri !== APP_URI) {
    throw new Error(`Unknown resource: ${request.params.uri}`);
  }
  return {
    contents: [
      {
        uri: APP_URI,
        mimeType: 'text/html;profile=mcp-app',
        text: readAppHtml(),
        _meta: {
          ui: {
            prefersBorder: false,
          },
        },
      },
    ],
  };
});

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: TOOLS,
}));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const name = request.params.name;
  const args = request.params.arguments || {};

  try {
    // --- UI Entrypoint (Fast cached single-roundtrip!) ---
    if (name === 'space_open') {
      const payload = buildBootstrapPayload(args.spaceId, args.pagePath, args.highlight, {
        forceRefresh: false,
      });
      // Keep trajectory payload well under 1 MiB (never contains base64 binaries)
      const safePage = payload.page
        ? {
            ...payload.page,
            raw: payload.page.raw && payload.page.raw.length <= 120000 ? payload.page.raw : undefined,
          }
        : null;
      const summary = safePage
        ? `Opened Knowledge Space "${payload.activeSpaceName}" at "${safePage.title}" (${safePage.pagePath}).`
        : `Opened Knowledge Space "${payload.activeSpaceName}" (${payload.pageCount} pages).`;
      return {
        content: [{ type: 'text', text: summary }],
        structuredContent: {
          ...payload,
          page: safePage,
        },
      };
    }

    // --- Model tools ---
    if (name === 'space_list_spaces') {
      const cloud = detectCloudDrives();
      const spaces = registry.listSpaces(cloud.drives);
      const lines = spaces.map(
        (s) =>
          `- **${s.name}** (id: \`${s.id}\`${s.isDefault ? ', default' : ''}${s.cloudProvider ? `, sync: ${s.cloudProvider}` : ''}) — ${s.pageCount} pages — \`${s.rootPath}\`${s.exists ? '' : ' [NOT FOUND]'}`,
      );
      if (cloud.drives.length) {
        lines.push('', 'Detected cloud drives:');
        for (const d of cloud.drives) {
          lines.push(`- ${d.label}: \`${d.path}\``);
        }
      }
      return {
        content: [{ type: 'text', text: lines.join('\n') || 'No spaces configured.' }],
        structuredContent: {
          spaces,
          cloudDriveRoot: detectCloudDriveRoot(),
          cloudDrives: cloud.drives,
          platform: cloud.platform,
        },
      };
    }

    if (name === 'space_manage_spaces' || name === 'app_manage_spaces') {
      let result;
      if (args.action === 'add' || args.action === 'create') {
        result = registry.addSpace({
          name: args.name,
          rootPath: args.rootPath,
          createIfMissing: args.action === 'create',
        });
      } else if (args.action === 'rename') {
        result = registry.renameSpace(args.spaceId, args.name);
      } else if (args.action === 'set_default') {
        result = registry.setDefaultSpace(args.spaceId);
      } else if (args.action === 'remove') {
        result = registry.removeSpace(args.spaceId);
      } else {
        throw new Error(`Unknown action: ${args.action}`);
      }
      const nextSpaceId = args.action === 'remove' ? registry.state.defaultSpaceId : result.id;
      const payload = buildBootstrapPayload(nextSpaceId, null, null, { forceRefresh: false });
      return {
        content: [{ type: 'text', text: `Space ${args.action} succeeded: ${result.name} (${result.id})` }],
        structuredContent: { result, ...payload },
      };
    }

    if (name === 'space_list_pages') {
      const space = registry.getSpace(args.spaceId);
      const tree = registry.cache.getTreeFast(space, { forceRefresh: false });
      registry.updateCachedPageCount(space.id, tree.pageCount);
      const text = `# ${space.name} (${tree.pageCount} pages)\n\n${formatTreeText(tree.nodes).join('\n')}`;
      return {
        content: [{ type: 'text', text }],
        structuredContent: { spaceId: space.id, spaceName: space.name, ...tree },
      };
    }

    if (name === 'space_search') {
      const limit = Number(args.limit) || 20;
      const spacesToSearch = args.spaceId
        ? [registry.getSpace(args.spaceId)]
        : registry.state.spaces;
      const hits = [];
      for (const sp of spacesToSearch) {
        hits.push(...registry.cache.searchFast(sp, args.query, limit));
      }
      hits.sort((a, b) => b.score - a.score);
      const top = hits.slice(0, limit);
      const text =
        top.length === 0
          ? `No matches found for "${args.query}".`
          : top
              .map(
                (h) =>
                  `- [${h.spaceName}] **${h.title}** (\`${h.pagePath}\`, L${h.matchLine}): ${h.snippet}`,
              )
              .join('\n');
      return {
        content: [{ type: 'text', text }],
        structuredContent: { query: args.query, hits: top },
      };
    }

    if (name === 'space_read_page') {
      const space = registry.getSpace(args.spaceId);
      const tree = registry.cache.getTreeFast(space, { forceRefresh: false });
      const page = readPage(space, args.pagePath, {
        treeNodes: tree.nodes,
        indexCache: registry.cache,
      });
      const text = `# ${page.title}\n\n- Space: ${space.name} (\`${space.id}\`)\n- Path: \`${page.pagePath}\`\n- Disk: \`${page.absPath}\`\n\n---\n\n${page.body}`;
      return {
        content: [{ type: 'text', text }],
        structuredContent: { ...page, raw: undefined },
      };
    }

    if (name === 'space_create_page') {
      const space = registry.getSpace(args.spaceId);
      const page = createPage(
        space,
        {
          parentFolder: args.parentFolder || '',
          title: args.title,
          markdown: args.markdown || '',
          asFolder: Boolean(args.asFolder),
        },
        { indexCache: registry.cache },
      );
      registry.cache.invalidateTree(space);
      registry.setLastOpened(space.id, page.pagePath, page.title);
      return {
        content: [
          {
            type: 'text',
            text: `Created page "${page.title}" at \`${page.pagePath}\` in space "${space.name}".`,
          },
        ],
        structuredContent: { page: { ...page, raw: undefined } },
      };
    }

    if (name === 'space_edit_page') {
      const space = registry.getSpace(args.spaceId);
      const existing = readPage(space, args.pagePath);
      let nextBody = existing.body;

      if (typeof args.markdown === 'string') {
        nextBody = args.markdown;
      } else if (typeof args.find === 'string') {
        if (!nextBody.includes(args.find)) {
          throw new Error(`Target text not found in ${args.pagePath}`);
        }
        nextBody = nextBody.replace(args.find, args.replace ?? '');
      } else if (typeof args.append === 'string') {
        nextBody = `${nextBody.trimEnd()}\n\n${args.append.trim()}`;
      }

      const saved = savePage(
        space,
        {
          pagePath: args.pagePath,
          title: args.title || existing.title,
          bodyMarkdown: nextBody,
          frontmatterRaw: existing.frontmatterRaw,
        },
        { indexCache: registry.cache },
      );
      return {
        content: [
          {
            type: 'text',
            text: `Updated page "${saved.title}" (\`${saved.pagePath}\`) in space "${space.name}".`,
          },
        ],
        structuredContent: { page: { ...saved, raw: undefined } },
      };
    }

    if (name === 'space_move_page') {
      const space = registry.getSpace(args.spaceId);
      const moved = renameOrMovePage(
        space,
        {
          pagePath: args.pagePath,
          newTitle: args.newTitle,
          targetFolder: args.targetFolder,
        },
        { indexCache: registry.cache },
      );
      registry.cache.invalidateTree(space);
      return {
        content: [
          {
            type: 'text',
            text: `Moved/renamed page to "${moved.title}" (\`${moved.pagePath}\`).`,
          },
        ],
        structuredContent: { page: { ...moved, raw: undefined } },
      };
    }

    // --- App-only tools ---
    if (name === 'app_bootstrap') {
      const payload = buildBootstrapPayload(args.spaceId, args.pagePath, null, {
        forceRefresh: Boolean(args.forceRefresh),
      });
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: payload,
      };
    }

    if (name === 'app_read_page') {
      const space = registry.getSpace(args.spaceId);
      const tree = registry.cache.getTreeFast(space, { forceRefresh: false });
      const page = readPage(space, args.pagePath, {
        treeNodes: tree.nodes,
        indexCache: registry.cache,
      });
      registry.setLastOpened(space.id, page.pagePath, page.title);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: { page, recent: registry.getRecent(space.id) },
      };
    }

    if (name === 'app_load_media') {
      const space = registry.getSpace(args.spaceId);
      const media = loadMediaSingle(space, args.pagePath, args.src);
      return {
        content: [{ type: 'text', text: media.fileName }],
        structuredContent: media,
      };
    }

    if (name === 'app_load_media_chunk') {
      const space = registry.getSpace(args.spaceId);
      const chunk = loadMediaChunk(space, args.pagePath, args.src, args.offset, args.length);
      return {
        content: [{ type: 'text', text: `${chunk.bytesRead}/${chunk.totalBytes}` }],
        structuredContent: chunk,
      };
    }

    if (name === 'app_toggle_pin') {
      const space = registry.getSpace(args.spaceId);
      const pinned = registry.togglePin(space.id, args.pagePath, args.title);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: { pinned },
      };
    }

    if (name === 'app_save_page') {
      const space = registry.getSpace(args.spaceId);
      const tree = registry.cache.getTreeFast(space, { forceRefresh: false });
      const page = savePage(
        space,
        {
          pagePath: args.pagePath,
          title: args.title,
          bodyMarkdown: args.bodyMarkdown,
          frontmatterRaw: args.frontmatterRaw,
          rawFullMarkdown: args.rawFullMarkdown,
        },
        { treeNodes: tree.nodes, indexCache: registry.cache },
      );
      return {
        content: [{ type: 'text', text: 'saved' }],
        structuredContent: { page },
      };
    }

    if (name === 'app_create_page') {
      const space = registry.getSpace(args.spaceId);
      const page = createPage(
        space,
        {
          parentFolder: args.parentFolder || '',
          title: args.title,
          asFolder: Boolean(args.asFolder),
        },
        { indexCache: registry.cache },
      );
      const tree = registry.cache.invalidateTree(space);
      registry.updateCachedPageCount(space.id, tree.pageCount);
      registry.setLastOpened(space.id, page.pagePath, page.title);
      return {
        content: [{ type: 'text', text: 'created' }],
        structuredContent: {
          page,
          tree: tree.nodes,
          pageCount: tree.pageCount,
          folders: deriveFoldersFromTree(space, tree.nodes),
          recent: registry.getRecent(space.id),
        },
      };
    }

    if (name === 'app_rename_or_move') {
      const space = registry.getSpace(args.spaceId);
      const moved = renameOrMovePage(
        space,
        {
          pagePath: args.pagePath || null,
          folderPath: args.folderPath || null,
          newTitle: args.newTitle,
          targetFolder: args.targetFolder,
        },
        { indexCache: registry.cache },
      );
      if (args.pagePath && moved?.pagePath && args.pagePath !== moved.pagePath) {
        registry.removeRefsByPrefix(space.id, args.pagePath);
      }
      const tree = registry.cache.invalidateTree(space);
      registry.updateCachedPageCount(space.id, tree.pageCount);
      if (moved?.pagePath) {
        registry.setLastOpened(space.id, moved.pagePath, moved.title);
      }
      return {
        content: [{ type: 'text', text: 'renamed' }],
        structuredContent: {
          page: moved?.isFolderOnly ? null : moved,
          movedFolder: moved?.isFolderOnly ? moved : null,
          tree: tree.nodes,
          pageCount: tree.pageCount,
          folders: deriveFoldersFromTree(space, tree.nodes),
          pinned: registry.getPinned(space.id),
          recent: registry.getRecent(space.id),
        },
      };
    }

    if (name === 'app_archive_page') {
      const space = registry.getSpace(args.spaceId);
      const archived = archivePage(space, {
        pagePath: args.pagePath || null,
        folderPath: args.folderPath || null,
        permanent: Boolean(args.permanent),
      });
      registry.removeRefsByPrefix(space.id, archived.archivedFrom);
      registry.cache.invalidateTree(space);
      const nextPage =
        args.keepPagePath &&
        args.keepPagePath !== archived.archivedFrom &&
        !args.keepPagePath.startsWith(`${archived.archivedFrom}/`)
          ? args.keepPagePath
          : 'README.md';
      const payload = buildBootstrapPayload(space.id, nextPage, null, { forceRefresh: false });
      return {
        content: [{ type: 'text', text: archived.permanent ? 'deleted' : 'archived' }],
        structuredContent: { archived, ...payload },
      };
    }

    if (name === 'app_search') {
      const spacesToSearch = args.allSpaces
        ? registry.state.spaces
        : [registry.getSpace(args.spaceId)];
      const hits = [];
      for (const sp of spacesToSearch) {
        hits.push(...registry.cache.searchFast(sp, args.query, 40));
      }
      hits.sort((a, b) => b.score - a.score);
      return {
        content: [{ type: 'text', text: 'ok' }],
        structuredContent: { query: args.query, hits: hits.slice(0, 40) },
      };
    }

    if (name === 'app_resolve_link') {
      const space = registry.getSpace(args.spaceId);
      const targetPath = resolveInternalLink(space, args.fromPagePath, args.href);
      return {
        content: [{ type: 'text', text: targetPath || '' }],
        structuredContent: { targetPath },
      };
    }

    if (name === 'app_save_asset') {
      const space = registry.getSpace(args.spaceId);
      const asset = saveAsset(space, {
        pagePath: args.pagePath,
        filename: args.filename,
        base64Data: args.base64Data,
        mimeType: args.mimeType,
      });
      return {
        content: [{ type: 'text', text: asset.relativePath }],
        structuredContent: asset,
      };
    }

    if (name === 'app_detect_cloud') {
      const cloud = detectCloudDrives();
      const primary = cloud.drives.find((d) => d.provider === 'google_drive')?.path || cloud.drives[0]?.path || null;
      return {
        content: [{ type: 'text', text: `${cloud.drives.length} cloud drives detected` }],
        structuredContent: {
          cloudDriveRoot: primary,
          cloudDrives: cloud.drives,
          platform: cloud.platform,
        },
      };
    }

    if (name === 'app_scan_cloud_spaces') {
      const candidates = scanCloudDriveSpaces(args.cloudPath, registry.state.spaces);
      return {
        content: [{ type: 'text', text: `${candidates.length} folders scanned` }],
        structuredContent: { cloudPath: args.cloudPath, candidates },
      };
    }

    if (name === 'app_set_language') {
      const language = registry.setLanguage(args.language);
      return {
        content: [{ type: 'text', text: language }],
        structuredContent: { language },
      };
    }

    throw new Error(`Unknown tool: ${name}`);
  } catch (err) {
    return {
      isError: true,
      content: [{ type: 'text', text: `Error in ${name}: ${err?.message || String(err)}` }],
    };
  }
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  // Pre-warm default space tree & search cache asynchronously after MCP handshake
  setTimeout(() => {
    try {
      const def = registry.getSpace();
      registry.cache.getTreeFast(def, { forceRefresh: false });
    } catch {
      // ignore warmup errors
    }
  }, 150);
}

main().catch((err) => {
  console.error('antigravity-space server fatal:', err);
  process.exit(1);
});
