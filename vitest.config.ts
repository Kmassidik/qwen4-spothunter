import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
    // The test files are written against `bun:test` (for `bun test`);
    // alias it to vitest's API so both runners share one suite.
    alias: {
      'bun:test': new URL('./src/test/bun-test-shim.ts', import.meta.url).pathname
    }
  }
});