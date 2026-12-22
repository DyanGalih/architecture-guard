import { defineConfig } from '@playwright/test';

const ciSignals = ['CI', 'CONTINUOUS_INTEGRATION', 'BUILD_NUMBER', 'GITHUB_ACTIONS', 'GITLAB_CI', 'JENKINS_URL', 'TF_BUILD'];

function observationDelay() {
  const value = process.env.E2E_OBSERVE_SLOWMO;
  if (value === undefined) return undefined;
  if (!/^[1-9]\d*$/.test(value)) {
    throw new Error('E2E_OBSERVE_SLOWMO must be a positive whole number of milliseconds');
  }
  const signal = ciSignals.find(name => process.env[name]);
  if (signal) throw new Error(`E2E_OBSERVE_SLOWMO is not allowed in CI (${signal} is set)`);
  return Number(value);
}

const slowMo = observationDelay();

export default defineConfig({
  testDir: './tests',
  timeout: 30000,
  use: {
    headless: true,
    ...(slowMo && { launchOptions: { slowMo } }),
  },
});
