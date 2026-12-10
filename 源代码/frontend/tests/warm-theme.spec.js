const { test, expect } = require('@playwright/test')
const path = require('path')

test('暖杏主题在六个主页面和底栏保持一致', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 })
  const routes = [
    ['home', '.hello'], ['plan', '.day-chip'], ['plaza', '.hero'],
    ['ai-workbench', '.brand'], ['pantry', '.overview'], ['personal', '.page'],
  ]
  for (const [index, [route, marker]] of routes.entries()) {
    await page.goto(`/index.html#/pages/${route}`)
    await expect(page.locator(marker).first()).toBeVisible()
    await expect(page.locator('uni-tabbar')).toBeVisible()
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
    const colors = await page.evaluate(async () => {
      const icon = document.querySelector('uni-tabbar .uni-tabbar__icon img[src*="-selected.png"]')
      await icon.decode()
      const canvas = document.createElement('canvas')
      canvas.width = icon.naturalWidth
      canvas.height = icon.naturalHeight
      const ctx = canvas.getContext('2d')
      ctx.drawImage(icon, 0, 0)
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      let pixel
      for (let i = 0; i < data.length; i += 4) if (data[i + 3] === 255) { pixel = Array.from(data.slice(i, i + 3)); break }
      return {
        page: getComputedStyle(document.querySelector('uni-page-body')).backgroundColor,
        tab: getComputedStyle(document.querySelector('uni-tabbar .uni-tabbar')).backgroundColor,
        selected: getComputedStyle(document.querySelector('uni-tabbar .uni-tabbar__item:has(img[src*="-selected.png"]) .uni-tabbar__label')).color,
        icon: pixel,
      }
    })
    expect(colors).toEqual({ page: 'rgb(255, 246, 233)', tab: 'rgb(255, 252, 246)', selected: 'rgb(170, 88, 53)', icon: [170, 88, 53] })
    await page.screenshot({ path: path.resolve(__dirname, `../docs/theme-review-2026-12-10/actual-${index + 1}-${route}.png`), fullPage: true })
  }
})
