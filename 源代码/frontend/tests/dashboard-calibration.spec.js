const { test, expect } = require('@playwright/test')

test('周报展示最近已保存的能量校准摘要且不会自动发起复核', async ({ page }) => {
  const requests = []
  await page.route('**/api/plan-sessions', route =>
    route.fulfill({ json: { token: 'a'.repeat(43) } }))
  await page.route('**/api/energy/calibrations/**', async route => {
    const url = new URL(route.request().url())
    requests.push({ path: url.pathname, method: route.request().method() })
    if (url.pathname.endsWith('/current')) {
      await route.fulfill({ json: { active: true, reviewId: 'review-1', baselineTarget: 1900, confirmedTarget: 1950, deltaKcal: 50 } })
    } else if (url.pathname.endsWith('/history')) {
      await route.fulfill({ json: [{ decision: 'ACCEPT', createdAt: '2026-12-10T08:00:00Z', review: {
        originalPredictedTdee: 2200, currentPredictedTdee: 2200,
        exploratoryTdeeLow: 2050, exploratoryTdeeHigh: 2350,
        confidence: 'MODERATE_RECORD_COMPLETENESS',
        quality: { nutritionCoveredDays: 23, observationDays: 28 },
        reason: '当前记录支持继续观察。',
      } }] })
    } else {
      await route.fulfill({ status: 404, json: { message: 'unexpected calibration request' } })
    }
  })

  await page.goto('/index.html#/pages/dashboard')
  await expect(page.getByText('能量估算与目标调整建议', { exact: true })).toBeVisible()
  await expect(page.getByText('初始预计消耗 2200 kcal／日', { exact: true })).toHaveCount(0)
  await page.getByText('查看计算依据', { exact: true }).click()
  await expect(page.getByText('初始预计消耗 2200 kcal／日', { exact: true })).toBeVisible()
  await expect(page.getByText('趋势估算范围 2050–2350 kcal／日', { exact: true })).toBeVisible()
  await expect(page.getByText('已确认的当前目标 1950 kcal／日（+50）', { exact: true })).toBeVisible()
  await expect(page.getByText('根据你记录的饮食、体重和活动估算。', { exact: true })).toBeVisible()
  await expect(page.getByText('查看趋势与饮食目标调整建议', { exact: true })).toBeVisible()

  await expect.poll(() => requests.length).toBe(2)
  expect(requests).toEqual([
    { path: '/api/energy/calibrations/current', method: 'GET' },
    { path: '/api/energy/calibrations/history', method: 'GET' },
  ])
})
