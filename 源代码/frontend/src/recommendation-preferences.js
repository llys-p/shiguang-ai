import { api } from './kitchen'
import { withGuestCredential } from './guest-plan'
import { roleStorageKey } from './roles'

export const dimensions = [
  { key: 'taste', label: '口味偏好' }, { key: 'nutrition', label: '营养目标' },
  { key: 'pantry', label: '食材利用' }, { key: 'budget', label: '饮食预算' },
  { key: 'convenience', label: '烹饪便利' }, { key: 'exploration', label: '探索新菜' },
]
export const presets = [
  { key: 'balanced', label: '均衡推荐', weights: [25, 25, 20, 10, 10, 10] },
  { key: 'delicious', label: '美味优先', weights: [50, 15, 10, 5, 10, 10] },
  { key: 'fitness', label: '健身营养', weights: [15, 50, 15, 5, 10, 5] },
  { key: 'economy', label: '省钱模式', weights: [15, 15, 25, 35, 5, 5] },
  { key: 'easy', label: '懒人模式', weights: [20, 15, 15, 5, 40, 5] },
  { key: 'clear-fridge', label: '清空冰箱', weights: [15, 15, 55, 5, 5, 5] },
]
export const presetSettings = (preset = presets[0]) => ({ mode: preset.key,
  weights: Object.fromEntries(dimensions.map((dimension, i) => [dimension.key, preset.weights[i]])), version: 0 })
export const normalize = weights => {
  const total = dimensions.reduce((sum, item) => sum + Math.max(0, Number(weights?.[item.key]) || 0), 0)
  return Object.fromEntries(dimensions.map(item => [item.key,
    total ? Math.round((Math.max(0, Number(weights?.[item.key]) || 0) / total) * 1000) / 10 : 0]))
}
const temporaryKey = () => roleStorageKey('temporaryRecommendation')
export function temporaryRecommendation() {
  try { const value = uni.getStorageSync(temporaryKey()); return value?.weights ? value : null } catch { return null }
}
export function setTemporaryRecommendation(value) {
  if (!value) uni.removeStorageSync(temporaryKey())
  else uni.setStorageSync(temporaryKey(), { ...value, mode: value.mode || 'custom' })
}
export async function loadRecommendationPreference() {
  const { result } = await withGuestCredential(true, token => api('/recommendation-preferences', undefined,
    { headers: { Authorization: `Bearer ${token}` } }))
  return result
}
export async function saveRecommendationPreference(settings) {
  const { result } = await withGuestCredential(true, token => api('/recommendation-preferences', settings,
    { method: 'PUT', headers: { Authorization: `Bearer ${token}` } }))
  return result
}
export async function previewRecommendationPreference(request) {
  const { result } = await withGuestCredential(true, token => api('/recommendation-preferences/preview', request,
    { headers: { Authorization: `Bearer ${token}` } }))
  return result
}
