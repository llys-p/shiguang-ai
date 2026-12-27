const { test, expect } = require('@playwright/test')

for (const touch of [false, true]) {
  test.describe(touch ? '触摸' : '鼠标', () => {
    test.use({ hasTouch: touch, viewport: { width: touch ? 390 : 1100, height: 844 } })
    test('助手拖动贴边、跨页记忆、窗口缩放和正常打开', async ({ page }) => {
      if (process.env.PREVIEW_DOCK) {
        await page.route(/\/(index.html|assets\/[^/]+)$/, r => r.fulfill({ path: (process.env.DOCK_BUILD || 'dist/build/h5') + new URL(r.request().url()).pathname }))
      }
      await page.goto('/index.html#/pages/home')
      const dock = page.locator('.ai-float:visible')
      await expect(dock).toBeVisible()
      const box = await dock.boundingBox()
      const x = box.x + box.width / 2, y = box.y + box.height / 2
      if (touch) {
        const session = await page.context().newCDPSession(page)
        for (const [type, touchPoints] of [['touchStart', [{ x, y }]], ['touchMove', [{ x: 100, y: 210 }]], ['touchEnd', []]]) {
          await session.send('Input.dispatchTouchEvent', { type, touchPoints })
        }
      } else {
        await page.mouse.move(x,y)
        await page.mouse.down()
        await page.mouse.move(100,210,{ steps: 8 })
        await page.mouse.up()
      }
      await expect(page.locator('.ai-panel')).toHaveCount(0)
      await expect(dock).toHaveClass(/left/, { timeout: 2000 })
      const rail = page.getByRole('navigation', { name: '食光 AI 主导航' })
      const edge = touch ? 0 : (await rail.boundingBox()).width
      await expect.poll(async () => (await dock.boundingBox()).x).toBe(edge)
      const top = (await dock.boundingBox()).y
      expect(Math.abs(top + box.height / 2 - 210)).toBeLessThan(4)
      if (touch) await page.getByText('计划', { exact: true }).last().click()
      else await rail.getByRole('link', { name: '饮食计划' }).click()
      await expect(page.locator('.day-chip:visible')).toHaveCount(7)
      await expect(dock).toHaveClass(/left/)
      await page.reload()
      await expect(dock).toHaveClass(/left/)
      await page.setViewportSize({ width: 320, height: 430 })
      await expect.poll(async () => {
        const rect = await dock.boundingBox()
        return rect.x === 0 && rect.y >= 44 && rect.y + rect.height < 380
      }).toBeTruthy()
      if (touch) await dock.tap()
      else await dock.click()
      await expect(page.locator('.ai-panel:visible')).toBeVisible()
      await expect(dock).toHaveCount(0)
      const panel = page.locator('.ai-panel:visible')
      const field = panel.locator('input')
      if (touch) await field.tap()
      else await field.click()
      await field.fill('今晚吃什么')
      await panel.locator('.panel-title').click()
      await expect(field).toHaveValue('今晚吃什么')
      await page.locator('.ai-backdrop:visible').click({position:{x:10,y:10}})
      await expect(panel).toHaveCount(0)
    })
  })
}

test('快捷对话等待期间关闭重开，失败只显示一次且可以继续提问', async ({page}) => {
  let resume
  const paused = new Promise(resolve => { resume = resolve })
  await page.route('**/api/ai/workbench', async route => {
    await paused
    await route.fulfill({status: 504, json: {}})
  }, {times: 1})
  await page.goto('/index.html#/pages/home')
  const panel = page.locator('.ai-panel:visible')
  const ask = async text => {
    await panel.locator('input').fill(text)
    await panel.getByText('发送', {exact:true}).click()
  }
  await page.locator('.ai-float').click()
  const sent = page.waitForRequest('**/api/ai/workbench')
  await ask('你好')
  await sent
  await panel.locator('.icon-btn').click()
  await page.locator('.ai-float').click()
  resume()
  await expect(panel.getByText(/响应超时/)).toHaveCount(1)
  await expect(panel.locator('input')).toBeEnabled()
  await ask('你好')
  await expect(panel.locator('.quick-message.assistant').last()).toContainText(/你好|可以|食光|想吃|我是小光/)
})
