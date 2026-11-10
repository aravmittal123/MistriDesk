import { expect, test } from '@playwright/test';

test('stopping recording automatically transcribes and fills the job without saving it', async ({ page, context }) => {
  await context.grantPermissions(['microphone']);
  let transcriptions = 0, extractions = 0;
  await page.route('**/api/v1/voice/transcribe', async route => {
    transcriptions++;
    expect(route.request().postDataBuffer()?.includes(Buffer.from('recording.wav'))).toBeTruthy();
    await route.fulfill({ json: { transcript: 'Ramesh Lenovo fan repair, parts 3200 labour 400' } });
  });
  await page.route('**/api/v1/voice/extract', async route => {
    extractions++;
    await route.fulfill({ json: { fields: { customer_name: 'Ramesh', brand: 'Lenovo',
      issues: ['Fan not working'], tasks: ['Replace fan'], parts_total: '3200', labour_total: '400' },
      warnings: ['Confirm the delivery date and repair duration.'] } });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'New workshop? Create an account' }).click();
  await page.getByLabel('Your name').fill('Voice test owner');
  await page.getByLabel('Workshop name', { exact: true }).fill('Voice test workshop');
  await page.getByLabel('Email').fill(`voice-${Date.now()}@example.test`);
  await page.getByLabel('Password').fill('voice test password 42');
  await page.getByRole('button', { name: 'Create workshop', exact: true }).click();
  await page.getByRole('button', { name: 'Create Manual Job' }).click();
  await expect(page.getByText('Use Sample Transcript')).toHaveCount(0);
  await page.getByRole('button', { name: 'Record repair', exact: true }).click();
  await page.waitForTimeout(1200);
  await page.getByRole('button', { name: /Stop recording/ }).click();
  await expect(page.getByLabel('Customer name', { exact: true })).toHaveValue('Ramesh');
  await expect(page.getByLabel('Parts cost', { exact: true })).toHaveValue('3200');
  expect(transcriptions).toBe(1); expect(extractions).toBe(1);
  expect(await (await page.request.get('/api/v1/jobs')).json()).toEqual([]);
  await page.screenshot({ path: 'test-results/voice-desktop.png', fullPage: true });
  await page.setViewportSize({ width: 375, height: 812 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBeTruthy();
  await page.screenshot({ path: 'test-results/voice-mobile.png', fullPage: true });
});
