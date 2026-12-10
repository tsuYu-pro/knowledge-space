import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

function step(label) {
  console.log(`\n[CHECK] ${label}`);
}

// ---------------------------------------------------------------------------
// 1. Validate Official Antigravity Plugin Manifest & Structure
// ---------------------------------------------------------------------------
step('Validating plugin.json, mcp_config.json, logo, and skill frontmatter');

const pluginJsonPath = path.join(repoRoot, 'plugin.json');
const pluginJson = JSON.parse(fs.readFileSync(pluginJsonPath, 'utf8'));

const ALLOWED_KEYS = new Set([
  '$schema',
  'name',
  'displayName',
  'description',
  'version',
  'disabled',
  'logo',
  'suggestedPrompts',
  'skills',
  'author',
  'homepage',
  'repository',
  'license',
  'keywords',
  'extensions',
]);

for (const key of Object.keys(pluginJson)) {
  assert.ok(ALLOWED_KEYS.has(key), `Unexpected key in plugin.json: ${key}`);
}
assert.match(pluginJson.name, /^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'plugin.json name must be kebab-case');
assert.ok(
  !/^(antigravity|gemini|claude|cursor)\b/i.test(pluginJson.name),
  'plugin.json name must not lead with Antigravity/Gemini/Claude/Cursor',
);
assert.ok(
  !/^(antigravity|gemini|claude|cursor)\b/i.test(pluginJson.displayName || ''),
  'plugin.json displayName must not lead with Antigravity/Gemini/Claude/Cursor',
);
assert.ok(Array.isArray(pluginJson.suggestedPrompts) && pluginJson.suggestedPrompts.length <= 3);
assert.ok(fs.existsSync(path.join(repoRoot, pluginJson.logo)), 'logo file must exist');

const mcpCfg = JSON.parse(fs.readFileSync(path.join(repoRoot, 'mcp_config.json'), 'utf8'));
const serverCfg = mcpCfg.mcpServers?.knowledge_space;
assert.ok(serverCfg, 'mcp_config.json must define mcpServers.knowledge_space');
assert.ok(
  serverCfg.args.includes('${PLUGIN_ROOT}/server/bundle.mjs'),
  'mcp_config.json must invoke ${PLUGIN_ROOT}/server/bundle.mjs',
);
assert.ok(
  serverCfg.args.includes('${PLUGIN_DATA}'),
  'mcp_config.json must pass ${PLUGIN_DATA}',
);

const skillMd = fs.readFileSync(
  path.join(repoRoot, 'skills', 'cloud-sync-setup', 'SKILL.md'),
  'utf8',
);
assert.match(skillMd, /^---\r?\n[\s\S]*?name:\s*cloud-sync-setup\r?\n/, 'Skill name must match folder');
assert.match(skillMd, /description:\s*.+/, 'Skill must have description');

// ---------------------------------------------------------------------------
// 2. Privacy Leak Scan across Tracked Source Files
// ---------------------------------------------------------------------------
step('Scanning repository files for personal data leaks');

const FORBIDDEN_PATTERNS = [/LabrynthGTA/i, /DearMe/i, /127\.0\.0\.1:7897/, /\bclash\b/i];
const SKIP_DIRS = new Set(['.git', 'node_modules', 'dist']);

function walkFiles(dir, out = []) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(ent.name)) continue;
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) walkFiles(full, out);
    else if (/\.(mjs|js|ts|tsx|json|md|css|html|svg)$/i.test(ent.name) && ent.name !== 'bundle.mjs') {
      out.push(full);
    }
  }
  return out;
}

for (const file of walkFiles(repoRoot)) {
  if (path.resolve(file) === path.resolve(__dirname, 'test-mcp.mjs')) continue;
  const text = fs.readFileSync(file, 'utf8');
  for (const pat of FORBIDDEN_PATTERNS) {
    assert.ok(!pat.test(text), `Forbidden pattern ${pat} found in ${path.relative(repoRoot, file)}`);
  }
}
console.log('  OK: Zero personal paths or secrets detected.');

// ---------------------------------------------------------------------------
// 3. Verify Prebuilt Artifacts Size & CSP Safety
// ---------------------------------------------------------------------------
step('Validating server/bundle.mjs and server/dist/app.html');

const bundleSrc = path.join(repoRoot, 'server', 'bundle.mjs');
const appHtmlSrc = path.join(repoRoot, 'server', 'dist', 'app.html');
assert.ok(fs.existsSync(bundleSrc), 'server/bundle.mjs must exist');
assert.ok(fs.existsSync(appHtmlSrc), 'server/dist/app.html must exist');

