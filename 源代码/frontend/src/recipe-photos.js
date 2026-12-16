// Photographs are examples of the named dish, not pictures of a user's exact portions.
// Keep title checks so a modified or renamed recipe cannot inherit an inaccurate photo.
const licensedPhotos = {
  1: { title: '番茄炒蛋', src: '/static/recipe-images/1.jpg', author: 'Huangdan2060', license: 'CC BY 3.0', source: 'https://commons.wikimedia.org/wiki/File:Hunan_cuisine,_stir-fried_tomato_with_eggs.jpg' },
  8: { title: '西兰花炒虾仁', src: '/static/recipe-images/8.jpg', author: 'TOMW maowu LOU ShaSha', license: 'CC0', source: 'https://commons.wikimedia.org/wiki/File:HK_SWH_西灣河_Sai_Wan_Ho_SKW_筲箕灣道_33_Shau_Kei_Wan_Road_shop_麗灣大廈_Lai_Wan_Building_海寶漁港_Ocean_Treasure_Seafood_Restaurant_diner_food_西蘭花大蝦仁_Stir-fry_broccoli_with_peeled_shrimp_March_2026_N13P_03.jpg' },
  26: { title: '凉拌金针菇', src: '/static/recipe-images/26.jpg', author: 'Fumikas Sagisavas', license: 'CC0', source: 'https://commons.wikimedia.org/wiki/File:Salad_enoki_mushrooms.jpg' },
  31: { title: '蒸水蛋', src: '/static/recipe-images/31.jpg', author: 'Suginami', license: 'CC0', source: 'https://commons.wikimedia.org/wiki/File:简单清水蒸蛋.jpg' },
}

const generatedTitles = {
  2: '香菇豆腐汤', 3: '南瓜焖饭', 4: '西葫芦炒蛋', 5: '青菜豆腐汤',
  6: '洋葱炒土豆片', 7: '韭菜炒绿豆芽', 9: '鸡胸肉玉米焖饭',
  10: '黄瓜木耳拌面', 11: '冬瓜海带汤', 12: '红薯小米粥',
  13: '蘑菇焖四季豆', 14: '白菜炖粉丝', 15: '青椒焖茄子',
  16: '毛豆花生小煮', 17: '山药莲藕汤', 18: '豆豉五花肉炒菜花',
  19: '腊肠胡萝卜饭', 20: '手撕卷心菜', 21: '香菇菠菜豆腐汤',
  22: '白萝卜丝清汤', 23: '清炒花菜', 24: '蒜蓉西兰花',
  25: '凉拌豆腐', 27: '清蒸南瓜', 28: '紫菜蛋花汤',
  29: '牛奶燕麦配煎蛋', 30: '酸辣土豆丝',
  32: '包子鸡蛋牛奶早餐', 33: '油条豆浆早餐',
  34: '番茄鸡蛋米线', 35: '青菜鸡蛋汤面',
}

export function recipePhoto(id, title) {
  const key = Number(id)
  const licensed = licensedPhotos[key]
  if (licensed?.title === title) return { ...licensed, kind: 'licensed' }
  if (generatedTitles[key] === title) {
    return { title, src: `/static/recipe-images/${key}.jpg`, kind: 'generated' }
  }
  return null
}

