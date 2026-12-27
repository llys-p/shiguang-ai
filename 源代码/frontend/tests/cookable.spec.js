const { test, expect } = require('@playwright/test')

test('现在就能做只读取一次用量，调整人数和更新库存后按实际余量筛选', async ({page}) => {
  let requests = 0
  page.on('request', request => {
    if (request.url().endsWith('/api/plaza/cooking-index')) requests++
  })
  await page.addInitScript(() => localStorage.setItem('sg.household', JSON.stringify({
    type: 'object', data: { stock: { 1: 300, 2: 300 }, cooked: [] },
  })))
  await page.goto('/index.html#/pages/plaza')
  await page.locator('.cook-now').click()
  const tomato = page.locator('.plaza .recipe-card .title').filter({hasText:'番茄炒蛋'})
  const egg = page.locator('.plaza .recipe-card .title').filter({hasText:'蒸水蛋'})
  await expect(tomato).toBeVisible()
  await page.getByText('＋', {exact:true}).first().click()
  await expect(egg).toBeVisible()
  await expect(tomato).toHaveCount(0)
  await page.getByText('−', {exact:true}).first().click()
  await expect(tomato).toBeVisible()
  await page.evaluate(() => localStorage.setItem('sg.household', JSON.stringify({
    type:'object', data:{ stock:{ 2:300 }, cooked:[] },
  })))
  await page.getByText('−', {exact:true}).first().click()
  await expect(tomato).toHaveCount(0)
  await expect(egg).toBeVisible()
  expect(requests).toBe(1)
})
