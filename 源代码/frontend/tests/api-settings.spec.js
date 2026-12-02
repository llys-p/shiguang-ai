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

  await page.goto('/index.html#/pages/api-settings')
  await page.locator('uni-button.secondary').filter({ hasText: '清除本机 Key' }).click()
  await expect(page.getByText('尚未填写 Key')).toBeVisible()
  await page.goto('/index.html#/pages/ai-meal')
  await expect(page.getByText('规则推荐模式')).toBeVisible()
})
