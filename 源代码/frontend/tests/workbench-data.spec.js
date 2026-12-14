const { test, expect } = require('@playwright/test')

async function openDataPage(page) {
  await page.goto('/index.html#/pages/home')
  await page.evaluate(() => localStorage.clear())
  await page.reload()
}

async function moduleCall(page, modulePath, expression) {
  return page.evaluate(async ({ modulePath, expression }) => {
    const module = await import(modulePath)
    return (0, eval)(expression)(module)
  }, { modulePath, expression })
}

test.describe('AI workbench data layer', () => {
  test.skip(!process.env.TEST_SOURCE_MODULES, 'These module tests require the Vite dev server and TEST_SOURCE_MODULES=1.')
  test('changed and homemade dishes stay unquantified after removal from the plan', async ({ page }) => {
    await openDataPage(page)
    const result = await page.evaluate(async () => {
      const { api } = await import('/src/kitchen.js')
      const { todayDate, planNutritionFood, savePlanEntry, removePlanEntry } = await import('/src/meal-plan.js')
      const { recordEaten, readActualMeals } = await import('/src/progress.js')
      const { actualFoods, nutritionSummary } = await import('/src/energy.js')
      const date = todayDate()
      const detail = await api('/recipes/2?servings=2')
      const changed = JSON.parse(JSON.stringify(detail))
      changed.ingredients[0].grams += 10
      const { entry } = savePlanEntry({ date, meal: 'dinner', detail: changed })
      recordEaten(entry, 0.5)
      removePlanEntry(entry.key)
      const legacy = { date, key: 'deleted-old-plan', title: detail.dish.title, dishId: detail.dish.id, servings: 1 }
      const foods = actualFoods(date, [], [...readActualMeals(), legacy], { foods: [] })
      const custom = { ...detail, dish: { ...detail.dish, id: -1, title: '番茄' } }
      return nutritionSummary([...foods, planNutritionFood(custom), planNutritionFood(detail, 0.5)], true)
    })
    expect(result.listedItems).toBe(4)
    expect(result.coveredItems).toBe(1)
    expect(result.complete).toBe(false)
    expect(result.total).toBeNull()
    expect(result.knownOnly.kcal).toBe(48.2)
    expect(result.items.map(item => item.complete)).toEqual([false, false, false, true])
  })

  test('context snapshots remain immutable when body data changes', async ({ page }) => {
    await openDataPage(page)
    const before = await moduleCall(page, '/src/ai-workbench-context.js', `m => {
      localStorage.setItem('sg.bodyProfile', JSON.stringify({ type: 'object', data: { age: 30, heightCm: 170, weightKg: 70, formulaSex: 'male', activity: 'light', special: 'none' } }))
      return m.buildWorkbenchContext()
    }`)
    await page.evaluate(() => localStorage.setItem('sg.bodyProfile', JSON.stringify({ type: 'object', data: { age: 30, heightCm: 170, weightKg: 66, formulaSex: 'male', activity: 'light', special: 'none' } })))
    expect(before.body.weightKg).toBe(70)
    const after = await moduleCall(page, '/src/ai-workbench-context.js', 'm => m.buildWorkbenchContext()')
    expect(after.body.weightKg).toBe(66)
    expect(before.meta.hash).not.toBe(after.meta.hash)
  })

  test('conversations are isolated by active role and invalid branch ids are rejected', async ({ page }) => {
    await openDataPage(page)
    const result = await page.evaluate(async () => {
      const m = await import('/src/ai-workbench-sessions.js')
      const roles = await import('/src/roles.js')
      const role = m.createConversation({ title: '默认对话' })
      m.appendMessage(role.id, { role: 'user', content: '测试' })
      const other = roles.createRole({ name: '妈妈' })
      const privateConversation = m.createConversation({ title: '妈妈对话' })
      let invalid = false
      try { m.branchConversation(privateConversation.id, { fromMessageId: 'missing' }) } catch { invalid = true }
      roles.switchRole('me')
      return { id: other.id, invalid }
    })
    expect(result.invalid).toBe(true)
    const defaultList = await moduleCall(page, '/src/ai-workbench-sessions.js', 'm => m.listConversations()')
    expect(defaultList).toHaveLength(1)
  })

  test('conversation limit rejects a new chat without deleting old history', async ({ page }) => {
    await openDataPage(page)
    const result = await page.evaluate(async () => {
      const sessions = await import('/src/ai-workbench-sessions.js')
      for (let i = 0; i < 20; i++) sessions.createConversation({ title: `对话 ${i}` })
      const before = sessions.listConversations().map(item => item.id)
      let rejected = false
      try { sessions.createConversation({ title: '第 21 个' }) } catch { rejected = true }
      const after = sessions.listConversations().map(item => item.id)
      return { rejected, before, after }
    })
    expect(result.rejected).toBe(true)
    expect(result.after).toEqual(result.before)
  })

  test('unconfirmed actions do not write and stale proposals are rejected', async ({ page }) => {
    await openDataPage(page)
    const result = await moduleCall(page, '/src/ai-workbench-actions.js', `m => {
      const context = m.previewAction({ type: 'RECORD_FOOD', status: 'PENDING_CONFIRMATION', summary: '记录鸡蛋', date: new Date().toISOString().slice(0, 10), meal: 'dinner', group: 'PROTEIN', name: '鸡蛋', grams: 100 })
      let unconfirmed = false
      try { m.executeAction(context) } catch { unconfirmed = true }
      localStorage.setItem('sg.profile', JSON.stringify({ type: 'object', data: { servings: 2, tools: [1], avoid: [2], likes: [], dislikes: [] } }))
      let stale = false
      try { m.executeAction(context, { confirm: true }) } catch { stale = true }
      return { unconfirmed, stale }
    }`)
    expect(result).toEqual({ unconfirmed: true, stale: true })
  })

  test('confirmed food action is idempotent across reloads', async ({ page }) => {
    await openDataPage(page)
    const proposal = await moduleCall(page, '/src/ai-workbench-actions.js', `m => m.previewAction({ type: 'RECORD_FOOD', status: 'PENDING_CONFIRMATION', summary: '记录豆腐', date: new Date().toISOString().slice(0, 10), meal: 'dinner', group: 'PROTEIN', name: '豆腐', grams: 120 })`)
    const first = await page.evaluate(async proposal => {
      const m = await import('/src/ai-workbench-actions.js')
      return m.executeAction(proposal, { confirm: true })
    }, proposal)
    await page.reload()
    const second = await page.evaluate(async proposal => {
      const m = await import('/src/ai-workbench-actions.js')
      return m.executeAction(proposal, { confirm: true })
    }, proposal)
    expect(second).toEqual(first)
    const count = await page.evaluate(() => JSON.parse(localStorage.getItem('sg.wellness') || '{}').data?.days?.[new Date().toISOString().slice(0, 10)]?.foods?.length || 0)
    expect(count).toBe(1)
  })

  test('batch plan confirms atomically, rejects conflicts, and is idempotent', async ({ page }) => {
    await openDataPage(page)
    const result = await page.evaluate(async () => {
      const actions = await import('/src/ai-workbench-actions.js')
      const plan = await import('/src/meal-plan.js')
      const today = plan.todayDate()
      const tomorrow = plan.shiftPlanDate(today, 1)
      const detail = title => ({ dish: { id: { A: 41, B: 42, C: 43 }[title], title, minutes: 15, intro: '家常菜' }, servings: 2, ingredients: [{ id: 2, name: '鸡蛋', grams: 100 }], tools: [{ id: 1, name: '炒锅' }], steps: ['加热'] })
      const existing = detail('A')
      plan.savePlanEntry({ date: today, meal: 'dinner', detail: existing })
      plan.savePlanEntry({ date: today, meal: 'dinner', detail: detail('B') })
      const proposal = actions.previewAction({ type: 'PLAN_DAY', status: 'PENDING_CONFIRMATION', summary: '安排计划', entries: [
        { date: tomorrow, meal: 'lunch', servings: 2, recipeId: 42, detail: detail('B') },
        { date: today, meal: 'dinner', servings: 2, recipeId: 43, detail: detail('C') },
      ] })
      let rejected = false
      try { actions.executeAction(proposal, { confirm: true }) } catch { rejected = true }
      const afterReject = plan.getPlanEntries().length
      const good = actions.previewAction({ type: 'PLAN_DAY', status: 'PENDING_CONFIRMATION', entries: [{ date: tomorrow, meal: 'lunch', servings: 2, recipeId: 42, detail: detail('B') }] })
      const first = actions.executeAction(good, { confirm: true })
      const second = actions.executeAction(good, { confirm: true })
      return { rejected, afterReject, first, second, total: plan.getPlanEntries().length }
    })
    expect(result.rejected).toBe(true)
    expect(result.afterReject).toBe(2)
    expect(result.second).toEqual(result.first)
    expect(result.total).toBe(3)
  })

  test('pantry proposals preserve household metadata and set dislike removes likes', async ({ page }) => {
    await openDataPage(page)
    const result = await page.evaluate(async () => {
      localStorage.setItem('sg.household', JSON.stringify({ type: 'object', data: { stock: { 2: 100 }, cooked: [], custom: [{ id: 'c-a-b', name: '自定义豆', grams: 20 }], customLinks: {} } }))
      localStorage.setItem('sg.profile', JSON.stringify({ type: 'object', data: { servings: 2, tools: [1], avoid: [], likes: [2], dislikes: [] } }))
      const actions = await import('/src/ai-workbench-actions.js')
      const pantry = actions.previewAction({ type: 'PANTRY_ADD', ingredientId: 2, name: '鸡蛋', grams: 50, summary: '补充鸡蛋' })
      const first = actions.executeAction(pantry, { confirm: true })
      const second = actions.executeAction(pantry, { confirm: true })
      const dislike = actions.previewAction({ type: 'SET_DISLIKE', ingredientId: 2, name: '鸡蛋', summary: '以后少推荐鸡蛋' })
      actions.executeAction(dislike, { confirm: true })
      return { first, second, household: JSON.parse(localStorage.getItem('sg.household')).data, profile: JSON.parse(localStorage.getItem('sg.profile')).data }
    })
    expect(result.second).toEqual(result.first)
    expect(result.household.stock['2']).toBe(150)
    expect(result.household.custom).toHaveLength(1)
    expect(result.profile.likes).not.toContain(2)
    expect(result.profile.dislikes).toContain(2)
  })

  test('goal proposals persist long-term and seven-day period goals idempotently', async ({ page }) => {
    await openDataPage(page)
    const result = await page.evaluate(async () => {
      const actions = await import('/src/ai-workbench-actions.js')
      const periods = await import('/src/goal-periods.js')
      const plan = await import('/src/meal-plan.js')
      const start = plan.todayDate()
      const proposal = actions.previewAction({ type: 'SET_GOAL', mode: 'PERIOD', goal: 'WEIGHT', start, end: plan.shiftPlanDate(start, 6), summary: '阶段减重目标' })
      const first = actions.executeAction(proposal, { confirm: true })
      const second = actions.executeAction(proposal, { confirm: true })
      const invalid = actions.previewAction({ type: 'SET_GOAL', mode: 'PERIOD', goal: 'FITNESS', start, end: plan.shiftPlanDate(start, 8) })
      let rejected = false
      try { actions.executeAction(invalid, { confirm: true }) } catch { rejected = true }
      return { first, second, rejected, goal: periods.effectiveGoal(start), count: periods.readGoalPeriods().length }
    })
    expect(result.second).toEqual(result.first)
    expect(result.rejected).toBe(true)
    expect(result.goal).toBe('WEIGHT')
    expect(result.count).toBe(1)
  })

  test('remove and replace proposals affect only the requested plan slot', async ({ page }) => {
    await openDataPage(page)
    const result = await page.evaluate(async () => {
      const actions = await import('/src/ai-workbench-actions.js')
      const plan = await import('/src/meal-plan.js')
      const today = plan.todayDate()
      const detail = (id, title) => ({ dish: { id, title, minutes: 15, intro: '家常菜' }, servings: 2, ingredients: [{ id: 2, name: '鸡蛋', grams: 100 }], tools: [{ id: 1, name: '炒锅' }], steps: ['加热'] })
      plan.savePlanEntry({ date: today, meal: 'lunch', detail: detail(51, '午餐旧菜') })
      plan.savePlanEntry({ date: today, meal: 'dinner', detail: detail(52, '晚餐保留') })
      const remove = actions.previewAction({ type: 'REMOVE_PLAN', date: today, meal: 'lunch', summary: '移除午餐' })
      const removed = actions.executeAction(remove, { confirm: true })
      const retried = actions.executeAction(remove, { confirm: true })
      const replace = actions.previewAction({ type: 'REPLACE_PLAN', date: today, meal: 'dinner', recipeId: 53, servings: 2, detail: detail(53, '晚餐新菜'), summary: '替换晚餐' })
      const replaced = actions.executeAction(replace, { confirm: true })
      return { removed, retried, replaced, entries: plan.getPlanEntries() }
    })
    expect(result.retried).toEqual(result.removed)
    expect(result.entries).toHaveLength(1)
    expect(result.entries[0].meal).toBe('dinner')
    expect(result.entries[0].detail.dish.title).toBe('晚餐新菜')
  })

  test('backend proposal ids survive normalization and receipts short-circuit changed context', async ({ page }) => {
    await openDataPage(page)
    const result = await page.evaluate(async () => {
      const actions = await import('/src/ai-workbench-actions.js')
      const date = new Date().toISOString().slice(0, 10)
      const raw = { id: 'backend-fixed-1', type: 'RECORD_FOOD', status: 'PENDING_CONFIRMATION', date, meal: 'dinner', group: 'PROTEIN', name: '豆腐', grams: 100 }
      const normalized = actions.normalizeBackendProposal(raw)
      const first = actions.executeAction(normalized, { confirm: true })
      localStorage.setItem('sg.profile', 'corrupt')
      const second = actions.executeAction(actions.normalizeBackendProposal(raw), { confirm: true })
      return { sameId: normalized.id, first, second }
    })
    expect(result.sameId).toBe('backend-fixed-1')
    expect(result.second).toEqual(result.first)
  })

  test('action receipts cannot be read through a different role', async ({ page }) => {
    await openDataPage(page)
    const result = await page.evaluate(async () => {
      const actions = await import('/src/ai-workbench-actions.js')
      const roles = await import('/src/roles.js')
      const date = new Date().toISOString().slice(0, 10)
      const proposal = actions.previewAction({ type: 'RECORD_FOOD', date, meal: 'dinner', group: 'PROTEIN', name: '豆腐', grams: 100 })
      actions.executeAction(proposal, { confirm: true })
      const other = roles.createRole({ name: '家人' })
      roles.switchRole(other.id)
      let rejected = false
      try { actions.executeAction(proposal, { confirm: true }) } catch { rejected = true }
      const foods = JSON.parse(localStorage.getItem(`sg.role.${other.id}.wellness`) || '{}').data?.days?.[date]?.foods || []
      return { rejected, count: foods.length }
    })
    expect(result).toEqual({ rejected: true, count: 0 })
  })

  test('stored conversations from another role are rejected', async ({ page }) => {
    await openDataPage(page)
    const rejected = await page.evaluate(async () => {
      localStorage.setItem('sg.aiConversations', JSON.stringify({ type: 'object', data: [{ id: 'foreign', roleId: 'r-other', title: '越权', messages: [] }] }))
      const sessions = await import('/src/ai-workbench-sessions.js')
      try { sessions.listConversations(); return false } catch { return true }
    })
    expect(rejected).toBe(true)
  })

  test('context plan window is date ordered before bounding', async ({ page }) => {
    await openDataPage(page)
    const dates = await page.evaluate(async () => {
      const plan = await import('/src/meal-plan.js')
      const context = await import('/src/ai-workbench-context.js')
      const detail = index => ({ dish: { id: 100 + index, title: `菜${index}`, minutes: 10, intro: '菜' }, servings: 1, ingredients: [{ id: 2, name: '鸡蛋', grams: 1 }], tools: [{ id: 1, name: '锅' }], steps: ['做'] })
      const today = plan.todayDate()
      for (let i = 55; i >= 0; i--) plan.savePlanEntry({ date: plan.shiftPlanDate(today, i), meal: 'dinner', detail: detail(i) })
      return context.buildWorkbenchContext().plan.map(item => item.date)
    })
    expect(dates).toHaveLength(50)
    expect(dates[0]).toBe(dates.slice().sort()[0])
    expect(dates[dates.length - 1]).toBe(new Date(Date.parse(`${dates[0]}T00:00:00Z`) + 49 * 86400000).toISOString().slice(0, 10))
  })
})

