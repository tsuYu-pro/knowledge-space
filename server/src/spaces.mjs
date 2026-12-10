import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';

const IGNORED_DIRS = new Set([
  '.git',
  '.obsidian',
  '.trash',
  '_assets',
  '_trash',
  'node_modules',
  '.vscode',
  '.idea',
]);

const IMAGE_MIME = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.bmp': 'image/bmp',
  '.avif': 'image/avif',
};

const VIDEO_MIME = {
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.ogg': 'video/ogg',
  '.ogv': 'video/ogg',
  '.m4v': 'video/mp4',
  '.mkv': 'video/x-matroska',
};

const MAX_INLINE_IMAGE_BYTES = 10 * 1024 * 1024;

export function sanitizeSegment(name) {
  const cleaned = String(name || 'Untitled')
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1f]/g, '_')
    .replace(/\s+/g, ' ')
    .replace(/^[. ]+|[. ]+$/g, '');
  return cleaned.slice(0, 90) || 'Untitled';
}

export function slugifyId(name) {
  const base = String(name || 'space')
    .toLowerCase()
    .replace(/[^a-z0-9\u4e00-\u9fff]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return base || `space-${Date.now().toString(36)}`;
}

export function detectCloudDrives() {
  const drives = [];
  const seen = new Set();
  const home = os.homedir();

  const tryAdd = (provider, label, candidatePath, recommended = false) => {
    if (!candidatePath) return;
    try {
      const resolved = path.resolve(candidatePath);
      const key = resolved.toLowerCase();
      if (seen.has(key)) return;
      if (fs.existsSync(resolved) && fs.statSync(resolved).isDirectory()) {
        seen.add(key);
        drives.push({ provider, label, path: resolved, recommended });
      }
    } catch {
      // ignore inaccessible drives
    }
  };

  // 1. Google Drive for Desktop (Windows & macOS, multi-locale)
  const gdriveLocalizedNames = [
    'My Drive',
    'マイドライブ',
    '我的云端硬盘',
    '我的雲端硬碟',
    'Mon Drive',
    'Meine Ablage',
    'Mi unidad',
  ];

  if (process.platform === 'win32') {
    for (const letter of ['G', 'H', 'I', 'F', 'E', 'D']) {
      for (const name of gdriveLocalizedNames) {
        tryAdd('google_drive', `Google Drive (${letter}:\\${name})`, `${letter}:\\${name}`, true);
      }
    }
  } else if (process.platform === 'darwin') {
    const cloudStorage = path.join(home, 'Library', 'CloudStorage');
    try {
      if (fs.existsSync(cloudStorage)) {
        for (const ent of fs.readdirSync(cloudStorage, { withFileTypes: true })) {
          if (ent.isDirectory() && ent.name.startsWith('GoogleDrive-')) {
            const acctDir = path.join(cloudStorage, ent.name);
            let matched = false;
            for (const name of gdriveLocalizedNames) {
              const p = path.join(acctDir, name);
              if (fs.existsSync(p) && fs.statSync(p).isDirectory()) {
                tryAdd('google_drive', `Google Drive (${ent.name.replace(/^GoogleDrive-/, '')})`, p, true);
                matched = true;
              }
            }
            if (!matched) {
              tryAdd('google_drive', `Google Drive (${ent.name.replace(/^GoogleDrive-/, '')})`, acctDir, true);
            }
          }
        }
      }
    } catch {
      // ignore
    }
  }
  tryAdd('google_drive', 'Google Drive', path.join(home, 'Google Drive', 'My Drive'), true);
  tryAdd('google_drive', 'Google Drive', path.join(home, 'Google Drive'), true);
  tryAdd('google_drive', 'Google Drive', path.join(home, 'My Drive'), true);

  // 2. OneDrive
  for (const envKey of ['OneDrive', 'OneDriveConsumer', 'OneDriveCommercial']) {
    if (process.env[envKey]) {
      tryAdd('onedrive', 'OneDrive', process.env[envKey], false);
    }
  }
  if (process.platform === 'darwin') {
    const cloudStorage = path.join(home, 'Library', 'CloudStorage');
    try {
      if (fs.existsSync(cloudStorage)) {
        for (const ent of fs.readdirSync(cloudStorage, { withFileTypes: true })) {
          if (ent.isDirectory() && ent.name.startsWith('OneDrive-')) {
            tryAdd('onedrive', ent.name, path.join(cloudStorage, ent.name), false);
          }
        }
      }
    } catch {
      // ignore
    }
  }

  // 3. iCloud Drive (macOS)
  if (process.platform === 'darwin') {
    tryAdd(
      'icloud',
      'iCloud Drive',
      path.join(home, 'Library', 'Mobile Documents', 'com~apple~CloudDocs'),
      false,
    );
  }

  // 4. Dropbox
  tryAdd('dropbox', 'Dropbox', path.join(home, 'Dropbox'), false);

  return {
    platform: process.platform,
    drives,
  };
}

export function detectCloudDriveRoot() {
  const { drives } = detectCloudDrives();
  const gdrive = drives.find((d) => d.provider === 'google_drive');
  return gdrive?.path || drives[0]?.path || null;
}

export function detectSpaceCloudProvider(rootPath, cachedDrives = null) {
  if (!rootPath) return null;
  const norm = path.resolve(rootPath).toLowerCase();
  const drives = cachedDrives || detectCloudDrives().drives;
  for (const d of drives) {
    const dp = d.path.toLowerCase();
    if (norm === dp || norm.startsWith(dp + path.sep)) {
      return d.provider;
    }
  }
  if (
    norm.includes('my drive') ||
    norm.includes('我的云端硬盘') ||
    norm.includes('我的雲端硬碟') ||
    norm.includes('マイドライブ') ||
    norm.includes('googledrive-')
  ) {
    return 'google_drive';
  }
  if (norm.includes('onedrive')) return 'onedrive';
  if (norm.includes('com~apple~clouddocs')) return 'icloud';
  if (norm.includes('dropbox')) return 'dropbox';
  return null;
}

export function scanCloudDriveSpaces(cloudRootPath, existingSpaces = []) {
  const resolved = path.resolve(String(cloudRootPath || '').trim());
  if (!resolved || !fs.existsSync(resolved) || !fs.statSync(resolved).isDirectory()) {
    throw new Error(`Cloud directory not found: ${cloudRootPath}`);
  }
  const existingMap = new Map(
    existingSpaces.map((s) => [path.resolve(s.rootPath).toLowerCase(), s]),
  );

  const entries = fs.readdirSync(resolved, { withFileTypes: true });
  const candidates = [];
  let scanned = 0;

  for (const ent of entries) {
    if (!ent.isDirectory()) continue;
    if (ent.name.startsWith('.') || IGNORED_DIRS.has(ent.name)) continue;
    if (++scanned > 80) break;

    const full = path.join(resolved, ent.name);
    let hasReadme = false;
    let mdCount = 0;
    try {
      const sub = fs.readdirSync(full, { withFileTypes: true });
      for (const s of sub) {
        if (s.isFile() && s.name.toLowerCase().endsWith('.md')) {
          mdCount++;
          if (s.name.toLowerCase() === 'readme.md') hasReadme = true;
        } else if (s.isDirectory() && !s.name.startsWith('.') && !IGNORED_DIRS.has(s.name)) {
          try {
            const sub2 = fs.readdirSync(path.join(full, s.name), { withFileTypes: true });
            for (const s2 of sub2) {
              if (s2.isFile() && s2.name.toLowerCase().endsWith('.md')) mdCount++;
            }
          } catch {
            // ignore
          }
        }
      }
    } catch {
      continue;
    }

    const mounted = existingMap.get(full.toLowerCase());
    candidates.push({
      name: ent.name,
      rootPath: full,
      hasReadme,
      mdCount,
      alreadyMounted: Boolean(mounted),
      mountedSpaceId: mounted?.id || null,
    });
  }

  candidates.sort((a, b) => {
    if (a.hasReadme !== b.hasReadme) return a.hasReadme ? -1 : 1;
    if (a.mdCount !== b.mdCount) return b.mdCount - a.mdCount;
    return a.name.localeCompare(b.name);
  });
  return candidates;
}

export function resolveSafePath(rootPath, relPath = '') {
  const absRoot = path.resolve(rootPath);
  const normalizedRel = String(relPath || '')
    .replace(/\\/g, '/')
    .replace(/^\/+/, '');
  const absTarget = path.resolve(absRoot, normalizedRel);
  const rootPrefix = absRoot.endsWith(path.sep) ? absRoot : absRoot + path.sep;
  if (
    absTarget.toLowerCase() !== absRoot.toLowerCase() &&
    !absTarget.toLowerCase().startsWith(rootPrefix.toLowerCase())
  ) {
    throw new Error(`Path escapes space root: ${relPath}`);
  }
  return absTarget;
}

export function toPosixRel(rootPath, absPath) {
  return path.relative(path.resolve(rootPath), path.resolve(absPath)).replace(/\\/g, '/');
}

export function parseMarkdownFile(rawText, fallbackTitle = 'Untitled') {
  const text = String(rawText || '').replace(/\r\n/g, '\n');
  let frontmatterRaw = '';
  const frontmatter = {};
  let afterFm = text;

  const fmMatch = text.match(/^---\n([\s\S]*?)\n---\n?/);
  if (fmMatch) {
    frontmatterRaw = fmMatch[1];
    afterFm = text.slice(fmMatch[0].length);
    for (const line of frontmatterRaw.split('\n')) {
      const m = line.match(/^([A-Za-z0-9_-]+)\s*:\s*(.*)$/);
      if (m) {
        let v = m[2].trim();
        if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
          try {
            v = JSON.parse(v);
          } catch {
            v = v.slice(1, -1);
          }
        }
        frontmatter[m[1]] = v;
      }
    }
  }

  let title = frontmatter.title || '';
  let body = afterFm.replace(/^\n+/, '');

  const h1Match = body.match(/^#\s+(.+?)\s*(?:\n|$)/);
  if (h1Match) {
    if (!title) title = h1Match[1].trim();
    if (h1Match[1].trim() === title.trim()) {
      body = body.slice(h1Match[0].length).replace(/^\n+/, '');
    }
  }

  if (!title) title = fallbackTitle;

  return {
    frontmatterRaw,
    frontmatter,
    title,
    body,
    raw: text,
  };
}

export function composeMarkdownFile({ title, body, frontmatterRaw }) {
  const cleanTitle = String(title || 'Untitled').trim();
  const cleanBody = String(body || '').replace(/\r\n/g, '\n').trimEnd();
  let fmBlock = '';

  if (frontmatterRaw && frontmatterRaw.trim()) {
    const lines = frontmatterRaw.replace(/\r\n/g, '\n').split('\n');
    let hasTitle = false;
    let hasUpdated = false;
    const nowStr = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const updatedLines = lines.map((line) => {
      if (/^title\s*:/.test(line)) {
        hasTitle = true;
        return `title: ${JSON.stringify(cleanTitle)}`;
      }
      if (/^updated_at\s*:/.test(line)) {
        hasUpdated = true;
        return `updated_at: ${JSON.stringify(nowStr)}`;
      }
      return line;
    });
    if (!hasTitle) updatedLines.unshift(`title: ${JSON.stringify(cleanTitle)}`);
    if (!hasUpdated) updatedLines.push(`updated_at: ${JSON.stringify(nowStr)}`);
    fmBlock = `---\n${updatedLines.join('\n')}\n---\n\n`;
  }

  const bodyWithoutDupH1 = cleanBody.startsWith(`# ${cleanTitle}\n`)
    ? cleanBody.slice(`# ${cleanTitle}\n`.length).replace(/^\n+/, '')
    : cleanBody;

  return `${fmBlock}# ${cleanTitle}\n\n${bodyWithoutDupH1}\n`;
}

export function extractHeadings(bodyMarkdown) {
  const headings = [];
  let inFence = false;
  for (const line of String(bodyMarkdown || '').split('\n')) {
    if (/^\s*```/.test(line)) {
      inFence = !inFence;
      continue;
    }
    if (inFence) continue;
    const m = line.match(/^(#{1,4})\s+(.+?)\s*$/);
    if (m) {
      headings.push({ level: m[1].length, text: m[2].replace(/[*_`[\]]/g, '').trim() });
    }
  }
  return headings;
}

