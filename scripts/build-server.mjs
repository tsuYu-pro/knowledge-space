import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(__dirname, '..');

// Reuse esbuild installed under ui/node_modules (bundled by Vite)
const require = createRequire(path.join(repoRoot, 'ui', 'package.json'));
const esbuild = require('esbuild');

// Copy Vite singlefile output index.html -> app.html
const indexHtml = path.join(repoRoot, 'server', 'dist', 'index.html');
const appHtml = path.join(repoRoot, 'server', 'dist', 'app.html');
if (fs.existsSync(indexHtml)) {
  fs.copyFileSync(indexHtml, appHtml);
  fs.unlinkSync(indexHtml);
}

// Bundle server/src/index.mjs + @modelcontextprotocol/sdk into a zero-dependency server/bundle.mjs
const result = await esbuild.build({
  entryPoints: [path.join(repoRoot, 'server', 'src', 'index.mjs')],
  bundle: true,
  platform: 'node',
  target: 'node18',
  format: 'esm',
  minify: true,
  outfile: path.join(repoRoot, 'server', 'bundle.mjs'),
  banner: {
    js: 'import { createRequire as __ksCreateRequire } from "node:module"; const require = __ksCreateRequire(import.meta.url);',
  },
  metafile: true,
});

const outPath = path.join(repoRoot, 'server', 'bundle.mjs');
const stat = fs.statSync(outPath);
const appStat = fs.existsSync(appHtml) ? fs.statSync(appHtml) : null;
console.log(
  `Built server/bundle.mjs (${(stat.size / 1024).toFixed(1)} KB)` +
    (appStat ? ` + server/dist/app.html (${(appStat.size / (1024 * 1024)).toFixed(2)} MiB)` : ''),
);
