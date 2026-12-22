import { expect, test } from '@playwright/test';

const signals = ['CI', 'CONTINUOUS_INTEGRATION', 'BUILD_NUMBER', 'GITHUB_ACTIONS', 'GITLAB_CI', 'JENKINS_URL', 'TF_BUILD'];
let loads = 0;

async function loadConfig(env) {
  const saved = { ...process.env };
  for (const name of [...signals, 'E2E_OBSERVE_SLOWMO']) delete process.env[name];
  Object.assign(process.env, env);
  try {
    // A new query makes Node evaluate the configuration again.
    return (await import(`../playwright.config.mjs?load=${++loads}`)).default;
  } finally {
    for (const name of [...signals, 'E2E_OBSERVE_SLOWMO']) delete process.env[name];
    Object.assign(process.env, saved);
  }
}

test('the viewing delay works locally', async () => {
  const config = await loadConfig({ E2E_OBSERVE_SLOWMO: '500' });
  expect(config.use.launchOptions.slowMo).toBe(500);
});

for (const signal of signals) {
  test(`the viewing delay is refused when ${signal} is set`, async () => {
    await expect(loadConfig({ E2E_OBSERVE_SLOWMO: '500', [signal]: 'True' })).rejects.toThrow(signal);
  });
}