export function extractMediaRefs(space, pagePath, markdown) {
  const absPage = resolveSafePath(space.rootPath, pagePath);
  const pageDir = path.dirname(absPage);
  const items = [];
  const seen = new Set();

  // Match both ![alt](src) and [label](src.mp4|webm|mov|mkv|ogg)
  const re = /(!?)\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g;
  let m;
  while ((m = re.exec(String(markdown || ''))) !== null) {
    const isBang = m[1] === '!';
    const alt = (m[2] || '').trim();
    const rawSrc = m[3];
    if (!rawSrc || rawSrc.startsWith('data:') || rawSrc.startsWith('#') || seen.has(rawSrc)) {
      continue;
    }
    const isHttp = /^https?:\/\//i.test(rawSrc);
    let cleanPathPart = rawSrc.split('?')[0].split('#')[0];
    try { cleanPathPart = decodeURIComponent(cleanPathPart); } catch {}
    const ext = path.extname(cleanPathPart).toLowerCase();
    const isVideo = Boolean(VIDEO_MIME[ext]);
    const isImage = isBang && !isVideo;
    if (!isImage && !isVideo) continue;

    seen.add(rawSrc);
    if (isHttp) {
      items.push({
        rawSrc,
        alt: alt || path.basename(cleanPathPart),
        kind: isVideo ? 'video' : 'image',
        mimeType: VIDEO_MIME[ext] || IMAGE_MIME[ext] || 'application/octet-stream',
        fileName: path.basename(cleanPathPart),
        sizeBytes: 0,
        exists: true,
        isExternal: true,
      });
      continue;
    }

    try {
      const candidate = path.resolve(pageDir, cleanPathPart);
      resolveSafePath(space.rootPath, toPosixRel(space.rootPath, candidate));
      let exists = false;
      let sizeBytes = 0;
      try {
        const st = fs.statSync(candidate);
        exists = st.isFile();
        sizeBytes = st.size;
      } catch {
        exists = false;
      }
      items.push({
        rawSrc,
        alt: alt || path.basename(candidate),
        kind: isVideo ? 'video' : 'image',
        mimeType: VIDEO_MIME[ext] || IMAGE_MIME[ext] || 'image/png',
        fileName: path.basename(candidate),
        sizeBytes,
        exists,
        isExternal: false,
      });
    } catch {
      // ignore invalid path
    }
  }
  return items;
}

export function deriveFoldersFromTree(space, nodes) {
  const out = [{ path: '', label: `${space.name} (/)` }];
  function walk(arr) {
    for (const n of arr || []) {
      if (n.kind === 'folder' || n.kind === 'folder-page') {
        out.push({ path: n.folderPath, label: n.folderPath });
        if (n.children?.length) walk(n.children);
      }
    }
  }
  walk(nodes);
  return out;
}

