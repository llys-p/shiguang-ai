import references from './recipe-cover-sources.json'
import { catalogPhotoIngredients } from './cookbook-guide'
import { photoLookup } from './recipe-online'
import { atlasPhoto } from './atlas-recipes'
// Photographs are examples of the named dish, not pictures of a user's exact portions.
// Keep title checks so a modified or renamed recipe cannot inherit an inaccurate photo.
const licensedPhotos = {
  1: { title: '番茄炒蛋', src: '/static/recipe-images/1.jpg', author: 'Huangdan2060', license: 'CC BY 3.0', source: 'https://commons.wikimedia.org/wiki/File:Hunan_cuisine,_stir-fried_tomato_with_eggs.jpg' },
  8: { title: '西兰花炒虾仁', src: '/static/recipe-images/8.jpg', author: 'TOMW maowu LOU ShaSha', license: 'CC0', source: 'https://commons.wikimedia.org/wiki/File:HK_SWH_西灣河_Sai_Wan_Ho_SKW_筲箕灣道_33_Shau_Kei_Wan_Road_shop_麗灣大廈_Lai_Wan_Building_海寶漁港_Ocean_Treasure_Seafood_Restaurant_diner_food_西蘭花大蝦仁_Stir-fry_broccoli_with_peeled_shrimp_March_2026_N13P_03.jpg' },
  26: { title: '凉拌金针菇', src: '/static/recipe-images/26.jpg', author: 'Fumikas Sagisavas', license: 'CC0', source: 'https://commons.wikimedia.org/wiki/File:Salad_enoki_mushrooms.jpg' },
  31: { title: '蒸水蛋', src: '/static/recipe-images/31.jpg', author: 'Suginami', license: 'CC0', source: 'https://commons.wikimedia.org/wiki/File:简单清水蒸蛋.jpg' },
}

let coverOrigin = ''
export function setCoverOrigin(origin) {
  coverOrigin = origin
}

export function localRecipePhoto(id, title) {
  const key = Number(id)
  const licensed = licensedPhotos[key]
  if (licensed?.title === title) return { ...licensed, kind: 'licensed' }
  return atlasPhoto(key,title)
}

export function recipePhoto(id,title) {
 const local=localRecipePhoto(id,title);if(local)return local
 const names=catalogPhotoIngredients(id,title);if(!names)return bundledReference(id,title)
 return photoLookup(title,names).photo || bundledReference(id,title)
}

function bundledReference(id,title) {
  const key=Number(id)
  const src=coverOrigin + '/static/web/recipe-covers/' + key + '.jpg'
  if (key === 10 && title === '黄瓜木耳拌面') return {src,title,kind:'generated'}
  const entry=references[key]
  if (!entry || entry[0] !== title) return null
  const source=entry[1]
  return {src,title,kind:'reference',source,author:source.split('/')[2].replace(/^www[.]/,''),license:'同款参考图'}
}
