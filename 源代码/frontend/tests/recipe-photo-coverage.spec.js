const { test, expect } = require('@playwright/test')
const fs = require('fs')
const path = require('path')

test('内置目录的每道菜都有匹配标题的可加载配图', async ({ request, page }) => {
  const { recipePhoto } = await import('../src/recipe-photos.js')
  const first = await (await request.get('/api/plaza/recipes?page=1&size=24')).json()
  const recipes = [...first.items]
  for (let pageNumber = 2; recipes.length < first.total; pageNumber++) {
    const pageData = await (await request.get(`/api/plaza/recipes?page=${pageNumber}&size=24`)).json()
    recipes.push(...pageData.items)
  }
  expect(recipes).toHaveLength(first.total)
  // 1–35 are the bundled catalog. User-published recipes have later IDs and
  // must not be forced to borrow an unrelated bundled photograph.
  const bundled = recipes.filter((recipe) => recipe.id >= 1 && recipe.id <= 35)
  expect(bundled).toHaveLength(35)
  for (const recipe of bundled) {
    const photo = recipePhoto(recipe.id, recipe.title)
    expect(photo, `${recipe.id} ${recipe.title} 缺少匹配配图`).not.toBeNull()
    expect(fs.existsSync(path.resolve(__dirname, '../src', photo.src.slice(1)))).toBe(true)
    const image = await request.get(photo.src)
    expect(image.ok(), `${recipe.id} 图片无法加载`).toBe(true)
    expect(image.headers()['content-type']).toContain('image/jpeg')
  }

  await page.goto('/index.html#/pages/plaza')
  await page.locator('.search-input input').fill('包子鸡蛋牛奶早餐')
  await page.locator('.search-btn').click()
  const card = page.locator('.recipe-card:visible').filter({ hasText: '包子鸡蛋牛奶早餐' }).first()
  await expect(card.locator('.thumb')).toBeVisible()
  const screenshot = path.resolve(__dirname, '../../../docs/ui-review/recipe-photo-breakfast.png')
  fs.mkdirSync(path.dirname(screenshot), { recursive: true })
  await page.screenshot({ path: screenshot, fullPage: true })
  await card.getByText('看做法').click()
  await expect(page.locator('.recipe-photo')).toBeVisible()
  await page.screenshot({ path: path.resolve(__dirname, '../../../docs/ui-review/recipe-photo-detail.png'), fullPage: true })
})
