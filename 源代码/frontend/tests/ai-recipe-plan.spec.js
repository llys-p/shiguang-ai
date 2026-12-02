const { test, expect } = require('@playwright/test')

test('AI 菜谱卡片确认后直接写入当前角色的计划，重复菜谱不覆盖', async ({ page }) => {
  let aiCalls = 0
  let planPosts = 0
  await page.route('**/api/ai/workbench', async route => {
    aiCalls++
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({
      type: 'assistant_response', responseType: 'recipe_recommendation', source: 'RULE_FALLBACK',
      blocks: [{ type: 'text', content: '给你找到了两道可选的菜。' }, {
        type: 'recipe_recommendation', recipes: [
          { id: 1, title: '番茄炒蛋', servings: 2 },
          { id: 2, title: '香菇豆腐汤', servings: 2 },
        ],
      }],
    }) })
  })
  page.on('request', request => {
    if (request.method() === 'POST' && request.url().includes('/api/plans/entries')) planPosts++
  })
  await page.goto('/index.html#/pages/ai-workbench')
  await page.locator('.input textarea:visible').fill('今天晚餐推荐两道菜')
  await page.getByText('发送', { exact: true }).click()
  await expect(page.locator('.recipe-title')).toHaveCount(2)

  await page.locator('.recipe').first().getByText('选择这道', { exact: true }).click()
  await expect(page.getByRole('dialog', { name: '将这道菜加入饮食计划' })).toBeVisible()
  await page.getByText('确认加入', { exact: true }).click()
  await expect(page.getByRole('dialog', { name: '将这道菜加入饮食计划' })).toHaveCount(0)
  expect(aiCalls).toBe(1)
  expect(planPosts).toBe(1)

  await page.locator('.recipe').first().getByText('选择这道', { exact: true }).click()
  await page.getByText('确认加入', { exact: true }).click()
  await expect(page.getByText('这道菜已经安排在所选餐次。')).toBeVisible()
  await page.getByText('取消', { exact: true }).click()
  expect(planPosts).toBe(1)

  await page.locator('.recipe').nth(1).getByText('选择这道', { exact: true }).click()
  await page.getByText('确认加入', { exact: true }).click()
  await expect(page.getByRole('dialog', { name: '将这道菜加入饮食计划' })).toHaveCount(0)
  await expect.poll(() => planPosts).toBe(2)
  expect(aiCalls).toBe(1)
  expect(planPosts).toBe(2)

  await page.getByText('计划', { exact: true }).last().click()
  await expect(page.locator('.meal-card').filter({ hasText: '晚餐' }).locator('.entry-recipe')).toHaveCount(2)
})

test('AI 确认取消后，已写入后端的卡片计划不会被同步恢复', async ({ page }) => {
  let calls = 0
  await page.route('**/api/ai/workbench', async route => {
    calls++
    if (calls > 1) return route.continue()
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({
      type: 'assistant_response', responseType: 'recipe_recommendation', source: 'RULE_FALLBACK',
      blocks: [{ type: 'recipe_recommendation', recipes: [{ id: 1, title: '番茄炒蛋', servings: 2 }] }],
    }) })
  })
  await page.goto('/index.html#/pages/ai-workbench')
  const input = page.locator('.input textarea:visible')
  await input.fill('推荐晚餐')
  await page.getByText('发送', { exact: true }).click()
  await page.getByText('选择这道', { exact: true }).click()
  await page.getByText('确认加入', { exact: true }).click()
  await expect(page.getByRole('dialog', { name: '将这道菜加入饮食计划' })).toHaveCount(0)

  await input.fill('今天晚餐不在家吃，帮我取消这餐')
  await page.getByText('发送', { exact: true }).click()
  await expect(page.locator('.confirm-btn')).toHaveCount(1)
  await page.locator('.confirm-btn').click()
  await expect(page.locator('.confirm-label')).toHaveText('已执行')
  await page.getByText('计划', { exact: true }).last().click()
  await expect(page.locator('.meal-card').filter({ hasText: '晚餐' })).toContainText('待安排')
  await page.reload()
  await expect(page.locator('.meal-card').filter({ hasText: '晚餐' })).toContainText('待安排')
})
