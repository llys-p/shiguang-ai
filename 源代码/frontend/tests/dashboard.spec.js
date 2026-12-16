const { test, expect } = require('@playwright/test')

const exact = (page, label) => page.getByText(label, { exact: true })
async function openProfile(page) {
  await page.goto('/index.html')
  await page.getByText('我的', { exact: true }).last().click()
  await page.locator('.link-row:visible').filter({ hasText: '饮食偏好与忌口' }).click()
  await expect(exact(page, '保存画像')).toBeVisible()
}
async function openPlanPanel(page) {
  if (!(await exact(page, '保存安排').count())) {
    await exact(page, '加入饮食计划').click()
  }
  await expect(exact(page, '保存安排')).toBeVisible()
}

test('个人画像、实际吃过、反馈与周报连贯工作', async ({ page }) => {
  await openProfile(page)
  await exact(page, '设置喜欢和不喜欢的食材').click()
  const tomato = page.locator('.subline').filter({ hasText: '番茄' })
  await tomato.getByText('喜欢', { exact: true }).click()
  await exact(page, '基础档案').click()
  await page.locator('uni-input[aria-label="年龄"] input').fill('30')
  await page.locator('uni-input[aria-label="身高"] input').fill('170')
  await page.locator('uni-input[aria-label="基础体重"] input').fill('65')
  await exact(page, '女').click()
  await exact(page, '低活动').click()
  await exact(page, '无特殊情况').click()
  await exact(page, '保存画像').click()
  await expect(exact(page, '保存画像')).toHaveCount(0)

  await page.goto('/index.html#/pages/detail?id=4&servings=2')
  await openPlanPanel(page)
  await exact(page, '保存安排').click()
  await exact(page, '查看饮食计划').click()
  await page.locator('.entry:visible').filter({ hasText: '西葫芦炒蛋' }).getByText('记吃', { exact: true }).click()
  await page.getByRole('textbox', { name: /例如 1 或 0.5/ }).fill('1')
  await page.getByText('OK', { exact: true }).click()
  await page.locator('.entry:visible').filter({ hasText: '西葫芦炒蛋' }).locator('.more-trigger').click()
  await page.locator('.entry:visible').filter({ hasText: '西葫芦炒蛋' }).getByText('不喜欢', { exact: true }).click()

  await exact(page, '查看本周饮食报告').click()
  await expect(page.getByText('1/1', { exact: true })).toBeVisible()
  await expect(page.getByText('开始记录饮食', { exact: false })).toBeVisible()
  await exact(page, '调整饮食画像').click()
  await page.getByText(/已保存档案的计算依据/).click()
  await expect(page.getByText(/静息消耗估算/)).toBeVisible()

  await page.goto('/index.html#/pages/ai-meal')
  const request = page.waitForRequest(r => r.url().endsWith('/api/ai/meal-suggestions'))
  await expect(page.getByText('给我推荐', { exact: true })).toBeVisible()
  await page.getByText('给我推荐', { exact: true }).click()
  const payload = (await request).postDataJSON()
  expect(payload.likedIngredients).toContain(1)
  expect(payload.dislikedRecipeIds).toContain(4)
})

test('护理情况不显示通用能量估计', async ({ page }) => {
  await openProfile(page)
  await exact(page, '基础档案').click()
  await page.locator('uni-input[aria-label="年龄"] input').fill('30')
  await page.locator('uni-input[aria-label="身高"] input').fill('170')
  await page.locator('uni-input[aria-label="基础体重"] input').fill('65')
  await exact(page, '女').click()
  await exact(page, '低活动').click()
  await exact(page, '病后护理').click()
  await exact(page, '保存画像').click()
  await expect(exact(page, '保存画像')).toHaveCount(0)
  await openProfile(page)
  await expect(page.getByText(/静息消耗估算/)).toHaveCount(0)
})
