import { randomUUID } from 'node:crypto';
import { test, expect } from '@playwright/test';
import { createFixtureServer } from '../server.mjs';

const signInCode = randomUUID();
let server;
let baseUrl;

const listen = async instance => {
  await new Promise(resolve => instance.listen(0, '127.0.0.1', resolve));
  return `http://127.0.0.1:${instance.address().port}`;
};

test.beforeAll(async () => {
  server = createFixtureServer({ signInCode });
  baseUrl = await listen(server);
});

test.afterAll(async () => {
  await new Promise(resolve => server.close(resolve));
});

test('valid code signs in by keyboard and the page never shows the code', async ({ page, context }) => {
  await page.goto(`${baseUrl}/account`);
  expect(await page.content()).not.toContain(signInCode);
  await page.getByLabel('Sign-in code').focus();
  await page.keyboard.type(signInCode);
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Signed in' })).toBeVisible();
  expect(page.url()).toBe(`${baseUrl}/account`);
  expect(await page.content()).not.toContain(signInCode);
  const [cookie] = await context.cookies();
  expect(cookie).toMatchObject({ httpOnly: true, sameSite: 'Strict' });
});

test('wrong code shows a linked error, does not echo the value, and does not sign in', async ({ page }) => {
  await page.goto(`${baseUrl}/account`);
  await page.getByLabel('Sign-in code').fill('wrong-code');
  const [response] = await Promise.all([
    page.waitForResponse(candidate => candidate.url().endsWith('/sign-in')),
    page.getByRole('button', { name: 'Sign in' }).click(),
  ]);
  expect(response.status()).toBe(401);
  await expect(page.getByLabel('Sign-in code')).toHaveAccessibleDescription('Code not recognised');
  expect(await page.content()).not.toContain('wrong-code');
  await page.goto(`${baseUrl}/account`);
  await expect(page.getByRole('heading', { name: 'Signed in' })).toHaveCount(0);
  await expect(page.getByLabel('Sign-in code')).toBeVisible();
});

test('sign-out ends the session and requires signing in again', async ({ page, context }) => {
  await page.goto(`${baseUrl}/account`);
  await page.getByLabel('Sign-in code').fill(signInCode);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.getByRole('heading', { name: 'Signed in' })).toBeVisible();
  const cookies = await context.cookies();
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByLabel('Sign-in code')).toBeVisible();
  await context.addCookies(cookies);
  await page.goto(`${baseUrl}/account`);
  await expect(page.getByLabel('Sign-in code')).toBeVisible();
});

test('an oversized sign-in body is rejected', async ({ request }) => {
  const response = await request.post(`${baseUrl}/sign-in`, { form: { code: 'x'.repeat(2000) } });
  expect(response.status()).toBe(413);
});

test('sign-in is unavailable when no code is configured', async ({ request }) => {
  const unconfigured = createFixtureServer({ signInCode: '' });
  const url = await listen(unconfigured);
  try {
    const response = await request.post(`${url}/sign-in`, { form: { code: '' } });
    expect(response.status()).toBe(503);
  } finally {
    await new Promise(resolve => unconfigured.close(resolve));
  }
});
