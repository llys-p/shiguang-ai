export const customUnitChoices = [
  { unit: '份', grams: 100 }, { unit: '个', grams: 150 }, { unit: '根', grams: 150 },
  { unit: '把', grams: 200 }, { unit: '盒', grams: 250 },
  { unit: '袋', grams: 200 }, { unit: '包', grams: 200 }, { unit: '块', grams: 200 },
]

const catalogUnits = {
  1: ['个', 150], 2: ['个', 50], 3: ['根', 200], 4: ['盒', 300], 5: ['朵', 20],
  6: ['杯', 150], 7: ['块', 200], 8: ['根', 100], 9: ['把', 200], 10: ['把', 200],
  11: ['个', 180], 12: ['个', 180], 13: ['颗', 600], 14: ['把', 100], 15: ['把', 200],
  16: ['颗', 300], 17: ['袋', 200], 18: ['块', 150], 19: ['根', 150], 20: ['把', 100],
  21: ['根', 200], 22: ['把', 10], 23: ['块', 300], 24: ['包', 100], 25: ['杯', 150],
  26: ['个', 200], 27: ['把', 200], 28: ['盒', 200], 29: ['颗', 600], 30: ['把', 50],
  31: ['根', 200], 32: ['个', 100], 33: ['把', 50], 34: ['盒', 200], 35: ['根', 200],
  36: ['节', 200], 37: ['块', 200], 38: ['颗', 300], 39: ['勺', 15], 40: ['根', 100],
  41: ['个', 5], 42: ['勺', 15], 43: ['根', 500], 44: ['瓣', 5], 45: ['根', 15],
  46: ['袋', 200], 47: ['包', 10], 48: ['盒', 250], 49: ['杯', 40], 50: ['个', 100],
  51: ['个', 2],
  52: ['个', 80], 53: ['根', 50], 54: ['盒', 250], 55: ['把', 100],
}

export function catalogUnit(id) {
  const [unit, grams] = catalogUnits[id] || ['份', 100]
  return { unit, grams }
}

export function customUnit(unit) {
  return customUnitChoices.find(item => item.unit === unit) || customUnitChoices[0]
}

export function displayAmount(grams, estimate) {
  if (!grams) return `0${estimate.unit}`
  const amount = Math.round(grams / estimate.grams * 10) / 10
  return `约${amount || '不足0.1'}${estimate.unit}`
}

export function stepAmount(grams, estimate, delta) {
  const next = Math.max(0, grams + delta * estimate.grams)
  if (!Number.isInteger(next) || next > 50000) throw new Error('这种食材最多记录约 50000 克。')
  return next
}
