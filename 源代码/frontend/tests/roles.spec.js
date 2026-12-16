const { test, expect } = require('@playwright/test')

const exact = (page, label) => page.getByText(label, { exact: true })
const roleRow = (page, name) =>
  page.locator('.role-item:visible').filter({ hasText: name })

async function openProfile(page) {
  await page.goto('/index.html#/pages/profile')
  await page.reload()
  await expect(exact(page, '保存画像')).toBeVisible()
  await exact(page, '饮食偏好').click()
  if ((await page.getByLabel('展开或收起长期忌口').textContent()).includes('展开')) {
    await page.getByLabel('展开或收起长期忌口').click()
  }
}
async function createRole(page, name) {
  await page.goto('/index.html#/pages/roles')
  await page.locator('.create-card input').fill(name)
  await page.getByText('创建并切换到新角色', { exact: true }).click()
  await expect(roleRow(page, name)).toBeVisible()
}
async function switchTo(page, name) {
  await page.goto('/index.html#/pages/roles')
  await roleRow(page, name).getByText('切换', { exact: true }).click()
  await expect(page.getByText('已切换角色', { exact: false }).first()).toBeVisible()
}

test('新角色不继承默认角色的忌口与身体数据，切回后原数据完整', async ({ page }) => {
  await openProfile(page)
  await page.getByText('鸡蛋', { exact: true }).last().click()
  await page.getByText('基础档案', { exact: true }).click()
  await page.locator('uni-input[aria-label="基础体重"] input').fill('62')
  await exact(page, '保存画像').click()
  await expect(page).not.toHaveURL(/\/pages\/profile(?:\?|$)/)

  await createRole(page, '妈妈')
  await expect(page.locator('.avatar').first()).toHaveText('🌿')

  // 新角色的画像为空
  await openProfile(page)
  await expect(page.getByLabel('展开或收起长期忌口')).toContainText('已选 0 种')
  await page.goto('/index.html#/pages/personal')
  await expect(page.locator('.link-row:visible').filter({ hasText: '身体数据' })).toContainText('还没有填写身体数据')

  // 给妈妈单独设置忌口
  await openProfile(page)
  await page.getByText('番茄', { exact: true }).last().click()
  await exact(page, '保存画像').click()
  await expect(page).not.toHaveURL(/\/pages\/profile(?:\?|$)/)

  // 切回「我」，原有忌口与体重仍在
  await switchTo(page, '我')
  await openProfile(page)
  await expect(page.getByLabel('展开或收起长期忌口')).toContainText('已选 1 种')
  await expect(page.locator('.chip.picked').filter({ hasText: '鸡蛋' })).toHaveCount(1)
  await expect(page.locator('.chip.picked').filter({ hasText: '番茄' })).toHaveCount(0)
  await page.goto('/index.html#/pages/personal')
  await expect(page.locator('.link-row:visible').filter({ hasText: '身体数据' })).toContainText('体重 62 千克')
})

test('默认角色的旧计划与旧画像可直接使用，新角色计划为空且互不影响', async ({ page }) => {
  await page.addInitScript(() => {
    const detail = {
      dish: { id: 4, title: '西葫芦炒蛋', minutes: 15, intro: '清爽家常' },
      servings: 2,
      ingredients: [{ id: 2, name: '鸡蛋', grams: 200 }, { id: 3, name: '西葫芦', grams: 300 }],
      tools: [{ id: 1, name: '炒锅' }],
      steps: ['备菜', '炒熟'],
    }
    localStorage.setItem('sg.mealPlan', JSON.stringify({
      type: 'object',
      data: [{ key: 'legacy-1', date: new Date().toLocaleDateString('sv-SE'), meal: 'dinner', detail }],
    }))
    localStorage.setItem('sg.profile', JSON.stringify({
      type: 'object', data: { servings: 3, tools: [1], avoid: [], likes: [], dislikes: [] },
    }))
  })
  await page.goto('/index.html#/pages/plan')
  await page.reload()
  await expect(page.locator('.entry-recipe:visible')).toContainText('西葫芦炒蛋')

  await createRole(page, '爸爸')
  await page.goto('/index.html#/pages/plan')
  await page.reload()
  await expect(page.locator('.entry-recipe:visible')).toHaveCount(0)
  await expect(page.getByText('这周还没有安排', { exact: false })).toBeVisible()

  const legacy = await page.evaluate(() => JSON.parse(localStorage.getItem('sg.mealPlan')).data)
  expect(legacy).toHaveLength(1)

  await switchTo(page, '我')
  await page.goto('/index.html#/pages/plan')
  await page.reload()
  await expect(page.locator('.entry-recipe:visible')).toContainText('西葫芦炒蛋')
})

test('删除普通角色会清掉它的本机数据，默认角色不可删除', async ({ page }) => {
  await createRole(page, '室友')
  await page.goto('/index.html#/pages/profile')
  await page.getByText('基础档案', { exact: true }).click()
  await page.locator('uni-input[aria-label="基础体重"] input').fill('58')
  await page.getByText('保存画像', { exact: true }).click()
  await expect(page).not.toHaveURL(/\/pages\/profile(?:\?|$)/)
  const scopedKeys = await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('sg.role.r-')))
  expect(scopedKeys.length).toBeGreaterThan(0)

  await page.goto('/index.html#/pages/roles')
  await roleRow(page, '室友').getByText('删除', { exact: true }).click()
  await page.locator('uni-modal').getByText('删除', { exact: true }).click()
  await expect(roleRow(page, '室友')).toHaveCount(0)
  const leftKeys = await page.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('sg.role.r-')))
  expect(leftKeys).toHaveLength(0)
  await expect(roleRow(page, '我').getByText('删除', { exact: true })).toHaveCount(0)
})
