const { test, expect } = require('@playwright/test')
const guides = require('../src/original-guides.json')
const originals = Object.values(require('../src/creator-originals.json')).flat()

test('每条新原片有独立图文，不借用其他视频的台词或时间', () => {
  expect(originals).toHaveLength(17)
  expect(Object.keys(guides).sort()).toEqual(originals.map(v=>v.url.split('/').pop()).sort())
  for (const g of Object.values(guides)) {
    expect(g.points.length).toBeGreaterThanOrEqual(4)
    g.points.forEach((point,i)=>{
      expect(point.start).toBeGreaterThan(g.points[i-1]?.start ?? -1)
      expect(point.cue && point.tip && point.label).toBeTruthy()
    })
    expect(g.steps).toHaveLength(5)
    expect(g.tip.length).toBeGreaterThan(8)
    for(const [name,text] of g.steps) expect(name && text.length > 8).toBeTruthy()
  }
})
test('播放器不可用时逐条打开分步图文，检查来源、图片、原站链接和窄屏宽度',async({page})=>{
  test.setTimeout(90000)
  await page.setViewportSize({width:360,height:780})
  await page.route('https://player.bilibili.com/**',route=>route.abort())
  for(const video of originals){
    const id=video.url.split('/').pop(), guide=guides[id]
    await page.goto('/index.html?videoTest='+id+'#/pages/lesson?id='+id+'&play=1')
    await expect(page.locator('.film:visible')).toHaveAttribute('src',new RegExp(id))
    await expect(page.locator('.player-actions a:visible').last()).toHaveAttribute('href',video.url)
    await page.locator('.show-reference:visible').click()
    const card=page.locator('.reference:visible')
    await expect(card.locator('.guide-name').last()).toHaveText(guide.title)
    await expect(card.locator('.moment')).toHaveCount(guide.points.length)
    await expect(card.locator('.caption')).toHaveText(guide.points.filter(p=>p.quote).map(p=>'原片字幕「'+p.quote+'」'))
    await expect(card.locator('.how')).toHaveText(guide.steps.map(x=>x[1]))
    await expect(card.locator('.attention')).toContainText(guide.tip)
    await expect(card.locator('.source-text')).toHaveCount(guide.excerpt ? 1 : 0)
    await expect(card.locator('.diagram')).toHaveCount(5)
    await expect.poll(()=>card.locator('img').evaluateAll(imgs=>imgs.filter(i=>i.naturalWidth).length)).toBe(5 + guide.points.length)
    expect(await card.evaluate(el=>el.getBoundingClientRect().right)).toBeLessThanOrEqual(361)
    await expect(page.locator('.film:visible')).toHaveCount(0)
    for(const [i,point] of guide.points.entries()) {
      await card.locator('.replay-point').nth(i).click()
      const cid=require('../src/bilibili-parts.json')[id]
      await expect(page.locator('.film:visible')).toHaveAttribute('src',new RegExp(id+'&cid='+cid+'.*&t='+point.start+'$'))
      await page.locator('.show-reference:visible').click()
    }
  }
})
test('同一道菜切换博主后只显示对应图文', async ({page})=>{
  await page.route('https://player.bilibili.com/**',r=>r.abort())
  await page.goto('/index.html#/pages/lesson?id=BV1uY8vzkEmx')
  await expect(page.locator('.guide-name').last()).toHaveText('先炒蛋，再煮茄汁')
  await page.locator('.video-choices .choice').filter({hasText:'杨光_建厨师'}).click()
  await page.locator('.show-reference:visible').click({timeout:5000})
  await expect(page.locator('.guide-name:visible').last()).toHaveText('让浓汁裹住鸡蛋')
  await expect(page.locator('.source-text:visible')).toHaveCount(0)
})
