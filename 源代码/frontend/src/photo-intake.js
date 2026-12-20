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

// #ifdef H5
/** 冰箱照片通常是大 PNG；先缩放并转 JPEG，减少视觉服务上传与处理时间。 */
async function compactPhoto(path, maxSide = 1600, quality = 0.78) {
  const response = await fetch(path)
  if (!response.ok) throw new Error('照片读取失败，请重试。')
  const blob = await response.blob()
  const source = URL.createObjectURL(blob)
  try {
    const image = await new Promise((resolve, reject) => {
      const element = new Image()
      element.onload = () => resolve(element)
      element.onerror = () => reject(new Error('照片无法打开，请换一张图片。'))
      element.src = source
    })
    const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(image.width * scale))
    canvas.height = Math.max(1, Math.round(image.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('照片处理失败，请重试。')
    context.fillStyle = '#fff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/jpeg', quality)
  } finally { URL.revokeObjectURL(source) }
}
// #endif

// #ifdef MP-WEIXIN
async function compactMiniPhoto(path, maxSide = 1600, quality = 78) {
  const info = await new Promise(resolve => uni.getImageInfo({ src: path, success: resolve, fail: () => resolve(null) }))
  const scale = info?.width && info?.height ? Math.min(1, maxSide / Math.max(info.width, info.height)) : 1
  const compressed = await new Promise(resolve => uni.compressImage({
    src: path, quality,
    ...(info ? { compressedWidth: Math.max(1, Math.round(info.width * scale)), compressedHeight: Math.max(1, Math.round(info.height * scale)) } : {}),
    success: result => resolve(result.tempFilePath || path), fail: () => resolve(path),
  }))
  const base64 = await fileToBase64(compressed)
  if (!base64) throw new Error('照片读取失败，请重试。')
  return 'data:image/' + (/\.png$/i.test(compressed) ? 'png' : 'jpeg') + ';base64,' + base64
}
// #endif

async function preparedPhoto(path, smaller = false) {
  // #ifdef H5
  return compactPhoto(path, smaller ? 960 : 1600, smaller ? 0.68 : 0.78)
  // #endif
  // #ifdef MP-WEIXIN
  return compactMiniPhoto(path, smaller ? 960 : 1600, smaller ? 68 : 78)
  // #endif
}

/**
 * 请求识别接口，返回可编辑的草案行；模型输出一律当不可信数据，
 * 名称、克数、类别都在这里先过一遍白名单。
 */
export async function recognizePhoto(path, meal = 'dinner', mode = 'MEAL') {
  const image = await preparedPhoto(path)
  let result
  try {
    result = await api('/food-recognition', { image, meal, mode }, { timeout: 140000 })
  } catch (error) {
    if (!/超时|过于频繁|暂时不可用|视觉服务返回 5/.test(String(error?.message || ''))) throw error
    const smaller = await preparedPhoto(path, true)
    result = await api('/food-recognition', { image: smaller, meal, mode }, { timeout: 140000 })
  }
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
