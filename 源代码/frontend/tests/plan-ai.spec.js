const { test, expect } = require('@playwright/test')

const todayISO = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth() + 1).padStart(2, '0'), String(d.getDate()).padStart(2, '0')].join('-') }

function seedDinner() {
  const now = new Date()
  const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-')
  const detail = {
    dish: { id: 4, title: '西葫芦炒蛋', minutes: 15, intro: '清爽家常' },
    servings: 2,
    ingredients: [{ id: 2, name: '鸡蛋', grams: 200 }, { id: 3, name: '西葫芦', grams: 300 }],
    tools: [{ id: 1, name: '炒锅' }],
    steps: ['备菜', '炒熟'],
  }
  localStorage.setItem('sg.mealPlan', JSON.stringify({
    type: 'object',
    data: [{ key: date + '-dinner', date, meal: 'dinner', detail }],
  }))
}

test('AI 安排本周只填数据库菜谱，冰箱能据此算出采购缺口', async ({ page }) => {
  await page.goto('/index.html#/pages/plan')
  await page.getByText('AI 安排本周', { exact: true }).click()
  await expect(page.getByText(/已按「我」的目标.*规则排餐/)).toBeVisible({ timeout: 20000 })
  await expect(page.locator('.metric').first()).toHaveText('35')
  await expect(page.locator('.meal-card').filter({ hasText: '早餐' }).locator('.entry-title')).toContainText('油条豆浆早餐')
  await expect(page.locator('.metric').nth(2)).not.toHaveText('0')

  await page.getByText('查看本周食材需求与采购清单').click()
  await expect(page.getByText('采购清单', { exact: true })).toBeVisible()
  const buyRow = page.locator('.shop-row:visible').first()
  await expect(buyRow).toBeVisible()
  const stockBefore = Number(await page.locator('.shelf-nav .metric').first().textContent())
  await buyRow.locator('.buy').click()
  await expect(page.locator('.shelf-nav .metric').first()).toHaveText(String(stockBefore + 1))
})

test('今日页按计划与真实记录区分状态，切角色后不沿用上一个角色的计划', async ({ page }) => {
  await page.addInitScript(seedDinner)
  await page.goto('/index.html#/pages/home')
  const dinner = page.locator('.meal-row:visible').filter({ hasText: '晚餐' })
  await expect(dinner.locator('.meal-status')).toHaveText('已安排')
  await expect(page.locator('.today-card .meta').first()).toHaveText('0/1 已吃')

  await page.goto('/index.html#/pages/plan?date=' + todayISO())
  await page.locator('.entry:visible').filter({ hasText: '西葫芦炒蛋' }).getByText('记吃', { exact: true }).click()
  await page.getByRole('textbox', { name: /例如 1 或 0.5/ }).fill('1')
  await page.getByText('OK', { exact: true }).click()
  await page.goto('/index.html#/pages/home')
  await expect(page.locator('.meal-row:visible').filter({ hasText: '晚餐' }).locator('.meal-status')).toHaveText('已记录')
  await expect(page.locator('.today-card .meta').first()).toHaveText('1/1 已吃')

  // 新角色不继承「我」的计划
  await page.goto('/index.html#/pages/roles')
  await page.locator('.create-card input').fill('室友')
  await page.getByText('创建并切换到新角色', { exact: true }).click()
  await page.goto('/index.html#/pages/home')
  await expect(page.locator('.hero')).toContainText('当前角色：室友')
  await expect(page.locator('.meal-row:visible').filter({ hasText: '晚餐' }).locator('.meal-status')).toHaveText('待安排')
  await expect(page.locator('.today-card .meta').first()).toHaveText('还没安排')
  await expect(page.locator('.today-card .meal-status').filter({ hasText: '待安排' })).toHaveCount(3)
})

test('一天自动排餐会为已有一道菜的晚餐补第二道，并保留原菜', async ({ page }) => {
  await page.addInitScript(seedDinner)
  await page.goto('/index.html#/pages/plan?date=' + todayISO())
  await page.getByText('AI 安排这一天', { exact: true }).click()
  await expect(page.locator('.entry')).toHaveCount(5, { timeout: 20000 })
  const dinner = page.locator('.meal-card').filter({ hasText: '晚餐' })
  await expect(dinner.locator('.entry')).toHaveCount(2)
  await expect(dinner.getByText('西葫芦炒蛋', { exact: false })).toBeVisible()
  const titles = await dinner.locator('.entry-title').allTextContents()
  expect(new Set(titles).size).toBe(2)
})
