// @vitest-environment jsdom
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import 'fake-indexeddb/auto';
import App from '../App';

let dbCounter = 0;

// Unmount every rendered App between tests. Without this, the previous
// test's async boot (openStore → setSpots/setStore) can still be in flight
// when the next test mounts, and its stale state updates land in the new
// render, clobbering freshly added spots.
beforeEach(() => {
  cleanup();
});

/**
 * Integration: the App component wired to a real (fake-indexeddb) store.
 * Covers the add → list → tag flow (Slice 1 + 3) without the map (WebGL).
 * Each test gets a fresh IndexedDB name so no cross-test state or blocked
 * deletes can occur.
 */
function renderApp() {
  dbCounter += 1;
  (globalThis as Record<string, unknown>).process = { env: { VITE_DB_NAME: `spothunter-test-${dbCounter}` } };
  return render(<App />);
}

describe('App component flow', () => {
  it('shows the empty hint on first load', async () => {
    renderApp();
    await waitFor(() => {
      expect(screen.getByTestId('empty-hint')).toBeTruthy();
    });
  });

  it('adds a spot via the form and it appears in the list', async () => {
    renderApp();
    await waitFor(() => expect(screen.getByTestId('empty-hint')).toBeTruthy());

    fireEvent.click(screen.getByText('+ Add spot'));
    fireEvent.change(screen.getByTestId('spot-name'), { target: { value: 'Ramen King' } });
    fireEvent.change(screen.getByTestId('spot-address'), { target: { value: 'Shibuya' } });
    fireEvent.change(screen.getByTestId('spot-dish'), { target: { value: '30-cheese ramen' } });
    fireEvent.click(screen.getByTestId('spot-save'));

    await waitFor(() => {
      expect(screen.getByText('Ramen King')).toBeTruthy();
    });
    expect(screen.getByText('wishlist')).toBeTruthy();
  });

  it('toggles a spot to tried from the list', async () => {
    renderApp();
    await waitFor(() => expect(screen.getByTestId('empty-hint')).toBeTruthy());

    fireEvent.click(screen.getByText('+ Add spot'));
    fireEvent.change(screen.getByTestId('spot-name'), { target: { value: 'Tacos El Loco' } });
    fireEvent.click(screen.getByTestId('spot-save'));
    await waitFor(() => expect(screen.getByText('Tacos El Loco')).toBeTruthy());

    fireEvent.click(screen.getByText('Mark tried'));

    await waitFor(() => {
      expect(screen.getByText('tried')).toBeTruthy();
    });
  });

  it('filters the list by status', async () => {
    renderApp();
    await waitFor(() => expect(screen.getByTestId('empty-hint')).toBeTruthy());

    // Add two spots.
    fireEvent.click(screen.getByText('+ Add spot'));
    fireEvent.change(screen.getByTestId('spot-name'), { target: { value: 'Place A' } });
    fireEvent.click(screen.getByTestId('spot-save'));
    await waitFor(() => expect(screen.getByText('Place A')).toBeTruthy());

    fireEvent.click(screen.getByText('+ Add spot'));
    fireEvent.change(screen.getByTestId('spot-name'), { target: { value: 'Place B' } });
    fireEvent.click(screen.getByTestId('spot-save'));
    await waitFor(() => expect(screen.getByText('Place B')).toBeTruthy());

    // Mark B tried, then filter to wishlist only.
    const items = screen.getAllByTestId('spot-item');
    const bItem = items.find((el) => el.textContent?.includes('Place B'));
    fireEvent.click(within(bItem!).getByText('Mark tried'));
    await waitFor(() => expect(screen.getByText('tried')).toBeTruthy());

    fireEvent.change(screen.getByTestId('status-filter'), { target: { value: 'wishlist' } });
    await waitFor(() => {
      expect(screen.getByText('Place A')).toBeTruthy();
    });
    expect(screen.queryByText('Place B')).toBeNull();
  });

  it('opens the add form pre-filled from a share-target URL', async () => {
    // Set the query string BEFORE mounting: App reads share params on mount.
    window.history.replaceState({}, '', '/?url=https%3A%2F%2Fwww.tiktok.com%2F%40food%2Fvideo%2F1&title=Viral%20ramen');
    dbCounter += 1;
    (globalThis as Record<string, unknown>).process = { env: { VITE_DB_NAME: `spothunter-test-${dbCounter}` } };
    render(<App />);
    await waitFor(() => {
      const urlInput = screen.getByTestId('spot-url') as HTMLInputElement;
      expect(urlInput.value).toBe('https://www.tiktok.com/@food/video/1');
    });
    expect((screen.getByTestId('spot-name') as HTMLInputElement).value).toBe('Viral ramen');
  });
});