const appHtmlContent = fs.readFileSync(appHtmlSrc, 'utf8');
const appHtmlSize = Buffer.byteLength(appHtmlContent, 'utf8');
assert.ok(appHtmlSize < 10 * 1024 * 1024, `app.html must be < 10 MiB (got ${appHtmlSize})`);
assert.equal((appHtmlContent.match(/\beval\s*\(/g) || []).length, 0, 'app.html must contain 0 eval() calls');
console.log(
  `  OK: bundle.mjs = ${(fs.statSync(bundleSrc).size / 1024).toFixed(1)} KB, app.html = ${(appHtmlSize / (1024 * 1024)).toFixed(2)} MiB, eval() = 0`,
);

// ---------------------------------------------------------------------------
// 4. Zero-Dependency Isolated MCP Runtime End-to-End Test
// ---------------------------------------------------------------------------
step('Running isolated zero-dependency MCP stdio E2E smoke test');

const tmpBase = fs.mkdtempSync(path.join(os.tmpdir(), 'ks-zero-dep-test-'));
const tmpRuntime = path.join(tmpBase, 'plugin');
const tmpData = path.join(tmpBase, 'data');
fs.mkdirSync(path.join(tmpRuntime, 'dist'), { recursive: true });
fs.mkdirSync(tmpData, { recursive: true });
fs.copyFileSync(bundleSrc, path.join(tmpRuntime, 'bundle.mjs'));
fs.copyFileSync(appHtmlSrc, path.join(tmpRuntime, 'dist', 'app.html'));

class McpTestClient {
  constructor(child) {
    this.child = child;
    this.seq = 1;
    this.pending = new Map();
    this.buf = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => {
      this.buf += chunk;
      let idx;
      while ((idx = this.buf.indexOf('\n')) !== -1) {
        const line = this.buf.slice(0, idx).trim();
        this.buf = this.buf.slice(idx + 1);
        if (!line) continue;
        const msg = JSON.parse(line);
        if (msg.id && this.pending.has(msg.id)) {
          const { resolve, reject } = this.pending.get(msg.id);
          this.pending.delete(msg.id);
          if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
          else resolve(msg.result);
        }
      }
    });
  }

  request(method, params = {}) {
    const id = this.seq++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`Timeout waiting for ${method}`));
      }, 15000);
      this.pending.set(id, {
        resolve: (val) => {
          clearTimeout(timer);
          resolve(val);
        },
        reject: (err) => {
          clearTimeout(timer);
          reject(err);
        },
      });
      this.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
    });
  }

  notify(method, params = {}) {
    this.child.stdin.write(JSON.stringify({ jsonrpc: '2.0', method, params }) + '\n');
  }
}

const child = spawn(process.execPath, [path.join(tmpRuntime, 'bundle.mjs'), '--data-dir', tmpData], {
  cwd: tmpRuntime,
  stdio: ['pipe', 'pipe', 'pipe'],
});

let stderrLog = '';
child.stderr.setEncoding('utf8');
child.stderr.on('data', (d) => {
  stderrLog += d;
});