export function findSubpagesInTree(nodes, pagePath) {
  if (!pagePath) return [];
  const norm = pagePath.replace(/\\/g, '/');
  if (norm.toLowerCase() === 'readme.md') {
    return (nodes || [])
      .filter((n) => n.pagePath !== 'README.md')
      .map((n) => ({
        title: n.title,
        pagePath: n.pagePath,
        folderPath: n.folderPath,
        kind: n.kind,
        childCount: countTreePages(n.children),
      }));
  }
  function search(arr) {
    for (const n of arr || []) {
      if (n.pagePath === norm && n.children?.length) {
        return n.children.map((c) => ({
          title: c.title,
          pagePath: c.pagePath,
          folderPath: c.folderPath,
          kind: c.kind,
          childCount: countTreePages(c.children),
        }));
      }
      if (n.children?.length) {
        const found = search(n.children);
        if (found) return found;
      }
    }
    return null;
  }
  return search(nodes) || [];
}

function countTreePages(nodes) {
  let c = 0;
  for (const n of nodes || []) {
    if (n.pagePath) c++;
    if (n.children?.length) c += countTreePages(n.children);
  }
  return c;
}

// LRU Media Binary Cache (keeps opened images instant in RAM!)
class MediaCache {
  constructor(maxBytes = 48 * 1024 * 1024) {
    this.maxBytes = maxBytes;
    this.totalBytes = 0;
    this.map = new Map(); // key -> { mtimeMs, dataUri, mimeType, sizeBytes, fileName }
  }
  get(key, mtimeMs) {
    const entry = this.map.get(key);
    if (!entry) return null;
    if (entry.mtimeMs !== mtimeMs) {
      this.delete(key);
      return null;
    }
    // refresh LRU
    this.map.delete(key);
    this.map.set(key, entry);
    return entry;
  }
  set(key, entry) {
    if (this.map.has(key)) this.delete(key);
    const weight = entry.dataUri.length;
    if (weight > this.maxBytes * 0.5) return;
    while (this.totalBytes + weight > this.maxBytes && this.map.size > 0) {
      const oldestKey = this.map.keys().next().value;
      this.delete(oldestKey);
    }
    this.map.set(key, { ...entry, _weight: weight });
    this.totalBytes += weight;
  }
  delete(key) {
    const e = this.map.get(key);
    if (e) {
      this.totalBytes -= e._weight || 0;
      this.map.delete(key);
    }
  }
}

export const mediaCache = new MediaCache();

// Persistent Disk + Memory Tree & Full-Text Search Cache (makes G:\ feel like local NVMe!)
export class SpaceIndexCache {
  constructor(dataDir) {
    this.cacheDir = path.join(dataDir, 'cache');
    fs.mkdirSync(this.cacheDir, { recursive: true });
    this.memTree = new Map(); // spaceId -> { nodes, pageCount, ts }
    this.memSearch = new Map(); // spaceId -> Map<relPath, { title, snippet, bodyLow, mtimeMs }>
    this.refreshingTree = new Set();
    this.indexingSearch = new Set();
  }

  _treeFile(spaceId) {
    return path.join(this.cacheDir, `tree_${sanitizeSegment(spaceId)}.json`);
  }

  _searchFile(spaceId) {
    return path.join(this.cacheDir, `search_${sanitizeSegment(spaceId)}.json`);
  }

  getTreeFast(space, { forceRefresh = false } = {}) {
    const now = Date.now();
    const mem = this.memTree.get(space.id);
    if (!forceRefresh && mem) {
      if (now - mem.ts > 20000) this._refreshTreeAsync(space);
      return { nodes: mem.nodes, pageCount: mem.pageCount, fromCache: true };
    }

    if (!forceRefresh) {
      const tf = this._treeFile(space.id);
      if (fs.existsSync(tf)) {
        try {
          const parsed = JSON.parse(fs.readFileSync(tf, 'utf8'));
          if (parsed && Array.isArray(parsed.nodes)) {
            this.memTree.set(space.id, {
              nodes: parsed.nodes,
              pageCount: parsed.pageCount || countTreePages(parsed.nodes),
              ts: now,
            });
            // Kick off background refresh so UI renders in <5ms while tree stays fresh!
            this._refreshTreeAsync(space);
            this._ensureSearchIndexAsync(space, parsed.nodes);
            return { nodes: parsed.nodes, pageCount: parsed.pageCount, fromCache: true };
          }
        } catch {
          // ignore corrupted cache
        }
      }
    }

    // Synchronous build on very first run or explicit forceRefresh
    const fresh = buildTreeSync(space);
    this._saveTree(space.id, fresh);
    this._ensureSearchIndexAsync(space, fresh.nodes);
    return { ...fresh, fromCache: false };
  }

  invalidateTree(space) {
    const fresh = buildTreeSync(space);
    this._saveTree(space.id, fresh);
    return fresh;
  }

  _saveTree(spaceId, tree) {
    this.memTree.set(spaceId, { nodes: tree.nodes, pageCount: tree.pageCount, ts: Date.now() });
    try {
      const tf = this._treeFile(spaceId);
      fs.writeFileSync(tf, JSON.stringify({ nodes: tree.nodes, pageCount: tree.pageCount, ts: Date.now() }), 'utf8');
    } catch {
      // ignore
    }
  }

  _refreshTreeAsync(space) {
    if (this.refreshingTree.has(space.id)) return;
    this.refreshingTree.add(space.id);
    buildTreeAsync(space)
      .then((fresh) => {
        this._saveTree(space.id, fresh);
        this._ensureSearchIndexAsync(space, fresh.nodes);
      })
      .catch(() => {})
      .finally(() => this.refreshingTree.delete(space.id));
  }

  _loadSearchMap(spaceId) {
    let m = this.memSearch.get(spaceId);
    if (m) return m;
    m = new Map();
    const sf = this._searchFile(spaceId);
    if (fs.existsSync(sf)) {
      try {
        const arr = JSON.parse(fs.readFileSync(sf, 'utf8'));
        if (Array.isArray(arr)) {
          for (const it of arr) {
            if (it?.pagePath) m.set(it.pagePath, it);
          }
        }
      } catch {
        // ignore
      }
    }
    this.memSearch.set(spaceId, m);
    return m;
  }

  _persistSearchMap(spaceId) {
    const m = this.memSearch.get(spaceId);
    if (!m) return;
    try {
      const sf = this._searchFile(spaceId);
      fs.writeFileSync(sf, JSON.stringify(Array.from(m.values())), 'utf8');
    } catch {
      // ignore
    }
  }

