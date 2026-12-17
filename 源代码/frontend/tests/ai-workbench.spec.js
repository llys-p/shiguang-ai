const { test, expect } = require('@playwright/test')

test('AI 工作台在移动宽度可发送结构化回复且历史面板不横向溢出', async ({ page }) => {
  await page.route('**/api/ai/workbench', async route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ type: 'assistant_response', source: 'RULE_FALLBACK', blocks: [
      { type: 'text', content: '我会先按现有资料帮你安排。' },
      { type: 'reasoning_summary', title: '推荐依据', reasoning: ['已读取当前角色资料'] },
      { type: 'profile_snapshot', data: { roleName: '我', profile: { heightCm: 170, weightKg: 68, dietGoal: '减脂' } } },
      { type: 'recipe_recommendation', recipes: [{ id: 2, title: '香菇豆腐汤', intro: '香菇和豆腐煮成汤', minutes: 18, reason: '含你提到的豆腐；现有食材匹配约50%', matchPercent: 50, ingredients: [{ id: 4, name: '豆腐', grams: 150 }], missingIngredients: [{ id: 5, name: '香菇', grams: 50 }], flavorOptions: [{ flavor: 'SPICY', ingredientName: '小米椒', gramsPerPerson: 3 }] }] },
      { type: 'meal_plan_preview', title: '明日安排', entries: [{ date: '2026-11-30', meal: 'breakfast', title: '燕麦鸡蛋' }, { date: '2026-11-30', meal: 'dinner', title: '香菇豆腐汤' }] },
      { type: 'shopping_list', items: [{ name: '香菇', requiredGrams: 100, stockGrams: 30, buyGrams: 70 }] },
      { type: 'inventory_preview', data: { ingredientId: 5, name: '香菇', currentGrams: 30, grams: 50, resultGrams: 80, mode: 'ADD' } },
      { type: 'preference_preview', data: { ingredientId: 2, name: '鸡肉', mode: 'SET_DISLIKE', currentlyDisliked: false, disliked: true } },
      { type: 'goal_preview', data: { currentGoal: 'BALANCE', goal: 'FITNESS', mode: 'SET', start: '2026-12-01', end: '2026-12-14' } },
    ] }),
  }))
  await page.goto('/index.html#/pages/ai-workbench')
  await expect(page.locator('.brand')).toContainText('食光 AI')
  await expect(page.getByText('隐私说明', { exact: true })).toBeVisible()
  await page.locator('.input textarea:visible').fill('想吃高蛋白晚餐')
  await page.getByText('发送', { exact: true }).click()
  await expect(page.getByText('我会先按现有资料帮你安排。', { exact: true })).toBeVisible()
  await expect(page.getByText('规则建议', { exact: true })).toBeVisible()
  await expect(page.locator('.recipe-title').getByText('香菇豆腐汤', { exact: true })).toBeVisible()
  await expect(page.getByText('明日安排', { exact: true })).toBeVisible()
  await expect(page.getByText('燕麦鸡蛋', { exact: true })).toBeVisible()
  await expect(page.getByText('买 70g', { exact: true })).toBeVisible()
  await expect(page.getByText('冰箱库存调整', { exact: true })).toBeVisible()
  await expect(page.getByText('偏好调整', { exact: true })).toBeVisible()
  await expect(page.getByText('增加', { exact: true })).toBeVisible()
  await expect(page.getByText('不喜欢', { exact: true })).toBeVisible()
  await expect(page.getByText('健身训练', { exact: true })).toBeVisible()
  await expect(page.getByText('阶段：2026-12-01 至 2026-12-14', { exact: true })).toBeVisible()
  await expect(page.locator('.recipe-reason')).toContainText('含你提到的豆腐')
  await expect.poll(() => page.locator('.conversation .uni-scroll-view[style*="overflow"]').evaluate(node => node.scrollTop)).toBeGreaterThan(0)
  await page.screenshot({ path: '../docs/ui-review/ai-workbench.png', fullPage: true })
  await page.getByText('历史', { exact: true }).click()
  await expect(page.getByText('对话历史', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
})

test('两道 AI 推荐在手机上横向滑动，理由可展开且图片完整', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  await page.route('**/api/ai/workbench', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ type: 'assistant_response', source: 'RULE_FALLBACK', blocks: [
      { type: 'text', content: '按你今天的晚餐想法挑了两道。' },
      { type: 'recipe_recommendation', recipes: [
        { id: 1, title: '番茄炒蛋', minutes: 12, matchPercent: 80, reason: '晚餐约12分钟可完成；用到你偏好的番茄；体重管理目标：含番茄，热量未核算；冰箱已有番茄', missingIngredients: [] },
        { id: 2, title: '香菇豆腐汤', minutes: 18, matchPercent: 60, reason: '晚餐约18分钟可完成；用到你偏好的豆腐；冰箱已有豆腐', missingIngredients: [{ id: 5, name: '香菇', grams: 50 }] },
      ] },
    ] }),
  }))
  await page.goto('/index.html#/pages/ai-workbench')
  await page.locator('.input textarea:visible').fill('晚餐吃什么')
  await page.getByText('发送', { exact: true }).click()
  const cards = page.locator('.conversation .recipe')
  await expect(cards).toHaveCount(2)
  await expect.poll(async () => {
    const left = await cards.nth(0).boundingBox(), right = await cards.nth(1).boundingBox()
    return Math.abs(left.y - right.y)
  }).toBeLessThan(2)
  const left = await cards.nth(0).boundingBox(), right = await cards.nth(1).boundingBox()
  expect(right.x).toBeGreaterThan(left.x + left.width - 2)
  const photo = await cards.first().locator('.recipe-cover').boundingBox()
  expect(photo.width).toBeGreaterThan(100)
  expect(photo.height).toBeGreaterThan(100)
  await expect(page.locator('.recipe-scroll')).toBeVisible()
  await cards.first().getByText('展开理由').click()
  await expect(cards.first().getByText('收起理由')).toBeVisible()
  await expect(cards.first().getByText('选择这道')).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)
})

test('切换到新对话后不会显示旧请求的迟到回复', async ({ page }) => {
  let releaseReply
  const responseGate = new Promise(resolve => { releaseReply = resolve })
  await page.route('**/api/ai/workbench', async route => {
    await responseGate
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ type: 'assistant_response', source: 'RULE_FALLBACK', blocks: [{ type: 'text', content: '迟到的旧回复' }] }) })
  })
  await page.goto('/index.html#/pages/ai-workbench')
  await page.locator('.input textarea:visible').fill('旧会话的问题')
  await page.getByText('发送', { exact: true }).click()
  await expect(page.getByText('正在整理你的饮食信息…', { exact: true })).toBeVisible()
  await page.locator('.round:visible').click()
  releaseReply()
  await expect(page.getByText('迟到的旧回复', { exact: true })).toHaveCount(0)
  await expect(page.getByText('今天想怎么照顾自己？', { exact: true })).toBeVisible()
})
