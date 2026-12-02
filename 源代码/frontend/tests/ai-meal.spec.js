const { test, expect } = require('@playwright/test')

test('阶段目标与当餐提问分开保存，并用于 AI 选菜与计划', async ({ page }) => {
  const requests = []
  page.on('request', request => {
    if (request.url().endsWith('/api/ai/meal-suggestions')) requests.push(request.postDataJSON())
  })
  await page.goto('/index.html#/pages/goal')
  await page.getByText('设定一段时间的目标', { exact: true }).click()
  await page.getByText('保存阶段目标', { exact: true }).click()
  await expect(page.getByText(/至/).first()).toBeVisible()
  await page.getByText('按当前目标推荐菜谱', { exact: true }).click()
  await expect(page.getByText('本次参考：体重管理', { exact: false })).toBeVisible()
  await page.locator('textarea').fill('想吃番茄炒蛋')
  await page.getByText('给我推荐', { exact: true }).click()
  await expect(page.locator('.suggestion').first()).toBeVisible({ timeout: 25000 })
  expect(requests).toHaveLength(1)
  expect(requests[0].goal).toBe('WEIGHT')
  expect(requests[0].requestText).toBe('想吃番茄炒蛋')
  await page.getByText('查看做法并安排到这一天', { exact: true }).first().click()
  await page.getByText('加入饮食计划', { exact: true }).click()
  await page.getByText('保存安排', { exact: true }).click()
  await expect(page.getByText('已加入饮食计划。', { exact: true })).toBeVisible()
})

test('AI 选出的菜谱顺序与已核实理由在卡片上保留', async ({ page }) => {
  await page.route('**/api/ai/status', route => route.fulfill({ json: { configured: true, provider: 'DeepSeek' } }))
  const modelOrder = ['西葫芦炒蛋', '番茄炒蛋']
  await page.route('**/api/ai/meal-suggestions', route => route.fulfill({ json: modelOrder.map((title, index) => ({
    dish: { id: index ? 1 : 4, title, minutes: 15, intro: '' },
    matched: [], missing: ['鸡蛋'], shortages: [{ id: 2, name: '鸡蛋', grams: 200 }],
    percent: 0, reasons: ['符合这餐想吃的内容', '还需补充鸡蛋'],
    source: 'AI 建议', category: 'EASY_SHOP', substitutes: [],
  })) }))
  await page.goto('/index.html#/pages/ai-meal')
  await page.getByText('给我推荐', { exact: true }).click()
  await expect(page.locator('.suggestion').first()).toBeVisible()
  expect(modelOrder).toHaveLength(2)
  await expect(page.locator('.suggestion .title').first()).toHaveText(modelOrder[0])
  await expect(page.locator('.suggestion .reasons-title').first()).toHaveText('AI 选菜理由')
  await expect(page.locator('.suggestion .reason-line').first()).toContainText('符合这餐想吃的内容')
})

test('已启用的 DeepSeek 在页面展示真实 AI 来源和理由', async ({ page }) => {
  test.skip(process.env.TEST_EXPECT_AI !== '1', '仅在已配置真实模型的预览服务上运行')
  await page.goto('/index.html#/pages/ai-meal')
  await page.evaluate(() => localStorage.setItem('sg.profile', JSON.stringify({
    type: 'object', data: { servings: 2, tools: [1, 2, 3], avoid: [], likes: [], dislikes: [] },
  })))
  await page.reload()
  await expect(page.getByText('已配置 DeepSeek', { exact: true })).toBeVisible()
  await page.locator('textarea').fill('我想喝汤，也想吃豆腐')
  const responsePromise = page.waitForResponse(response => response.url().endsWith('/api/ai/meal-suggestions') &&
    response.request().postDataJSON()?.requestText === '我想喝汤，也想吃豆腐')
  await page.getByText('给我推荐', { exact: true }).click()
  const response = await responsePromise
  const result = await response.json()
  expect(response.request().postDataJSON().requestText).toBe('我想喝汤，也想吃豆腐')
  expect(result[0].reasons[0]).toMatch(/汤|豆腐/)
  await expect(page.locator('.suggestion').first()).toBeVisible({ timeout: 30000 })
  await expect(page.locator('.suggestion').first().getByText('AI 建议', { exact: true })).toBeVisible()
  await expect(page.locator('.suggestion').first().getByText('AI 选菜理由', { exact: true })).toBeVisible()
  await expect(page.locator('.suggestion').first().locator('.reason-line').first()).toContainText(/汤|豆腐/)
})

