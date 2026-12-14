// Type shim for the shared test files: they import from `bun:test` so
// `bun test` runs them natively. At runtime, `bun test` resolves the real
// module and vitest aliases `bun:test` to src/test/bun-test-shim.ts.
// This declaration only exists to satisfy `tsc --noEmit`.
declare module 'bun:test' {
  export {
    describe,
    it,
    test,
    expect,
    beforeEach,
    afterEach,
    beforeAll,
    afterAll,
    vi
  } from 'vitest';
}