  upsertSearchDoc(spaceId, page) {
    if (!page?.pagePath) return;
    const m = this._loadSearchMap(spaceId);
    const body = String(page.body || '');
    const preview = body
      .replace(/^#+\s+/gm, '')
      .replace(/!\[[^\]]*\]\([^)]+\)/g, '')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/[`>*_~]/g, '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 180);
    m.set(page.pagePath, {
      pagePath: page.pagePath,
      title: page.title || page.pagePath,
      preview,
      bodyText: body.slice(0, 24000),
      mtimeMs: page.mtimeMs || Date.now(),
    });
  }

  getPreview(spaceId, pagePath) {
    if (!pagePath) return '';
    const m = this._loadSearchMap(spaceId);
    return m.get(pagePath)?.preview || '';
  }

  _ensureSearchIndexAsync(space, nodes) {
    if (this.indexingSearch.has(space.id)) return;
    this.indexingSearch.add(space.id);
    const m = this._loadSearchMap(space.id);
    const allPaths = [];
    const walk = (arr) => {
      for (const n of arr || []) {
        if (n.pagePath) allPaths.push({ pagePath: n.pagePath, title: n.title });
        if (n.children?.length) walk(n.children);
      }
    };
    walk(nodes);

    (async () => {
      let dirty = false;
      for (const item of allPaths) {
        if (m.has(item.pagePath)) continue;
        try {
          const abs = resolveSafePath(space.rootPath, item.pagePath);
          const st = await fsp.stat(abs);
          if (!st.isFile() || st.size > 512 * 1024) continue;
          const raw = await fsp.readFile(abs, 'utf8');
          const parsed = parseMarkdownFile(raw, item.title);
          this.upsertSearchDoc(space.id, {
            pagePath: item.pagePath,
            title: parsed.title,
            body: parsed.body,
            mtimeMs: st.mtimeMs,
          });
          dirty = true;
        } catch {
          // ignore
        }
      }
      if (dirty) this._persistSearchMap(space.id);
    })()
      .catch(() => {})
      .finally(() => this.indexingSearch.delete(space.id));
  }

  searchFast(space, query, limit = 30) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return [];
    const terms = q.split(/\s+/).filter(Boolean);
    const tree = this.getTreeFast(space, { forceRefresh: false });
    const searchMap = this._loadSearchMap(space.id);
    this._ensureSearchIndexAsync(space, tree.nodes);

    const flatPages = [];
    const walk = (arr) => {
      for (const n of arr || []) {
        if (n.pagePath) flatPages.push({ pagePath: n.pagePath, title: n.title });
        if (n.children?.length) walk(n.children);
      }
    };
    walk(tree.nodes);

    const results = [];
    for (const fp of flatPages) {
      const cached = searchMap.get(fp.pagePath);
      const title = cached?.title || fp.title;
      const body = cached?.bodyText || '';
      const titleLow = title.toLowerCase();
      const pathLow = fp.pagePath.toLowerCase();
      const bodyLow = body.toLowerCase();

      const allMatch = terms.every(
        (t) => titleLow.includes(t) || pathLow.includes(t) || bodyLow.includes(t),
      );
      if (!allMatch) continue;

      let score = 0;
      for (const t of terms) {
        if (titleLow.includes(t)) score += 14;
        if (pathLow.includes(t)) score += 5;
        if (bodyLow.includes(t)) score += 2;
      }

      let snippet = cached?.preview || fp.pagePath;
      let matchLine = 1;
      if (body) {
        const lines = body.split('\n');
        for (let i = 0; i < lines.length; i++) {
          const ll = lines[i].toLowerCase();
          if (terms.some((t) => ll.includes(t))) {
            snippet = lines[i].trim().slice(0, 180);
            matchLine = i + 1;
            break;
          }
        }
      }

      results.push({
        spaceId: space.id,
        spaceName: space.name,
        pagePath: fp.pagePath,
        title,
        score,
        matchLine,
        snippet,
      });
    }

    results.sort((a, b) => b.score - a.score || a.title.localeCompare(b.title, 'zh-CN'));
    return results.slice(0, limit);
  }
}

export class SpaceRegistry {
  constructor(dataDir) {
    this.dataDir = dataDir;
    this.configPath = path.join(dataDir, 'spaces.json');
    fs.mkdirSync(dataDir, { recursive: true });
    this.state = this._loadOrSeed();
    this.cache = new SpaceIndexCache(dataDir);
  }

  _loadOrSeed() {
    if (fs.existsSync(this.configPath)) {
      try {
        const parsed = JSON.parse(fs.readFileSync(this.configPath, 'utf8'));
        if (parsed && Array.isArray(parsed.spaces)) {
          parsed.pinned ||= {};
          parsed.recent ||= {};
          return parsed;
        }
      } catch {
        // re-seed
      }
    }

    const spaces = [];
    const fallbackRoot = path.join(this.dataDir, 'default-space');
    fs.mkdirSync(fallbackRoot, { recursive: true });
    const welcome = path.join(fallbackRoot, 'README.md');
    if (!fs.existsSync(welcome)) {
      fs.writeFileSync(
        welcome,
        `# Welcome to Knowledge Space

**Knowledge Space** is a Codex Space-inspired multi-space Markdown workspace built for **Antigravity (AGY)**.

> [!TIP]
> **Cloud Sync Ready**: Click the Space switcher at the top-left → **Cloud Sync** to connect **Google Drive**, **OneDrive**, **iCloud Drive**, or **Dropbox** so your notes sync across all your devices automatically.

## Highlights

- **Block Markdown Editor**: Type \`/\` for headings, checklists, tables, callouts, Mermaid diagrams, and media uploads.
- **Screenshot Lightbox & Video Player**: Click any image for 500% smooth zoom & pan; embed \`.mp4\` / \`.webm\` clips with speed control, frame stepping, and frame capture.
- **Mermaid Diagrams**: Live interactive SVG diagrams with lossless fullscreen zoom.
- **One-Click Chat Citations**: Highlight any passage or click **Cite** to attach it straight into your Antigravity prompt.
- **Multi-Language UI**: Switch seamlessly between **English**, **日本語**, **简体中文**, and **繁體中文** from the top bar.

\`\`\`mermaid
flowchart LR
  A[Local / Cloud Folder] --> B[Knowledge Space MCP]
  B --> C[Web Block Editor & Lightbox]
  B --> D[Antigravity Agent Tools]
  C <--> D
\`\`\`
`,
        'utf8',
      );
    }
    spaces.push({
      id: 'my-space',
      name: 'My Space',
      rootPath: fallbackRoot,
      icon: 'book',
      createdAt: new Date().toISOString(),
    });

    const state = {
      version: 3,
      language: 'auto',
      defaultSpaceId: spaces[0].id,
      lastOpened: { spaceId: spaces[0].id, pagePath: 'README.md' },
      pinned: {},
      recent: {},
      spaces,
    };
    this._save(state);
    return state;
  }

  _save(state = this.state) {
    this.state = state;
    fs.mkdirSync(this.dataDir, { recursive: true });
    const tmp = `${this.configPath}.tmp.${process.pid}`;
    fs.writeFileSync(tmp, JSON.stringify(state, null, 2), 'utf8');
    try {
      fs.renameSync(tmp, this.configPath);
    } catch {
      fs.writeFileSync(this.configPath, JSON.stringify(state, null, 2), 'utf8');
      try { fs.unlinkSync(tmp); } catch {}
    }
  }

  listSpaces(cachedDrives = null) {
    const drives = cachedDrives || detectCloudDrives().drives;
    return this.state.spaces.map((s) => {
      let exists = false;
      try {
        exists = fs.existsSync(s.rootPath);
      } catch {
        exists = false;
      }
      return {
        ...s,
        exists,
        pageCount: s.cachedPageCount ?? 0,
        isDefault: s.id === this.state.defaultSpaceId,
        cloudProvider: detectSpaceCloudProvider(s.rootPath, drives),
      };
    });
  }

  getLanguage() {
    return this.state.language || 'auto';
  }

  setLanguage(lang) {
    const allowed = new Set(['auto', 'en', 'ja', 'zh-CN', 'zh-TW']);
    this.state.language = allowed.has(lang) ? lang : 'auto';
    this._save();
    return this.state.language;
  }

  updateCachedPageCount(spaceId, pageCount) {
    const s = this.state.spaces.find((x) => x.id === spaceId);
    if (s && s.cachedPageCount !== pageCount) {
      s.cachedPageCount = pageCount;
      this._save();
    }
  }

  getSpace(spaceId) {
    if (spaceId) {
      const exact = this.state.spaces.find((s) => s.id === spaceId || s.name === spaceId);
      if (exact) return exact;
      const lower = String(spaceId).toLowerCase();
      const fuzzy = this.state.spaces.find(
        (s) => s.id.toLowerCase() === lower || s.name.toLowerCase().includes(lower),
      );
      if (fuzzy) return fuzzy;
      throw new Error(`Space not found: ${spaceId}`);
    }
    const def = this.state.spaces.find((s) => s.id === this.state.defaultSpaceId);
    if (def) return def;
    if (this.state.spaces.length > 0) return this.state.spaces[0];
    throw new Error('No spaces configured.');
  }

  setLastOpened(spaceId, pagePath, title) {
    this.state.lastOpened = { spaceId, pagePath };
    this.state.recent ||= {};
    const list = (this.state.recent[spaceId] || []).filter((r) => r.pagePath !== pagePath);
    list.unshift({ pagePath, title: title || path.basename(pagePath, '.md'), ts: Date.now() });
    this.state.recent[spaceId] = list.slice(0, 8);
    this._save();
  }

  getLastOpened() {
    return this.state.lastOpened || { spaceId: this.state.defaultSpaceId, pagePath: 'README.md' };
  }

  getPinned(spaceId) {
    return this.state.pinned?.[spaceId] || [];
  }

  getRecent(spaceId) {
    return this.state.recent?.[spaceId] || [];
  }

  togglePin(spaceId, pagePath, title) {
    this.state.pinned ||= {};
    const cur = this.state.pinned[spaceId] || [];
    const exists = cur.some((p) => p.pagePath === pagePath);
    if (exists) {
      this.state.pinned[spaceId] = cur.filter((p) => p.pagePath !== pagePath);
    } else {
      this.state.pinned[spaceId] = [{ pagePath, title: title || path.basename(pagePath, '.md') }, ...cur].slice(0, 15);
    }
    this._save();
    return this.state.pinned[spaceId];
  }

  removeRefsByPrefix(spaceId, removedRel) {
    const norm = String(removedRel || '').replace(/\\/g, '/').replace(/\/+$/, '');
    if (!norm) return;
    const matches = (p) => {
      const pn = String(p || '').replace(/\\/g, '/');
      return pn === norm || pn.startsWith(`${norm}/`);
    };
    let changed = false;
    if (this.state.pinned?.[spaceId]) {
      const next = this.state.pinned[spaceId].filter((x) => !matches(x.pagePath));
      if (next.length !== this.state.pinned[spaceId].length) {
        this.state.pinned[spaceId] = next;
        changed = true;
      }
    }
    if (this.state.recent?.[spaceId]) {
      const next = this.state.recent[spaceId].filter((x) => !matches(x.pagePath));
      if (next.length !== this.state.recent[spaceId].length) {
        this.state.recent[spaceId] = next;
        changed = true;
      }
    }
    if (changed) this._save();
  }

  addSpace({ name, rootPath, createIfMissing = false, icon = 'folder' }) {
    const cleanName = String(name || '').trim();
    if (!cleanName) throw new Error('Space name is required.');
    const resolved = path.resolve(String(rootPath || '').trim());
    if (!resolved) throw new Error('rootPath is required.');

    if (!fs.existsSync(resolved)) {
      if (createIfMissing) {
        fs.mkdirSync(resolved, { recursive: true });
        const readme = path.join(resolved, 'README.md');
        if (!fs.existsSync(readme)) {
          fs.writeFileSync(
            readme,
            `# ${cleanName}\n\nWelcome to **${cleanName}**.\n\n- Type \`/\` to insert headings, tables, checklists, Mermaid diagrams, or media.\n- Highlight any passage to cite it directly into Antigravity.\n`,
            'utf8',
          );
        }
      } else {
        throw new Error(`Folder does not exist: ${resolved}`);
      }
    } else if (!fs.statSync(resolved).isDirectory()) {
      throw new Error(`Path is not a directory: ${resolved}`);
    }

    const existing = this.state.spaces.find(
      (s) => path.resolve(s.rootPath).toLowerCase() === resolved.toLowerCase(),
    );
    if (existing) {
      existing.name = cleanName;
      this._save();
      return existing;
    }

    let id = slugifyId(cleanName);
    let suffix = 2;
    while (this.state.spaces.some((s) => s.id === id)) {
      id = `${slugifyId(cleanName)}-${suffix++}`;
    }
    const entry = {
      id,
      name: cleanName,
      rootPath: resolved,
      icon,
      createdAt: new Date().toISOString(),
    };
    this.state.spaces.push(entry);
    if (!this.state.defaultSpaceId) this.state.defaultSpaceId = id;
    this._save();
    return entry;
  }

  renameSpace(spaceId, newName) {
    const s = this.getSpace(spaceId);
    const clean = String(newName || '').trim();
    if (!clean) throw new Error('New name is required.');
    s.name = clean;
    this._save();
    return s;
  }

  setDefaultSpace(spaceId) {
    const s = this.getSpace(spaceId);
    this.state.defaultSpaceId = s.id;
    this._save();
    return s;
  }

  removeSpace(spaceId) {
    const idx = this.state.spaces.findIndex((s) => s.id === spaceId);
    if (idx === -1) throw new Error(`Space not found: ${spaceId}`);
    if (this.state.spaces.length <= 1) {
      throw new Error('Cannot remove the last remaining space.');
    }
    const [removed] = this.state.spaces.splice(idx, 1);
    if (this.state.defaultSpaceId === removed.id) {
      this.state.defaultSpaceId = this.state.spaces[0].id;
    }
    if (this.state.lastOpened?.spaceId === removed.id) {
      this.state.lastOpened = { spaceId: this.state.defaultSpaceId, pagePath: 'README.md' };
    }
    this._save();
    return removed;
  }
}

