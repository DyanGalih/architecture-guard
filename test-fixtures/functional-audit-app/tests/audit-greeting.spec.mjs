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

test('valid name shows the greeting', async ({ page }) => {
  const dynamicName = `User-${randomUUID().slice(0, 8)}`;
  await page.goto(baseUrl);
  await page.getByLabel('Your name').pressSequentially(dynamicName);
  await page.getByRole('button', { name: 'Greet' }).click();
  await expect(page.getByRole('heading', { name: `Hello, ${dynamicName}!` })).toBeVisible();
});

test('empty name shows the validation error', async ({ page }) => {
  await page.goto(baseUrl);
  await page.getByRole('button', { name: 'Greet' }).click();
  await expect(page.getByText('Name is required')).toBeVisible();
});

test('api greeting returns JSON for a valid name', async ({ request }) => {
  const dynamicName = `Api-${randomUUID().slice(0, 8)}`;
  const response = await request.get(`${baseUrl}/api/greet?name=${encodeURIComponent(dynamicName)}`);
  expect(response.status()).toBe(200);
  expect(await response.json()).toEqual({ greeting: `Hello, ${dynamicName}!` });
});

test('api greeting rejects an empty name', async ({ request }) => {
  const response = await request.get(`${baseUrl}/api/greet?name=`);
  expect(response.status()).toBe(400);
  expect(await response.json()).toEqual({ error: 'Name is required' });
});

test('unknown path returns a JSON not-found error', async ({ request }) => {
  const response = await request.get(`${baseUrl}/api/missing-path`);
  expect(response.status()).toBe(404);
  expect(await response.json()).toEqual({ error: 'Not found' });
});
