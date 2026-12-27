const { test, expect } = require('@playwright/test')

const overflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

test('美食广场是独立的一级入口，与 AI 智能推荐互不拥挤', async ({ page }) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/index.html#/pages/plaza')
  await expect(page.getByText('今日精选', { exact: true })).toBeVisible()
  await expect(page.getByText('猜你喜欢', { exact: true })).toBeVisible()
  await expect(page.getByText('美食专题', { exact: true })).toBeVisible()
  await expect(page.getByText('快捷分类', { exact: true })).toBeVisible()
  await expect(page.locator('.recipe-card:visible').first()).toBeVisible()
  expect(await overflow(page)).toBeLessThanOrEqual(1)

  for (const tab of ['今日', '计划', '美食广场', '冰箱', '我的']) {
    await expect(page.getByText(tab, { exact: true }).last()).toBeVisible()
  }

  await page.locator('.ai-float').click()
  await expect(page.getByText('小光 · 食光助手', { exact: true })).toBeVisible()
  await page.locator('.expand').click()
  await expect(page.locator('.brand:visible')).toContainText('小光')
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
  const filtered = page.waitForResponse(response => response.url().includes('/api/plaza/recipes?') &&
    response.url().includes('maxMinutes=15') && response.status() === 200)
  await page.getByText('≤ 15 分钟', { exact: true }).click()
  await filtered
  await expect(page.getByText('搜索结果', { exact: true })).toBeVisible()
  await expect(page.locator('.grid .recipe-card').first()).toBeVisible()
  const minutes = await page.locator('.grid .recipe-card .meta:visible').allTextContents()
  for (const text of minutes) {
    const value = Number(text.match(/(\d+) 分钟/)?.[1])
    if (Number.isFinite(value)) expect(value).toBeLessThanOrEqual(15)
  }
  expect(await overflow(page)).toBeLessThanOrEqual(1)
})

test('选择这道 → 日期餐次 → 确认，直接写入饮食计划且不覆盖原有菜品', async ({ page }) => {
  await page.goto('/index.html#/pages/plaza')
  await page.locator('.grid .recipe-card .solid').first().click()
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

test('广场与详情页、我的菜谱共用当前角色的收藏', async ({ page }) => {
  await page.goto('/index.html#/pages/plaza')
  const firstCard = page.locator('.grid .recipe-card').first()
  const title = await firstCard.locator('.title').innerText()
  await firstCard.getByLabel('收藏这道菜').click()
  await expect(firstCard.getByLabel('取消收藏')).toBeVisible()

  await firstCard.getByText('看做法', { exact: true }).click()
  await expect(page.getByText('取消收藏', { exact: true })).toBeVisible()
  await page.goto('/index.html#/pages/library')
  await expect(page.locator('.card').filter({ hasText: title })).toBeVisible()

  await page.locator('.card').filter({ hasText: title }).click()
  await page.getByText('取消收藏', { exact: true }).click()
  await expect(page.getByText('收藏菜谱', { exact: true })).toBeVisible()
  await page.goto('/index.html#/pages/plaza')
  await expect.poll(() => page.evaluate(async () => {
    const token = localStorage.getItem('sg.planGuestToken')
    const response = await fetch('/api/plaza/favorites', { headers: { Authorization: `Bearer ${token}` } })
    return (await response.json()).ids.length
  })).toBe(0)
  await page.goto('/index.html#/pages/library')
  await expect(page.locator('.card').filter({ hasText: title })).toHaveCount(0)
})

test('升级前在本机收藏的菜谱会进入角色收藏列表', async ({ page }) => {
  await page.goto('/index.html#/pages/home')
  const detail = await page.evaluate(() => fetch('/api/recipes/1?servings=2').then(response => response.json()))
  await page.evaluate(value => localStorage.setItem('sg.library', JSON.stringify({
    type: 'object', data: { favorites: [value], custom: [] },
  })), detail)
  await page.goto('/index.html#/pages/plaza')
  await expect(page.getByText('今日精选', { exact: true })).toBeVisible()
  await expect.poll(() => page.evaluate(async () => {
    const token = localStorage.getItem('sg.planGuestToken')
    if (!token) return []
    const response = await fetch('/api/plaza/favorites', { headers: { Authorization: `Bearer ${token}` } })
    return (await response.json()).ids
  })).toContain(1)
  await page.goto('/index.html#/pages/library')
  await expect(page.locator('.card').filter({ hasText: '番茄炒蛋' })).toBeVisible()
})

test('本机数据库更换后，旧角色凭证会自动恢复广场并保留本机收藏', async ({ page }) => {
  await page.goto('/index.html#/pages/home')
  const detail = await page.evaluate(() => fetch('/api/recipes/1?servings=2').then(response => response.json()))
  await page.evaluate(value => {
    const stored = data => JSON.stringify({ type: 'object', data })
    localStorage.setItem('sg.planGuestToken', 'x'.repeat(43))
    localStorage.setItem('sg.library', stored({ favorites: [value], custom: [] }))
    localStorage.setItem('sg.plazaFavorites', stored([value.dish.id]))
    localStorage.setItem('sg.plazaFavoritesUnified', stored(true))
  }, detail)
  await page.goto('/index.html#/pages/plaza')
  await expect(page.getByText('今日精选', { exact: true })).toBeVisible()
  await expect(page.locator('.recipe-card:visible').first()).toBeVisible()
  await expect(page.getByText('计划身份已失效，请重新打开当前角色。')).toHaveCount(0)
  await expect.poll(() => page.evaluate(async () => {
    const token = localStorage.getItem('sg.planGuestToken')
    if (!token || token === 'x'.repeat(43)) return false
    const response = await fetch('/api/plaza/favorites', { headers: { Authorization: `Bearer ${token}` } })
    return (await response.json()).ids.includes(1)
  })).toBe(true)

  await page.locator('.grid .recipe-card .solid').first().click()
  await page.evaluate(() => localStorage.setItem('sg.planGuestToken', 'y'.repeat(43)))
  await page.locator('.confirm').click()
  await expect(page.getByText('已加入饮食计划', { exact: true })).toBeVisible()
})

test('旧角色凭证且没有收藏时，广场仍可作为匿名页面打开', async ({ page }) => {
  await page.goto('/index.html#/pages/home')
  await page.evaluate(() => localStorage.setItem('sg.planGuestToken', 'x'.repeat(43)))
  await page.goto('/index.html#/pages/plaza')
  await expect(page.getByText('今日精选', { exact: true })).toBeVisible()
  await expect(page.locator('.recipe-card:visible').first()).toBeVisible()
  await expect(page.getByText('计划身份已失效，请重新打开当前角色。')).toHaveCount(0)
})
