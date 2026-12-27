const { test, expect } = require('@playwright/test')

// Uses an isolated browser profile. Navigates existing pages only; no inventory or plan writes.
const rail = page => page.getByRole('navigation', { name: '食光 AI 主导航' })
const visible = (page, selector) => page.locator(selector).filter({ visible: true })
const pos = locator => locator.boundingBox()
async function noOverflow(page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1)
}
test('桌面侧栏支持键盘、显示当前入口，并让首页、三餐和菜谱利用宽屏', async ({ page }) => {
  const errors=[]; page.on('pageerror',e=>errors.push(e.message))
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setViewportSize({width:1440,height:900})
  await page.goto('/index.html#/pages/pantry')
  await expect(rail(page)).toBeVisible()
  await expect(page.locator('uni-tabbar')).toBeHidden()
  await expect(rail(page).locator('[aria-current="page"]')).toHaveText('我的冰箱')
  for (const [name, selector] of [['今日','.sg-home .today-card'],['饮食计划','.sg-plan .meal-card'],['美食广场','.plaza .recipe-card'],['我的','.sg-personal .role-card'],['AI 智能推荐','.workbench .mode-tabs'],['我的冰箱','#food-top .shelf-nav']]) {
    const link=rail(page).getByRole('link',{name,exact:true}); await link.focus(); await page.keyboard.press('Enter')
    await expect(visible(page,selector).first()).toBeVisible()
    await expect(link).toHaveAttribute('aria-current','page')
    if(name==='今日'){await expect(visible(page,'.sg-today-actions')).toBeVisible();const [a,b]=await page.evaluate(()=>['.energy-card','.today-card'].map(sel=>{const r=[...document.querySelectorAll(sel)].find(el=>el.offsetWidth>0).getBoundingClientRect();return {x:r.x,y:r.y,width:r.width}}));expect(b.x).toBeGreaterThan(a.x+a.width-1);expect(Math.abs(b.y-a.y)).toBeLessThan(2)}
    if(name==='饮食计划'){const cards=visible(page,'.meal-card');await expect(cards).toHaveCount(3);const a=await pos(cards.nth(0)),c=await pos(cards.nth(2));expect(c.x).toBeGreaterThan(a.x+a.width);expect(Math.abs(a.y-c.y)).toBeLessThan(2)}
    if(name==='美食广场'){const grid=visible(page,'.plaza .grid').first();expect(await grid.evaluate(e=>getComputedStyle(e).gridTemplateColumns.split(' ').length)).toBeGreaterThanOrEqual(4)}
    await noOverflow(page)
  }
  const tabs=visible(page,'.shelf-link')
  for(const [i,id] of [[1,'pantry-add'],[2,'pantry-shop'],[0,'pantry-stock']]){
    await tabs.nth(i).click();await expect(visible(page,'.pantry-part')).toHaveCount(1);await expect(visible(page,'.pantry-part')).toHaveAttribute('id',id)
    if(i===1){const a=await pos(visible(page,'.quick-card'));const b=await pos(visible(page,'.catalog-all'));expect(b.x).toBeGreaterThan(a.x+a.width);expect(Math.abs(b.y-a.y)).toBeLessThan(2)}
  }
  expect(errors).toEqual([])
})

test('1024px 断点双向切换，不丢冰箱面板；手机保持原布局', async ({page})=>{
  await page.setViewportSize({width:1280,height:860});await page.goto('/index.html#/pages/pantry')
  await visible(page,'.shelf-link').nth(1).click()
  for(const width of [1024,1023,768,390,375,1280,1920]){
    await page.setViewportSize({width,height:850})
    if(width>=1024){
      await expect(rail(page)).toBeVisible();await expect(page.locator('uni-tabbar')).toBeHidden()
    }else{
      await expect(rail(page)).toBeHidden();await expect(visible(page,'uni-tabbar .uni-tabbar')).toBeVisible()
      const a=await pos(visible(page,'.quick-card')),b=await pos(visible(page,'.catalog-all'));expect(b.y).toBeGreaterThanOrEqual(a.y+a.height-1)
    }
    await expect(visible(page,'.pantry-part')).toHaveAttribute('id','pantry-add')
    await noOverflow(page)
  }
})

test('桌面二级页仍可返回；侧栏标识父入口', async({page})=>{
  await page.setViewportSize({width:1366,height:820});await page.goto('/index.html#/pages/personal')
  await visible(page,'.role-card').getByText('角色档案',{exact:true}).click()
  await expect(page).toHaveURL(/#\/pages\/roles/)
  await expect(rail(page).locator('[aria-current="page"]')).toHaveText('我的')
  const back=visible(page,'uni-page-head .uni-page-head-btn').first();await expect(back).toBeVisible();await back.click()
  await expect(visible(page,'.sg-personal .role-card')).toBeVisible()
})