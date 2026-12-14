import { describe, it, expect, beforeEach } from 'bun:test';
import { render, screen, fireEvent, waitFor, within, cleanup } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { MotionConfig } from 'motion/react';
import 'fake-indexeddb/auto';
import App from '../App';

/**
 * MotionConfig skipAnimations: happy-dom's WAAPI cancel() rejects its
 * Animation promise, which makes AnimatePresence exit animations never
 * complete — removed items linger in the DOM and unhandled AbortErrors
 * leak between tests. Skipping animations makes state changes instant,
 * which is what these integration tests actually assert. The browser
 * keeps real springs; this only affects the test harness.
 */
function AppWithMotion({ dbName }: { dbName: string }) {
  return (
    <MotionConfig skipAnimations>
      <App dbName={dbName} />
    </MotionConfig>
  );
}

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
 * deletes can occur. The DB name is injected directly (not via import.meta.env)
 * so the suite runs under both `bun test` and vitest.
 */
function renderApp() {
  dbCounter += 1;
  return render(
    <MemoryRouter initialEntries={['/app']}>
      <AppWithMotion dbName={`spothunter-test-${dbCounter}`} />
    </MemoryRouter>
  );
}

describe('App component flow', () => {
  it('shows the discover empty state on first load', async () => {
    renderApp();
    await waitFor(() => {
      expect(screen.getByTestId('discover-empty')).toBeTruthy();
    });
  });

  it('adds a spot via the form and it appears in the Saved tab', async () => {
    renderApp();
    await waitFor(() => expect(screen.getByTestId('discover-empty')).toBeTruthy());

    fireEvent.click(screen.getByTestId('tab-saved'));
    fireEvent.click(screen.getByTestId('add-spot-btn'));
    fireEvent.change(screen.getByTestId('spot-name'), { target: { value: 'Ramen King' } });
    fireEvent.change(screen.getByTestId('spot-address'), { target: { value: 'Shibuya' } });
    fireEvent.change(screen.getByTestId('spot-dish'), { target: { value: '30-cheese ramen' } });
    fireEvent.click(screen.getByTestId('spot-save'));

    await waitFor(() => {
      expect(within(screen.getByTestId('spot-list')).getByText('Ramen King')).toBeTruthy();
    });
    expect(within(screen.getByTestId('spot-list')).getByText('wishlist')).toBeTruthy();
  });

  it('toggles a spot to tried from the list', async () => {
    renderApp();
    await waitFor(() => expect(screen.getByTestId('discover-empty')).toBeTruthy());

    fireEvent.click(screen.getByTestId('tab-saved'));
    fireEvent.click(screen.getByTestId('add-spot-btn'));
    fireEvent.change(screen.getByTestId('spot-name'), { target: { value: 'Tacos El Loco' } });
    fireEvent.click(screen.getByTestId('spot-save'));
    await waitFor(() => expect(within(screen.getByTestId('spot-list')).getByText('Tacos El Loco')).toBeTruthy());

    fireEvent.click(screen.getByText('Mark tried'));

    await waitFor(() => {
      expect(screen.getByText('tried')).toBeTruthy();
    });
  });

  it('filters the list by status', async () => {
    renderApp();
    await waitFor(() => expect(screen.getByTestId('discover-empty')).toBeTruthy());

    fireEvent.click(screen.getByTestId('tab-saved'));

    // Add two spots.
    fireEvent.click(screen.getByTestId('add-spot-btn'));
    fireEvent.change(screen.getByTestId('spot-name'), { target: { value: 'Place A' } });
    fireEvent.click(screen.getByTestId('spot-save'));
    await waitFor(() => expect(within(screen.getByTestId('spot-list')).getByText('Place A')).toBeTruthy());

    fireEvent.click(screen.getByTestId('add-spot-btn'));
    fireEvent.change(screen.getByTestId('spot-name'), { target: { value: 'Place B' } });
    fireEvent.click(screen.getByTestId('spot-save'));
    await waitFor(() => expect(within(screen.getByTestId('spot-list')).getByText('Place B')).toBeTruthy());

    // Mark B tried, then filter to wishlist only.
    const items = screen.getAllByTestId('spot-item');
    const bItem = items.find((el) => el.textContent?.includes('Place B'));
    fireEvent.click(within(bItem!).getByText('Mark tried'));
    await waitFor(() => expect(screen.getByText('tried')).toBeTruthy());

    fireEvent.change(screen.getByTestId('status-filter'), { target: { value: 'wishlist' } });
    await waitFor(() => {
      expect(within(screen.getByTestId('spot-list')).getByText('Place A')).toBeTruthy();
    });
    expect(within(screen.getByTestId('spot-list')).queryByText('Place B')).toBeNull();
  });

  it('one-tap captures from a share-target URL (no form)', async () => {
    // Set the query string BEFORE mounting: App reads share params on mount.
    window.history.replaceState({}, '', '/?url=https%3A%2F%2Fwww.tiktok.com%2F%40food%2Fvideo%2F1&title=Viral%20ramen');
    dbCounter += 1;
    render(
      <MemoryRouter initialEntries={['/app']}>
        <AppWithMotion dbName={`spothunter-test-${dbCounter}`} />
      </MemoryRouter>
    );
    // Quick capture saves immediately: the spot appears in the Saved tab, no form.
    await waitFor(() => {
      fireEvent.click(screen.getByTestId('tab-saved'));
      expect(within(screen.getByTestId('spot-list')).getByText('Viral ramen')).toBeTruthy();
    });
    expect(screen.queryByTestId('spot-form')).toBeNull();
    // The toast confirms the capture.
    await waitFor(() => {
      expect(screen.getByTestId('toast')).toBeTruthy();
    });
  });

  it('paste-link box saves immediately on Enter (quick capture)', async () => {
    renderApp();
    await waitFor(() => expect(screen.getByTestId('discover-empty')).toBeTruthy());

    fireEvent.change(screen.getByTestId('paste-link'), {
      target: { value: 'found this https://www.tiktok.com/@ramenking/video/7422 cool' }
    });
    fireEvent.keyDown(screen.getByTestId('paste-link'), { key: 'Enter' });

    await waitFor(() => {
      fireEvent.click(screen.getByTestId('tab-saved'));
      expect(within(screen.getByTestId('spot-list')).getByText('tiktok spot')).toBeTruthy();
    });
    expect(screen.queryByTestId('spot-form')).toBeNull();
  });

  it('sets a manual location and discovers around it (mocked Nominatim)', async () => {
    const realFetch = global.fetch;
    const calls: string[] = [];
    global.fetch = (async (input: RequestInfo | URL) => {
      const url = String(input);
      calls.push(url);
      const body = url.includes('amenity=')
        ? [{ place_id: 1, osm_type: 'node', osm_id: 42, lat: '-6.2349', lon: '106.9896', name: 'Mock Bar', type: 'bar', category: 'amenity', address: {} }]
        : [];
      return new Response(JSON.stringify(body), {
        status: 200,
        headers: { 'Content-Type': 'application/json' }
      });
    }) as typeof fetch;
    try {
      renderApp();
      await waitFor(() => expect(screen.getByTestId('discover-empty')).toBeTruthy());

      fireEvent.click(screen.getByTestId('manual-loc-btn'));
      fireEvent.change(screen.getByTestId('manual-lat'), { target: { value: '-6.2349' } });
      fireEvent.change(screen.getByTestId('manual-lng'), { target: { value: '106.9896' } });
      fireEvent.click(screen.getByTestId('manual-apply'));

      // Six amenity queries at Nominatim's 1 req/s policy: ~6-8s of real sleeps.
      await waitFor(
        () => {
          expect(within(screen.getByTestId('discover-results')).getByText('Mock Bar')).toBeTruthy();
        },
        { timeout: 30_000, interval: 1000 }
      );
      expect(calls.some((u) => u.includes('nominatim.openstreetmap.org') && u.includes('viewbox'))).toBe(true);
      expect(screen.getByTestId('location-label').textContent).toContain('-6.235');
    } finally {
      global.fetch = realFetch;
    }
  }, 60_000);

  it('rejects invalid manual coordinates', async () => {
    renderApp();
    await waitFor(() => expect(screen.getByTestId('discover-empty')).toBeTruthy());

    fireEvent.click(screen.getByTestId('manual-loc-btn'));
    fireEvent.change(screen.getByTestId('manual-lat'), { target: { value: '999' } });
    fireEvent.change(screen.getByTestId('manual-lng'), { target: { value: '106.9' } });
    fireEvent.click(screen.getByTestId('manual-apply'));

    await waitFor(() => {
      expect(screen.getByTestId('manual-error')).toBeTruthy();
    });
  });

  it('adds and removes a YouTube video note', async () => {
    renderApp();
    await waitFor(() => expect(screen.getByTestId('discover-empty')).toBeTruthy());

    fireEvent.click(screen.getByTestId('tab-youtube'));
    fireEvent.change(screen.getByTestId('yt-url'), {
      target: { value: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ' }
    });
    fireEvent.change(screen.getByTestId('yt-title'), { target: { value: 'Best ramen in town' } });
    fireEvent.change(screen.getByTestId('yt-notes'), { target: { value: 'Try the tsukemen' } });
    fireEvent.click(screen.getByTestId('add-video'));

    await waitFor(() => {
      expect(within(screen.getByTestId('video-list')).getByText('Best ramen in town')).toBeTruthy();
    });
    expect(screen.queryByTestId('yt-error')).toBeNull();

    // Remove it again.
    const item = screen.getByTestId('video-list').querySelector('[data-testid^="video-"]:not([data-testid="video-list"])');
    expect(item).not.toBeNull();
    const removeBtn = (item as HTMLElement).querySelector('button') as HTMLButtonElement;
    fireEvent.click(removeBtn);
    await waitFor(() => {
      expect(screen.getByTestId('video-count').textContent).toBe('0 saved');
    });
  });
});