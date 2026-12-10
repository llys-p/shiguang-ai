// One-time palette migration for the V3 warm theme. Run from this directory with Node.
const fs = require('fs')
const path = require('path')

const root = path.resolve(__dirname, '../frontend/src')
const direct = {
  '#f7f4eb': '#fff6e9', '#f8f5ec': '#fff6e9', '#f2f1e7': '#fff6e9',
  '#fffdf6': '#fffcf6', '#fffdf7': '#fffcf6', '#fffdf8': '#fffcf6', '#fffdf9': '#fffcf6',
  '#243d32': '#4b3a32', '#254c38': '#4b3a32', '#234534': '#4b3a32',
  '#285840': '#aa5835', '#315c44': '#aa5835',
  '#58695d': '#7d6b5c', '#68746b': '#7d6b5c', '#718071': '#7d6b5c',
  '#d8dece': '#ead8c2', '#dedfcf': '#ead8c2', '#d7ddcf': '#ead8c2',
  '#e4e9dd': '#f5e6d5', '#efeadd': '#f7e9d8', '#dde0d1': '#ead8c2',
}

function warm(hex) {
  const key = hex.toLowerCase()
  if (direct[key]) return direct[key]
  const r = parseInt(key.slice(1, 3), 16)
  const g = parseInt(key.slice(3, 5), 16)
  const b = parseInt(key.slice(5, 7), 16)
  // The existing palette's remaining cool greens are accent/text/surface tints.
  // Leave semantic orange, red, purple and blue values as they are.
  if (g <= r + 2 || b > g + 8) return hex
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b)
  if (hi === lo) return hex
  const hue = 60 * ((b - r) / (hi - lo) + 2)
  if (hue < 65 || hue > 190) return hex
  if (hi < 90) return '#4b3a32'
  if (hi < 135) return '#785d4e'
  if (hi < 180) return '#8c6c58'
  if (hi < 218) return '#dcc7b3'
  if (hi < 239) return '#f2e5d5'
  return '#fbf2e8'
}

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap(item =>
    item.isDirectory() ? files(path.join(dir, item.name)) : [path.join(dir, item.name)])
}

for (const file of files(root).filter(file => /\.(vue|json)$/.test(file))) {
  const before = fs.readFileSync(file, 'utf8')
  let after = before.replace(/#[0-9a-fA-F]{6}\b/g, warm)
  if (file.endsWith('pages.json')) {
    after = after.replace('"selectedColor": "#4b3a32"', '"selectedColor": "#aa5835"')
  }
  if (after !== before) fs.writeFileSync(file, after, 'utf8')
}
