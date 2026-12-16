const { test, expect } = require('@playwright/test')

test('冰箱页显示库存，挑一餐时优先带入现有食材和数量', async ({ page }) => {
  await page.goto('/index.html')
  await page.evaluate(() => localStorage.setItem('sg.household', JSON.stringify({
    type: 'object', data: { stock: { 2: 200, 3: 200 }, cooked: [] },
  })))
  await page.goto('/index.html#/pages/pantry')
  await expect(page.getByText('我的库存 · 2 种')).toBeVisible()
  await page.goto('/index.html#/pages/select?pantry=1')
  await expect(page.getByText(/已选中冰箱食材/)).toBeVisible()
  await expect(page.locator('.chip.picked').filter({ hasText: '鸡蛋' })).toBeVisible()
  await expect(page.locator('.chip.picked').filter({ hasText: '西葫芦' })).toBeVisible()
  const submitted = page.waitForRequest(request => request.url().endsWith('/api/recommendations'))
  await page.getByText('查看推荐', { exact: true }).click()
  expect((await submitted).postDataJSON()).toMatchObject({
    ingredients: [2, 3], stockGrams: { 2: 200, 3: 200 },
  })
})

test('手边食材按类别查找，忌口可展开，AI 状态如实显示', async ({ page }) => {
  await page.route('**/api/ai/status', route => route.fulfill({ json: { configured: false, provider: '规则推荐' } }))
  await page.goto('/index.html')
  await page.goto('/index.html#/pages/select?pantry=1')
  await expect(page.getByText('蔬菜', { exact: true })).toBeVisible()
  await expect(page.getByText('蛋、豆、肉和海鲜', { exact: true })).toBeVisible()
  await expect(page.getByText('这餐忌口 · 已选 0 种', { exact: false })).toBeVisible()
  await page.getByLabel('展开或收起这餐忌口').click()
  await page.getByText('豆腐', { exact: true }).last().click()
  await expect(page.getByText('这餐忌口 · 已选 1 种', { exact: false })).toBeVisible()
  await page.locator('uni-input[aria-label="搜索手边食材"] input').fill('番茄')
  await expect(page.getByText('番茄', { exact: true }).first()).toBeVisible()
  await page.goto('/index.html#/pages/ai-meal')
  await expect(page.getByText('规则推荐模式', { exact: true })).toBeVisible()
  await expect(page.locator('.assistant-intro .status')).not.toHaveClass(/online/)
  await expect(page.getByText('AI 用冰箱搭配新做法', { exact: true })).toHaveAttribute('disabled', 'true')
  await expect(page.getByText('给我推荐', { exact: true })).toBeEnabled()
})