function sortFileNames(mdFiles) {
  return mdFiles.sort((a, b) => {
    const rank = (n) => {
      const u = n.toUpperCase();
      if (u === 'README.MD') return 0;
      if (u === '00_INDEX.MD') return 1;
      if (u === '00_DRIVE_MANIFEST.MD') return 2;
      return 10;
    };
    const d = rank(a) - rank(b);
    return d !== 0 ? d : a.localeCompare(b, 'zh-CN');
  });
}

function makeFileLabel(fn, isRoot, spaceName) {
  const base = fn.replace(/\.md$/i, '');
  const low = fn.toLowerCase();
  if (isRoot && low === 'readme.md') return `${spaceName} (Home)`;
  return base;
}

export function buildTreeSync(space) {
  const rootAbs = path.resolve(space.rootPath);
  if (!fs.existsSync(rootAbs)) return { nodes: [], pageCount: 0 };
  let pageCount = 0;

  function walk(dirAbs, isRoot) {
    let entries;
    try {
      entries = fs.readdirSync(dirAbs, { withFileTypes: true });
    } catch {
      return [];
    }
    const dirs = [];
    const mdFiles = [];
    for (const ent of entries) {
      if (ent.name.startsWith('.')) continue;
      if (ent.isDirectory()) {
        if (!IGNORED_DIRS.has(ent.name)) dirs.push(ent.name);
      } else if (ent.isFile() && ent.name.toLowerCase().endsWith('.md')) {
        mdFiles.push(ent.name);
      }
    }
    dirs.sort((a, b) => a.localeCompare(b, 'zh-CN'));
    sortFileNames(mdFiles);

    const nodes = [];
    for (const fn of mdFiles) {
      if (!isRoot && fn.toLowerCase() === 'readme.md') continue;
      const abs = path.join(dirAbs, fn);
      const rel = toPosixRel(rootAbs, abs);
      pageCount++;
      nodes.push({
        id: rel,
        kind: 'page',
        title: makeFileLabel(fn, isRoot, space.name),
        pagePath: rel,
        folderPath: toPosixRel(rootAbs, dirAbs),
        isPinnedRoot: isRoot && ['readme.md', '00_index.md', '00_drive_manifest.md'].includes(fn.toLowerCase()),
        children: [],
      });
    }
    for (const dn of dirs) {
      const subAbs = path.join(dirAbs, dn);
      const readmeAbs = path.join(subAbs, 'README.md');
      const hasReadme = fs.existsSync(readmeAbs);
      const folderRel = toPosixRel(rootAbs, subAbs);
      const children = walk(subAbs, false);
      let pagePath = null;
      if (hasReadme) {
        pagePath = toPosixRel(rootAbs, readmeAbs);
        pageCount++;
      }
      nodes.push({
        id: pagePath || `dir:${folderRel}`,
        kind: hasReadme ? 'folder-page' : 'folder',
        title: dn,
        pagePath,
        folderPath: folderRel,
        children,
      });
    }
    return nodes;
  }

  return { nodes: walk(rootAbs, true), pageCount };
}

