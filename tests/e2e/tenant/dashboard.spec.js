import { expect, test } from '@playwright/test';

test('tenant dashboard loads for an authenticated user @smoke', async ({ page }) => {
    await page.goto('/dashboard', { waitUntil: 'domcontentloaded' });

    await expect(page.getByRole('heading', { name: 'Your shop at a glance.' })).toBeVisible();
    await expect(page.getByText('Active products')).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Recent orders' })).toBeVisible();
});
