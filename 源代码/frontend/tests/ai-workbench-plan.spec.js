const { test, expect } = require('@playwright/test')

test('工作台草案确认后，明天三餐与采购缺口在计划页可见', async ({ page }) => {
  await page.goto('/index.html#/pages/ai-workbench')
  await page.locator('.input textarea:visible').fill('帮我安排明天三餐，优先用冰箱食材')
  await page.getByText('发送', { exact: true }).click()
  await expect(page.getByText('计划草案', { exact: true })).toBeVisible({ timeout: 30000 })
  await expect(page.locator('.plan-preview .meal')).toHaveCount(5)
  await expect(page.locator('.shopping')).toBeVisible()
  await page.locator('.confirm-btn').click()
  await expect(page.locator('.confirm-label')).toHaveText('已执行')

  const tomorrow = await page.evaluate(() => {
    const date = new Date()
    date.setDate(date.getDate() + 1)
    return date.toLocaleDateString('sv-SE')
  })
  await page.goto(`/index.html#/pages/plan?date=${tomorrow}`)
  await page.reload()
  await expect(page.locator('.entry')).toHaveCount(5)
  await expect(page.locator('.week-card .metric').first()).toHaveText('5')
  await expect(page.locator('.week-card .metric').nth(2)).not.toHaveText('0')
})

test('未来七天的 35 道菜先预览，再一次确认写入', async ({ page }) => {
  await page.goto('/index.html#/pages/ai-workbench')
  await page.locator('.input textarea:visible').fill('帮我安排未来七天饮食计划')
  await page.getByText('发送', { exact: true }).click()
  await expect(page.locator('.plan-preview .date-chip')).toHaveCount(7, { timeout: 30000 })
  await expect(page.locator('.plan-preview .meal')).toHaveCount(5)
  await page.locator('.confirm-btn').click()
  await expect(page.locator('.confirm-label')).toHaveText('已执行', { timeout: 30000 })
  const count = await page.evaluate(() => {
    const saved = JSON.parse(localStorage.getItem('sg.mealPlan') || '{}').data
    return Array.isArray(saved) ? saved.length : -1
  })
  expect(count).toBe(35)
})

test('对话确认后只移除指定午餐，并把晚餐换成指定菜谱', async ({ page }) => {
  await page.goto('/index.html#/pages/ai-workbench')
  const input = page.locator('.input textarea:visible')
  async function ask(message) {
    const previous = await page.locator('.confirm-btn').count()
    await input.fill(message)
    await page.getByText('发送', { exact: true }).click()
    await expect(page.locator('.confirm-btn')).toHaveCount(previous + 1, { timeout: 30000 })
    await expect(page.locator('.confirm-label').last()).toHaveText('待你确认')
  }
  async function confirm() {
    await page.locator('.confirm-btn').last().click()
    await expect(page.locator('.confirm-label').last()).toHaveText('已执行')
  }
  await ask('安排明天三餐')
  await confirm()
  await ask('明天午餐不在家吃，帮我取消这餐')
  await confirm()
  await ask('把明天晚餐换成手撕卷心菜')
  await expect(page.locator('.confirm-copy').last()).toContainText('替换为“手撕卷心菜”')
  await confirm()

  const tomorrow = await page.evaluate(() => {
    const date = new Date()
    date.setDate(date.getDate() + 1)
    return date.toLocaleDateString('sv-SE')
  })
  await page.goto(`/index.html#/pages/plan?date=${tomorrow}`)
  await page.reload()
  await expect(page.locator('.entry')).toHaveCount(2)
  await expect(page.locator('.meal-card').filter({ hasText: '午餐' })).toContainText('待安排')
  await expect(page.locator('.meal-card').filter({ hasText: '晚餐' })).toContainText('手撕卷心菜')
})