export async function buildTreeAsync(space) {
  const rootAbs = path.resolve(space.rootPath);
  if (!fs.existsSync(rootAbs)) return { nodes: [], pageCount: 0 };
  let pageCount = 0;

  async function walk(dirAbs, isRoot) {
    let entries;
    try {
      entries = await fsp.readdir(dirAbs, { withFileTypes: true });
    } catch {
      return [];
    }
    const dirs = [];
    const mdFiles = [];
    for (const ent of entries) {
      if (ent.name.startsWith('.')) continue;
      if (ent.isDirectory()) {
        if (!IGNORED_DIRS.has(ent.name)) dirs.push(ent.name);
      } else if (ent.isFile() && ent.name.toLowerCase().endsWith('.md')) {
        mdFiles.push(ent.name);
      }
    }
    dirs.sort((a, b) => a.localeCompare(b, 'zh-CN'));
    sortFileNames(mdFiles);

    const nodes = [];
    for (const fn of mdFiles) {
      if (!isRoot && fn.toLowerCase() === 'readme.md') continue;
      const abs = path.join(dirAbs, fn);
      const rel = toPosixRel(rootAbs, abs);
      pageCount++;
      nodes.push({
        id: rel,
        kind: 'page',
        title: makeFileLabel(fn, isRoot, space.name),
        pagePath: rel,
        folderPath: toPosixRel(rootAbs, dirAbs),
        isPinnedRoot: isRoot && ['readme.md', '00_index.md', '00_drive_manifest.md'].includes(fn.toLowerCase()),
        children: [],
      });
    }
    for (const dn of dirs) {
      const subAbs = path.join(dirAbs, dn);
      const readmeAbs = path.join(subAbs, 'README.md');
      let hasReadme = false;
      try {
        await fsp.access(readmeAbs);
        hasReadme = true;
      } catch {
        hasReadme = false;
      }
      const folderRel = toPosixRel(rootAbs, subAbs);
      const children = await walk(subAbs, false);
      let pagePath = null;
      if (hasReadme) {
        pagePath = toPosixRel(rootAbs, readmeAbs);
        pageCount++;
      }
      nodes.push({
        id: pagePath || `dir:${folderRel}`,
        kind: hasReadme ? 'folder-page' : 'folder',
        title: dn,
        pagePath,
        folderPath: folderRel,
        children,
      });
    }
    return nodes;
  }

  return { nodes: await walk(rootAbs, true), pageCount };
}

export function readPage(space, pagePath, { treeNodes = null, indexCache = null } = {}) {
  const abs = resolveSafePath(space.rootPath, pagePath);
  if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) {
    throw new Error(`Page not found: ${pagePath}`);
  }
  const st = fs.statSync(abs);
  const raw = fs.readFileSync(abs, 'utf8');
  const fallback = path.basename(abs, path.extname(abs));
  const parsed = parseMarkdownFile(
    raw,
    fallback.toLowerCase() === 'readme' ? path.basename(path.dirname(abs)) : fallback,
  );
  const relPosix = toPosixRel(space.rootPath, abs);
  const headings = extractHeadings(parsed.body);
  const mediaItems = extractMediaRefs(space, relPosix, parsed.body);

  // Word count & estimated reading time (CJK characters + Latin words)
  const cjk = (parsed.body.match(/[\u4e00-\u9fff]/g) || []).length;
  const latin = (parsed.body.replace(/[\u4e00-\u9fff]/g, ' ').match(/[A-Za-z0-9_]+/g) || []).length;
  const wordCount = cjk + latin;
  const readingMinutes = Math.max(1, Math.round(wordCount / 360));

  // Breadcrumbs
  const parts = relPosix.split('/');
  const breadcrumbs = [{ label: space.name, pagePath: 'README.md' }];
  let acc = '';
  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    if (i === parts.length - 1) {
      if (part.toLowerCase() !== 'readme.md') {
        breadcrumbs.push({ label: parsed.title, pagePath: relPosix });
      }
    } else {
      acc = acc ? `${acc}/${part}` : part;
      const folderReadme = `${acc}/README.md`;
      const hasR = fs.existsSync(resolveSafePath(space.rootPath, folderReadme));
      breadcrumbs.push({ label: part, pagePath: hasR ? folderReadme : null });
    }
  }

  let subpages = [];
  if (treeNodes) {
    subpages = findSubpagesInTree(treeNodes, relPosix).map((sp) => ({
      ...sp,
      preview: indexCache && sp.pagePath ? indexCache.getPreview(space.id, sp.pagePath) : '',
    }));
  }

  const pageObj = {
    spaceId: space.id,
    spaceName: space.name,
    pagePath: relPosix,
    absPath: abs,
    title: parsed.title,
    body: parsed.body,
    raw: parsed.raw,
    frontmatterRaw: parsed.frontmatterRaw,
    frontmatter: parsed.frontmatter,
    mediaItems,
    headings,
    breadcrumbs,
    subpages,
    wordCount,
    readingMinutes,
    mtimeMs: st.mtimeMs,
    updatedAt: st.mtime.toISOString(),
    sizeBytes: st.size,
  };

  if (indexCache) {
    indexCache.upsertSearchDoc(space.id, pageObj);
  }
  return pageObj;
}

