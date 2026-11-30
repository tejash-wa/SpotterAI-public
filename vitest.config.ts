import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'workers/**/*.test.ts', 'web/src/**/*.test.ts'],
    coverage: {
      reporter: ['text', 'json-summary'],
    },
  },
});

