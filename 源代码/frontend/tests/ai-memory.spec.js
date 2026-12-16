const { test, expect } = require('@playwright/test')

const exact = (page, label) => page.getByText(label, { exact: true })

test('AI 对话会提取明确偏好与临时需求，并在回复中展示查询过程与库存营养卡片', async ({ page }) => {
  await page.route('**/api/ai/workbench', async route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ type: 'assistant_response', source: 'RULE_FALLBACK', blocks: [
      { type: 'text', content: '已按减脂目标帮你安排。' },
      { type: 'tool_activity', title: '已完成的查询', data: [
        { tool: 'get_user_profile', label: '查看饮食档案', ok: true, durationMs: 3 },
        { tool: 'get_fridge_inventory', label: '查看冰箱食材', ok: true, durationMs: 2 },
      ] },
      { type: 'fridge_inventory', data: { items: [{ id: 1, name: '番茄', grams: 150 }], custom: [{ name: '食用油', grams: 12 }], summary: '2 种食材' } },
      { type: 'nutrition_summary', data: { date: '2026-12-16', foodCount: 1, groupTotals: { PROTEIN: 180, VEGETABLE: 150 }, mealTotals: {}, foods: [], kcalComputed: false, note: '仅按记录重量汇总，未计算热量。' } },
    ] }),
  }))
  await page.goto('/index.html#/pages/ai-workbench')
  await page.locator('.input textarea:visible').fill('我最近准备减脂，不太喜欢吃香菜，平时晚上都在学校食堂吃，今天不想吃鸡蛋')
  await page.getByText('发送', { exact: true }).click()

  await exact(page, '已按减脂目标帮你安排。').waitFor()
  await expect(exact(page, '已完成的查询')).toBeVisible()
  await expect(exact(page, '查看冰箱食材')).toBeVisible()
  await expect(exact(page, '当前可用食材')).toBeVisible()
  await expect(exact(page, '番茄')).toBeVisible()
  await expect(exact(page, '实际记录的重量')).toBeVisible()
  await expect(exact(page, '蛋白质')).toBeVisible()
  await expect(exact(page, '180g')).toBeVisible()

  // 记忆更新卡片：长期偏好 + 临时需求同时出现
  await expect(exact(page, '已记住这些信息')).toBeVisible()
  await expect(page.locator('.memory-update').getByText('不喜欢吃香菜', { exact: true })).toBeVisible()
  await expect(page.locator('.memory-update').getByText('今天不想吃鸡蛋', { exact: true })).toBeVisible()
  await expect(page.locator('.memory-update').getByText(/临时 · 有效至 \d{4}-\d{2}-\d{2}/)).toBeVisible()
  await expect(page.locator('.memory-update').getByText('当前饮食目标：减脂', { exact: true })).toBeVisible()
  await expect(page.locator('.memory-update').getByText('晚餐通常在学校食堂吃', { exact: true })).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(1)

  // 个人中心入口与记忆管理页
  await page.goto('/index.html#/pages/personal')
  const entry = page.locator('.link-row:visible').filter({ hasText: 'AI 记忆' })
  await expect(entry).toContainText('生效中')
  await entry.click()
  await expect(exact(page, 'AI 记忆').first()).toBeVisible()
  await expect(page.locator('.memory-card')).toHaveCount(4)
  const dislikeCard = page.locator('.memory-card').filter({ hasText: '不喜欢吃香菜' })
  await dislikeCard.getByText('停用', { exact: true }).click()
  await expect(page.locator('.pill').first()).toContainText('生效中 3')
  await dislikeCard.getByText('启用', { exact: true }).click()
  await expect(page.locator('.pill').first()).toContainText('生效中 4')

  // 手动添加
  await page.locator('.add-input input').fill('没有烤箱')
  await page.locator('.type-row').getByText('烹饪习惯', { exact: true }).click()
  await page.locator('.add-card').getByText('添加', { exact: true }).click()
  await expect(page.locator('.memory-card').filter({ hasText: '没有烤箱' })).toBeVisible()
})

test('临时需求不覆盖长期偏好，新的明确表达会替代旧记忆', async ({ page }) => {
  await page.route('**/api/ai/workbench', route => route.fulfill({
    contentType: 'application/json',
    body: JSON.stringify({ type: 'assistant_response', source: 'RULE_FALLBACK', blocks: [{ type: 'text', content: '好的。' }] }),
  }))
  const send = async message => {
    const replies = page.locator('.message-row.assistant:not(#thinking)')
    const before = await replies.count()
    await page.locator('.input textarea:visible').fill(message)
    await page.waitForTimeout(350)
    await page.getByText('发送', { exact: true }).click()
    await expect(replies).toHaveCount(before + 1)
    await expect(page.locator('#thinking')).toHaveCount(0)
    const confirmation = replies.last().locator('.confirm-btn')
    if (await confirmation.count()) {
      await confirmation.click()
      await expect(confirmation).toHaveText('已确认')
    }
  }
  await page.goto('/index.html#/pages/ai-workbench')
  await send('我不喜欢吃香菜')
  await send('今天不想吃香菜')
  await page.goto('/index.html#/pages/ai-memory')
  // 长期偏好仍生效，临时需求单独一条
  const cards = page.locator('.memory-card')
  await expect(cards.filter({ hasText: '不喜欢吃香菜' })).toHaveCount(1)
  await expect(cards.filter({ hasText: '今天不想吃香菜' })).toHaveCount(1)

  // 明确纠正后旧偏好被标记为已更新
  await page.goto('/index.html#/pages/ai-workbench')
  await send('其实我现在喜欢吃香菜了')
  await page.goto('/index.html#/pages/ai-memory')
  await expect(cards.filter({ hasText: '已被更新' })).toHaveCount(1)
  await expect(page.locator('.pill').first()).toContainText('生效中 2')
  await expect(page.locator('.memory-card').filter({ hasText: '已停用' })).toHaveCount(0)
})

test('切换角色后 AI 记忆互相隔离', async ({ page }) => {
  await page.goto('/index.html#/pages/ai-memory')
  await page.locator('.add-input input').fill('预算偏紧')
  await page.locator('.type-row').getByText('预算偏好', { exact: true }).click()
  await page.locator('.add-card').getByText('添加', { exact: true }).click()
  await expect(page.locator('.memory-card').filter({ hasText: '预算偏紧' })).toBeVisible()

  await page.goto('/index.html#/pages/roles')
  await page.locator('.create-card input').fill('爸爸')
  await page.getByText('创建并切换到新角色', { exact: true }).click()
  await expect(page.locator('.role-item:visible').filter({ hasText: '爸爸' })).toBeVisible()
  await page.goto('/index.html#/pages/ai-memory')
  await expect(page.locator('.memory-card')).toHaveCount(0)

  await page.goto('/index.html#/pages/roles')
  await page.locator('.role-item:visible').filter({ hasText: '我' }).getByText('切换', { exact: true }).click()
  await page.goto('/index.html#/pages/ai-memory')
  await expect(page.locator('.memory-card').filter({ hasText: '预算偏紧' })).toBeVisible()
})