export function loadMediaSingle(space, pagePath, rawSrc) {
  const absPage = resolveSafePath(space.rootPath, pagePath);
  const pageDir = path.dirname(absPage);
  let decoded = rawSrc.split('?')[0].split('#')[0];
  try { decoded = decodeURIComponent(decoded); } catch {}
  const candidate = path.resolve(pageDir, decoded);
  resolveSafePath(space.rootPath, toPosixRel(space.rootPath, candidate));
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
    throw new Error(`Media file not found: ${rawSrc}`);
  }
  const st = fs.statSync(candidate);
  const ext = path.extname(candidate).toLowerCase();
  const mimeType = IMAGE_MIME[ext] || VIDEO_MIME[ext] || 'application/octet-stream';
  if (st.size > MAX_INLINE_IMAGE_BYTES) {
    throw new Error(`Media exceeds single-call limit (${(st.size / 1048576).toFixed(1)} MB); use chunked loader.`);
  }
  const cacheKey = candidate.toLowerCase();
  const cached = mediaCache.get(cacheKey, st.mtimeMs);
  if (cached) {
    return {
      rawSrc,
      dataUri: cached.dataUri,
      mimeType: cached.mimeType,
      sizeBytes: cached.sizeBytes,
      fileName: cached.fileName,
      cached: true,
    };
  }
  const b64 = fs.readFileSync(candidate).toString('base64');
  const dataUri = `data:${mimeType};base64,${b64}`;
  const entry = {
    mtimeMs: st.mtimeMs,
    dataUri,
    mimeType,
    sizeBytes: st.size,
    fileName: path.basename(candidate),
  };
  mediaCache.set(cacheKey, entry);
  return { rawSrc, ...entry, cached: false };
}

export function loadMediaChunk(space, pagePath, rawSrc, offset = 0, length = 1200000) {
  const absPage = resolveSafePath(space.rootPath, pagePath);
  const pageDir = path.dirname(absPage);
  let decoded = rawSrc.split('?')[0].split('#')[0];
  try { decoded = decodeURIComponent(decoded); } catch {}
  const candidate = path.resolve(pageDir, decoded);
  resolveSafePath(space.rootPath, toPosixRel(space.rootPath, candidate));
  if (!fs.existsSync(candidate) || !fs.statSync(candidate).isFile()) {
    throw new Error(`Video/media file not found: ${rawSrc}`);
  }
  const st = fs.statSync(candidate);
  const ext = path.extname(candidate).toLowerCase();
  const mimeType = VIDEO_MIME[ext] || IMAGE_MIME[ext] || 'application/octet-stream';
  const safeOffset = Math.max(0, Math.min(Number(offset) || 0, st.size));
  const safeLen = Math.max(1, Math.min(Number(length) || 1200000, 2 * 1024 * 1024));
  const toRead = Math.min(safeLen, st.size - safeOffset);
  const buf = Buffer.alloc(toRead);
  if (toRead > 0) {
    const fd = fs.openSync(candidate, 'r');
    try {
      fs.readSync(fd, buf, 0, toRead, safeOffset);
    } finally {
      fs.closeSync(fd);
    }
  }
  return {
    rawSrc,
    fileName: path.basename(candidate),
    mimeType,
    offset: safeOffset,
    bytesRead: toRead,
    totalBytes: st.size,
    done: safeOffset + toRead >= st.size,
    chunkBase64: buf.toString('base64'),
  };
}

function writeFileSafe(absPath, content) {
  fs.mkdirSync(path.dirname(absPath), { recursive: true });
  const tmp = `${absPath}.agy_tmp_${Date.now()}`;
  try {
    fs.writeFileSync(tmp, content, 'utf8');
    fs.renameSync(tmp, absPath);
  } catch {
    try { if (fs.existsSync(tmp)) fs.unlinkSync(tmp); } catch {}
    fs.writeFileSync(absPath, content, 'utf8');
  }
}

export function savePage(space, { pagePath, title, bodyMarkdown, frontmatterRaw, rawFullMarkdown }, opts = {}) {
  const abs = resolveSafePath(space.rootPath, pagePath);
  let finalText;
  if (typeof rawFullMarkdown === 'string') {
    finalText = rawFullMarkdown.replace(/\r\n/g, '\n');
  } else {
    let fmRaw = frontmatterRaw;
    if (fmRaw === undefined && fs.existsSync(abs)) {
      const existing = parseMarkdownFile(fs.readFileSync(abs, 'utf8'));
      fmRaw = existing.frontmatterRaw;
    }
    finalText = composeMarkdownFile({
      title: title || path.basename(abs, '.md'),
      body: bodyMarkdown ?? '',
      frontmatterRaw: fmRaw || '',
    });
  }
  writeFileSafe(abs, finalText);
  return readPage(space, pagePath, opts);
}

export function createPage(space, { parentFolder = '', title, markdown = '', asFolder = false }, opts = {}) {
  const cleanTitle = String(title || '').trim();
  if (!cleanTitle) throw new Error('Title is required.');
  const safeName = sanitizeSegment(cleanTitle);
  const parentAbs = resolveSafePath(space.rootPath, parentFolder);
  fs.mkdirSync(parentAbs, { recursive: true });

  let targetAbs;
  if (asFolder) {
    let dirAbs = path.join(parentAbs, safeName);
    let idx = 2;
    while (fs.existsSync(dirAbs)) dirAbs = path.join(parentAbs, `${safeName}_${idx++}`);
    fs.mkdirSync(dirAbs, { recursive: true });
    targetAbs = path.join(dirAbs, 'README.md');
  } else {
    targetAbs = path.join(parentAbs, `${safeName}.md`);
    let idx = 2;
    while (fs.existsSync(targetAbs)) targetAbs = path.join(parentAbs, `${safeName}_${idx++}.md`);
  }

  const nowStr = new Date().toISOString().slice(0, 19).replace('T', ' ');
  const fmRaw = `title: ${JSON.stringify(cleanTitle)}\ncreated_at: ${JSON.stringify(nowStr)}\nupdated_at: ${JSON.stringify(nowStr)}`;
  const content = composeMarkdownFile({ title: cleanTitle, body: markdown, frontmatterRaw: fmRaw });
  writeFileSafe(targetAbs, content);
  return readPage(space, toPosixRel(space.rootPath, targetAbs), opts);
}

