const {test,expect}=require('@playwright/test')
const chapters=require('../src/tutorial-chapters.json')
const flows=require('../src/tutorial-flows.json')
const videos=require('../src/creator-recipes.json').flatMap(recipe=>recipe.videos)
const parts=require('../src/bilibili-parts.json')
const originals=require('../src/original-guides.json')
const lessons=videos.map(({url})=>url.split('/').pop())

test('原片分段按视频编号隔离，时间递增，字幕与提醒分开',()=>{
  expect([...Object.keys(chapters),...Object.keys(originals)].sort()).toEqual([...new Set([...lessons,...Object.keys(parts)])].sort())
  for(const notes of Object.values(chapters)){
    expect(notes.length).toBeGreaterThanOrEqual(3)
    expect(notes.some(n=>n.quote)).toBe(true)
    notes.forEach((n,i)=>{
      expect(Number.isInteger(n.start) && n.start > (notes[i-1]?.start ?? -1)).toBe(true)
      expect(n.label && n.tip.length > 8).toBeTruthy()
      expect(n.quote).not.toBe(n.tip)
    })
  }
})

test('每份流程含普通步骤，全部回看点均按顺序关联到对应视频',()=>{
  expect(Object.keys(flows).sort()).toEqual(Object.keys(chapters).sort())
  for(const [id,steps] of Object.entries(flows)){
    expect(steps.filter(s=>s.start == null).length,id).toBeGreaterThanOrEqual(2)
    expect(steps.every(s=>s.text.trim().length>5),id).toBe(true)
    expect(steps.filter(s=>s.start != null).map(s=>s.start),id).toEqual(chapters[id].map(n=>n.start))
  }
})

test('窄屏遍历全部分段，抖音只提示进度，B站可定位',async({page})=>{
  test.setTimeout(180000)
  page.setDefaultTimeout(8000)
  await page.setViewportSize({width:360,height:780})
  // Layout test only. Do not start dozens of third-party video streams.
  await page.route(/^https:\/\/(player\.bilibili|open\.douyin)\.com\//,r=>r.abort())
  for(const [id,notes] of Object.entries(chapters)){
    const path=lessons.includes(id)?'lesson?id='+id:'detail?id='+(id==='BV1ct4y1H7sh'?28:30)+'&servings=1'
    await page.goto('/index.html?videoTest='+id+'#/pages/'+path, {waitUntil:'domcontentloaded'})
    await page.getByText('播放视频教程').first().click()
    await page.getByText('看图文',{exact:true}).first().click()
    const card=page.locator('.chapters:visible').first()
    const lines=card.locator('.instruction')
    await expect(lines).toHaveText(flows[id].map(s=>s.text))
    await expect(card.locator('.flow-row:not(.marked) .stamp')).toHaveCount(0)
    const tabs=card.locator('.chapter-tabs .small')
    await expect(tabs,id).toHaveCount(notes.length)
    for(const [i,note] of notes.entries()){
      await tabs.nth(i).click()
      await expect(lines).toHaveCount(flows[id].length)
      await expect(card.locator('.step-tip')).toContainText(note.tip)
      if(note.quote) await expect(card.locator('.excerpt')).toContainText(note.quote)
      else await expect(card.locator('.excerpt')).toHaveCount(0)
      await expect.poll(()=>card.locator('.step-art img').evaluate(img=>img.naturalWidth)).toBeGreaterThan(0)
      expect(await card.evaluate(el=>el.getBoundingClientRect().right)).toBeLessThanOrEqual(361)
    }
    if(parts[id]){
      await card.getByText(/从 .* 播放/).click()
      await expect(page.locator('iframe.film').first()).toHaveAttribute('src',new RegExp('&t='+notes.at(-1).start+'$'))
    } else {
      await expect(card.getByText(/在上方视频拖到/)).toBeVisible()
      await expect(card.getByText(/从 .* 播放/)).toHaveCount(0)
    }
  }
})
