import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { createFixtureServer } from '../server.mjs';

let server;
let baseUrl;

test.beforeAll(async () => {
  server = createFixtureServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

test.afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
});

test('valid name shows a greeting', async ({ page }) => {
  const dynamicName = `User-${randomUUID().slice(0, 8)}`;
  await page.goto(baseUrl);
  await page.getByLabel('Your name').pressSequentially(dynamicName);
  await page.getByRole('button', { name: 'Greet' }).click();
  await expect(page.getByRole('heading', { name: `Hello, ${dynamicName}!` })).toBeVisible();
});

test('missing name shows a validation error', async ({ page }) => {
  await page.goto(baseUrl);
  await page.getByRole('button', { name: 'Greet' }).click();
  await expect(page.getByText('Name is required')).toBeVisible();
});
