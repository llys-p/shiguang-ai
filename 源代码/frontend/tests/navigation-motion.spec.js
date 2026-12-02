const { test, expect } = require('@playwright/test')

test('五个底部入口切换时页面与选中图标都有短暂动效', async ({ page }) => {
  await page.goto('/index.html')
  for (const label of ['计划', 'AI智能推荐', '冰箱', '我的', '今日']) {
    await page.getByText(label, { exact: true }).last().click()
    const screen = label === 'AI智能推荐' ? page.locator('.workbench:visible') : page.locator('.page:visible')
    await expect(screen).toBeVisible()
    await expect.poll(() => screen.evaluate(node => node.getAnimations().some(animation =>
      animation.animationName === 'screen-arrive' && animation.playState === 'running'))).toBe(true)
    const icon = page.locator('uni-tabbar img[src*="-selected.png"]')
    await expect(icon).toHaveCount(1)
    await expect.poll(() => icon.evaluate(node => getComputedStyle(node).animationName)).toBe('tab-icon-settle')
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
  }
  await page.waitForTimeout(300)
  await expect(page.locator('.page:visible')).toHaveCSS('transform', 'none')
})

test('系统要求减少动态效果时关闭页面和底栏动画', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto('/index.html')
  await page.getByText('计划', { exact: true }).last().click()
  await expect(page.locator('.page:visible')).toHaveCSS('animation-name', 'none')
  await expect(page.locator('uni-tabbar img[src*="-selected.png"]')).toHaveCSS('animation-name', 'none')
  await context.close()
})
