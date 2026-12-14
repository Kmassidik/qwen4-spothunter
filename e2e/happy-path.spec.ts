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
  await page.goto('/');

  // Empty state on first load.
  await expect(page.getByTestId('empty-hint')).toBeVisible();

  // Open the add form and fill it in.
  await page.getByRole('button', { name: '+ Add spot' }).click();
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

  // Reload: the spot persists (IndexedDB), still tagged tried.
  await page.reload();
  await expect(page.getByText('Ichiran Ramen')).toBeVisible();
  await expect(page.locator('.spot-item').getByText('tried')).toBeVisible();

  // Filter to wishlist: the tried spot is hidden.
  await page.getByTestId('status-filter').selectOption('wishlist');
  await expect(page.getByText('Ichiran Ramen')).toHaveCount(0);
});

test('paste-link bridge pre-fills the add form', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('empty-hint')).toBeVisible();

  // Paste a link with surrounding text into the bridge input.
  await page.getByTestId('paste-link').fill('found this https://www.tiktok.com/@ramenking/video/7422 cool');
  await page.getByRole('button', { name: 'Use link' }).click();

  // The add form opens pre-filled with the extracted URL.
  await expect(page.getByTestId('spot-form')).toBeVisible();
  await expect(page.getByTestId('spot-url')).toHaveValue('https://www.tiktok.com/@ramenking/video/7422');
});

test('export downloads a JSON file with the spots', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('empty-hint')).toBeVisible();

  await page.getByRole('button', { name: '+ Add spot' }).click();
  await page.getByTestId('spot-name').fill('Export test spot');
  await page.getByTestId('spot-save').click();
  await expect(page.getByText('Export test spot')).toBeVisible();

  const downloadPromise = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Export JSON' }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/spothunter.*\.json/);
});