export function renameOrMovePage(space, { pagePath, folderPath, newTitle, targetFolder }, opts = {}) {
  // Pure folder without README.md
  if (!pagePath && folderPath) {
    const oldDir = resolveSafePath(space.rootPath, folderPath);
    const rootAbs = path.resolve(space.rootPath);
    if (!fs.existsSync(oldDir) || !fs.statSync(oldDir).isDirectory()) {
      throw new Error(`Folder not found: ${folderPath}`);
    }
    if (oldDir.toLowerCase() === rootAbs.toLowerCase()) {
      throw new Error('Cannot rename or move the root folder.');
    }
    const destParent =
      targetFolder !== undefined && targetFolder !== null
        ? resolveSafePath(space.rootPath, targetFolder)
        : path.dirname(oldDir);
    const destDirName = newTitle ? sanitizeSegment(newTitle) : path.basename(oldDir);
    const newDir = path.join(destParent, destDirName);
    if (newDir.toLowerCase() !== oldDir.toLowerCase()) {
      if (newDir.toLowerCase().startsWith((oldDir + path.sep).toLowerCase())) {
        throw new Error('Cannot move a folder inside itself.');
      }
      if (fs.existsSync(newDir)) throw new Error(`Target already exists: ${destDirName}`);
      fs.mkdirSync(destParent, { recursive: true });
      fs.renameSync(oldDir, newDir);
    }
    return {
      isFolderOnly: true,
      folderPath: toPosixRel(space.rootPath, newDir),
      title: destDirName,
      pagePath: null,
    };
  }

  const oldAbs = resolveSafePath(space.rootPath, pagePath);
  if (!fs.existsSync(oldAbs)) throw new Error(`Page not found: ${pagePath}`);

  const isFolderPage =
    path.basename(oldAbs).toLowerCase() === 'readme.md' &&
    path.resolve(path.dirname(oldAbs)).toLowerCase() !== path.resolve(space.rootPath).toLowerCase();

  let newAbs = oldAbs;
  if (isFolderPage) {
    const oldDir = path.dirname(oldAbs);
    const destParent =
      targetFolder !== undefined && targetFolder !== null
        ? resolveSafePath(space.rootPath, targetFolder)
        : path.dirname(oldDir);
    const destDirName = newTitle ? sanitizeSegment(newTitle) : path.basename(oldDir);
    const newDir = path.join(destParent, destDirName);
    if (newDir.toLowerCase() !== oldDir.toLowerCase()) {
      if (newDir.toLowerCase().startsWith((oldDir + path.sep).toLowerCase())) {
        throw new Error('Cannot move a folder inside itself.');
      }
      if (fs.existsSync(newDir)) throw new Error(`Target already exists: ${destDirName}`);
      fs.mkdirSync(destParent, { recursive: true });
      fs.renameSync(oldDir, newDir);
    }
    newAbs = path.join(newDir, 'README.md');
  } else {
    const destParent =
      targetFolder !== undefined && targetFolder !== null
        ? resolveSafePath(space.rootPath, targetFolder)
        : path.dirname(oldAbs);
    const isRootReadme =
      path.resolve(oldAbs).toLowerCase() === path.resolve(space.rootPath, 'README.md').toLowerCase();
    const destFileName = isRootReadme
      ? 'README.md'
      : newTitle
        ? `${sanitizeSegment(newTitle)}.md`
        : path.basename(oldAbs);
    newAbs = path.join(destParent, destFileName);
    if (newAbs.toLowerCase() !== oldAbs.toLowerCase()) {
      if (fs.existsSync(newAbs)) throw new Error(`Target already exists: ${destFileName}`);
      fs.mkdirSync(destParent, { recursive: true });
      fs.renameSync(oldAbs, newAbs);
    }
  }

  const newRel = toPosixRel(space.rootPath, newAbs);
  if (newTitle) {
    const current = readPage(space, newRel, opts);
    return savePage(
      space,
      {
        pagePath: newRel,
        title: newTitle,
        bodyMarkdown: current.body,
        frontmatterRaw: current.frontmatterRaw,
      },
      opts,
    );
  }
  return readPage(space, newRel, opts);
}

export function archivePage(space, targetInput) {
  const opts =
    typeof targetInput === 'string'
      ? { pagePath: targetInput, folderPath: null, permanent: false }
      : {
          pagePath: targetInput?.pagePath || null,
          folderPath: targetInput?.folderPath || null,
          permanent: Boolean(targetInput?.permanent),
        };
  const rootAbs = path.resolve(space.rootPath);

  let target;
  if (opts.pagePath) {
    const abs = resolveSafePath(space.rootPath, opts.pagePath);
    if (!fs.existsSync(abs)) throw new Error(`Page not found: ${opts.pagePath}`);
    if (abs.toLowerCase() === path.join(rootAbs, 'README.md').toLowerCase()) {
      throw new Error('Cannot delete the root README.md page.');
    }
    const isFolderPage = path.basename(abs).toLowerCase() === 'readme.md';
    target = isFolderPage ? path.dirname(abs) : abs;
  } else if (opts.folderPath) {
    const absDir = resolveSafePath(space.rootPath, opts.folderPath);
    if (!fs.existsSync(absDir) || !fs.statSync(absDir).isDirectory()) {
      throw new Error(`Folder not found: ${opts.folderPath}`);
    }
    if (absDir.toLowerCase() === rootAbs.toLowerCase()) {
      throw new Error('Cannot delete the space root folder.');
    }
    target = absDir;
  } else {
    throw new Error('pagePath or folderPath is required.');
  }

  const archivedFrom = toPosixRel(rootAbs, target);
  if (opts.permanent) {
    fs.rmSync(target, { recursive: true, force: true });
    return { archivedFrom, archivedTo: null, permanent: true };
  }

  const trashRoot = path.join(rootAbs, '_trash');
  fs.mkdirSync(trashRoot, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(trashRoot, `${stamp}_${path.basename(target)}`);
  fs.renameSync(target, dest);
  return { archivedFrom, archivedTo: toPosixRel(rootAbs, dest), permanent: false };
}

export function saveAsset(space, { pagePath, filename, base64Data, mimeType }) {
  const absPage = resolveSafePath(space.rootPath, pagePath);
  const pageDir = path.dirname(absPage);
  const pageBase = path.basename(absPage, '.md');
  const rawFolder =
    pageBase.toLowerCase() === 'readme'
      ? path.basename(pageDir) || 'root'
      : pageBase;
  const asciiFolder =
    rawFolder
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'media';

  const extFromMime = {
    'image/png': '.png',
    'image/jpeg': '.jpg',
    'image/webp': '.webp',
    'image/gif': '.gif',
    'image/svg+xml': '.svg',
    'video/mp4': '.mp4',
    'video/webm': '.webm',
    'video/quicktime': '.mov',
  }[mimeType] || '';

  const origExt = path.extname(String(filename || '')).toLowerCase();
  const finalExt = origExt && /^\.[a-z0-9]{2,6}$/.test(origExt) ? origExt : extFromMime || '.png';
  const origStem = path.basename(String(filename || 'media'), origExt);
  const asciiStem =
    origStem
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'media';
  const stamped = `${Date.now()}_${asciiStem}${finalExt}`;

  const assetDir = path.join(pageDir, '_assets', asciiFolder);
  fs.mkdirSync(assetDir, { recursive: true });
  const dst = path.join(assetDir, stamped);
  const buf = Buffer.from(String(base64Data).replace(/^data:[^;]+;base64,/, ''), 'base64');
  fs.writeFileSync(dst, buf);

  const relFromPage = path.relative(pageDir, dst).replace(/\\/g, '/');
  const ext = path.extname(dst).toLowerCase();
  const mime = IMAGE_MIME[ext] || VIDEO_MIME[ext] || mimeType || 'application/octet-stream';
  const kind = VIDEO_MIME[ext] ? 'video' : 'image';
  return {
    relativePath: relFromPage,
    spacePath: toPosixRel(space.rootPath, dst),
    fileName: path.basename(dst),
    kind,
    mimeType: mime,
    sizeBytes: buf.length,
    dataUri: kind === 'image' ? `data:${mime};base64,${buf.toString('base64')}` : null,
  };
}

export function resolveInternalLink(space, fromPagePath, href) {
  if (!href || /^https?:\/\//i.test(href) || href.startsWith('#') || href.startsWith('mailto:')) {
    return null;
  }
  const cleanHref = href.split('#')[0].split('?')[0];
  if (!cleanHref) return null;
  let decoded = cleanHref;
  try { decoded = decodeURIComponent(cleanHref); } catch {}
  const absFrom = resolveSafePath(space.rootPath, fromPagePath);
  const candidate = path.resolve(path.dirname(absFrom), decoded);
  const rel = toPosixRel(space.rootPath, candidate);
  const safe = resolveSafePath(space.rootPath, rel);
  if (fs.existsSync(safe) && fs.statSync(safe).isFile()) {
    return toPosixRel(space.rootPath, safe);
  }
  if (fs.existsSync(safe) && fs.statSync(safe).isDirectory()) {
    const r = path.join(safe, 'README.md');
    if (fs.existsSync(r)) return toPosixRel(space.rootPath, r);
  }
  if (fs.existsSync(`${safe}.md`)) {
    return toPosixRel(space.rootPath, `${safe}.md`);
  }
  return null;
}
