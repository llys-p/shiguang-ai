const { test, expect } = require('@playwright/test')

const ALL_TOOLS = [1, 2, 3]

async function postRecommend(request, ingredients, stockGrams) {
  const body = {
    servings: 2,
    ingredients,
    tools: ALL_TOOLS,
    avoid: [],
  }
  if (stockGrams) body.stockGrams = stockGrams
  const response = await request.post('/api/recommendations', { data: body })
  expect(response.ok()).toBeTruthy()
  return await response.json()
}

// 回归：真实数据下，增加可用食材，满足制作条件的菜谱总数不得减少
test('增加可用食材不会减少菜谱总数（冰箱模式与手动模式，真实数据）', async ({ request }) => {
  // 冰箱模式：每种食材给足量库存
  const stock = {}
  const owned = []
  let previous = 0
  for (let id = 1; id <= 42; id++) {
    stock[id] = 5000
    owned.push(id)
    const count = (await postRecommend(request, owned, stock)).length
    expect(count, `冰箱链 n=${id} 数量下降`).toBeGreaterThanOrEqual(previous)
    previous = count
  }

  // 手动模式：无 stockGrams，逐个选中
  const picked = []
  previous = 0
  for (let id = 1; id <= 42; id++) {
    picked.push(id)
    const count = (await postRecommend(request, picked)).length
    expect(count, `手动链 n=${id} 数量下降`).toBeGreaterThanOrEqual(previous)
    previous = count
  }
})

test('随机集合对：食材更多的集合推荐数不会更少', async ({ request }) => {
  // 零依赖 LCG，保证可复现
  let state = 20261125
  const rnd = () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
  for (let round = 0; round < 120; round++) {
    const a = [], b = []
    const stockA = {}, stockB = {}
    for (let id = 1; id <= 42; id++) {
      const r = rnd()
      if (r < 0.33) {
        a.push(id); b.push(id)
        const g = 1 + Math.floor(rnd() * 4000)
        stockA[id] = g; stockB[id] = g
      } else if (r < 0.66) {
        b.push(id)
        stockB[id] = 1 + Math.floor(rnd() * 4000)
      }
    }
    const ca = (await postRecommend(request, a, stockA)).length
    const cb = (await postRecommend(request, b, stockB)).length
    expect(cb).toBeGreaterThanOrEqual(ca)
  }
})

test('UI：增加食材后卡片数不减少，优先消耗标记会随请求发出', async ({ page }) => {
  await page.goto('/index.html')
  await page.evaluate(() => localStorage.clear())
  await page.goto('/index.html')
  await page.goto('/index.html#/pages/select?pantry=1')
  await page.locator('.chip').filter({ hasText: '西葫芦' }).first().click()
  await page.getByText('查看推荐', { exact: true }).click()
  await page.waitForTimeout(600)
  const firstCount = await page.locator('.card:visible').count()

  await page.getByText('调整选择', { exact: true }).click()
  // 增加一种此前未选的食材
  await page.locator('.chip').filter({ hasText: '番茄' }).first().click()
  // 把番茄设为优先消耗
  await page.locator('.chip').filter({ hasText: '番茄 · 设为优先' }).first().click()
  const sent = page.waitForRequest(r => r.url().endsWith('/api/recommendations'))
  await page.getByText('查看推荐', { exact: true }).click()
  const payload = (await sent).postDataJSON()
  expect(payload.priorityIngredients).toContain(1)
  await page.waitForTimeout(600)
  expect(await page.locator('.card:visible').count()).toBeGreaterThanOrEqual(firstCount)
  // 分类分组标题可见
  await expect(page.getByText(/立即可做|简单补充|AI 灵活调整/).first()).toBeVisible()
})

test('冰箱 10 种食材各一单位时不再返回空结果', async ({ page }) => {
  const stock = { 1:150, 2:200, 3:200, 4:300, 5:60, 6:150, 7:200, 8:100, 9:200, 10:200 }
  await page.goto('/index.html')
  await page.evaluate((s) => {
    localStorage.clear()
    localStorage.setItem('sg.household', JSON.stringify({
      type: 'object', data: { stock: s, cooked: [], custom: [], customLinks: {} },
    }))
  }, stock)
  await page.goto('/index.html')
  await page.goto('/index.html#/pages/select?pantry=1')
  await page.getByText('查看推荐', { exact: true }).click()
  await page.waitForTimeout(900)
  expect(await page.locator('.card:visible').count()).toBeGreaterThan(0)
  await expect(page.getByText(/当前食材、厨具和忌口没有合适/)).toHaveCount(0)
})

test('AI 选菜为每道推荐展示具体推荐理由', async ({ page }) => {
  await page.goto('/index.html')
  await page.evaluate(() => localStorage.clear())
  await page.goto('/index.html')
  await page.goto('/index.html#/pages/ai-meal')
  await page.getByText('给我推荐', { exact: true }).click()
  await expect(page.locator('.suggestion').first()).toBeVisible({ timeout: 25000 })
  const first = page.locator('.suggestion').first()
  await expect(first.locator('.reasons-title')).toHaveText(/^(AI 选菜理由|推荐理由)$/)
  const lines = await first.locator('.reason-line').allTextContents()
  expect(lines.length).toBeGreaterThan(0)
  expect(lines.join('')).toMatch(/还需补充|够做这道菜/)
})
