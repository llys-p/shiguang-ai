const { test, expect } = require('@playwright/test')

test('API 设置只保存在当前设备并使 AI 请求带上 Key', async ({ page }) => {
  const key = 'sk-example-device-key-12345'
  await page.goto('/index.html#/pages/personal')
  await page.locator('.link-row').filter({ hasText: 'API 设置' }).click()
  await expect(page.locator('.heading:visible')).toHaveText('API 设置')
  await page.locator('.key-input input').fill(key)
  await page.locator('uni-button.primary').click()
  await expect(page.getByText('已在本机填写 Key')).toBeVisible()

  const requestPromise = page.waitForRequest(request => request.url().endsWith('/api/ai/status'))
  await page.goto('/index.html#/pages/ai-meal')
  const request = await requestPromise
  expect(request.headers()['x-shiguang-ai-key']).toBe(key)
  await expect(page.getByText('已配置 DeepSeek')).toBeVisible()

  await page.route('**/api/food-recognition', async route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ foods: [{ name: '米饭', grams: 150, group: 'STAPLE', confidence: 0.8 }], estimated: true }),
  }))
  await page.goto('/index.html#/pages/record')
  const chooserPromise = page.waitForEvent('filechooser')
  await page.getByText('拍照识别食物（AI 草案）', { exact: true }).click()
  const chooser = await chooserPromise
  const photoRequest = page.waitForRequest(request => request.url().endsWith('/api/food-recognition'))
  await chooser.setFiles({ name: 'food.png', mimeType: 'image/png', buffer: Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/2uoAAAAASUVORK5CYII=', 'base64') })
  expect((await photoRequest).headers()['x-shiguang-ai-key']).toBe(key)
  await expect(page.getByText('识别结果草案', { exact: true })).toBeVisible()

  await page.goto('/index.html#/pages/api-settings')
  await page.locator('uni-button.secondary').filter({ hasText: '清除本机 Key' }).click()
  await expect(page.getByText('尚未填写 Key')).toBeVisible()
  await page.goto('/index.html#/pages/ai-meal')
  await expect(page.getByText('规则推荐模式')).toBeVisible()
})
