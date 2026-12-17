const KEY = 'sg.ai.deepseekKey'

export function hasAiKey() {
  try { return Boolean(uni.getStorageSync(KEY)) } catch { return false }
}

export function saveAiKey(value) {
  const key = String(value || '').trim()
  if (!/^sk-[A-Za-z0-9_-]{5,197}$/.test(key)) throw new Error('请输入有效格式的 DeepSeek API Key（以 sk- 开头）。')
  uni.setStorageSync(KEY, key)
}

export function clearAiKey() {
  uni.removeStorageSync(KEY)
}

export function aiRequestHeaders(path) {
  if (!(path.startsWith('/ai/') || /^\/recipe-studio\/(generate|refine|import)$/.test(path)
    || path === '/food-recognition' || path === '/wellness/advice' || /\/substitutions$/.test(path))) return {}
  try {
    const key = uni.getStorageSync(KEY)
    return typeof key === 'string' && /^sk-[A-Za-z0-9_-]{5,197}$/.test(key)
      ? { 'X-Shiguang-AI-Key': key } : {}
  } catch { return {} }
}
