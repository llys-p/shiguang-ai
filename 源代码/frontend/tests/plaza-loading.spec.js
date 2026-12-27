const { test, expect } = require('@playwright/test')

test('广场按需加载图和筛选项，往返冰箱复用公开目录', async ({page}) => {
  const requests = []
  page.on('request', req => requests.push(new URL(req.url()).pathname))
  await page.goto('/index.html#/pages/plaza')
  const last = page.locator('.recipe-card .thumb-wrap').last()
  await expect(last).toBeAttached()
  await expect(last.locator('uni-image')).toHaveCount(0)
  expect(requests).not.toContain('/api/plaza/filters')
  await last.scrollIntoViewIfNeeded()
  await expect(last.locator('uni-image img')).toHaveJSProperty('complete', true)
  await expect.poll(() => last.locator('img').evaluate(el => el.naturalWidth)).toBeGreaterThan(0)
  for (let i = 0; i < 2; i++) {
    await page.getByText('冰箱', {exact:true}).last().click()
    await expect(page.locator('.shelf-nav:visible')).toBeVisible()
    await page.getByText('美食广场', {exact:true}).last().click()
    await expect(page.locator('.featured:visible')).toBeVisible()
  }
  expect(requests.filter(path => path === '/api/catalog')).toHaveLength(1)
  await page.locator('.filter-toggle').click()
  await expect(page.getByText('≤ 15 分钟', {exact:true})).toBeVisible()
  expect(requests.filter(path => path === '/api/plaza/filters')).toHaveLength(1)
})

test('快速更换搜索词，迟到的旧结果不会覆盖新菜谱', async ({page}) => {
  let resume
  const gate = new Promise(resolve => { resume = resolve })
  await page.route('**/api/plaza/recipes?*',async route=>{
    if (new URL(route.request().url()).searchParams.get('q') === '番茄') await gate
    await route.continue()
  })
  await page.goto('/index.html#/pages/plaza')
  const search = async q => {
    await page.locator('.search-input input').fill(q)
    await page.locator('.search-btn').click()
  }
  const old = req => new URL(req.url()).searchParams.get('q') === '番茄'
  const started = page.waitForRequest(old)
  await search('番茄')
  await started
  await search('豆腐')
  const first = page.locator('.recipe-card:visible').first()
  await expect(first).toContainText('豆腐')
  const finished = page.waitForResponse(old)
  resume()
  await finished
  await expect(first).toContainText('豆腐')
})
