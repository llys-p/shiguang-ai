const { test, expect } = require('@playwright/test')

const exact = (page, label) =>
  page.getByText(label, { exact: true }).filter({ visible: true })
const linkRow = (page, label) =>
  page.locator('.link-row:visible').filter({ hasText: label })

async function openHome(page) {
  await page.goto('/index.html#/pages/home')
  await expect(page.locator('.hello:visible')).toContainText('今天也要好好吃饭')
}
async function openSelect(page, resume = false) {
  await openHome(page)
  await page.goto('/index.html#/pages/select?' + (resume ? 'resume=1' : 'pantry=1'))
  await expect(exact(page, '查看推荐')).toBeVisible()
}
async function openProfile(page) {
  await openHome(page)
  await page.getByText('我的', { exact: true }).last().click()
  await linkRow(page, '饮食偏好与忌口').click()
  await expect(exact(page, '保存画像')).toBeVisible()
}
async function openFeatured(page) {
  await page.goto('/index.html#/pages/detail?id=4&servings=2')
  await expect(exact(page, '加入饮食计划')).toBeVisible()
}

test('画像默认值、长期忌口与单餐调整分别生效', async ({ page }) => {
  await openProfile(page)
  await exact(page, '厨房').click()
  await exact(page, '＋').click()
  await exact(page, '汤锅').click()
  await exact(page, '饮食偏好').click()
  await page.getByLabel('展开或收起长期忌口').click()
  await exact(page, '胡萝卜').click()
  await exact(page, '番茄').click()
  await exact(page, '保存画像').click()
  await expect(page).toHaveURL(/#\/pages\/personal/)
  await page.evaluate(() => localStorage.setItem('sg.household', JSON.stringify({
    type: 'object', data: { stock: { 2: 500, 3: 700 }, cooked: [] },
  })))
  await openSelect(page)
  await expect(exact(page, '3 人')).toBeVisible()
  await page.getByLabel('展开或收起这餐忌口').click()
  await expect(exact(page, '胡萝卜 · 长期忌口')).toBeVisible()
  await page.getByText('豆腐', { exact: true }).last().click()
  const submitted = page.waitForRequest((r) =>
    r.url().endsWith('/api/recommendations'),
  )
  await exact(page, '查看推荐').click()
  const query = (await submitted).postDataJSON()
  expect(query.servings).toBe(3)
  expect(query.tools.sort()).toEqual([1, 2])
  expect(query.avoid.sort()).toEqual([1, 4, 8])
  await expect(exact(page, '立即可做 · 1 道')).toBeVisible()
  await page.locator('.card:visible').filter({ hasText: '西葫芦炒蛋' }).click()
  await page
    .locator('.subline:visible')
    .filter({ hasText: '西葫芦' })
    .getByText('换食材')
    .click()
  await expect(exact(page, '香菇炒蛋')).toBeVisible()
  await openSelect(page)
  const next = page.waitForRequest((r) =>
    r.url().endsWith('/api/recommendations'),
  )
  await exact(page, '查看推荐').click()
  expect((await next).postDataJSON().avoid.sort()).toEqual([1, 8])
})

test('升级后保留旧收藏与人数，旧单餐忌口不会变成长期忌口', async ({
  page,
  request,
}) => {
  const saved = await (await request.get('/api/recipes/4?servings=4')).json()
  await openHome(page)
  await page.evaluate((detail) => {
    const write = (key, data) =>
      localStorage.setItem(key, JSON.stringify({ type: 'object', data }))
    write('sg.library', { favorites: [detail], custom: [] })
    write('sg.query', {
      servings: 4,
      ingredients: [2, 3],
      tools: [1, 2],
      avoid: [8],
    })
  }, saved)
  await page.getByText('我的', { exact: true }).last().click()
  await linkRow(page, '我的菜谱与收藏').click()
  await exact(page, '西葫芦炒蛋').click()
  await expect(page.locator('.page:visible')).toContainText('4 人份')
  await openSelect(page)
  await page.locator('.chip').filter({ hasText: '鸡蛋' }).first().click()
  await page.locator('.chip').filter({ hasText: '西葫芦' }).first().click()
  const submitted = page.waitForRequest((r) =>
    r.url().endsWith('/api/recommendations'),
  )
  await exact(page, '查看推荐').click()
  expect((await submitted).postDataJSON()).toMatchObject({
    servings: 4,
    tools: [1, 2],
    avoid: [],
  })
})
