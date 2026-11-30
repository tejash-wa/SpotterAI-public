/// <reference types="node" />
import { existsSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

import { buildServiceWorker, defaultCueCacheKey, staticShell, webManifest } from './pwa';

const publicDir = path.resolve(import.meta.dirname, '../../public');

describe('SPT-39 web manifest', () => {
  it('meets Chrome installability and the ticket spec', () => {
    expect(webManifest.name).toBe('SpotterAI');
    expect(webManifest.start_url).toBe('/app');
    expect(webManifest.display).toBe('standalone');
    expect(webManifest.background_color).toBe('#f8f1e5');
    expect(webManifest.theme_color).toBe('#d96838');
    const sizes = webManifest.icons.filter((icon) => icon.purpose === 'any').map((icon) => icon.sizes);
    expect(sizes).toEqual(expect.arrayContaining(['192x192', '512x512']));
    expect(webManifest.icons.some((icon) => icon.purpose === 'maskable')).toBe(true);
  });

  it('points only at icons that exist in web/public', () => {
    for (const file of staticShell.filter((entry) => entry.startsWith('/icons/'))) {
      expect(existsSync(path.join(publicDir, file)), file).toBe(true);
    }
  });
});

describe('SPT-39 service worker', () => {
  const source = buildServiceWorker({ version: 'abc', precache: ['/assets/b.js', '/index.html', '/assets/b.js'], defaultCueText: 'Feel it "here".' });

  it('precaches each shell path once under a versioned cache', () => {
    expect(source).toContain('"spotter-shell-abc"');
    expect(source).toContain('["/assets/b.js","/index.html"]');
  });

  it('caches the default cue audio and never intercepts other API calls', () => {
    expect(source).toContain(JSON.stringify('Feel it "here".'));
    expect(source).toContain(JSON.stringify(defaultCueCacheKey));
    expect(source).toContain("url.pathname.startsWith('/api/')");
  });

  it('is valid JavaScript', () => {
    expect(() => new Function(source)).not.toThrow();
  });
});
