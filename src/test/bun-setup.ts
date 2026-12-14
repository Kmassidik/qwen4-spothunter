// Preload for `bun test`: sets up a DOM environment (happy-dom) so React
// component tests run under Bun's native test runner.
//
// The DOM is created lazily per test file via a top-level side effect here;
// Bun evaluates this preload in each test file's scope.
import { GlobalRegistrator } from '@happy-dom/global-registrator';

// Seed an http:// origin: happy-dom's default location is about:blank, and
// history.replaceState silently no-ops against it, which would break tests
// that set up share-target query strings via replaceState.
GlobalRegistrator.register({ url: 'http://localhost/' });

// maplibre-gl calls window.URL.createObjectURL at import time; happy-dom lacks it.
if (typeof window !== 'undefined' && typeof window.URL?.createObjectURL !== 'function') {
  Object.defineProperty(window.URL, 'createObjectURL', { value: () => 'blob:stub', configurable: true });
}

// happy-dom lacks matchMedia; stub minimally so component code does not crash on import.
if (!window.matchMedia) {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addListener: () => undefined,
    removeListener: () => undefined,
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    dispatchEvent: () => false
  })) as unknown as typeof window.matchMedia;
}