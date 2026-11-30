import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, test } from 'vitest';

type ExpoConfig = {
  expo: {
    icon?: string;
    android?: {
      adaptiveIcon?: {
        foregroundImage?: string;
        backgroundColor?: string;
      };
    };
  };
};

function pngHeader(relativePath: string) {
  const bytes = readFileSync(resolve(relativePath));
  expect(bytes.subarray(0, 8)).toEqual(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  );
  return {
    width: bytes.readUInt32BE(16),
    height: bytes.readUInt32BE(20),
    colorType: bytes[25],
  };
}

describe('launcher branding', () => {
  test('keeps the source artwork and configures an alpha-capable adaptive icon', () => {
    const config = JSON.parse(readFileSync(resolve('app.json'), 'utf8')) as ExpoConfig;
    const source = pngHeader('assets/branding/spotterai-logo-source.png');
    const foreground = pngHeader('assets/branding/spotterai-icon-foreground.png');

    expect(source.width).toBe(source.height);
    expect(foreground).toMatchObject({
      width: foreground.height,
      colorType: 6,
    });
    expect(foreground.width).toBeGreaterThanOrEqual(1024);
    expect(config.expo.icon).toBe('./assets/branding/spotterai-icon-foreground.png');
    expect(config.expo.android?.adaptiveIcon).toEqual({
      foregroundImage: './assets/branding/spotterai-icon-foreground.png',
      backgroundColor: '#F6E4C6',
    });
  });
});
