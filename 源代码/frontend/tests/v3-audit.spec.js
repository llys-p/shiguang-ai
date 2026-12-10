const { test, expect } = require('@playwright/test')
const path = require('path')

const shot = (page, name) => page.screenshot({
  path: path.resolve(__dirname, '../docs/v3-audit-2026-12-10', `${name}.png`),
  fullPage: true,
})

test('六大模块分别可用，广场与 AI 是独立入口', async ({ page }) => {
  const modules = [
    ['home', '.hello', '01-today'],
    ['plan', '.day-chip', '02-plan'],
    ['plaza', '.hero', '03-plaza'],
    ['ai-workbench', '.brand', '04-ai-workbench'],
    ['pantry', '.overview', '05-pantry'],
    ['personal', '.page', '06-personal'],
  ]
  for (const [route, visible, filename] of modules) {
    await page.goto(`/index.html#/pages/${route}`)
    await expect(page.locator(visible).first()).toBeVisible()
    await expect(page.getByText('美食广场', { exact: true }).last()).toBeVisible()
    await expect(page.getByText('AI智能推荐', { exact: true }).last()).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
    await shot(page, filename)
  }
})

test('广场搜索收藏详情交给 AI，选菜加入明天午餐且不改库存或实吃', async ({ page }) => {
  await page.goto('/index.html#/pages/plaza')
  await page.locator('.search-input input').fill('番茄炒蛋')
  await page.locator('.search-btn').click()
  const card = page.locator('.recipe-card:visible').filter({ hasText: '番茄炒蛋' }).first()
  await expect(card).toBeVisible()
  await card.getByLabel('收藏这道菜').click()
  await expect(card.getByLabel('取消收藏')).toBeVisible()
  await card.getByText('看做法', { exact: true }).click()
  await expect(page.getByText('让 AI 帮我分析这道菜', { exact: true })).toBeVisible()
  await expect(page.getByText('取消收藏', { exact: true })).toBeVisible()
  await shot(page, '07-recipe-detail')

  await page.getByText('让 AI 帮我分析这道菜', { exact: true }).click()
  await expect(page.locator('.input textarea:visible')).toHaveValue(/番茄炒蛋/)
  await page.getByText('发送', { exact: true }).click()
  await expect(page.locator('.message-row.assistant').first()).toBeVisible()
  await expect(page.locator('.recipe-title:visible').first()).toContainText('番茄炒蛋')
  await page.locator('.input textarea:visible').fill('根据我的个人画像推荐晚餐，用冰箱里的菜')
  await page.getByText('发送', { exact: true }).click()
  await expect(page.locator('.recipe-title:visible').first()).toBeVisible()
  await expect(page.locator('.recipe-reason:visible').first()).toBeVisible()
  await shot(page, '08-ai-recommendation')
  await page.locator('.recipe-actions:visible').last().getByText('查看做法', { exact: true }).click()
  await expect(page.getByText('收藏菜谱', { exact: true }).or(page.getByText('取消收藏', { exact: true }))).toBeVisible()
  await page.goBack()
  await expect(page.locator('.recipe-actions:visible').last()).toBeVisible()
  const selectedRecipe = await page.locator('.recipe-actions:visible').last().locator('..').locator('.recipe-title').innerText()
  await page.locator('.recipe-actions:visible').last().getByText('选择这道', { exact: true }).click()
  await expect(page.getByText('将这道菜加入饮食计划', { exact: true })).toBeVisible()
  const today = (await page.locator('.date-field').innerText()).slice(0, 10)
  const tomorrow = new Date(`${today}T12:00:00`)
  tomorrow.setDate(tomorrow.getDate() + 1)
  const tomorrowText = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, '0')}-${String(tomorrow.getDate()).padStart(2, '0')}`
  const before = await page.evaluate(() => ({ household: localStorage.getItem('sg.household'), actualMeals: localStorage.getItem('sg.actualMeals'), wellness: localStorage.getItem('sg.wellness') }))
  await page.locator('.date-field').click()
  await page.locator('uni-picker-view-column').nth(1).locator('.uni-picker-item').getByText(String(tomorrow.getDate()).padStart(2, '0'), { exact: true }).click()
  await page.getByText('Done', { exact: true }).click()
  await expect(page.locator('.date-field')).toContainText(tomorrowText)
  await page.getByText('午餐', { exact: true }).last().click()
  await page.getByText('确认加入', { exact: true }).click()
  await expect(page.getByRole('dialog', { name: '将这道菜加入饮食计划' })).toHaveCount(0)
  const after = await page.evaluate(() => ({ household: localStorage.getItem('sg.household'), actualMeals: localStorage.getItem('sg.actualMeals'), wellness: localStorage.getItem('sg.wellness') }))
  expect(after).toEqual(before)
  await page.getByText('计划', { exact: true }).last().click()
  if (tomorrow.getDay() === 0 && new Date(`${today}T12:00:00`).getDay() !== 0) await page.getByText('下一周', { exact: true }).click()
  await page.locator('.day-chip').filter({ hasText: String(tomorrow.getDate()) }).click()
  await expect(page.locator('.meal-card').filter({ hasText: '午餐' })).toContainText(selectedRecipe)
  await page.reload()
  if (tomorrow.getDay() === 0 && new Date(`${today}T12:00:00`).getDay() !== 0) await page.getByText('下一周', { exact: true }).click()
  await page.locator('.day-chip').filter({ hasText: String(tomorrow.getDate()) }).click()
  await expect(page.locator('.meal-card').filter({ hasText: '午餐' })).toContainText(selectedRecipe)
  await shot(page, '09-plan-after-adding')
  await page.getByText('今日', { exact: true }).last().click()
  await expect(page.locator('body')).not.toContainText(`今日午餐：${selectedRecipe}`)
  expect(await page.evaluate(() => ({ household: localStorage.getItem('sg.household'), actualMeals: localStorage.getItem('sg.actualMeals'), wellness: localStorage.getItem('sg.wellness') }))).toEqual(before)
})

test('AI 八轮典型提问按意图展示内容，规则降级保留上下文', async ({ request }) => {
  const date = new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Shanghai' })
  const tomorrow = new Date(`${date}T12:00:00Z`)
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1)
  const nextDate = tomorrow.toISOString().slice(0, 10)
  const context = {
    servings: 2, tools: [1, 2], avoid: [], stockGrams: { 1: 300, 2: 200, 4: 300 },
    goal: 'WEIGHT', todayPhysical: { trainingKind: 'STRENGTH', activityMinutes: 45, condition: 'USUAL' },
  }
  const ask = async (message, extra = {}) => {
    const response = await request.post('/api/ai/workbench', { data: { message, history: [], context: { ...context, ...extra } } })
    expect(response.ok()).toBeTruthy()
    return response.json()
  }
  const recipeBlock = reply => reply.blocks.find(block => ['recipe_recommendation', 'single_recipe'].includes(block.type))
  const hello = await ask('你好。')
  expect(hello.responseType).toBe('conversation')
  expect(recipeBlock(hello)).toBeUndefined()
  const today = await ask('今天吃什么？')
  expect(today.responseType).toBe('recipe_recommendation')
  expect(recipeBlock(today).recipes.length).toBeGreaterThan(0)
  const first = recipeBlock(today).recipes[0]
  expect(first.reason).toBeTruthy()
  const why = await ask('为什么推荐这道菜？', { lastRecipeIds: [first.id] })
  expect(why.responseType).toBe('conversation')
  expect(recipeBlock(why)).toBeUndefined()
  expect(why.blocks[0].content).toContain(first.title)
  const changed = await ask('不想吃鸡肉，换一种。', { lastRecipeIds: [first.id] })
  expect(changed.responseType).toBe('recipe_recommendation')
  expect(recipeBlock(changed).recipes.every(recipe => !recipe.title.includes('鸡肉') && !recipe.title.includes('鸡胸'))).toBeTruthy()
  const nutrition = await ask('鸡胸肉有什么营养？')
  expect(nutrition.responseType).toBe('nutrition_analysis')
  expect(recipeBlock(nutrition)).toBeUndefined()
  const draft = await ask('帮我安排明天三餐。')
  expect(draft.responseType).toBe('meal_plan_draft')
  expect(draft.blocks.some(block => block.type === 'meal_plan_preview')).toBeTruthy()
  const remove = await ask('我明天中午不在家吃。', { currentPlan: `${nextDate} lunch: 番茄炒蛋` })
  expect(remove.responseType).toBe('operation_preview')
  expect(remove.blocks.some(block => block.proposal?.type === 'REMOVE_PLAN')).toBeTruthy()
  const adjusted = await ask('根据我的库存重新调整晚餐。', { currentPlan: `${date} dinner: 番茄炒蛋` })
  expect(adjusted.responseType).toBe('recipe_recommendation')
  expect(recipeBlock(adjusted).recipes.length).toBeGreaterThan(0)
  expect(adjusted.blocks.some(block => block.type === 'action_confirmation')).toBeFalsy()
  for (const reply of [hello, today, why, changed, nutrition, draft, remove, adjusted]) expect(reply.source).toBe('RULE_FALLBACK')
})
