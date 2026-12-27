const { test, expect } = require('@playwright/test')

async function stock(page, name, count) {
  const search = page.locator('.search input')
  await search.fill(name)
  const add = page.locator('.quick-list uni-button').filter({ hasText: new RegExp(`＋ ${name} · 1`) }).first()
  for (let i = 0; i < count; i++) {
    await add.click()
    await page.waitForTimeout(350) // uni-app briefly suppresses repeated taps on one button
  }
}
async function expand(page, label) {
  await page.locator('.shelf-link').filter({hasText:'我的库存'}).click()
  await page.locator('.stock-category').filter({hasText:label==='自己添加的食材'?'自定义':label}).click()
}

test('按个和根登记库存，计划采购与做饭后扣除同一份库存', async ({ page }) => {
  await page.goto('/index.html')
  await page.getByText('冰箱', { exact: true }).last().click()
  await page.locator('.shelf-link').filter({hasText:'添加食材'}).click()
  await stock(page, '鸡蛋', 4)
  await stock(page, '西葫芦', 1)
  await expand(page, '蛋、豆、肉和海鲜')
  await expect(page.locator('.stock-row').filter({ hasText: '鸡蛋' })).toContainText('约4个')
  await expand(page, '蔬菜')
  await expect(page.locator('.stock-row').filter({ hasText: '西葫芦' })).toContainText('约1根')

  await page.getByText('用冰箱食材找菜谱', { exact: true }).click()
  await page.getByText('查看推荐', { exact: true }).click()
  await page.locator('.card:visible').filter({ hasText: '西葫芦炒蛋' }).click()
  await page.getByText('加入饮食计划', { exact: true }).click()
  await page.getByText('保存安排', { exact: true }).click()
  await expect(page.getByText('已加入饮食计划。', { exact: true })).toBeVisible()
  await page.getByText('查看饮食计划', { exact: true }).click()

  await page.getByText('冰箱', { exact: true }).last().click()
  await page.locator('.shelf-link').filter({hasText:'去采购'}).click()
  await expect(page.getByText('需买 100 克 · 已买', { exact: true })).toBeVisible()
  await page.getByText('需买 100 克 · 已买', { exact: true }).click()
  await expect(page.getByText('冰箱食材够用', { exact: false })).toBeVisible()

  await page.getByText('计划', { exact: true }).last().click()
  await page.locator('.entry:visible').getByText('做', { exact: true }).click()
  await expect(page.getByText('已做', { exact: true })).toBeVisible()
  const household = await page.evaluate(() => JSON.parse(localStorage.getItem('sg.household')).data)
  expect(household.stock).toMatchObject({ 2: 0, 3: 0 })
  await page.getByText('冰箱', { exact: true }).last().click()
  await page.locator('.shelf-link').filter({hasText:'我的库存'}).click()
  await expect(page.locator('.stock-row').filter({ hasText: '西葫芦' })).toHaveCount(0)
})

test('冰箱推荐按人数核对用量，一根西葫芦不会误判为备齐', async ({ page }) => {
  await page.goto('/index.html')
  await page.getByText('冰箱', { exact: true }).last().click()
  await page.locator('.shelf-link').filter({hasText:'添加食材'}).click()
  await stock(page, '鸡蛋', 4)
  await stock(page, '西葫芦', 1)
  await expand(page,'蔬菜')
  await page.getByText('用冰箱食材找菜谱', { exact: true }).click()
  await page.getByText('查看推荐', { exact: true }).click()
  await expect(page.locator('.card:visible').filter({ hasText: '西葫芦炒蛋' })).toContainText('缺 100 克')
})

test('可直接自定义添加目录外食材，并在刷新后继续保存数量', async ({ page }) => {
  await page.goto('/index.html#/pages/pantry')
  await page.locator('.shelf-link').filter({hasText:'添加食材'}).click()
  await page.getByText('＋ 自定义添加食材', { exact: true }).click()
  await page.locator('.custom-add input').first().fill('牛肝菌')
  await page.locator('.custom-add input').nth(1).fill('2')
  await page.locator('.unit-chip').filter({ hasText: '把' }).click()
  await page.getByText('放进冰箱', { exact: true }).click()
  await expand(page, '自己添加的食材')
  await page.locator('.stock-row').first().click()
  await expect(page.locator('.custom-row input')).toHaveValue('牛肝菌')
  await expect(page.locator('.custom-row')).toContainText('约2把')
  await page.reload()
  await expand(page, '自己添加的食材')
  await page.locator('.stock-row').first().click()
  await expect(page.locator('.custom-row input')).toHaveValue('牛肝菌')
  await expect(page.locator('.custom-row')).toContainText('约2把')
  let sentContext
  await page.route('**/api/ai/workbench', async route => {
    sentContext = route.request().postDataJSON().context
    await route.fulfill({ contentType: 'application/json', body: JSON.stringify({ type: 'assistant_response', source: 'RULE_FALLBACK', blocks: [{ type: 'text', content: '已收到食材记录。' }] }) })
  })
  await page.goto('/index.html#/pages/ai-workbench')
  await page.locator('.input textarea:visible').fill('冰箱里有什么？')
  await page.getByText('发送', { exact: true }).click()
  await expect(page.getByText('已收到食材记录。', { exact: true })).toBeVisible()
  expect(sentContext.customStock).toEqual([{ name: '牛肝菌', grams: 400 }])
})
