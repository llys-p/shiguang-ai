const {test,expect}=require('@playwright/test')
for (const [id,query] of [['av22017190','aid=22017190'],['BV1Py4y1S7EF','bvid=BV1Py4y1S7EF'],['7548696038954110217','vid=7548696038954110217']]) {
  test('按需加载和收起教程 '+id, async ({page})=>{
    await page.setViewportSize({width:390,height:844})
    await page.goto('/index.html#/pages/lesson?id='+id)
    const frame=page.locator('iframe.film')
    await expect(frame).toHaveCount(0)
    await page.getByText('播放视频教程').click()
    await expect(frame).toHaveAttribute('src',new RegExp('[?]'+query+'(&|$)'))
    await expect(frame).toBeVisible()
    const box=await frame.boundingBox()
    expect(box.x+box.width).toBeLessThanOrEqual(390)
    if (id.startsWith('av') || id.startsWith('BV')) {
      const cid = id.startsWith('av') ? '36385851' : '260711701'
      expect(new URL(await frame.getAttribute('src')).searchParams.get('cid')).toBe(cid)
    } else {
      for (const width of [320, 1100]) {
        await page.setViewportSize({width,height:844})
        await expect.poll(async () => {
          const rect = await frame.boundingBox()
          // Desktop playback is centered in the available width beside the navigation rail.
          const rail = page.locator('.sg-rail:visible')
          const left = width >= 1024 ? (await rail.boundingBox()).width : 0
          return rect.width <= 324.1 && rect.x >= left && rect.x + rect.width <= width &&
            Math.abs(rect.x + rect.width / 2 - (width + left) / 2) < 2 &&
            Math.abs(rect.height - rect.width * 672 / 324) < 1 && rect.x >= 0
        }).toBe(true)
      }
    }
    await page.getByText('收起视频').click()
    await expect(frame).toHaveCount(0)
    await expect(page.locator('.hero')).toBeVisible()
  })
}
