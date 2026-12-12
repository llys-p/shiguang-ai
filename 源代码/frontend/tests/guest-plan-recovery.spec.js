const { test, expect } = require('@playwright/test')

test('计划页在本机数据库更换后恢复过期角色凭证', async ({ page }) => {
  await page.goto('/index.html#/pages/home')
  await page.evaluate(() => localStorage.setItem('sg.planGuestToken', 'x'.repeat(43)))

  const recovered = page.waitForResponse(response =>
    response.url().includes('/api/plans/entries?') && response.status() === 200,
  { timeout: 15000 })
  await page.goto('/index.html#/pages/plan')
  await recovered
  await expect(page.getByText('计划身份已失效，请重新打开当前角色。')).toHaveCount(0)
  await expect.poll(() => page.evaluate(() => localStorage.getItem('sg.planGuestToken') || ''),
    { timeout: 15000 })
    .toMatch(/^[A-Za-z0-9_-]{43}$/)
  const token = await page.evaluate(() => localStorage.getItem('sg.planGuestToken'))
  expect(token).not.toBe('x'.repeat(43))
  await expect.poll(async () => {
    const response = await page.request.get('/api/plans/entries', {
      headers: { Authorization: `Bearer ${token}` },
    })
    return response.status()
  }).toBe(200)
})

test('同步计划的请求返回前切换角色，不把原角色计划写入新角色', async ({ page }) => {
  await page.goto('/index.html#/pages/home')
  const session = await (await page.request.post('/api/plan-sessions')).json()
  const date = new Date().toLocaleDateString('sv-SE')
  await page.request.post('/api/plans/entries', {
    headers: { Authorization: `Bearer ${session.token}` },
    data: { recipeId: 1, date, meal: 'dinner', servings: 2 },
  })
  await page.evaluate(token => localStorage.setItem('sg.planGuestToken', token), session.token)

  let releaseResponse
  const held = new Promise(resolve => { releaseResponse = resolve })
  let requestStarted
  const started = new Promise(resolve => { requestStarted = resolve })
  await page.route('**/api/plans/entries?*', async route => {
    requestStarted()
    await held
    await route.continue()
  })
  await page.goto('/index.html#/pages/plan')
  await started
  await page.goto('/index.html#/pages/roles')
  await page.locator('.create-card input').fill('新角色')
  await page.getByText('创建并切换到新角色', { exact: true }).click()
  releaseResponse()
  await page.goto('/index.html#/pages/plan')
  await expect(page.locator('.entry-recipe:visible')).toHaveCount(0)
  const privatePlans = await page.evaluate(() => Object.keys(localStorage)
    .filter(key => key.startsWith('sg.role.') && key.endsWith('.mealPlan'))
    .map(key => localStorage.getItem(key)))
  expect(privatePlans.every(value => !value || value.includes('"data":[]'))).toBe(true)
})
