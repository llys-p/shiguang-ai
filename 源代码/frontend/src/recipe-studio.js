import { aiRequestHeaders } from './ai-settings'
import { guestCredential, withGuestCredential } from './guest-plan'

let apiRoot = import.meta.env.VITE_API_BASE || '/api'
// #ifdef MP-WEIXIN
apiRoot = import.meta.env.VITE_API_BASE || 'http://127.0.0.1:8080/api'
// #endif

function headersFor(path, token) {
  const header = { ...aiRequestHeaders(path) }
  if (token) header.Authorization = 'Bearer ' + token
  return header
}

function studioRequest(path, data, { method, token, timeout = 65000 } = {}) {
  return new Promise((resolve, reject) => uni.request({
    url: apiRoot + '/recipe-studio' + path,
    method: method || (data === undefined ? 'GET' : 'POST'),
    header: headersFor('/recipe-studio' + path, token),
    data,
    timeout,
    success: (r) => {
      if (r.statusCode >= 200 && r.statusCode < 300) return resolve(r.data)
      const message = typeof r.data?.message === 'string' && r.data.message ? r.data.message : ''
      const aiOperation = /^\/(generate|refine|import)$/.test(path)
      const fallback = r.statusCode === 401 ? aiOperation ? 'API Key 无效，请到「我的 → API 设置」检查。' : '请先打开当前角色后再试。'
        : r.statusCode === 402 ? 'AI 账户余额不足，请检查 DeepSeek 账户。'
        : r.statusCode === 404 ? '没有找到这道菜谱。'
          : r.statusCode === 409 ? '已有同名内容，请检查后重试。'
            : r.statusCode === 503 ? '还没有可用的 AI 设置，可以先用自定义菜谱手动填写。'
              : r.statusCode === 422 ? message || '内容还不完整，请补充后再试。'
                : '请求未完成，请稍后重试。'
      const error = new Error(message || fallback)
      error.statusCode = r.statusCode
      reject(error)
    },
    fail: () => reject(new Error('连不上食光服务，请检查网络或后端后重试。')),
  }))
}

export function generateRecipe(query, servings, context) {
  return studioRequest('/generate', { query, servings, context }, { timeout: 90000 })
}
export function refineRecipe(recipe, instruction, servings) {
  return studioRequest('/refine', { recipe, instruction, servings })
}
export function importRecipeText({ text, image, sourceUrl, sourcePlatform, sourceAuthor }) {
  return studioRequest('/import', { text, image, sourceUrl, sourcePlatform, sourceAuthor })
}
export function recalcNutrition(ingredients, servings, baseServings) {
  return studioRequest('/nutrition', { ingredients, servings, baseServings })
}

export async function saveRecipe(draft) {
  const { result } = await withGuestCredential(true, token =>
    studioRequest('/recipes', draft, { method: 'POST', token }))
  return result
}
export async function updateRecipe(id, draft) {
  const { result } = await withGuestCredential(true, token =>
    studioRequest('/recipes/' + id, draft, { method: 'PUT', token }))
  return result
}
export async function listMyRecipes() {
  const token = await guestCredential(false)
  if (!token) return []
  const { result } = await withGuestCredential(true, current =>
    studioRequest('/recipes', undefined, { token: current }))
  return Array.isArray(result) ? result : []
}
export async function deleteRecipe(id) {
  const { result } = await withGuestCredential(true, token =>
    studioRequest('/recipes/' + id, undefined, { method: 'DELETE', token }))
  return result
}
export async function setRecipeShare(id, share) {
  const { result } = await withGuestCredential(true, token =>
    studioRequest('/recipes/' + id + '/share', undefined, { method: share ? 'POST' : 'DELETE', token }))
  return result
}
export async function libraryRecipe(id) {
  const token = await guestCredential(false)
  return studioRequest('/library/' + id, undefined, { token: token || undefined })
}
export async function getRecipeVersion(id, version) {
  const token = await guestCredential(false)
  return studioRequest('/recipes/' + id + '/versions/' + version, undefined, { token: token || undefined })
}
export async function listRecipeVersions(id) {
  const token = await guestCredential(false)
  return studioRequest('/recipes/' + id + '/versions', undefined, { token: token || undefined })
}

/** 把详情页/计划页的 Detail 形状统一成草案形状（含份数），供编辑与营养展示。 */
export function detailToDraft(detail, servings) {
  return {
    id: detail?.dish?.id ?? detail?.id ?? null,
    title: detail?.dish?.title || detail?.title || '',
    intro: detail?.dish?.intro || detail?.intro || '',
    servings: servings || detail?.servings || 2,
    tools: (detail?.tools || []).map(item => typeof item === 'string' ? item : item.name).filter(Boolean),
    ingredients: (detail?.ingredients || []).map(item => ({
      name: item.name, grams: Math.max(1, Number(item.grams) || 1), note: item.note || '',
    })),
    steps: (detail?.steps || []).map(item => typeof item === 'string' ? item : item.instruction).filter(Boolean),
  }
}
