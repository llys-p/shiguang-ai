import { saveDiscoveredProfile } from './ai-workbench-profile'
import { buildWorkbenchContext, contextHash } from './ai-workbench-context'
import { roleStorageKey } from './roles'
import { getProfile, saveProfile } from './kitchen'
import { savePlanEntry, savePlanBatch, removePlanEntry, removePlanSlot, replacePlanSlot } from './meal-plan'
import { addDiaryFood } from './wellness'
import { markCooked, readHousehold, replaceStock } from './household'
import { saveWellnessGoal } from './wellness'
import { saveGoalPeriod } from './goal-periods'
import { isPlanDate, shiftPlanDate } from './meal-plan'

const receipts = new Map()
const receiptKey = () => roleStorageKey('aiActionReceipts')
function readReceipt(id) {
  const scopedId = `${receiptKey()}:${id}`
  if (receipts.has(scopedId)) return receipts.get(scopedId)
  try {
    const saved = uni.getStorageSync(receiptKey())
    const found = Array.isArray(saved) ? saved.find(item => item.proposalId === id) : null
    if (found) receipts.set(scopedId, found)
    return found || null
  } catch { return null }
}
function saveReceipt(receipt) {
  receipts.set(`${receiptKey()}:${receipt.proposalId}`, receipt)
  try {
    const saved = uni.getStorageSync(receiptKey())
    const list = Array.isArray(saved) ? saved.filter(item => item.proposalId !== receipt.proposalId) : []
    uni.setStorageSync(receiptKey(), [...list, receipt].slice(-100))
  } catch { /* business write succeeded; retry remains safe via in-memory receipt */ }
}
const copy = value => value == null ? value : JSON.parse(JSON.stringify(value))
const actionId = () => `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`

export function createActionProposal({ type, payload, label, requiresConfirmation = true, id: proposalId } = {}) {
  if (typeof type !== 'string' || !type.trim() || !payload || typeof payload !== 'object') throw new Error('操作提案格式无效。')
  const context = buildWorkbenchContext()
  return { id: typeof proposalId === 'string' && proposalId ? proposalId : actionId(), type, payload: copy(payload), label: label || type, requiresConfirmation, status: 'pending', roleId: context.role.id, contextHash: contextHash(context), createdAt: new Date().toISOString() }
}
export function normalizeBackendProposal(proposal) {
  if (!proposal || typeof proposal !== 'object') throw new Error('操作提案格式无效。')
  if (proposal.type === 'ADD_PLAN') return createActionProposal({ id: proposal.id, type: 'add_plan_entry', payload: { ...proposal }, label: proposal.summary || '加入饮食计划' })
  if (proposal.type === 'REMOVE_PLAN') return createActionProposal({ id: proposal.id, type: 'remove_plan_slot', payload: { ...proposal }, label: proposal.summary || '移除饮食计划' })
  if (proposal.type === 'REPLACE_PLAN') return createActionProposal({ id: proposal.id, type: 'replace_plan_slot', payload: { ...proposal }, label: proposal.summary || '替换饮食计划' })
  if (proposal.type === 'PLAN_DAY' || proposal.type === 'PLAN_WEEK') {
    if (!Array.isArray(proposal.entries)) throw new Error('批量计划提案缺少 entries。')
    return createActionProposal({ id: proposal.id, type: 'batch_plan', payload: { ...proposal, entries: copy(proposal.entries) }, label: proposal.summary || (proposal.type === 'PLAN_WEEK' ? '加入一周计划' : '加入当日计划') })
  }
  if (proposal.type === 'RECORD_FOOD') return createActionProposal({ id: proposal.id, type: 'add_diary_food', payload: { ...proposal }, label: proposal.summary || '记录饮食' })
  if (proposal.type === 'PANTRY_SET' || proposal.type === 'PANTRY_ADD') return createActionProposal({ id: proposal.id, type: proposal.type === 'PANTRY_SET' ? 'pantry_set' : 'pantry_add', payload: { ...proposal }, label: proposal.summary || '更新冰箱库存' })
  if (proposal.type === 'SET_DISLIKE') return createActionProposal({ id: proposal.id, type: 'set_dislike', payload: { ...proposal }, label: proposal.summary || '调整不喜欢的食材' })
  if (proposal.type === 'SET_GOAL') return createActionProposal({ id: proposal.id, type: 'set_goal', payload: { ...proposal }, label: proposal.summary || '调整饮食目标' })
  return createActionProposal(proposal)
}
export const previewAction = normalizeBackendProposal

