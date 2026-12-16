const { test, expect } = require('@playwright/test')

const exact = (page, label) =>
  page.getByText(label, { exact: true }).filter({ visible: true })

test('内置扩充菜谱显示可操作步骤、原文教程与独立的热量参考', async ({ page }) => {
  await page.goto('/index.html#/pages/detail?id=22&servings=2')
  await expect(exact(page, '白萝卜丝清汤')).toBeVisible()
  await expect(exact(page, '白萝卜　200 克')).toBeVisible()
  await expect(page.locator('.step:visible')).toHaveCount(7)
  await expect(page.getByText('冷水同时下锅')).toBeVisible()
  await expect(page.getByText('略呈半透明')).toBeVisible()
  await expect(exact(page, '原文教程与来源')).toBeVisible()
  await expect(exact(page, '65 大卡')).toBeVisible()
  await expect(page.getByText('未核对份量和计算方法')).toBeVisible()

  await page.evaluate(() => {
    window.open = (...args) => { window.lastOpened = args }
  })
  await exact(page, '打开原教程').click()
  const opened = await page.evaluate(() => window.lastOpened)
  expect(opened[0]).toContain('github.com/Anduin2017/HowToCook/blob/')
  expect(opened[0]).toContain('白萝卜丝清汤.md')
  expect(opened.slice(1)).toEqual(['_blank', 'noopener,noreferrer'])
})

test('白萝卜丝清汤视频可在菜谱内加载播放', async ({ page }) => {
  await page.goto('/index.html#/pages/detail?id=22&servings=2')
  await expect(exact(page, '这道菜的视频预览')).toBeVisible()
  await expect(page.getByText('24 秒烹饪演示 · 用量和步骤以本页文字为准')).toBeVisible()
  const video = page.locator('.recipe-video:visible video')
  await expect(video).toHaveAttribute('src', /\/static\/web\/recipe-videos\/22\.mp4$/)
  await expect.poll(() => video.evaluate(element => element.readyState)).toBeGreaterThan(0)
  const metadata = await video.evaluate(element => ({ duration: element.duration, width: element.videoWidth, height: element.videoHeight }))
  expect(metadata.duration).toBeGreaterThan(23)
  expect(metadata.width).toBe(720)
  expect(metadata.height).toBe(1280)
  await video.evaluate(async element => { element.muted = true; await element.play() })
  await expect.poll(() => video.evaluate(element => element.currentTime)).toBeGreaterThan(0.1)
  await video.evaluate(element => element.pause())
  await expect(page.locator('.video-storyboard:visible')).toHaveCount(0)
  await expect(page.getByText('AI 生成分镜示意图；实际视频与成品可能不同。')).toHaveCount(0)
})

test('新手教程按人数调整食材，并显示冰箱缺口与补救提示', async ({ page }) => {
  await page.goto('/index.html')
  await page.evaluate(() => localStorage.setItem('sg.household', JSON.stringify({
    type: 'object', data: { stock: { 54: 100 }, cooked: [] },
  })))
  await page.goto('/index.html#/pages/detail?id=22&servings=2')
  await expect(page.getByText('烹饪前准备', { exact: true })).toBeVisible()
  await expect(page.getByText('常见失误与补救', { exact: true })).toBeVisible()
  await expect(page.getByText('保存与重新加热', { exact: true })).toBeVisible()
  await expect(page.locator('.stock-note').first()).toContainText('还缺')
  await page.locator('.serving-control').getByText('＋', { exact: true }).click()
  await expect(page.getByText('3 人份', { exact: false }).first()).toBeVisible()
  await expect(page.getByText('白萝卜　300 克')).toBeVisible()
  await expect(page.locator('.nutrition-info')).toHaveCount(0)
  await page.getByText('查看营养详情', { exact: true }).click()
  await expect(page.locator('.nutrition-info')).toContainText('数据来源')
  const summary = await page.request.get('/api/nutrition/recipes/22?servings=3')
  expect(summary.ok()).toBe(true)
  const data = await summary.json()
  await expect(page.locator('.nutrition-info')).toContainText(data.complete ? data.perServing.kcal + ' kcal' : '待补充营养信息')
  await expect(page.locator('.nutrition-card')).toContainText('营养核算（每份）')
  await expect(page.getByText(/尚无经过份量核算的热量/)).toHaveCount(0)

})

test('部分菜谱提供独立视频入口，并提示做法与本页可能不同', async ({ page }) => {
  await page.goto('/index.html#/pages/detail?id=28&servings=1')
  await expect(exact(page, '紫菜蛋花汤')).toBeVisible()
  await expect(exact(page, '同名菜视频参考')).toBeVisible()
  await expect(page.getByText('做法和用量可能与本页不同')).toBeVisible()
  await page.evaluate(() => {
    window.open = (...args) => { window.lastOpened = args }
  })
  await exact(page, '打开视频教程').click()
  expect(await page.evaluate(() => window.lastOpened)).toEqual([
    'https://www.bilibili.com/video/BV1ct4y1H7sh/',
    '_blank', 'noopener,noreferrer',
  ])
})

