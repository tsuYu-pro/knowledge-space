import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { viteSingleFile } from 'vite-plugin-singlefile';
import path from 'node:path';

/**
 * Mermaid v12 bundles ~4.5 MB of optional layout/math/exotic diagram engines
 * (ELK 3.7MB, KaTeX 500KB, Cytoscape mindmap, Wardley, Cynefin, EBNF, etc.).
 * Stubbing those unused dynamic chunks keeps all core engineering diagrams
 * (flowchart, graph, classDiagram, sequenceDiagram, stateDiagram, erDiagram,
 * pie, gantt, gitGraph) 100% functional while keeping the single-file MCP App
 * fast to parse and well under the 10 MiB limit.
 */
const MERMAID_STUB_PATTERNS = [
  /^(katex|cytoscape|cytoscape-fcose|cytoscape-cose-bilkent|@mermaid-js\/layout-elk)$/i,
  /[/\\]elk-[^/\\]+\.mjs$/i,
  /[/\\]katex-[^/\\]+\.mjs$/i,
  /[/\\](c4Diagram|swimlanesDiagram|swimlanes-|quadrantDiagram|xychartDiagram|requirementDiagram|journeyDiagram|timeline-definition|mindmap-definition|kanban-definition|sankeyDiagram|blockDiagram|architectureDiagram|ishikawaDiagram|vennDiagram|usecaseDiagram|wardleyDiagram|cynefinDiagram|railroadDiagram|ebnfDiagram|abnfDiagram|pegDiagram)-[^/\\]+\.mjs$/i,
  /[/\\]diagram-(BTXR5Z56|FFU6QK3S|OHQNCEYY|GQZCIX4R|6I7VVM5E|GACUKJSV)\.mjs$/i,
];

function pruneMermaidBloat(): Plugin {
  const STUB_ID = '\0mermaid-stub';
  return {
    name: 'prune-mermaid-bloat',
    enforce: 'pre',
    resolveId(source, importer) {
      if (importer && importer.includes('mermaid') && MERMAID_STUB_PATTERNS.some((re) => re.test(source))) {
        return STUB_ID;
      }
      return null;
    },
    load(id) {
      if (id === STUB_ID) {
        return 'export const diagram = { parser: { parse() { throw new Error("Unsupported diagram type"); } }, db: {}, renderer: { draw() {} } }; export default { renderToString: (s) => s }; export const render = () => { throw new Error("Layout engine not bundled"); };';
      }
      return null;
    },
  };
}

export default defineConfig({
  plugins: [pruneMermaidBloat(), react(), viteSingleFile()],
  build: {
    outDir: path.resolve(__dirname, '../server/dist'),
    emptyOutDir: true,
    assetsInlineLimit: 100000000,
    cssCodeSplit: false,
    rollupOptions: {
      input: path.resolve(__dirname, 'index.html'),
      output: {
        entryFileNames: 'assets/[name].js',
      },
    },
  },
});
