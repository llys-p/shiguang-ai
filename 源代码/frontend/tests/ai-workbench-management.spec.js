const { test, expect } = require('@playwright/test')

test('确认冰箱和偏好变更后，下一轮 AI 请求读取最新数据', async ({ page }) => {
  const requests = []
  page.on('request', request => {
    if (request.url().endsWith('/api/ai/workbench')) requests.push(request.postDataJSON())
  })
  await page.goto('/index.html#/pages/ai-workbench')
  const input = page.locator('.input textarea:visible')

  await input.fill('冰箱现有300克豆腐')
  await page.getByText('发送', { exact: true }).click()
  await expect(page.locator('.inventory')).toBeVisible({ timeout: 30000 })
  await expect(page.locator('.inventory')).toContainText('300g')
  await page.locator('.confirm-btn').last().click()
  await expect(page.locator('.confirm-label').last()).toHaveText('已执行')

  await input.fill('以后少推荐鸡蛋')
  await page.getByText('发送', { exact: true }).click()
  await expect(page.locator('.preferences')).toBeVisible({ timeout: 30000 })
  await page.locator('.confirm-btn').last().click()
  await expect(page.locator('.confirm-label').last()).toHaveText('已执行')

  await input.fill('推荐晚餐')
  await page.getByText('发送', { exact: true }).click()
  await expect.poll(() => requests.length).toBe(3)
  expect(requests[2].context.stockGrams['4']).toBe(300)
  expect(requests[2].context.dislikedIngredients).toContain(2)
})

test('先设定阶段减脂目标，下一轮独立提问继续使用该目标', async ({ page }) => {
  const requests = []
  page.on('request', request => {
    if (request.url().endsWith('/api/ai/workbench')) requests.push(request.postDataJSON())
  })
  await page.goto('/index.html#/pages/ai-workbench')
  const input = page.locator('.input textarea:visible')
  await input.fill('接下来一周我要减脂')
  await page.getByText('发送', { exact: true }).click()
  await expect(page.locator('.goal-preview')).toBeVisible({ timeout: 30000 })
  await page.locator('.confirm-btn').last().click()
  await expect(page.locator('.confirm-label').last()).toHaveText('已执行')
  await input.fill('今晚吃什么？')
  await page.getByText('发送', { exact: true }).click()
  await expect.poll(() => requests.length).toBe(2)
  expect(requests[0].context.tools).toBeUndefined()
  expect(requests[1].context.goal).toBe('WEIGHT')
  await page.goto('/index.html#/pages/goal')
  await page.reload()
  await expect(page.getByText('当前生效：体重管理（阶段目标优先于长期目标）')).toBeVisible()
})
