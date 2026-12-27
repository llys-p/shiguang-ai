const { test, expect } = require('@playwright/test')

const exact = (page, label) =>
  page.getByText(label, { exact: true }).filter({ visible: true })

test('底部五个入口和全局 AI 可进入各自页面，且不出现横向溢出', async ({ page }) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/index.html')
  await expect(page.locator('.hello:visible')).toContainText('今天也要好好吃饭')
  await expect(page.getByText(/当前角色/).first()).toBeVisible()

  await page.getByText('计划', { exact: true }).last().click()
  await expect(page.locator('.heading:visible')).toHaveText('饮食计划')
  await expect(page.locator('.day-chip:visible')).toHaveCount(7)

  await page.getByText('美食广场', { exact: true }).last().click()
  await expect(page.getByText('今日精选', { exact: true })).toBeVisible()
  await expect(page.getByText('美食专题', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)

  await page.locator('.ai-float').click()
  await page.locator('.expand').click()
  await expect(page.locator('.brand:visible')).toContainText('食光 AI')
  await expect(page.getByText('本地推荐', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)

  await page.goto('/index.html#/pages/pantry')
  await expect(page.locator('.heading:visible')).toHaveText('我的冰箱')
  await expect(page.getByText('库存概览', { exact: true })).toBeVisible()
  await page.locator('.shelf-link').filter({ hasText: '去采购' }).click()
  await expect(page.getByText('采购清单', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)

  await page.getByText('我的', { exact: true }).last().click()
  await expect(page.locator('.heading:visible')).toHaveText('我的')
  await expect(page.getByText('角色档案', { exact: true }).first()).toBeVisible()
  for (const label of ['目标与计划', '身体数据', '饮食偏好与忌口', '厨房设备', '饮食记录', '身体趋势', '每周报告', '更多设置']) {
    await expect(page.getByText(label, { exact: true }).first()).toBeVisible()
  }

  await expect(page.locator('.subrows:visible')).toHaveCount(0)
  await page.locator('.link-row:visible').filter({ hasText: '目标与计划' }).click()
  await expect(page.locator('.subrows:visible')).toContainText('饮食目标')
  await page.locator('.link-row:visible').filter({ hasText: '身体数据' }).click()
  await expect(page.locator('.subrows:visible')).toContainText('体重与训练记录')
  await expect(page.locator('.subrows:visible')).toHaveCount(1)
  await page.locator('.link-row:visible').filter({ hasText: '更多设置' }).click()
  await expect(page.locator('.subrows:visible')).toContainText('个人设置与数据管理')
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)

  for (const path of ['goal', 'roles', 'settings', 'record']) {
    await page.goto('/index.html#/pages/' + path)
    await expect(page.locator('.page:visible')).toBeVisible()
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    expect(overflow, path + ' 出现横向溢出').toBeLessThanOrEqual(1)
  }
  expect(errors).toEqual([])
})

test('计划页按日期切换，只展示选中那一天', async ({ page }) => {
  await page.clock.setFixedTime(new Date(2026, 10, 25, 12))
  await page.addInitScript(() => {
    const detail = (id, title, minutes, intro) => ({
      dish: { id, title, minutes, intro },
      servings: 2,
      ingredients: [{ id: 2, name: '鸡蛋', grams: 200 }],
      tools: [{ id: 1, name: '炒锅' }],
      steps: ['热锅下油', '翻炒至熟'],
    })
    localStorage.setItem('sg.mealPlan', JSON.stringify({
      type: 'object',
      data: [
        { key: 'a', date: '2026-11-23', meal: 'lunch', detail: detail(1, '番茄炒蛋', 12, '家常') },
        { key: 'b', date: '2026-11-25', meal: 'dinner', detail: detail(4, '西葫芦炒蛋', 10, '清爽') },
      ],
    }))
  })
  await page.goto('/index.html#/pages/plan')
  await expect(page.locator('.day-chip:visible')).toHaveCount(7)
  await expect(page.locator('.entry-recipe:visible')).toHaveCount(1)
  await expect(page.locator('.entry-recipe:visible')).toContainText('西葫芦炒蛋')
  await page.locator('.day-chip:visible').first().click()
  await expect(page.locator('.entry-recipe:visible')).toContainText('番茄炒蛋')
  await expect(page.locator('.entry-recipe:visible')).toHaveCount(1)
})
