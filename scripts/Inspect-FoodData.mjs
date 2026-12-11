// Inspect a downloaded USDA SR Legacy JSON export without loading its 200 MB into memory.
// Usage: node scripts/Inspect-FoodData.mjs <json-file> tomato egg tofu
import fs from 'node:fs'
import readline from 'node:readline'

const [path, ...requested] = process.argv.slice(2)
const rawOnly = requested.includes('--raw')
const limit = requested.includes('--all') ? Number.POSITIVE_INFINITY : 10
const terms = requested.filter(term => term !== '--raw' && term !== '--all')
if (!path || !terms.length) {
  console.error('Usage: node scripts/Inspect-FoodData.mjs <json-file> <search terms...>')
  process.exit(1)
}
const counts = Object.fromEntries(terms.map(term => [term, 0]))
for await (const raw of readline.createInterface({ input: fs.createReadStream(path), crlfDelay: Infinity })) {
  const line = raw.trim().replace(/,$/, '')
  if (!line.startsWith('{"foodClass"')) continue
  let food
  try { food = JSON.parse(line) } catch { continue } // The export's final line also closes the root array.
  const description = food.description.toLowerCase()
  for (const term of terms) {
    const match = term.startsWith('^')
      ? description.startsWith(term.slice(1).toLowerCase())
      : description.includes(term.toLowerCase())
    if (counts[term] >= limit || !match || (rawOnly && !description.includes('raw'))) continue
    const nutrients = Object.fromEntries(food.foodNutrients
      .filter(item => [1008, 1003, 1005, 1004, 1079].includes(item.nutrient?.id))
      .map(item => [item.nutrient.id, item.amount]))
    if (![1003, 1005, 1004].every(id => nutrients[id] != null)) continue
    console.log(`${term}\t${food.fdcId}\t${food.description}\t${JSON.stringify(nutrients)}`)
    counts[term]++
  }
}
