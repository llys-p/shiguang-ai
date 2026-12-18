import { api } from './kitchen'

/**
 * 拍照识别的公共逻辑：只负责“把照片变成草案”，
 * 写入饮食记录还是放进冰箱，由用户在各自页面确认后另行调用。
 */
export function fileToBase64(path) {
  // #ifdef H5
  return fetch(path).then((response) => response.blob()).then((blob) => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
    reader.onerror = () => reject(new Error('照片读取失败，请重试。'))
    reader.readAsDataURL(blob)
  }))
  // #endif
  // #ifdef MP-WEIXIN
  return new Promise((resolve, reject) => {
    uni.getFileSystemManager().readFile({
      filePath: path,
      encoding: 'base64',
      success: (res) => resolve(res.data),
      fail: () => reject(new Error('照片读取失败，请重试。')),
    })
  })
  // #endif
}

/** 打开相机/相册选一张照片；用户取消时返回空字符串，不当成错误。 */
export function pickPhoto() {
  return new Promise((resolve) => {
    uni.chooseImage({
      count: 1,
      sizeType: ['compressed'],
      sourceType: ['camera', 'album'],
      success: (res) => resolve(Array.isArray(res.tempFilePaths) ? res.tempFilePaths[0] || '' : ''),
      fail: () => resolve(''),
    })
  })
}

/**
 * 请求识别接口，返回可编辑的草案行；模型输出一律当不可信数据，
 * 名称、克数、类别都在这里先过一遍白名单。
 */
export async function recognizePhoto(path, meal = 'dinner', mode = 'MEAL') {
  const base64 = await fileToBase64(path)
  if (!base64) throw new Error('照片读取失败，请重试。')
  const mime = /\.png$/i.test(path) ? 'png' : 'jpeg'
  const result = await api('/food-recognition',
    { image: 'data:image/' + mime + ';base64,' + base64, meal, mode },
    { timeout: 60000 })
  const foods = Array.isArray(result?.foods) ? result.foods : []
  if (!foods.length) throw new Error('没有识别出可以确认的食物，请换一张更清楚的照片。')
  return {
    foods: foods.map((item) => ({
      name: String(item.name || '').slice(0, 40),
      grams: mode === 'PANTRY' && Number(item.grams) === 0 ? '' : String(item.grams ?? ''),
      group: item.group || 'OTHER',
      confidence: Number(item.confidence) || 0,
      estimated: result.estimated !== false,
    })),
    note: String(result.note || ''),
    estimated: result.estimated !== false,
  }
}
