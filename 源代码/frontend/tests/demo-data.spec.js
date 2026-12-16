const { test, expect } = require('@playwright/test')
const path = require('node:path')
const fs = require('node:fs')

test('演示记录在独立角色中生成周报，刷新后保留且重复载入不复制', async ({ page }) => {
  await page.goto('/index.html#/pages/personal')
  await page.locator('.link-row').filter({ hasText: '更多设置' }).click()
  await page.getByText('查看两周演示记录', { exact: false }).click()
  await expect(page).toHaveURL(/\/pages\/dashboard/)
  await expect(page.getByText(/完整记录/).first()).toBeVisible()
  const image = path.resolve(__dirname, '../../../docs/ui-review/v5-v43-demo-report.png')
  fs.mkdirSync(path.dirname(image), { recursive: true })
  await page.screenshot({ path: image, animations: 'disabled' })
  await page.getByText('上一周', { exact: true }).click()
  await expect(page.getByText(/完整记录/).first()).toBeVisible()
  await page.screenshot({ path: image.replace('demo-report', 'demo-previous-week'), animations: 'disabled' })
  const before = await page.evaluate(() => {
    const roles = JSON.parse(localStorage.getItem('sg.roles')).data
    const id = roles.items.find(role => role.name === '演示记录')?.id
    return { id, count: Object.keys(JSON.parse(localStorage.getItem(`sg.role.${id}.wellness`)).data.days).length }
  })
  expect(before.count).toBe(15)
  await page.reload()
  await expect(page.getByText(/完整记录/).first()).toBeVisible()
  await page.goto('/index.html#/pages/personal')
  await expect(page.getByText('演示记录', { exact: true }).first()).toBeVisible()
  await page.locator('.link-row').filter({ hasText: '更多设置' }).click()
  await page.getByText('查看两周演示记录', { exact: false }).click()
  const after = await page.evaluate(() => {
    const roles = JSON.parse(localStorage.getItem('sg.roles')).data
    return { count: roles.items.filter(role => role.name === '演示记录').length,
      active: roles.activeId, personal: localStorage.getItem('sg.wellness') }
  })
  expect(after.count).toBe(1)
  expect(after.active).toBe(before.id)
  expect(after.personal).toBeNull()
})
