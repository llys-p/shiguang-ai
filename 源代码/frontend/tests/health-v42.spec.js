const { test, expect } = require('@playwright/test')
const fs = require('fs')
const path = require('path')
const screenshots = path.resolve(__dirname, '../../../docs/ui-review')

test('28 天真实复核建议经确认才影响今日和计划，刷新及恢复均保留历史', async ({ page }) => {
  await page.addInitScript(() => {
    const put = (key, data) => localStorage.setItem(key, JSON.stringify({ type: 'object', data }))
    const today = new Date(), days = {}, plan = [], eaten = []
    for (let i = 27; i >= 0; i--) {
      const date = new Date(today.getFullYear(), today.getMonth(), today.getDate() - i).toLocaleDateString('sv-SE')
      const items = [['鸡蛋', 240, 'PROTEIN'], ['大米', 270, 'STAPLE'], ['鸡胸肉', 350, 'PROTEIN'], ['花生', 70, 'PROTEIN']]
      days[date] = { foodLogComplete: true,
        foods: items.map(([name, grams, group], j) => ({ key: `${i}-${j}`, meal: j === 0 ? 'breakfast' : j === 1 ? 'lunch' : 'dinner', group, name, grams })),
        physical: { weight: 70, steps: 8000, activityMinutes: 30, trainingKind: 'REST', trainingCompleted: false,
          condition: 'USUAL', notes: '' } }
      const key = `calibration-${i}`
      plan.push({ key, date, meal: 'dinner', detail: { dish: { id: 2, title: '白萝卜丝清汤', minutes: 15, intro: '' },
        servings: 1, ingredients: [], tools: [], steps: [] } })
      eaten.push({ key, date, meal: 'dinner', dishId: 2, title: '白萝卜丝清汤', servings: 1 })
    }
    put('sg.wellness', { goal: 'WEIGHT', days })
    put('sg.bodyProfile', { age: 30, heightCm: 170, weightKg: 70, formulaSex: 'male', activity: 'light', special: 'none' })
    put('sg.mealPlan', plan)
    put('sg.actualMeals', eaten)
  })
  await page.goto('/index.html#/pages/trends')
  await page.getByText('评估是否需要调整', { exact: true }).click()
  await expect(page.getByText(/完整且可核算 28\/23 天/)).toBeVisible()
  await expect(page.getByText('确认采用', { exact: true })).toBeVisible()
  await page.getByText('查看计算依据和记录质量', { exact: true }).click()
  await expect(page.getByText(/探索区间/)).toBeVisible()
  fs.mkdirSync(screenshots, { recursive: true })
  await page.screenshot({ path: path.join(screenshots, 'v42-calibration-proposal.png'), fullPage: true })
  expect(await page.evaluate(() => localStorage.getItem('sg.targetAdjustment'))).toBeNull()
  await page.getByText('确认采用', { exact: true }).click()
  await expect(page.getByText(/已保存新的目标版本/)).toBeVisible()
  await expect(page.getByText('当前已确认目标', { exact: true })).toBeVisible()
  await page.goto('/index.html#/pages/home')
  const homeTarget = await page.locator('.energy-card .metric').nth(1).textContent()
  await page.goto('/index.html#/pages/plan')
  await expect(page.locator('.nutrition-day')).toContainText(`目标 ${homeTarget} kcal`)
  await page.reload()
  await expect(page.locator('.nutrition-day')).toContainText(`目标 ${homeTarget} kcal`)
  await page.goto('/index.html#/pages/dashboard')
  await expect(page.getByText(/已确认的当前目标/)).toBeVisible()
  fs.mkdirSync(screenshots, { recursive: true })
  await page.screenshot({ path: path.join(screenshots, 'v42-weekly-report.png'), fullPage: true })
  await page.goto('/index.html#/pages/trends')
  await expect(page.getByText(/已接受/)).toBeVisible()
  await page.screenshot({ path: path.join(screenshots, 'v42-calibration-accepted.png'), fullPage: true })
  await page.goto('/index.html#/pages/ai-workbench')
  await page.locator('.composer textarea').fill('分析近28天能量校准')
  await page.getByText('发送', { exact: true }).last().click()
  await expect(page.getByText('近四周能量复核', { exact: true })).toBeVisible()
  await expect(page.getByText(/已确认目标 .* → .* kcal\/日/)).toBeVisible()
  fs.mkdirSync(screenshots, { recursive: true })
  await page.screenshot({ path: path.join(screenshots, 'v42-ai-calibration.png'), fullPage: true })
  await page.goto('/index.html#/pages/trends')
  await page.getByText('恢复初始预测目标', { exact: true }).click()
  await expect(page.getByText(/已恢复初始预测目标/)).toBeVisible()
  await page.goto('/index.html#/pages/home')
  await expect(page.locator('.energy-card .metric').nth(1)).not.toHaveText(homeTarget)
})
