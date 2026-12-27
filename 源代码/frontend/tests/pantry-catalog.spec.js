const { test, expect } = require('@playwright/test')
const { addShoppingItem, isCustomIngredientId, markCooked, pantryForCatalog, readHousehold, replaceStock, shoppingNeeds, stockForIngredient } = require('../src/household.js')

async function expand(page, label) {
  await page.locator('.shelf-link').filter({hasText:'我的库存'}).click()
  await page.locator('.stock-category').filter({hasText:label==='自己添加的食材'?'自定义':label}).click()
}

test('冰箱自定义食材可编辑和移除，别名按目录食材匹配', async ({ page }) => {
  await page.goto('/index.html')
  await page.evaluate(() => localStorage.setItem('sg.household', JSON.stringify({
    type: 'object',
    data: { stock: { 999: 24 }, cooked: ['previous-meal'] },
  })))
  await page.getByText('冰箱', { exact: true }).last().click()
  await page.locator('.shelf-link').filter({hasText:'添加食材'}).click()
  const search = page.locator('.search input')
  await search.fill('西红柿')
  const tomato = page.locator('.quick-list uni-button').filter({has:page.getByText('＋ 番茄 · 1个',{exact:true})})
  await tomato.click()
  await expect(tomato).toContainText('已有约1个')
  await tomato.click()
  await expect(tomato).toContainText('已有约2个')
  await expand(page, '蔬菜')
  await expect(page.locator('.stock-row').filter({ hasText: '番茄' })).toContainText('约2个')

  await page.locator('.shelf-link').filter({hasText:'添加食材'}).click()
  await search.fill('豌豆苗')
  await page.getByText('＋ 自定义添加食材', { exact: true }).click()
  await expect(page.locator('.custom-add .search input')).toHaveValue('豌豆苗')
  await expect(page.locator('.custom-fields')).toContainText('份')
  await page.getByText('放进冰箱', { exact: true }).click()
  await expand(page, '自己添加的食材')
  await page.locator('.stock-row').first().click()
  const customName = page.locator('.custom-name input')
  await expect(customName).toHaveValue('豌豆苗')
  const customId = await page.evaluate(() => JSON.parse(localStorage.getItem('sg.household')).data.custom[0].id)
  expect(isCustomIngredientId(customId)).toBe(true)
  await customName.fill('芥蓝苗')
  await customName.press('Tab')
  await expect(page.locator('.custom-row').filter({ hasText: '约1份' })).toBeVisible()

  await page.getByText('用冰箱食材找菜谱', { exact: true }).click()
  await expect(page.getByText('待收录的食材暂不参与匹配（芥蓝苗）。')).toBeVisible()
  const submitted = page.waitForRequest(request =>
    request.url().endsWith('/api/recommendations') && request.method() === 'POST')
  await page.getByText('查看推荐', { exact: true }).click()
  expect((await submitted).postDataJSON()).toMatchObject({
    ingredients: [1],
    stockGrams: { 1: 300 },
  })
  await expect(page.locator('.card:visible').filter({ hasText: '番茄炒蛋' })).toContainText('缺 200 克')

  await page.goto('/index.html')
  await page.getByText('冰箱', { exact: true }).last().click()
  await expect(page.locator('.stock-category').filter({ hasText: '自定义' }).locator('.stock-count')).toHaveText('1')
  await expand(page, '自己添加的食材')
  await page.locator('.stock-row').first().click()
  await expect(page.locator('.custom-row')).toBeVisible()
  await expect(customName).toHaveValue('芥蓝苗')
  await expect(page.locator('.custom-row')).toContainText('约1份')
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('sg.household')).data.custom[0].id)).toBe(customId)
  await page.getByText('移除', { exact: true }).last().click()
  await page.reload()
  await page.getByText('冰箱', { exact: true }).last().click()
  await expand(page, '蔬菜')
  await expect(page.locator('.custom-name')).toHaveCount(0)
  await expect(page.locator('.stock-row').filter({ hasText: '番茄' })).toContainText('约2个')
  const household = await page.evaluate(() => JSON.parse(localStorage.getItem('sg.household')).data)
  expect(household).toMatchObject({ stock: { 1: 300, 999: 24 }, cooked: ['previous-meal'], custom: [] })
})

