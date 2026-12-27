/** Supermarket aisle view over existing shoppingNeeds records.
 * No stock, purchasing, batch or quantity writes. Unknown names never disappear. */
export const supermarketZones = Object.freeze([
  { id: 'produce', label: '蔬菜水果', icon: '🥬' },
  { id: 'meat', label: '肉禽蛋', icon: '🥩' },
  { id: 'seafood', label: '水产海鲜', icon: '🐟' },
  { id: 'chilled', label: '乳品豆制品', icon: '🥛' },
  { id: 'staples', label: '粮油米面', icon: '🌾' },
  { id: 'pantry', label: '调味干货', icon: '🧂' },
  { id: 'frozen', label: '冷冻速食', icon: '🧊' },
  { id: 'drinks', label: '饮品冲调', icon: '🍵' },
  { id: 'other', label: '其他', icon: '🛒' },
])
function normalized(input) {
  return String(input ?? '').normalize('NFKC').trim().toLowerCase().replace(/\s+/g, '')
}
const foodNames = {
  produce: '番茄 西红柿 圣女果 小番茄 苹果 香蕉 橙子 梨 葡萄 桃子 草莓 蓝莓 西瓜 哈密瓜 火龙果 芒果 菠萝 菠萝蜜 猕猴桃 柚子 橘子 柠檬 荔枝 龙眼 牛油果 冬枣 樱桃 西梅 菠菜 青菜 小青菜 油菜 小油菜 上海青 生菜 油麦菜 白菜 大白菜 小白菜 娃娃菜 圆白菜 卷心菜 包菜 甘蓝 紫甘蓝 芹菜 西芹 韭菜 茼蒿 空心菜 香菜 茴香 荠菜 苦菊 芥菜 芥兰 菠菜苗 西兰花 花菜 菜花 花椰菜 土豆 马铃薯 红薯 紫薯 山药 芋头 莲藕 白萝卜 胡萝卜 青萝卜 豆角 四季豆 荷兰豆 豌豆 毛豆 豆芽 黄豆芽 绿豆芽 黄瓜 西葫芦 丝瓜 冬瓜 南瓜 苦瓜 茄子 西芹 莴笋 彩椒 青椒 红椒 尖椒 小葱 香葱 葱 大葱 洋葱 紫洋葱 生姜 姜 大蒜 蒜头 蒜薹 蒜苗 蒜苔 小米椒 鲜辣椒 玉米 鲜玉米 秋葵 金针菇 杏鲍菇 鲜香菇 香菇 平菇 口蘑 白玉菇 鸡腿菇 蟹味菇 白蘑菇 香椿芽 蒜 鲜木耳 鲜银耳 鲜蘑菇 蘑菇 百合 鲜百合 鲜蚕豆 芦笋 荸荠 雪梨 油豆角 鲜竹笋 竹笋 春笋 笋 魔芋鲜块',
  meat: '猪肉 瘦肉 肥肉 猪瘦肉 猪里脊 猪肋排 猪五花肉 腊肠 五花肉 里脊肉 猪排骨 排骨 猪腿肉 猪肝 猪蹄 猪肚 猪腰 猪肉馅 肉末 猪肉末 牛肉 牛里脊 牛腩 牛排 牛肉卷 牛肉馅 牛腱 牛腱子 羊肉 羊肉卷 羊排 羊腿 羊腿肉 鸡肉 鸡胸 鸡胸肉 鸡腿 鸡腿肉 鸡翅 鸡翅中 鸡翅根 鸡架 鸡爪 鸡肝 鸡蛋 土鸡蛋 蛋 火鸡肉 鸭肉 鸭腿 鸭蛋 鹌鹑蛋 咸鸭蛋 皮蛋 兔肉 肉馅 肉丝 鸡蛋清 鸡蛋黄',
  seafood: '鱼 鱼肉 鱼片 鲜鱼 鲈鱼 草鱼 鲫鱼 鲤鱼 黄鱼 小黄鱼 大黄鱼 带鱼 三文鱼 鳕鱼 鲅鱼 青花鱼 鲭鱼 鲳鱼 龙利鱼 巴沙鱼 黑鱼 鳗鱼 鲢鱼 鳜鱼 鲶鱼 多宝鱼 虾 鲜虾 海虾 河虾 对虾 基围虾 大虾 虾仁 青虾 小龙虾 龙虾 螃蟹 大闸蟹 梭子蟹 花甲 蛤蜊 蚬子 生蚝 牡蛎 鲍鱼 扇贝 贝肉 鲜贝 鱿鱼 鱿鱼圈 章鱼 墨鱼 海参 海蜇 田螺 鲜海带',
  chilled: '牛奶 纯牛奶 全脂牛奶 低脂牛奶 脱脂牛奶 鲜奶 鲜牛奶 羊奶 低脂奶 酸奶 原味酸奶 无糖酸奶 希腊酸奶 奶酪 芝士 马苏里拉奶酪 黄油 淡奶油 稀奶油 奶油 奶粉 豆浆 无糖豆浆 豆奶 豆腐 北豆腐 南豆腐 老豆腐 嫩豆腐 内酯豆腐 豆腐干 豆干 香干 豆腐皮 千张 豆泡 油豆腐 豆花 豆腐丝',
  staples: '米 大米 白米 糙米 黑米 糯米 小米 燕麦 燕麦片 荞麦 高粱米 玉米面 玉米粉 杂粮 面粉 全麦面粉 低筋面粉 中筋面粉 高筋面粉 糯米粉 粘米粉 米粉 米线 米饭 挂面 面条 生面条 鲜面条 拉面 意大利面 乌冬面 粉丝 红薯粉丝 土豆粉 粉条 面皮 饺子皮 馄饨皮 食用油 植物油 菜籽油 玉米油 花生油 大豆油 葵花籽油 橄榄油 调和油 稻米油 亚麻籽油',
  pantry: '盐 食盐 白糖 白砂糖 红糖 冰糖 砂糖 黑糖 蜂蜜 生抽 老抽 酱油 鱼露 蚝油 蒸鱼豉油 醋 陈醋 白醋 米醋 香醋 料酒 绍兴酒 黄酒 芝麻油 香油 辣椒油 花椒油 豆瓣酱 豆豉 黄豆酱 甜面酱 番茄酱 沙茶酱 腐乳 豆腐乳 辣椒酱 芝麻酱 花生酱 蒜蓉辣酱 味精 鸡精 鸡粉 胡椒 白胡椒 黑胡椒 胡椒粉 黑胡椒粉 白胡椒粉 八角 花椒 桂皮 香叶 孜然 干辣椒 辣椒粉 五香粉 十三香 咖喱 咖喱粉 咖喱块 干姜 姜粉 小苏打 泡打粉 酵母 淀粉 玉米淀粉 土豆淀粉 红薯淀粉 生粉 木薯淀粉 干香菇 干木耳 黑木耳 木耳 干银耳 银耳 紫菜 干紫菜 干海带 海带 海带结 腐竹 黄花菜 干黄花菜 虾皮 虾米 海米 干贝 干扇贝 干虾仁 鱼干 干鱿鱼 笋干 豆类 黄豆 大豆 黑豆 红豆 赤小豆 绿豆 鹰嘴豆 干莲子 莲子 枸杞 红枣 芝麻 白芝麻 熟白芝麻 黑芝麻 花生 花生米 干辣椒 豆豉 咸菜 榨菜 糖 酸菜',
  frozen: '速冻水饺 速冻饺子 速冻馄饨 冻馄饨 冷冻春卷 速冻春卷 速冻汤圆 速冻包子 速冻馒头 冻豆腐 冷冻豆腐 冰淇淋 冰激凌 雪糕 冷冻披萨 速冻披萨 速冻丸子 冷冻丸子 速冻薯条 冷冻薯条 方便面 泡面 即食面 自热米饭 自热火锅',
}
// Kitchen ingredients extend, never replace, catalogue mappings. Shelf and package form
// are not assumed for unspecified water, ice, ready-made or brand ingredients.
foodNames.produce += ' 西柚 橙片 薄荷叶'
foodNames.chilled += ' 奶油奶酪 炼乳 旺仔牛奶'
foodNames.staples += ' 白糯米 血糯米 爆裂玉米 西米 吐司'
foodNames.pantry += ' 桂花干 食用茉莉花 蔓越莓干 肉桂粉 吉利丁粉 椰蓉 糖粉 饼干碎 熟黄豆粉 冰糖糖浆 糖浆 即食海苔'
foodNames.drinks = '白桃汁 橙汁 葡萄汁 美式咖啡 浓缩咖啡 大红袍 红茶 红茶包 红茶茶包 绿茶 茉莉花茶 乌龙茶 桂花乌龙 可可粉 厚椰乳 椰浆 咖奶 咖啡'
const exact = new Map(Object.entries(foodNames).flatMap(([zone, names]) =>
  names.split(' ').filter(Boolean).map(name => [normalized(name), zone])))
