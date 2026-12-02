// Photographs are examples of the named dish, not pictures of a user's exact portions.
// Keep title checks so a modified or renamed recipe cannot inherit an inaccurate photo.
const photos = {
  1: { title: '番茄炒蛋', src: '/static/recipe-images/1.jpg', author: 'Huangdan2060', license: 'CC BY 3.0', source: 'https://commons.wikimedia.org/wiki/File:Hunan_cuisine,_stir-fried_tomato_with_eggs.jpg' },
  8: { title: '西兰花炒虾仁', src: '/static/recipe-images/8.jpg', author: 'TOMW maowu LOU ShaSha', license: 'CC0', source: 'https://commons.wikimedia.org/wiki/File:HK_SWH_西灣河_Sai_Wan_Ho_SKW_筲箕灣道_33_Shau_Kei_Wan_Road_shop_麗灣大廈_Lai_Wan_Building_海寶漁港_Ocean_Treasure_Seafood_Restaurant_diner_food_西蘭花大蝦仁_Stir-fry_broccoli_with_peeled_shrimp_March_2026_N13P_03.jpg' },
  26: { title: '凉拌金针菇', src: '/static/recipe-images/26.jpg', author: 'Fumikas Sagisavas', license: 'CC0', source: 'https://commons.wikimedia.org/wiki/File:Salad_enoki_mushrooms.jpg' },
  31: { title: '蒸水蛋', src: '/static/recipe-images/31.jpg', author: 'Suginami', license: 'CC0', source: 'https://commons.wikimedia.org/wiki/File:简单清水蒸蛋.jpg' },
}

export function recipePhoto(id, title) {
  const photo = photos[Number(id)]
  return photo?.title === title ? photo : null
}