test('旧自定义食材获得固定编号，采购和做饭使用同一份库存', () => {
  let saved = { stock: { 1: 25 }, cooked: ['previous-meal'], custom: [{ name: '豌豆苗', grams: 90 }] }
  const previousUni = global.uni
  global.uni = {
    getStorageSync: () => structuredClone(saved),
    setStorageSync: (_, value) => { saved = structuredClone(value) },
  }
  try {
    const migrated = readHousehold()
    const id = migrated.custom[0].id
    expect(isCustomIngredientId(id)).toBe(true)
    expect(readHousehold().custom[0].id).toBe(id)
    const entry = { key: 'meal-a', detail: { ingredients: [{ id, name: '豌豆苗', grams: 120 }] } }
    const future = { ...entry, key: 'meal-b' }
    const renamed = replaceStock(migrated.stock, [{ id, name: '芥蓝苗', grams: 90 }])
    const [purchase] = shoppingNeeds([entry, future], renamed)
    expect(purchase).toEqual({ id, name: '芥蓝苗', grams: 240, stock: 90, buy: 150 })
    expect(stockForIngredient(addShoppingItem(purchase), id)).toBe(240)
    expect(stockForIngredient(markCooked(entry), id)).toBe(120)
    expect(stockForIngredient(markCooked(entry), id)).toBe(120)
    expect(shoppingNeeds([entry, future], readHousehold())[0]).toMatchObject({ grams: 120, stock: 120, buy: 0 })

    const removed = replaceStock(readHousehold().stock, [])
    const [restock] = shoppingNeeds([future], removed)
    expect(restock).toMatchObject({ id, stock: 0, buy: 120 })
    expect(addShoppingItem(restock).custom).toEqual([{ id, name: '豌豆苗', grams: 120 }])

    const catalog = [{ id: 1, name: '番茄' }]
    const converted = pantryForCatalog({ ...readHousehold(), custom: [{ id, name: '西红柿', grams: 120 }] }, catalog)
    replaceStock(converted.stock, converted.custom, converted.customLinks)
    expect(stockForIngredient(readHousehold(), id)).toBe(145)
    expect(shoppingNeeds([future], readHousehold())[0]).toMatchObject({ id: 1, name: '番茄', stock: 145 })
    expect(markCooked(future).stock[1]).toBe(25)
  } finally {
    global.uni = previousUni
  }
})

test('新增食材可按厨具和用量推荐对应菜谱', async ({ request }) => {
  const response = await request.get('/api/catalog')
  expect(response.ok()).toBeTruthy()
  const { ingredients } = await response.json()
  expect(ingredients.length).toBeGreaterThanOrEqual(40)
  const broccoli = ingredients.find(item => item.name === '西兰花')
  const shrimp = ingredients.find(item => item.name === '虾仁')
  const matches = await request.post('/api/recommendations', {
    data: {
      servings: 2, ingredients: [broccoli.id, shrimp.id], tools: [1], avoid: [],
      stockGrams: { [broccoli.id]: 300, [shrimp.id]: 180 },
    },
  })
  expect(matches.ok()).toBeTruthy()
  const [match] = await matches.json()
  expect(match).toMatchObject({ dish: { title: '西兰花炒虾仁' }, percent: 100, missing: [] })
  const detail = await request.get(`/api/recipes/${match.dish.id}?servings=2`)
  expect(detail.ok()).toBeTruthy()
  expect(await detail.json()).toMatchObject({
    ingredients: [{ id: broccoli.id, grams: 300 }, { id: shrimp.id, grams: 180 }],
    tools: [{ id: 1, name: '炒锅' }],
    steps: [expect.any(String), expect.any(String), expect.any(String)],
  })
})