// Only exact, specific categories supplied by a catalog are usable. Mixed protein,
// grains + condiments, storage zones, and ambiguous recipe tags must not be guessed.
const metadataZones = new Map([
  ['蔬菜', 'produce'], ['水果', 'produce'], ['蔬菜水果', 'produce'], ['蔬果', 'produce'],
  ['鲜果', 'produce'], ['叶菜', 'produce'], ['鲜菌菇', 'produce'],
  ['肉禽蛋', 'meat'], ['肉类', 'meat'], ['禽类', 'meat'], ['蛋类', 'meat'],
  ['水产', 'seafood'], ['海鲜', 'seafood'], ['水产海鲜', 'seafood'], ['鱼虾', 'seafood'],
  ['乳品', 'chilled'], ['乳制品', 'chilled'], ['乳品豆制品', 'chilled'], ['鲜豆制品', 'chilled'],
  ['粮油米面', 'staples'], ['米面粮油', 'staples'], ['粮油', 'staples'],
  ['调味干货', 'pantry'], ['调味料', 'pantry'], ['干货', 'pantry'], ['香辛料', 'pantry'],
  ['冷冻速食', 'frozen'], ['速冻食品', 'frozen'], ['冷冻食品', 'frozen'],
])
function ruleForName(value) {
  const name = normalized(value)
  if (!name) return ''
  // Explicit freezer and packaged quick-meal labels take priority over raw food names.
  if (/^(?:冷冻|速冻|冰冻|急冻|鲜冻)/.test(name) || /\((?:冷冻|速冻|冰冻)\)$/.test(name)) return 'frozen'
  // Check exact names before peeling only recognized fresh descriptors or preparation sizes.
  const direct = exact.get(name)
  if (direct) return direct
  const core = name.replace(/^(?:新鲜的?|鲜切|有机|去皮|去骨|带皮)/, '').replace(/\((?:鲜|新鲜|去皮|去骨|带皮)\)$/, '')
  if (exact.has(core)) return exact.get(core)
  if (/^(?:无糖|低脂|脱脂|全脂|原味)?(?:鲜牛奶|牛奶|酸牛奶|酸奶)(?:\d+%?)?$/.test(core)) return 'chilled'
  // Strong product-type endings rather than generic ingredients embedded in prepared dishes.
  if (/^(?:纯)?(?:海盐|岩盐|粗盐|碘盐|芝麻油|大豆油|葡萄籽油|椰子油|胡麻油)$/.test(core)) return /油$/.test(core) && !/芝麻油$/.test(core) ? 'staples' : 'pantry'
  if (/^(?:干|脱水)(?:香菇|金针菇|木耳|银耳|海带|紫菜|黄花菜|鱿鱼|虾仁|虾|辣椒|洋葱|姜|百合|山药)$/.test(core)) return 'pantry'
  if (/^(?:生抽|老抽|酱油|食醋|蚝油|鱼露|调味酱|胡椒粉|辣椒粉)(?:无添加|低钠|减盐)?$/.test(core)) return 'pantry'
  return ''
}
function catalogAisle(ingredient) {
  if (!ingredient) return ''
  for (const key of ['category','categoryName','group','groupName']) {
    const candidate = ingredient[key]
    if (typeof candidate === 'string' && metadataZones.has(normalized(candidate))) return metadataZones.get(normalized(candidate))
  }
  return ''
}
export function classifySupermarketIngredient(row, catalogEntry) {
  const name = row?.name || catalogEntry?.name || ''
  const known = ruleForName(name)
  if (known) return known
  // Match aliases explicitly; catalogue metadata is only for the same known item ID.
  if (catalogEntry && row?.id != null && String(catalogEntry.id) === String(row.id)) {
    const canonical = ruleForName(catalogEntry.name)
    if (canonical) return canonical
    const meta = catalogAisle(catalogEntry)
    if (meta) return meta
  }
  return 'other'
}
export function supermarketShoppingView(rows, catalog = [], selection = 'all') {
  const entries = Array.isArray(rows) ? rows : []
  const byId = new Map((Array.isArray(catalog) ? catalog : []).filter(item => item?.id != null).map(item => [String(item.id), item]))
  const buckets = new Map(supermarketZones.map(zone => [zone.id, []]))
  for (const row of entries) {
    const item = row?.unitOnly ? {...row, id:row.ingredientId} : row
    buckets.get(classifySupermarketIngredient(item, byId.get(String(item?.id)))).push(row)
  }
  const selected = buckets.has(selection) ? selection : 'all'
  const tabs = [{ id:'all', label:'全部', icon:'🧺', count:entries.length },
    ...supermarketZones.map(zone => ({ ...zone, count:buckets.get(zone.id).length })).filter(zone => zone.count || zone.id === selected)]
  // Keep the source ordering and object identity; batch edits still address original IDs.
  return { tabs, selected, rows:selected === 'all' ? entries : buckets.get(selected) }
}
