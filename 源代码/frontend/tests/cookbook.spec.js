const { test, expect } = require('@playwright/test')
const originals = require('../src/creator-originals.json')
const lessonCount = rows => rows.reduce((total, r) => total + r.videos.length + (originals[r.id]?.length || 0), 0)
const guides = require('../src/creator-recipes.json').filter(r => r.guide)

test('按场景选菜，核对图文、纯文字和视频入口', async ({ page }) => {
  await page.goto('/index.html#/pages/creator-cookbook')
  await page.getByText('实拍图文', { exact: true }).click()
  await expect(page.locator('.lesson:visible')).toHaveCount(lessonCount(guides))
  for (const tag of new Set(guides.flatMap(r => r.tags))) {
    const chip = page.locator('.scenes .chip').filter({ hasText:tag })
    await chip.click()
    await expect(page.locator('.lesson:visible')).toHaveCount(lessonCount(guides.filter(r => r.tags.includes(tag))))
    await chip.click()
  }
  await page.locator('.search input').fill('挂面 青椒')
  await page.getByText('图文做法 ›',{exact:true}).click()
  await expect(page.locator('.guide-step')).toHaveCount(4)
  await expect(page.locator('.process')).toHaveCount(2)
  await page.getByText('纯文字',{exact:true}).click()
  await expect(page.locator('.process')).toHaveCount(0)
  await expect(page.locator('.guide-step')).toHaveCount(4)
  await page.getByText('显示图片').click()
  await page.evaluate(() => { window.open = url => {window.testUrl = url} })
  await page.getByText('看原视频 ↗').click()
  expect(await page.evaluate(() => window.testUrl)).toBe(guides[0].videos[0].url)
})

test('实拍图均可解码，图文菜谱有对应独立视频和原始出处', async ({page}) => {
  await page.goto('/index.html#/pages/creator-cookbook')
  const paths = guides.flatMap(r => r.guide.pics.filter(Boolean))
  for (const r of guides) {
    expect(r.guide.source).toContain('Anduin2017/HowToCook/blob/')
    expect(r.guide.steps.length).toBeGreaterThanOrEqual(3)
    expect(r.videos[0].url).toMatch(/^https:\/\/www.bilibili.com\/video\/(BV\w{10}|av\d+)$/)
  }
  await page.evaluate(async paths => {
    for (const path of paths) {
      const img = new Image()
      img.src = '/static/web/cookbook/' + path
      await img.decode()
      if (!img.naturalWidth) throw new Error(path)
    }
  }, paths)
})