export function executeAction(proposal, { confirm = false, allowStale = false } = {}) {
  if (['ADD_PLAN', 'REMOVE_PLAN', 'REPLACE_PLAN', 'PLAN_DAY', 'PLAN_WEEK', 'RECORD_FOOD', 'PANTRY_SET', 'PANTRY_ADD', 'SET_DISLIKE', 'SET_GOAL'].includes(proposal?.type)) proposal = normalizeBackendProposal(proposal)
  if (!proposal?.id || proposal.status === 'cancelled') throw new Error('操作提案无效。')
  if (proposal.requiresConfirmation && !confirm) throw new Error('请先确认这项修改。')
  const current = buildWorkbenchContext()
  if (proposal.roleId !== current.role.id) throw new Error('角色已切换，请重新生成操作提案。')
  const prior = readReceipt(proposal.id)
  if (prior) return copy(prior)
  if (!allowStale && proposal.contextHash !== contextHash(current)) throw new Error('相关数据已变化，请重新预览后再确认。')
  let result
  const p = proposal.payload
  switch (proposal.type) {
    case 'profile_update': result = saveDiscoveredProfile(p); break
    case 'add_plan_entry':
      if (!p.detail) throw new Error('计划菜谱尚未绑定本地已验证菜谱，无法写入。')
      result = savePlanEntry(p); break
    case 'batch_plan':
      if (!Array.isArray(p.entries) || p.entries.length < 1 || p.entries.length > 35 || p.entries.some(entry => !entry?.detail || !Number.isInteger(entry.servings) || entry.servings < 1 || entry.servings > 12)) throw new Error('批量计划包含未核对的菜谱或无效人数。')
      if (new Set(p.entries.map(entry => `${entry.date}:${entry.meal}:${entry.recipeId}`)).size !== p.entries.length) throw new Error('批量计划不能在同一餐重复安排同一道菜。')
      result = savePlanBatch(p.entries); break
    case 'remove_plan_slot':
      if (!p.date || !p.meal) throw new Error('计划日期和餐次无效。')
      result = removePlanSlot(p.date, p.meal); break
    case 'replace_plan_slot':
      if (!p.date || !p.meal || !p.detail || !Number.isInteger(p.servings) || p.servings < 1 || p.servings > 12) throw new Error('替换计划缺少已核对菜谱或人数无效。')
      result = replacePlanSlot({ date: p.date, meal: p.meal, detail: p.detail }); break
    case 'remove_plan_entry': result = removePlanEntry(p.key); break
    case 'add_diary_food': result = addDiaryFood(p.date, p); break
    case 'mark_cooked': result = markCooked(p.entry); break
    case 'pantry_set': {
      if (!Number.isInteger(p.ingredientId) || p.ingredientId < 1 || !Number.isInteger(p.grams) || p.grams < 0 || p.grams > 50000) throw new Error('库存食材或克数无效。')
      const household = readHousehold()
      const stock = { ...household.stock, [p.ingredientId]: p.grams }
      result = replaceStock(stock, household.custom, household.customLinks)
      break
    }
    case 'pantry_add': {
      if (!Number.isInteger(p.ingredientId) || p.ingredientId < 1 || !Number.isInteger(p.grams) || p.grams < 1) throw new Error('库存食材或增加克数无效。')
      const household = readHousehold()
      const nextGrams = (household.stock[p.ingredientId] || 0) + p.grams
      if (nextGrams > 50000) throw new Error('库存克数不能超过 50000 克。')
      result = replaceStock({ ...household.stock, [p.ingredientId]: nextGrams }, household.custom, household.customLinks)
      break
    }
    case 'set_dislike': {
      if (!Number.isInteger(p.ingredientId) || p.ingredientId < 1) throw new Error('食材 ID 无效。')
      const profile = getProfile()
      const dislikes = [...new Set([...(profile.dislikes || []), p.ingredientId])]
      const likes = (profile.likes || []).filter(id => id !== p.ingredientId)
      result = saveProfile({ ...profile, likes, dislikes }) || getProfile()
      break
    }
    case 'set_goal': {
      const goals = new Set(['BALANCE', 'FITNESS', 'WEIGHT', 'MAINTAIN', 'RECOVERY'])
      if (!goals.has(p.goal)) throw new Error('饮食目标无效。')
      if (p.mode === 'LONG_TERM') {
        result = saveWellnessGoal(p.goal)
      } else if (p.mode === 'PERIOD') {
        if (!isPlanDate(p.start) || !isPlanDate(p.end) || p.end > shiftPlanDate(p.start, 6)) throw new Error('阶段目标最长只能设置 7 天。')
        result = saveGoalPeriod({ goal: p.goal, start: p.start, end: p.end })
      } else throw new Error('目标模式无效。')
      break
    }
    default: throw new Error(`暂不支持「${proposal.type}」操作。`)
  }
  const receipt = { proposalId: proposal.id, type: proposal.type, result: copy(result), executedAt: new Date().toISOString() }
  saveReceipt(receipt); return copy(receipt)
}
export function cancelAction(proposal) { return { ...copy(proposal), status: 'cancelled', cancelledAt: new Date().toISOString() } }

