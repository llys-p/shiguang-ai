const { test, expect } = require('@playwright/test')

function mockDraft() {
  return {
    id: null,
    title: '火星烤肉',
    intro: '外焦里嫩的彩椒烤肉',
    cuisine: '家常菜',
    flavor: '香辣',
    difficulty: '简单',
    prepMinutes: 10,
    cookMinutes: 15,
    servings: 2,
    tools: ['炒锅'],
    ingredients: [
      { name: '鸡蛋', grams: 100, note: '' },
      { name: '番茄', grams: 150, note: '' },
      { name: '神秘香料', grams: 5, note: '' },
    ],
    prep: '食材洗净切好。',
    steps: ['鸡蛋打散，番茄切块。', '热锅下蛋炒熟，加入番茄和香料翻炒至熟透。'],
    heat: '中火',
    timing: '约 8 分钟',
    doneness: '鸡蛋完全凝固，番茄软烂出汁',
    mistakes: ['火太大容易糊锅，可转小火加一勺水'],
    substitutions: ['神秘香料可换成孜然'],
    pairings: ['配米饭'],
    storage: '冷藏 24 小时内吃完',
    source: 'AI_GENERATED',
    status: 'PRIVATE',
    nutrition: {
      kcal: 86, proteinGrams: 7.3, fatGrams: 4.5, carbsGrams: 3.9,
      complete: false, partial: true,
      items: [],
      missing: ['神秘香料'],
    },
  }
}

test('广场搜不到菜时给出 AI 共创和自建入口，并把菜名带进 AI 工作台', async ({ page }) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.goto('/index.html#/pages/plaza')
  await expect(page.locator('.search-input input')).toBeVisible()
  await page.locator('.search-input input').fill('火星烤肉')
  await page.getByText('搜索', { exact: true }).click()
  await expect(page.getByText('还没有找到这道菜，试试让 AI 为你设计一份。')).toBeVisible()
  await expect(page.getByText('AI 为我创造菜谱', { exact: true })).toBeVisible()
  await expect(page.getByText('创建自己的菜谱', { exact: true })).toBeVisible()
  await page.getByText('AI 为我创造菜谱', { exact: true }).click()
  await expect(page).toHaveURL(/ai-workbench/)
  const handoff = await page.locator('.composer .input textarea').inputValue()
  expect(handoff).toContain('火星烤肉')
  expect(errors).toEqual([])
})

test('聊天指定未收录菜名时使用本机 Key 搜索并直接展示带来源的菜谱草案', async ({ page }) => {
  const key = 'sk-test12345'
  await page.goto('/index.html#/pages/api-settings')
  await page.locator('.key-input input').fill(key)
  await page.getByText('保存到本机', { exact: true }).click()
  await expect(page.getByText('已在本机填写 Key')).toBeVisible()
  await page.route('**/api/ai/workbench', async route => {
    expect(route.request().headers()['x-shiguang-features']).toBe('recipe-discovery')
    await route.fulfill({
    status: 200, contentType: 'application/json', body: JSON.stringify({
      type: 'assistant_response', responseType: 'clarification', source: 'RULE_FALLBACK', blocks: [
        { type: 'text', content: '菜谱库里暂时没有这道菜。' },
        { type: 'recipe_discovery', data: { query: '薄荷炸排骨' } },
      ],
    }),
    })
  })
  let calls = 0
  await page.route('**/api/recipe-studio/generate', async route => {
    calls++
    expect(route.request().headers()['x-shiguang-ai-key']).toBe(key)
    expect(route.request().postDataJSON().query).toBe('薄荷炸排骨')
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      ...mockDraft(), title: '薄荷炸排骨', sourceUrl: 'https://example.com/mint-ribs',
      sourceCredit: '示例食谱 · 薄荷炸排骨',
    }) })
  })
  await page.goto('/index.html#/pages/ai-workbench')
  await page.locator('.input textarea:visible').fill('我要吃薄荷炸排骨')
  await page.getByText('发送', { exact: true }).click()
  await expect(page.locator('.draft-card')).toContainText('薄荷炸排骨')
  await expect(page.locator('.draft-source')).toContainText('示例食谱')
  await expect(page.locator('.unsupported')).toHaveCount(0)
  await expect(page.locator('.message-row.assistant').last()).toContainText('网络教程')
  expect(calls).toBe(1)
})

