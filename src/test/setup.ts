import '@testing-library/dom';

// maplibre-gl calls window.URL.createObjectURL at import time; jsdom lacks it.
// Stub before any component imports maplibre-gl.
if (typeof window !== 'undefined' && typeof window.URL?.createObjectURL !== 'function') {
  Object.defineProperty(window.URL, 'createObjectURL', { value: () => 'blob:stub', configurable: true });
}

// jsdom lacks these browser APIs; stub minimally so component code does not crash on import.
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