test('自建菜谱校验教程链接，保留来源，并按用量加入计划和购物清单', async ({ page }) => {
  await page.goto('/index.html')
  await page.goto('/index.html#/pages/library')
  await exact(page, '新建菜谱').click()
  await page.locator('#recipe-title:visible input').fill('家常蒸水蛋')
  await page.locator('#recipe-minutes:visible input').fill('18')
  await page.getByText('选择食材', { exact: false }).filter({ visible: true }).click()
  await page.locator('.ingredient-search:visible input').fill('鸡蛋')
  await exact(page, '鸡蛋').click()
  const grams = page.locator('.grams:visible input')
  await grams.fill('12.5')
  await page.locator('.instruction:visible textarea').fill('打散鸡蛋，加水蒸至凝固。')
  await exact(page, '保存菜谱').click()
  await expect(exact(page, '请填写 1 至 50000 之间的整数克数。')).toBeVisible()
  await grams.fill('125')
  await page.locator('#tutorial-platform:visible input').fill('哔哩哔哩')
  const url = page.locator('#tutorial-url:visible input')
  await url.pressSequentially('javascript:alert(1)', { delay: 30 })
  await exact(page, '保存菜谱').click()
  await expect(exact(page, '请填写教程平台和有效的 http 或 https 链接。')).toBeVisible()

  const source = 'https://www.bilibili.com/video/example'
  await url.fill(source)
  await page.locator('#tutorial-author:visible input').pressSequentially('家常厨房', { delay: 150 })
  await exact(page, '保存菜谱').click()
  await expect(exact(page, '家常蒸水蛋')).toBeVisible()
  await expect(exact(page, '来源 · 哔哩哔哩')).toBeVisible()
  await expect(exact(page, '作者 · 家常厨房')).toBeVisible()

  await page.evaluate(() => {
    window.open = (...args) => { window.lastOpened = args }
  })
  await exact(page, '打开原教程').click()
  expect(await page.evaluate(() => window.lastOpened)).toEqual([
    source, '_blank', 'noopener,noreferrer',
  ])

  await exact(page, '加入饮食计划').click()
  await exact(page, '保存安排').click()
  await exact(page, '查看饮食计划').click()
  const plannedDish = page.locator('.entry-recipe:visible').filter({ hasText: '家常蒸水蛋' })
  await expect(plannedDish).toBeVisible()
  await page.getByText('冰箱', { exact: true }).last().click()
  await expect(exact(page, '需买 125 克 · 已买')).toBeVisible()
  await page.getByText('计划', { exact: true }).last().click()
  await plannedDish.click()
  await expect(exact(page, '作者 · 家常厨房')).toBeVisible()

  await exact(page, '打开我的菜谱').click()
  await exact(page, '自定义 · 1').click()
  await exact(page, '家常蒸水蛋').click()
  await exact(page, '编辑菜谱').click()
  await page.locator('#tutorial-author:visible input').fill('家常厨房编辑部')
  await exact(page, '保存菜谱').click()
  await expect(exact(page, '作者 · 家常厨房编辑部')).toBeVisible()
})

test('自建菜谱可用冰箱自定义食材，并保留食材编号和克数到计划', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('sg.household', JSON.stringify({
      type: 'object',
      data: {
        stock: {},
        cooked: [],
        custom: [{ id: 'c-test-123', name: '豌豆苗', grams: 90 }],
      },
    }))
  })
  await page.goto('/index.html')
  await page.goto('/index.html#/pages/library')
  await exact(page, '新建菜谱').click()
  await page.locator('#recipe-title:visible input').fill('清炒豌豆苗')
  await page.locator('#recipe-minutes:visible input').fill('10')
  await page.getByText('选择食材', { exact: false }).filter({ visible: true }).click()
  await page.locator('.ingredient-search:visible input').fill('豌豆苗')
  await exact(page, '豌豆苗').click()
  await page.locator('.grams:visible input').fill('125')
  await page.locator('.instruction:visible textarea').fill('豌豆苗洗净后炒至断生。')
  await exact(page, '保存菜谱').click()
  await expect(exact(page, '清炒豌豆苗')).toBeVisible()
  await exact(page, '加入饮食计划').click()
  await exact(page, '保存安排').click()
  await expect(exact(page, '已加入饮食计划。')).toBeVisible()
  const ingredients = await page.evaluate(() =>
    JSON.parse(localStorage.getItem('sg.mealPlan')).data[0].detail.ingredients,
  )
  expect(ingredients).toEqual([{ id: 'c-test-123', name: '豌豆苗', grams: 125 }])
})
