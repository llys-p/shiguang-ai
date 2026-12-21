const {test,expect}=require('@playwright/test')
test('8085 冰箱和美食广场原入口保留', async ({page})=>{
  await page.goto('/index.html#/pages/pantry')
  await expect(page.getByText(/拍照添加食材/)).toBeVisible()
  await page.getByText('美食广场',{exact:true}).last().click()
  await expect(page.locator('.search-input')).toBeVisible()
  await page.locator('.creator-entry').click()
  await expect(page.getByText(/29 道菜 · 43 条视频/)).toBeVisible()
})
