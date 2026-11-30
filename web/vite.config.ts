import { createHash } from 'node:crypto';
import path from 'node:path';
import { defineConfig, type Plugin } from 'vite';

import { defaultLoopCue } from '../src/domain/pecFlyVoiceLoop';
import { buildServiceWorker, staticShell, webManifest } from './src/pwa/pwa';

/** Emits the web manifest and a service worker that precaches every built shell file (SPT-39). */
function pwa(): Plugin {
  return {
    name: 'spotter-pwa',
    apply: 'build',
    generateBundle(_options, bundle) {
      const built = Object.keys(bundle).filter((file) => !file.endsWith('.map')).map((file) => `/${file}`);
      const precache = [...built.filter((file) => file !== '/index.html'), ...staticShell];
      const version = createHash('sha256').update(precache.sort().join('\n')).digest('hex').slice(0, 12);
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: `${JSON.stringify(webManifest, null, 2)}\n` });
      this.emitFile({ type: 'asset', fileName: 'sw.js', source: buildServiceWorker({ version, precache, defaultCueText: defaultLoopCue.text }) });
    },
  };
}

export default defineConfig({
  root: path.resolve(import.meta.dirname),
  esbuild: { jsx: 'automatic' },
  plugins: [pwa()],
  resolve: { alias: { '@': path.resolve(import.meta.dirname, '../src') } },
  build: { outDir: path.resolve(import.meta.dirname, 'dist'), emptyOutDir: true },
  server: { port: 3000, proxy: { '/api': 'http://localhost:3001' } },
});