try {
  const client = new McpTestClient(child);
  const initRes = await client.request('initialize', {
    protocolVersion: '2024-11-05',
    capabilities: {},
    clientInfo: { name: 'ks-smoke-test', version: '1.0.0' },
  });
  assert.equal(initRes.serverInfo.name, 'knowledge-space');
  client.notify('notifications/initialized');

  // Read MCP App UI resource
  const resRead = await client.request('resources/read', { uri: 'ui://knowledge-space/app.html' });
  assert.ok(resRead.contents[0].text.includes('<div id="root">'));

  // Verify tools list
  const toolsRes = await client.request('tools/list');
  const toolNames = new Set(toolsRes.tools.map((t) => t.name));
  for (const required of [
    'space_open',
    'space_list_spaces',
    'space_manage_spaces',
    'space_list_pages',
    'space_search',
    'space_read_page',
    'space_create_page',
    'space_edit_page',
    'space_move_page',
    'app_detect_cloud',
    'app_scan_cloud_spaces',
    'app_set_language',
  ]) {
    assert.ok(toolNames.has(required), `Missing tool: ${required}`);
  }

  // Open default Space
  const openRes = await client.request('tools/call', { name: 'space_open', arguments: {} });
  const boot = openRes.structuredContent;
  assert.ok(boot.activeSpaceId, 'Should create default space');
  assert.equal(boot.activeSpaceName, 'My Space');
  assert.ok(Array.isArray(boot.cloudDrives), 'Should include cloudDrives array');
  assert.equal(boot.page.pagePath, 'README.md');

  // Test language persistence
  const langRes = await client.request('tools/call', {
    name: 'app_set_language',
    arguments: { language: 'ja' },
  });
  assert.equal(langRes.structuredContent.language, 'ja');

  // Test page CRUD + Pin + Search + Rename + Archive
  const createRes = await client.request('tools/call', {
    name: 'app_create_page',
    arguments: { spaceId: boot.activeSpaceId, title: 'Architecture Notes', asFolder: true },
  });
  const createdPath = createRes.structuredContent.page.pagePath;
  assert.equal(createdPath, 'Architecture Notes/README.md');

  await client.request('tools/call', {
    name: 'app_save_page',
    arguments: {
      spaceId: boot.activeSpaceId,
      pagePath: createdPath,
      title: 'Architecture Notes',
      bodyMarkdown: 'Hello Tsuyu! 日本語と中文テスト.\n',
    },
  });

  const searchRes = await client.request('tools/call', {
    name: 'app_search',
    arguments: { spaceId: boot.activeSpaceId, query: 'Tsuyu' },
  });
  assert.ok(searchRes.structuredContent.hits.length >= 1, 'Search should find saved page');

  const pinRes = await client.request('tools/call', {
    name: 'app_toggle_pin',
    arguments: { spaceId: boot.activeSpaceId, pagePath: createdPath, title: 'Architecture Notes' },
  });
  assert.equal(pinRes.structuredContent.pinned.length, 1);

  // Test ASCII-safe asset upload + lazy load + chunked load
  const tinyPngB64 =
    'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';
  const assetRes = await client.request('tools/call', {
    name: 'app_save_asset',
    arguments: {
      spaceId: boot.activeSpaceId,
      pagePath: createdPath,
      filename: 'テスト 截图 01.png',
      base64Data: tinyPngB64,
      mimeType: 'image/png',
    },
  });
  const relAsset = assetRes.structuredContent.relativePath;
  assert.match(relAsset, /^[a-zA-Z0-9._/-]+$/, `Asset path must be pure ASCII: ${relAsset}`);

  const loadedImg = await client.request('tools/call', {
    name: 'app_load_media',
    arguments: { spaceId: boot.activeSpaceId, pagePath: createdPath, src: relAsset },
  });
  assert.ok(loadedImg.structuredContent.dataUri.startsWith('data:image/png;base64,'));

  const chunkRes = await client.request('tools/call', {
    name: 'app_load_media_chunk',
    arguments: { spaceId: boot.activeSpaceId, pagePath: createdPath, src: relAsset, offset: 0, length: 1024 },
  });
  assert.equal(chunkRes.structuredContent.done, true);

  // Rename & soft delete to _trash
  const renameRes = await client.request('tools/call', {
    name: 'app_rename_or_move',
    arguments: {
      spaceId: boot.activeSpaceId,
      pagePath: createdPath,
      newTitle: 'System Design',
      targetFolder: '',
    },
  });
  const renamedPath = renameRes.structuredContent.page.pagePath;
  assert.equal(renamedPath, 'System Design/README.md');

  const archRes = await client.request('tools/call', {
    name: 'app_archive_page',
    arguments: { spaceId: boot.activeSpaceId, pagePath: renamedPath, permanent: false },
  });
  assert.equal(archRes.structuredContent.page.pagePath, 'README.md');

  // Detect cloud drives call
  const cloudRes = await client.request('tools/call', { name: 'app_detect_cloud', arguments: {} });
  assert.ok(Array.isArray(cloudRes.structuredContent.cloudDrives));

  console.log('  OK: All isolated zero-dependency MCP E2E checks passed!');
} catch (err) {
  console.error('FAILED:', err);
  if (stderrLog) console.error('Server stderr:\n', stderrLog);
  process.exitCode = 1;
} finally {
  await new Promise((resolve) => {
    if (child.exitCode !== null || child.killed) return resolve();
    const t = setTimeout(resolve, 1500);
    child.once('exit', () => {
      clearTimeout(t);
      resolve();
    });
    child.kill();
  });
  try {
    fs.rmSync(tmpBase, { recursive: true, force: true, maxRetries: 5, retryDelay: 120 });
  } catch {
    // ignore Windows temp lock cleanup error
  }
}
