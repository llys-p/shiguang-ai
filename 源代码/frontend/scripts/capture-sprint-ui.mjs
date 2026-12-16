import { chromium } from '@playwright/test'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const base = process.env.TEST_BASE_URL || 'http://127.0.0.1:8085'
const output = resolve(dirname(fileURLToPath(import.meta.url)), '../../../docs/ui-review')
const pages = [
  ['home', '.hello'],
  ['plan', '.day-chip'],
  ['plaza', '.hero'],
  ['ai-workbench', '.brand'],
  ['pantry', '.heading'],
  ['personal', '.heading'],
]

mkdirSync(output, { recursive: true })
const browser = await chromium.launch({ channel: process.env.TEST_BROWSER || 'msedge' })
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
  const page = await context.newPage()
  for (const [route, ready] of pages) {
    await page.goto(`${base}/index.html#/pages/${route}`)
    await page.locator(ready).first().waitFor({ state: 'visible' })
    await page.evaluate(() => document.fonts.ready)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)
    if (overflow > 1) throw new Error(`${route}: horizontal overflow ${overflow}px`)
    const file = resolve(output, `sprint-2026-12-13-${route}.png`)
    await page.screenshot({ path: file, animations: 'disabled' })
    console.log(`${route}: ${file}`)
  }
  await context.close()
} finally {
  await browser.close()
}
