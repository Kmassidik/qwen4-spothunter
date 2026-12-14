/**
 * Lets the shared test files (written against `bun:test`) run under vitest:
 * vitest aliases `bun:test` to this shim, which re-exports vitest's API.
 * `bun test` resolves the real `bun:test` module and never sees this file.
 */
export { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll, test } from 'vitest';