const { test, expect } = require('@playwright/test')

async function send(page, text) {
  const replies = page.locator('.message-row.assistant')
  const previousCount = await replies.count()
  // uni-app throttles successive taps on the same button briefly.
  await page.waitForTimeout(350)
  await page.locator('.composer textarea').fill(text)
  await page.getByText('发送', { exact: true }).last().click()
  await expect(replies).toHaveCount(previousCount + 1, { timeout: 30000 })
  return replies.last()
}

async function confirm(page, text, label) {
  const reply = await send(page, text)
  await expect(reply.locator('.confirm')).toContainText(label)
  await reply.locator('.confirm-btn').click()
  await expect(reply.locator('.confirm-label')).toHaveText('档案已更新')
}

test('聊天中确认体重、训练、口味和预算，下轮推荐自动复用', async ({ page }) => {
  await page.goto('/index.html#/pages/ai-workbench')
  const reply = await send(page, '我现在72公斤。')
  await expect(reply.locator('.confirm')).toContainText('72 kg')
  expect(await page.evaluate(() => localStorage.getItem('sg.wellness'))).toBeNull()
  await reply.locator('.confirm-btn').click()
  await expect(reply.locator('.confirm-label')).toHaveText('档案已更新')
  await expect((await send(page, '我现在72公斤。')).locator('.confirm')).toHaveCount(0)
  await confirm(page, '最近每周练三次力量训练。', '力量训练 3 次')
  await confirm(page, '我不喜欢吃香菜。', '香菜')
  await confirm(page, '以后尽量推荐便宜一点的菜。', '优先省钱')
  await page.reload()
  await expect(page.locator('.confirm-btn[disabled]')).toHaveCount(4)
  const request = page.waitForRequest(req => req.url().endsWith('/api/ai/workbench'))
  await send(page, '推荐一顿晚餐')
  const { context } = (await request).postDataJSON()
  expect(context.energyInput).toMatchObject({ weightKg: 72, workoutsPerWeek: 3, workoutType: 'STRENGTH', strengthTraining: true })
  expect(context.budget).toBe('light')
  const catalog = await (await page.request.get('/api/catalog')).json()
  const coriander = catalog.ingredients.find(row => row.name === '香菜')
  if (coriander) expect(context.dislikedIngredients).toContain(coriander.id)
  else expect(context.habits).toContain('香菜')
  expect(context.avoid).toEqual([])
})

test('临时要求、目标体重和他人信息均不变成档案更新卡片', async ({ page }) => {
  await page.goto('/index.html#/pages/ai-workbench')
  for (const text of ['今天不喜欢吃鸡胸肉。', '我想减到72公斤。', '妈妈现在72公斤。', '这顿推荐便宜一点的菜。']) {
    const reply = await send(page, text)
    await expect(reply.locator('.confirm')).toHaveCount(0)
  }
  expect(await page.evaluate(() => localStorage.getItem('sg.wellness'))).toBeNull()
})

