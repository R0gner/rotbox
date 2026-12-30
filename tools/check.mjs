import { build } from 'vite';
const root = process.cwd().replaceAll('\\', '/'), outDir = `${root}/dist-check`;
await build({ root, configFile: false, publicDir: false, logLevel: 'error', define: { __STILL__: 'false' }, resolve: { alias: { 'pixi.js': `${root}/tools/check/pixi.ts` } }, ssr: { noExternal: true }, build: { ssr: 'tools/check/adapter.ts', outDir, emptyOutDir: true, target: 'node22', rollupOptions: { output: { entryFileNames: 'adapter.js' } } } });
