const { test, expect } = require('@playwright/test')

const exact = (page, label) => page.getByText(label, { exact: true })
const plannedDish = (page, title) =>
  page.locator('.entry-recipe:visible').filter({ hasText: title })
const entryCard = (page, title) =>
  page.locator('.entry:visible').filter({ hasText: title })

async function openFeatured(page) {
  await page.goto('/index.html#/pages/detail?id=4&servings=2')
  await expect(exact(page, '加入饮食计划')).toBeVisible()
}
async function openPlanPanel(page) {
  if (!(await exact(page, '保存安排').count())) {
    await exact(page, '加入饮食计划').click()
  }
  await expect(exact(page, '保存安排')).toBeVisible()
}
async function openProfile(page) {
  await page.goto('/index.html')
  await page.getByText('我的', { exact: true }).last().click()
  await page.locator('.link-row:visible').filter({ hasText: '饮食偏好与忌口' }).click()
  await expect(exact(page, '保存画像')).toBeVisible()
}

test('普通菜谱保存到周计划，重复保存及跨年翻周', async ({ page }) => {
  // A Sunday at the year boundary; switching weeks should enter January.
  await page.clock.setFixedTime(new Date(2028, 11, 31, 12))
  await openFeatured(page)
  await openPlanPanel(page)
  await exact(page, '午餐').click()
  await exact(page, '保存安排').click()
  await openPlanPanel(page)
  await exact(page, '午餐').click()
  await exact(page, '保存安排').click()
  await exact(page, '查看饮食计划').click()
  await expect(plannedDish(page, '西葫芦炒蛋')).toHaveCount(1)
  await entryCard(page, '西葫芦炒蛋').locator('.more-trigger').click()
  await expect(page.locator('.page:visible')).toContainText('2 人份')
  await exact(page, '下一周').click()
  await expect(plannedDish(page, '西葫芦炒蛋')).toHaveCount(0)
  await exact(page, '上一周').click()
  await page.locator('.day-chip:visible').last().click()
  await plannedDish(page, '西葫芦炒蛋').click()
  await expect(page.locator('.heading:visible')).toHaveText('西葫芦炒蛋')
  await expect(page.locator('.page:visible')).toContainText('计划中的菜谱')
  await page.reload()
  await expect(page.locator('.heading:visible')).toHaveText('西葫芦炒蛋')
})

test('自定义菜谱保留名称和份量，与原菜谱按天合计', async ({ page }) => {
  await openFeatured(page)
  await openPlanPanel(page)
  await exact(page, '保存安排').click()
  await page
    .locator('.subline:visible')
    .filter({ hasText: '西葫芦' })
    .getByText('换食材')
    .click()
  const offer = page
    .locator('.card:visible')
    .filter({ hasText: '确认保存为自定义菜谱' })
  await offer.getByText('编辑名称和做法').click()
  await offer.locator('input').fill('周日晚的炒蛋')
  await offer.getByText('确认保存为自定义菜谱').click()
  await exact(page, '打开我的菜谱').click()
  await page.getByText(/自定义 · 1/).click()
  await exact(page, '周日晚的炒蛋').click()
  await openPlanPanel(page)
  await exact(page, '保存安排').click()
  await exact(page, '查看饮食计划').click()
  await expect(plannedDish(page, '周日晚的炒蛋')).toBeVisible()
  await expect(plannedDish(page, '西葫芦炒蛋')).toBeVisible()
  await plannedDish(page, '周日晚的炒蛋').click()
  await expect(page.locator('.heading:visible')).toHaveText('周日晚的炒蛋')
  await expect(page.locator('.page:visible')).toContainText('计划中的菜谱')
})

test('更新画像后标出计划冲突，取消和确认移除均可持久化', async ({ page }) => {
  await openFeatured(page)
  await openPlanPanel(page)
  await exact(page, '保存安排').click()
  await openProfile(page)
  await page.getByLabel('展开或收起长期忌口').click()
  await exact(page, '鸡蛋').click()
  await exact(page, '保存画像').click()
  await expect(page).toHaveURL(/#\/pages\/personal/)
  await page.goto('/index.html#/pages/plan')
  await expect(plannedDish(page, '西葫芦炒蛋')).toContainText('鸡蛋')
  await entryCard(page, '西葫芦炒蛋').locator('.more-trigger').click()
  await exact(page, '移除').click()
  await exact(page, '取消').click()
  await expect(plannedDish(page, '西葫芦炒蛋')).toBeVisible()
  await plannedDish(page, '西葫芦炒蛋').click()
  await expect(page.locator('.page:visible')).toContainText('无法加入饮食计划')
  await page.goto('/index.html#/pages/plan')
  if (!await entryCard(page, '西葫芦炒蛋').locator('.more').isVisible()) {
    await entryCard(page, '西葫芦炒蛋').locator('.more-trigger').click()
  }
  await entryCard(page, '西葫芦炒蛋').getByText('移除', { exact: true }).click()
  await page.locator('uni-modal').getByText('移除', { exact: true }).click()
  await page.reload()
  await expect(plannedDish(page, '西葫芦炒蛋')).toHaveCount(0)
  await expect(page.locator('.page:visible')).toContainText('这周还没有安排')
})
