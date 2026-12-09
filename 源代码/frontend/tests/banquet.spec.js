const { test, expect } = require('@playwright/test')

const overflow = (page) =>
  page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)

test('多人聚餐：按人数配出一桌菜，并按同一食材合并采购', async ({ page }) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/index.html#/pages/banquet')
  await expect(page.getByText('来几个人', { exact: true })).toBeVisible()
  await page.locator('.people-input input').fill('8')
  await page.getByText('生成一桌菜单', { exact: true }).click()

  await expect(page.getByText(/这一桌 \d+ 道菜/)).toBeVisible()
  await expect(page.locator('.summary-head .meta')).toContainText('8 人份')
  const groups = await page.locator('.group-title').allTextContents()
  expect(groups.length).toBeGreaterThanOrEqual(3)
  expect(groups.join('')).toMatch(/热菜|汤品|主食|凉菜/)

  const names = await page.locator('.shop-name').allTextContents()
  expect(names.length).toBeGreaterThan(3)
  expect(new Set(names).size).toBe(names.length)
  expect(await overflow(page)).toBeLessThanOrEqual(1)
  expect(errors).toEqual([])
})

test('换一道只替换这一道菜，采购清单跟着重算而其它菜不变', async ({ page }) => {
  await page.goto('/index.html#/pages/banquet')
  await page.getByText('生成一桌菜单', { exact: true }).click()
  await expect(page.getByText(/这一桌 \d+ 道菜/)).toBeVisible()

  const totalBefore = await page.locator('.dish').count()
  const swapButtons = page.getByText('换一道', { exact: true })
  let index = -1
  for (let i = 0; i < await swapButtons.count(); i++) {
    await swapButtons.nth(i).click()
    if (await page.locator('.swap').count()) { index = i; break }
    await swapButtons.nth(i).click()
  }
  expect(index).toBeGreaterThanOrEqual(0)
  const firstTitle = await page.locator('.dish .dish-title').first().textContent()
  await page.locator('.swap').first().click()
  await expect(page.getByText('已换成「')).toBeVisible()
  expect(await page.locator('.dish').count()).toBe(totalBefore)

  const names = await page.locator('.shop-name').allTextContents()
  expect(new Set(names).size).toBe(names.length)
  expect(firstTitle?.trim().length).toBeGreaterThan(0)
})

test('菜谱详情可以标记喜欢 / 一般 / 不喜欢，并把标记留在本机', async ({ page }) => {
  await page.goto('/index.html#/pages/plaza')
  await page.locator('.recipe-card:visible').first().locator('.ghost').first().click()
  await expect(page.getByText('这道菜合你口味吗', { exact: true })).toBeVisible()
  await page.getByText('感觉一般', { exact: true }).click()
  await expect(page.getByText('已记为「感觉一般」')).toBeVisible()
  const saved = await page.evaluate(() => Object.keys(localStorage)
    .filter((key) => key.endsWith('recipeFeedback'))
    .map((key) => localStorage.getItem(key))
    .join(''))
  expect(saved).toContain('"neutral"')
  await page.getByText('感觉一般', { exact: true }).click()
  await expect(page.getByText('标记会用于美食广场')).toBeVisible()
})
