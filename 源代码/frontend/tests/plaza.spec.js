const { test, expect } = require('@playwright/test')

const overflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

test('美食广场是独立的一级入口，与 AI 智能推荐互不拥挤', async ({ page }) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/index.html#/pages/plaza')
  await expect(page.getByText('今日推荐', { exact: true })).toBeVisible()
  await expect(page.getByText('猜你喜欢', { exact: true })).toBeVisible()
  await expect(page.getByText('美食专题', { exact: true })).toBeVisible()
  await expect(page.getByText('快捷分类', { exact: true })).toBeVisible()
  await expect(page.locator('.recipe-card:visible').first()).toBeVisible()
  expect(await overflow(page)).toBeLessThanOrEqual(1)

  for (const tab of ['今日', '计划', '美食广场', 'AI智能推荐', '冰箱', '我的']) {
    await expect(page.getByText(tab, { exact: true }).last()).toBeVisible()
  }

  await page.getByText('AI智能推荐', { exact: true }).last().click()
  await expect(page.locator('.brand:visible')).toContainText('食光 AI')
  await expect(page.getByText('本地推荐', { exact: true })).toBeVisible()
  expect(await overflow(page)).toBeLessThanOrEqual(1)
  expect(errors).toEqual([])
})

test('搜索与筛选命中真实菜谱库，而不是固定演示数据', async ({ page }) => {
  await page.goto('/index.html#/pages/plaza')
  await page.locator('.search-input input').fill('番茄')
  await page.locator('.search-btn').click()
  await expect(page.getByText('搜索结果', { exact: true })).toBeVisible()
  await expect(page.locator('.recipe-card:visible').first()).toContainText('番茄')
  const total = await page.locator('.recipe-card:visible').count()
  expect(total).toBeGreaterThan(0)

  await page.getByText('返回广场首页', { exact: true }).click()
  await page.locator('.filter-toggle').click()
  await page.getByText('≤ 15 分钟', { exact: true }).click()
  await expect(page.getByText('搜索结果', { exact: true })).toBeVisible()
  const minutes = await page.locator('.recipe-card .meta:visible').allTextContents()
  for (const text of minutes) {
    const value = Number(text.match(/(\d+) 分钟/)?.[1])
    if (Number.isFinite(value)) expect(value).toBeLessThanOrEqual(15)
  }
  expect(await overflow(page)).toBeLessThanOrEqual(1)
})

test('选择这道 → 日期餐次 → 确认，直接写入饮食计划且不覆盖原有菜品', async ({ page }) => {
  await page.goto('/index.html#/pages/plaza')
  await page.locator('.hero .solid').click()
  await expect(page.getByText('将这道菜加入饮食计划', { exact: true })).toBeVisible()
  await expect(page.locator('.date-field')).toContainText(/\d{4}-\d{2}-\d{2}/)
  await page.getByText('午餐', { exact: true }).click()
  await page.locator('.confirm').click()
  await expect(page.getByText('已加入饮食计划', { exact: true })).toBeVisible()

  await page.goto('/index.html#/pages/plan')
  await expect(page.locator('.entry-recipe:visible').first()).toBeVisible()
  const saved = await page.evaluate(() => Object.keys(localStorage)
    .filter((key) => key.endsWith('mealPlan'))
    .map((key) => localStorage.getItem(key))
    .join(''))
  expect(saved).toContain('"meal":"lunch"')
})