test('酸辣口味结合冰箱与训练记录，并把调味食材带进计划', async ({ page }) => {
  await page.goto('/index.html#/pages/ai-meal')
  await page.evaluate(() => {
    const now = new Date()
    const date = [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-')
    const put = (key, data) => localStorage.setItem(key, JSON.stringify({ type: 'object', data }))
    put('sg.profile', { servings: 2, tools: [1], avoid: [], likes: [], dislikes: [] })
    put('sg.household', { stock: { 1: 300, 2: 200 }, cooked: [], custom: [], customLinks: {} })
    put('sg.wellness', { goal: 'FITNESS', days: { [date]: {
      foods: [{ key: 'rice', meal: 'lunch', group: 'STAPLE', name: '米饭', grams: 150 }],
      physical: { weight: null, activityMinutes: 40, activityKcal: 250,
        trainingKind: 'STRENGTH', condition: 'USUAL', notes: '' },
    } } })
  })
  await page.reload()
  await expect(page.getByText('今天安排：力量训练', { exact: false })).toBeVisible()
  await expect(page.getByText('手动记录运动消耗 250 千卡', { exact: false })).toBeVisible()
  await page.getByText('辣一点', { exact: true }).click()
  await page.getByText('酸一点', { exact: true }).click()
  await page.locator('textarea').fill('今天想吃酸辣一点')
  const responsePromise = page.waitForResponse(response => response.url().endsWith('/api/ai/meal-suggestions') &&
    response.request().postDataJSON()?.requestText === '今天想吃酸辣一点')
  await page.getByText('给我推荐', { exact: true }).click()
  const response = await responsePromise
  const body = response.request().postDataJSON()
  expect(body.taste).toEqual(expect.arrayContaining(['SPICY', 'SOUR']))
  expect(body.pantryFirst).toBe(true)
  expect(body.trainingKind).toBe('STRENGTH')
  expect(body.activityMinutes).toBe(40)
  expect(body.activityKcal).toBe(250)
  expect(body.todayFoodGrams.STAPLE).toBe(150)
  const result = await response.json()
  expect(result[0].dish.id).toBe(1)
  expect(result[0].flavorExtras.map(item => item.id)).toEqual(expect.arrayContaining([41, 42]))
  await expect(page.getByText('这餐的调味改法', { exact: true }).first()).toBeVisible()
  await page.getByText('查看做法并安排到这一天', { exact: true }).first().click()
  await expect(page.getByText('按这餐口味调整', { exact: true })).toBeVisible()
  await expect(page.getByText(/小米椒\s*6 克/)).toBeVisible()
  await expect(page.getByText(/米醋\s*10 克/)).toBeVisible()
  await page.getByText('加入饮食计划', { exact: true }).click()
  await page.getByText('保存安排', { exact: true }).click()
  await expect(page.getByText('已加入饮食计划。', { exact: true })).toBeVisible()
})

test('AI 冰箱新做法先预览，用户确认后才保存为可编辑菜谱', async ({ page }) => {
  await page.route('**/api/ai/status', route => route.fulfill({ json: { configured: true, provider: 'DeepSeek' } }))
  let requestBody
  await page.route('**/api/ai/pantry-draft', route => {
    requestBody = route.request().postDataJSON()
    return route.fulfill({ json: {
      title: '酸辣番茄豆腐', intro: 'AI 根据冰箱生成的做法草稿。', minutes: 15, servings: 2,
      ingredients: [{ id: 1, name: '番茄', grams: 150 }, { id: 4, name: '豆腐', grams: 200 }],
      tools: [{ id: 1, name: '炒锅' }],
      steps: ['番茄豆腐切块。', '炒锅炒熟番茄和豆腐。'],
      reasons: ['全部食材取自当前冰箱：番茄、豆腐'],
    } })
  })
  await page.goto('/index.html#/pages/ai-meal')
  await page.evaluate(() => {
    const put = (key, data) => localStorage.setItem(key, JSON.stringify({ type: 'object', data }))
    put('sg.profile', { servings: 2, tools: [1], avoid: [], likes: [], dislikes: [] })
    put('sg.household', { stock: { 1: 300, 4: 200 }, cooked: [], custom: [], customLinks: {} })
  })
  await page.reload()
  await page.locator('textarea').fill('想吃酸辣一点')
  await page.getByText('AI 用冰箱搭配新做法', { exact: true }).click()
  await expect(page.getByText('酸辣番茄豆腐', { exact: true })).toBeVisible()
  expect(requestBody.requestText).toBe('想吃酸辣一点')
  expect(requestBody.stockGrams).toMatchObject({ 1: 300, 4: 200 })
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sg.library'))?.data?.custom?.length || 0)).toBe(0)
  await page.getByText('保存到我的菜谱并查看', { exact: true }).click()
  await expect(page.getByText('酸辣番茄豆腐', { exact: true })).toBeVisible()
  await expect(page.getByText('编辑菜谱', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sg.library')).data.custom.length)).toBe(1)
})
