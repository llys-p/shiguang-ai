const { test, expect } = require('@playwright/test')
const path = require('path')

// 使用仓库内的真实 PNG 验证浏览器能完成图片解码；识别接口由用例替代。
const PHOTO_FIXTURE = path.join(__dirname, '../src/static/tab-icons/today-normal.png')

const fakeRecognition = {
  foods: [
    { name: '番茄', grams: 200, group: 'VEGETABLE', confidence: 0.9 },
    { name: '牛肝菌', grams: 50, group: 'OTHER', confidence: 0.6 },
  ],
  note: '一盘菜和一份菌子，估算为一人份',
  estimated: true,
  source: 'AI_ESTIMATE',
}

async function mockRecognition(page) {
  await page.route('**/api/ai/status', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ configured: true, provider: 'DeepSeek' }) }))
  await page.route('**/api/food-recognition', (route) =>
    route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(fakeRecognition) }))
}

async function choosePhoto(page, trigger) {
  const [chooser] = await Promise.all([
    page.waitForEvent('filechooser', { timeout: 15000 }),
    page.getByText(trigger, { exact: true }).click(),
  ])
  await chooser.setFiles(PHOTO_FIXTURE)
}

async function readHousehold(page) {
  return page.evaluate(() => {
    const raw = localStorage.getItem('sg.household')
    if (!raw) return null
    const value = JSON.parse(raw)
    return value && value.data ? value.data : value
  })
}

test('未连接视觉 AI 时提示去设置，不打开相机', async ({ page }) => {
  await page.route('**/api/ai/status', route => route.fulfill({ json: { configured: false, provider: '规则推荐' } }))
  await page.goto('/index.html#/pages/pantry')
  await page.getByText('拍照添加食材（AI 草案）', { exact: true }).click()
  await expect(page.getByText('拍照识别需要先连接 AI；也可以继续手动添加食材。')).toBeVisible()
  await page.getByText('去连接 AI', { exact: true }).click()
  await expect(page.getByText('API 设置', { exact: true }).first()).toBeVisible()
})

test('视觉服务超时后自动缩小照片重试一次', async ({ page }) => {
  let calls = 0
  await page.route('**/api/ai/status', route => route.fulfill({ json: { configured: true } }))
  await page.route('**/api/food-recognition', route => {
    calls++
    return route.fulfill(calls === 1
      ? { status: 502, json: { message: '视觉服务响应超时，请换较小的照片重试' } }
      : { json: fakeRecognition })
  })
  await page.goto('/index.html#/pages/pantry')
  await choosePhoto(page, '拍照添加食材（AI 草案）')
  await expect(page.getByText('识别到的食材', { exact: true })).toBeVisible()
  expect(calls).toBe(2)
})

test('冰箱页拍照识别 → 核对草案 → 放进冰箱，目录外食材按自定义保存', async ({ page }) => {
  const errors = []
  const modes = []
  page.on('pageerror', (error) => errors.push(error.message))
  page.on('request', (request) => { if (request.url().endsWith('/api/food-recognition')) modes.push(request.postDataJSON()?.mode) })
  await mockRecognition(page)
  await page.goto('/index.html#/pages/pantry')
  await choosePhoto(page, '拍照添加食材（AI 草案）')

  await expect(page.getByText('识别到的食材', { exact: true })).toBeVisible()
  expect(modes).toEqual(['PANTRY'])
  await expect(page.locator('.photo-name input').first()).toHaveValue('番茄')
  await expect(page.locator('.photo-name input').nth(1)).toHaveValue('牛肝菌')
  await expect(page.locator('.photo-match').first()).toContainText('目录')
  await expect(page.locator('.photo-match').nth(1)).toContainText('自定义')

  await page.getByText('全部放进冰箱', { exact: true }).click()
  await expect(page.getByText(/已放进冰箱/)).toBeVisible()
  await expect(page.getByText('识别到的食材', { exact: true })).toHaveCount(0)

  const household = await readHousehold(page)
  const grams = Object.values(household.stock || {}).map(Number)
  expect(grams.some((value) => value >= 200)).toBe(true)
  expect((household.custom || []).some((item) => item.name === '牛肝菌')).toBe(true)
  expect(await page.evaluate(() => localStorage.getItem('sg.wellness'))).toBeNull()
  expect(errors).toEqual([])
})

test('AI 对话里识别照片并确认入库，识别食材可继续用于提问', async ({ page }) => {
  await mockRecognition(page)
  await page.goto('/index.html#/pages/ai-workbench')
  const chooser = page.waitForEvent('filechooser')
  await page.locator('.photo-button').click()
  await (await chooser).setFiles(PHOTO_FIXTURE)
  await expect(page.getByText('照片里识别到：番茄、牛肝菌。请核对食材和重量。').first()).toBeVisible()
  expect(await readHousehold(page)).toBeNull()
  await page.getByText('确认放进冰箱', { exact: true }).click()
  await expect(page.getByText('已放进冰箱：番茄、牛肝菌')).toBeVisible()
  const household = await readHousehold(page)
  expect((household.custom || []).some(item => item.name === '牛肝菌')).toBe(true)
  await page.getByText('用这些食材推荐一餐', { exact: true }).click()
  await expect(page.getByText(/请根据刚才照片里的番茄、牛肝菌/)).toBeVisible()
})

test('记录页同一份草案也能直接补进冰箱，且不写饮食记录', async ({ page }) => {
  await mockRecognition(page)
  await page.goto('/index.html#/pages/record?date=2026-12-09&tab=food')
  await choosePhoto(page, '拍照识别食物（AI 草案）')
  await expect(page.getByText('识别结果草案', { exact: true })).toBeVisible()
  await expect(page.getByText('这批食材放进冰箱', { exact: true })).toBeVisible()

  await page.getByText('这批食材放进冰箱', { exact: true }).click()
  await expect(page.getByText(/已放进冰箱/)).toBeVisible()
  const household = await readHousehold(page)
  expect(Object.values(household.stock || {}).map(Number).some((value) => value >= 200)).toBe(true)
  expect(await page.evaluate(() => localStorage.getItem('sg.wellness'))).toBeNull()
})

test('草案有无效克数时保留整批食材，不写入部分库存', async ({ page }) => {
  await mockRecognition(page)
  await page.goto('/index.html#/pages/pantry')
  await choosePhoto(page, '拍照添加食材（AI 草案）')
  await expect(page.getByText('识别到的食材', { exact: true })).toBeVisible()
  await page.locator('.photo-grams input').nth(1).fill('1.5')
  await page.getByText('全部放进冰箱', { exact: true }).click()
  await expect(page.getByText('第 2 项克数请填写 1 至 5000 的整数。')).toBeVisible()
  await expect(page.getByText('识别到的食材', { exact: true })).toBeVisible()
  expect(await readHousehold(page)).toBeNull()
  await page.locator('.photo-grams input').nth(1).fill('50')
  await expect(page.getByText('第 2 项克数请填写 1 至 5000 的整数。')).toHaveCount(0)
  await page.getByText('全部放进冰箱', { exact: true }).click()
  await expect(page.getByText(/已放进冰箱/)).toBeVisible()
  const household = await readHousehold(page)
  expect(household.stock).toBeTruthy()
  expect(household.custom.some(item => item.name === '牛肝菌')).toBe(true)
})
