import { test, expect } from '@playwright/test';

/**
 * E2E happy path (SPEC Slice 1 + 3):
 * add a spot manually → it appears in the list → tag it tried →
 * it shows as tried → survives a reload (IndexedDB persistence).
 *
 * Map tiles need network at runtime; the core flow does not touch the map,
 * so this suite passes fully offline.
 */
test('add a spot, tag it tried, and it persists across reload', async ({ page }) => {
  await page.goto('/app');

  // Discover tab is the default landing view.
  await expect(page.getByTestId('discover-empty')).toBeVisible();

  // Open the Saved tab, add a spot.
  await page.getByTestId('tab-saved').click();
  await expect(page.getByTestId('empty-hint')).toBeVisible();
  await page.getByTestId('add-spot-btn').click();
  await page.getByTestId('spot-name').fill('Ichiran Ramen');
  await page.getByTestId('spot-address').fill('12-1 Ramen Alley, Tokyo');
  await page.getByTestId('spot-dish').fill('the 30-cheese ramen');
  await page.getByTestId('spot-lat').fill('35.6812');
  await page.getByTestId('spot-lng').fill('139.7671');
  await page.getByTestId('spot-save').click();

  // The spot appears in the list as a wishlist entry.
  await expect(page.getByText('Ichiran Ramen')).toBeVisible();
  await expect(page.locator('.spot-item').getByText('wishlist')).toBeVisible();

  // Tag it tried from the list.
  await page.getByRole('button', { name: 'Mark tried' }).click();
  await expect(page.locator('.spot-item').getByText('tried')).toBeVisible();

  // Reload: the spot persists (IndexedDB); Saved tab remembers its filter? No —
  // the app boots on Discover, so switch back and check persistence.
  await page.reload();
  await page.getByTestId('tab-saved').click();
  await expect(page.getByText('Ichiran Ramen')).toBeVisible();
  await expect(page.locator('.spot-item').getByText('tried')).toBeVisible();

  // Filter to wishlist: the tried spot is hidden.
  await page.getByTestId('status-filter').selectOption('wishlist');
  await expect(page.getByText('Ichiran Ramen')).toHaveCount(0);
});

test('paste-link quick-captures a spot on Enter (one tap)', async ({ page }) => {
  await page.goto('/app');
  await expect(page.getByTestId('discover-empty')).toBeVisible();

  // Open the ⚡ capture toggle, paste a link with surrounding text, hit Enter.
  await page.getByTestId('paste-capture').click();
  await page.getByTestId('paste-link').fill('found this https://www.tiktok.com/@ramenking/video/7422 cool');
  await page.getByTestId('paste-link').press('Enter');

  // The spot is saved immediately — no form, just the Saved-tab list entry.
  await page.getByTestId('tab-saved').click();
  const spotName = page.locator('.spot-name', { hasText: 'tiktok spot' });
  await expect(spotName).toBeVisible();
  await expect(page.getByTestId('spot-form')).toBeHidden();
  // It persists across reload (quick capture is not a draft).
  await page.reload();
  await page.getByTestId('tab-saved').click();
  await expect(page.locator('.spot-name', { hasText: 'tiktok spot' })).toBeVisible();
});

test('the map-first layout renders sidebar and map', async ({ page }) => {
  await page.goto('/app');
  await expect(page.getByTestId('discover-empty')).toBeVisible();
  await expect(page.locator('.layout')).toBeVisible();
  await expect(page.getByTestId('sidebar')).toBeVisible();
  await expect(page.getByTestId('maparea')).toBeVisible();
});

test('share-target URL quick-captures on boot (Web Share Target flow)', async ({ page }) => {
  // This is the URL a phone's share sheet produces via the PWA manifest:
  // /app?name=<title>&url=<link>. The app captures it silently on boot.
  await page.goto(
    '/app?name=' +
      encodeURIComponent('Best ramen in Tokyo - TikTok') +
      '&url=' +
      encodeURIComponent('https://www.tiktok.com/@ramenking/video/7422')
  );
  await expect(page.getByTestId('discover-empty')).toBeVisible();

  // The spot is saved with the share title as its name.
  await page.getByTestId('tab-saved').click();
  await expect(page.locator('.spot-name', { hasText: 'Best ramen in Tokyo' })).toBeVisible();

  // The share params are stripped from the URL (refresh must not re-capture).
  await expect(page).toHaveURL(/\/app$/);
});