test('AI 草案可编辑、食材变化自动重算营养，保存为私人菜谱并加入计划', async ({ page }) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  let generateCalls = 0, nutritionCalls = 0
  await page.route('**/api/recipe-studio/generate', async (route) => {
    generateCalls += 1
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mockDraft()) })
  })
  await page.route('**/api/recipe-studio/nutrition', async (route) => {
    nutritionCalls += 1
    const payload = route.request().postDataJSON()
    const egg = (payload.ingredients.find((i) => i.name === '鸡蛋') || {}).grams || 0
    const tomato = (payload.ingredients.find((i) => i.name === '番茄') || {}).grams || 0
    const total = egg * 1.44 + tomato * 0.18
    const kcal = Math.round(total / (payload.servings || 2))
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({
      servings: payload.servings, ingredients: payload.ingredients,
      nutrition: { kcal, proteinGrams: 7.3, fatGrams: 4.5, carbsGrams: 3.9, complete: false, partial: true, items: [], missing: ['神秘香料'] },
    }) })
  })

  await page.goto('/index.html#/pages/recipe-studio?mode=ai')
  await page.locator('.card .field input').first().fill('火星烤肉')
  await page.getByText('生成菜谱草案', { exact: true }).click()
  await expect(page.locator('.draft .card input').first()).toHaveValue('火星烤肉')
  expect(generateCalls).toBe(1)
  await expect(page.locator('.nutrition-card')).toContainText('86')
  await expect(page.locator('.nutrition-card')).toContainText('神秘香料')

  // 修改食材克数：后端重新核算营养
  const initialNutrition = nutritionCalls
  await page.locator('.ingredient-row .grams input').first().fill('200')
  await page.locator('.ingredient-row .grams input').first().blur()
  await expect.poll(() => nutritionCalls, { timeout: 10000 }).toBeGreaterThan(initialNutrition)
  await expect(page.locator('.nutrition-card')).toContainText('158')

  // 继续对话调整：mock refine 返回少油版本
  await page.route('**/api/recipe-studio/refine', async (route) => {
    const body = route.request().postDataJSON()
    expect(body.instruction).toBe('少放一点油')
    await route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ...mockDraft(), title: '少油火星烤肉' }) })
  })
  await page.getByText('少放一点油', { exact: true }).click()
  await expect(page.locator('.draft .card input').first()).toHaveValue('少油火星烤肉')

  // 选择这道：先保存到我的菜谱（真实后端），再选择日期餐次加入计划
  await page.getByText('选择这道', { exact: true }).click()
  await expect(page.getByText('将这道菜加入饮食计划')).toBeVisible()
  await page.getByText('确认加入', { exact: true }).click()
  await expect(page.getByText('已加入饮食计划；可到计划页查看')).toBeVisible()
  const stored = await page.evaluate(() => Object.keys(localStorage)
    .filter((key) => key.includes('mealPlan') || key.includes('plan'))
    .map((key) => localStorage.getItem(key)).join(''))
  expect(stored).toContain('少油火星烤肉')

  // 刷新后我的原创菜谱仍存在，且默认私人不公开
  await page.goto('/index.html#/pages/recipe-studio?mode=list'); await page.reload()
  await expect(page.getByText('少油火星烤肉', { exact: true }).first()).toBeVisible()
  await expect(page.locator('.mine-item').first()).toContainText('仅自己可见')
  await page.locator('.mine-item').first().getByText('查看做法', { exact: true }).click()
  await expect(page.locator('.heading')).toContainText('少油火星烤肉')
  await expect(page.locator('.nutrition-card')).toContainText('营养核算（每份）')
  await expect(page.locator('.nutrition-card')).toContainText('AI 共创菜谱')
  expect(errors).toEqual([])
})

test('手动创建菜谱可填写、保存并公开分享，公开后出现在广场搜索', async ({ page }) => {
  const title = '测试清爽蛋汤' + (Date.now() % 100000)
  await page.goto('/index.html#/pages/recipe-studio?mode=manual')
  await page.getByText('直接手动填写', { exact: true }).click()
  await page.locator('.draft .card input').first().fill(title)
  const nameInputs = page.locator('.ingredient-row .name input')
  await nameInputs.first().fill('鸡蛋')
  await page.locator('.ingredient-row .grams input').first().fill('100')
  await page.getByText('＋ 添加食材', { exact: true }).click()
  await nameInputs.nth(1).fill('番茄')
  await page.locator('.ingredient-row .grams input').nth(1).fill('100')
  await page.locator('.step-row textarea').first().fill('鸡蛋打散，番茄切块。')
  await page.locator('.step-row textarea').nth(1).fill('水开后下番茄和蛋液，煮熟调味。')
  await page.getByText('保存到我的菜谱', { exact: true }).click()
  await expect(page.locator('.saved-line')).toContainText('已保存到我的菜谱')
  await page.goto('/index.html#/pages/recipe-studio?mode=list'); await page.reload()
  const item = page.locator('.mine-item').filter({ hasText: title }).first()
  await expect(item).toContainText('自己写的')
  await item.getByText('公开分享', { exact: true }).click()
  await expect(item).toContainText('已公开')
  await page.goto('/index.html#/pages/plaza'); await page.reload()
  await page.locator('.search-input input').fill(title)
  await page.getByText('搜索', { exact: true }).click()
  await expect(page.locator('.recipe-card').filter({ hasText: title }).first()).toBeVisible()
})
