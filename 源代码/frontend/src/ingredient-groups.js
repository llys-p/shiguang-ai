export const ingredientCategories = [
  { id: 'vegetables', label: '蔬菜', ids: [1, 3, 7, 8, 9, 10, 12, 13, 14, 15, 16, 21, 23, 27, 29, 31, 32, 36, 38, 43, 50, 119] },
  { id: 'staples', label: '主食和薯类', ids: [6, 11, 19, 20, 25, 26, 30, 35, 49, 52, 53, 55] },
  { id: 'protein', label: '蛋、豆、肉和海鲜', ids: [2, 4, 17, 18, 34, 37, 40, 109, 125] },
  { id: 'fungi', label: '菌菇和海藻', ids: [5, 22, 24, 28, 46, 47] },
  { id: 'dairy', label: '奶制品', ids: [48] },
  { id: 'seasonings', label: '调味', ids: [39, 41, 42, 44, 45, 51, 101, 102, 103, 104, 105, 108, 110, 111, 112, 113, 114, 115, 116, 117, 120, 121, 122, 123, 126, 127] },
  { id: 'other', label: '其他', ids: [33, 54, 106, 107, 118] },
]

const categoryById = new Map(ingredientCategories.flatMap(group => group.ids.map(id => [id, group.id])))

export function groupIngredients(items) {
  return ingredientCategories.map(group => ({ id: group.id, label: group.label,
    items: items.filter(item => (categoryById.get(item.id) || 'other') === group.id) }))
    .filter(group => group.items.length)
}

// 菜谱按用途分组，不改变冰箱分类和原始用量。
const auxiliaryNames = new Set('水 清水 热水 温水 开水 凉水 冰水 冷水 淀粉 水淀粉 红薯淀粉 玉米淀粉 土豆淀粉'.split(' '))
const seasoningNames = new Set((
  '油 食用油 植物油 花生油 菜籽油 橄榄油 芝麻油 香油 麻油 辣椒油 盐 食盐 海盐 糖 白砂糖 白糖 冰糖 红糖 蜂蜜 ' +
  '酱油 蚝油 生抽 老抽 料酒 黄酒 醋 香醋 米醋 陈醋 白醋 豆瓣酱 番茄酱 甜面酱 豆豉 鸡精 味精 ' +
  '姜 生姜 姜片 姜末 葱 大葱 小葱 香葱 葱花 蒜 大蒜 蒜瓣 蒜末 蒜蓉 小米椒 干辣椒 辣椒粉 ' +
  '胡椒粉 白胡椒粉 黑胡椒粉 黑胡椒 花椒 花椒粉 八角 桂皮 香叶 孜然粉 五香粉 白芝麻 熟白芝麻'
).split(' '))

export function recipeIngredientGroup(line, extras = []) {
  const name = String(line.name || '').trim()
  if (auxiliaryNames.has(name)) return 'auxiliary'
  if (categoryById.get(line.id) === 'seasonings' || seasoningNames.has(name) ||
      extras?.some(extra => extra.id === line.id)) return 'seasoning'
  return 'main'
}

const foodIcons = {
  番茄:'🍅', 鸡蛋:'🥚', 西葫芦:'🥒', 豆腐:'🍲', 香菇:'🍄', 大米:'🍚', 南瓜:'🎃', 胡萝卜:'🥕',
  青菜:'🥬', 菠菜:'🥬', 土豆:'🥔', 洋葱:'🧅', 卷心菜:'🥬', 绿豆芽:'🌱', 韭菜:'🌿', 西兰花:'🥦',
  虾仁:'🍤', 鸡胸肉:'🍗', 玉米:'🌽', 面条:'🍜', 黄瓜:'🥒', 冬瓜:'🥒', 小米:'🌾', 红薯:'🍠',
  四季豆:'🫛', 白蘑菇:'🍄', 白菜:'🥬', 粉丝:'🍜', 茄子:'🍆', 青椒:'🫑', 花生:'🥜', 毛豆:'🫛',
  五花肉:'🥓', 菜花:'🥦', 豆豉:'🫘', 腊肠:'🥓', 小米椒:'🌶️', 白萝卜:'🌱', 大蒜:'🧄', 蒜:'🧄',
  小葱:'🌿', 葱:'🌿', 金针菇:'🍄', 牛奶:'🥛', 燕麦:'🌾', 红椒:'🌶️', 干辣椒:'🌶️',
  包子:'🥟', 油条:'🥖', 无糖豆浆:'🥛', 米线:'🍜', 米醋:'🍶', 香醋:'🍶', 陈醋:'🍶', 蚝油:'🍶', 食用油:'🫗', 食盐:'🧂', 盐:'🧂',
  生姜:'🫚', 姜:'🫚', 清水:'💧', 热水:'♨️', 猪肋排:'🍖', 排骨:'🍖', 香椿芽:'🌿',
  白砂糖:'🍬', 白糖:'🍬', 冰糖:'🍬', 酱油:'🍶', 生抽:'🍶', 老抽:'🍶', 料酒:'🍶',
}
export const groupIcons = { vegetables:'🥬', staples:'🍚', protein:'🍗', fungi:'🍄', dairy:'🥛', seasonings:'🧂', other:'🥣', custom:'🏷️' }
export function ingredientIcon(item) {
  return foodIcons[item.name] || groupIcons[categoryById.get(item.id)] || groupIcons.other
}
