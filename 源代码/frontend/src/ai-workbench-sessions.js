import { currentRole, roleStorageKey } from './roles'

const key = () => roleStorageKey('aiConversations')
const MAX_CONVERSATIONS = 20
const MAX_MESSAGES = 80
const copy = value => JSON.parse(JSON.stringify(value))
const id = prefix => `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
const read = () => {
  let value
  try { value = uni.getStorageSync(key()) } catch { throw new Error('无法读取 AI 对话，请稍后重试。') }
  if (value === '' || value == null) return []
  const activeRoleId = currentRole().id
  if (!Array.isArray(value) || value.length > MAX_CONVERSATIONS || value.some(item => !item || typeof item.id !== 'string' || item.roleId !== activeRoleId || !Array.isArray(item.messages) || item.messages.length > MAX_MESSAGES || !item.messages.every(validMessage))) throw new Error('AI 对话数据无法读取。')
  return value
}
const write = value => { if (value.length > MAX_CONVERSATIONS) throw new Error('已保存 20 个对话。请先删除不需要的历史对话。'); try { uni.setStorageSync(key(), value) } catch { throw new Error('AI 对话未能保存，请检查设备空间。') }; return value }
const text = value => typeof value === 'string' && value.trim().length <= 20000
const validMessage = m => m && typeof m.id === 'string' && ['user', 'assistant', 'system'].includes(m.role) && text(m.content || '') && typeof m.createdAt === 'string'

export function listConversations() { return copy(read()).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))) }
export function getConversation(conversationId) { const found = read().find(item => item.id === conversationId); return found ? copy(found) : null }
export function createConversation({ title = '新对话', conversationId } = {}) {
  const role = currentRole(); const clean = String(title).trim().slice(0, 80) || '新对话'
  const now = new Date().toISOString()
  const conversation = { id: conversationId || id('conv'), roleId: role.id, title: clean, createdAt: now, updatedAt: now, messages: [], version: 1 }
  write([conversation, ...read()]); return copy(conversation)
}
export function saveConversation(conversation) {
  if (!conversation || typeof conversation.id !== 'string' || !Array.isArray(conversation.messages) || conversation.messages.length > MAX_MESSAGES || !conversation.messages.every(validMessage)) throw new Error('对话格式无效。')
  if (conversation.roleId !== currentRole().id) throw new Error('不能保存其他角色的对话。')
  const now = new Date().toISOString(); const next = { ...conversation, updatedAt: now, version: (conversation.version || 0) + 1, messages: copy(conversation.messages) }
  const all = read(); const index = all.findIndex(item => item.id === next.id)
  if (index < 0) all.unshift(next); else all[index] = next
  write(all); return copy(next)
}
export function appendMessage(conversationId, message) {
  const conversation = getConversation(conversationId); if (!conversation) throw new Error('对话不存在。')
  const next = { id: message.id || id('msg'), role: message.role, content: message.content || '', blocks: message.blocks ? copy(message.blocks) : undefined, createdAt: message.createdAt || new Date().toISOString(), status: message.status || 'complete', parentId: message.parentId || null, requestId: message.requestId || null, contextSnapshot: message.contextSnapshot ? copy(message.contextSnapshot) : null }
  if (!validMessage(next)) throw new Error('消息格式无效。'); conversation.messages.push(next); return saveConversation(conversation)
}
export function editMessage(conversationId, messageId, content) { const c = getConversation(conversationId); if (!c) throw new Error('对话不存在。'); const m = c.messages.find(item => item.id === messageId); if (!m || m.role !== 'user') throw new Error('只能编辑用户消息。'); if (!text(content) || !content.trim()) throw new Error('消息不能为空。'); m.content = content.trim(); m.editedAt = new Date().toISOString(); return saveConversation(c) }
export function deleteConversation(conversationId) { const all = read(); write(all.filter(item => item.id !== conversationId)); return conversationId }
export function branchConversation(conversationId, { fromMessageId, title } = {}) { const source = getConversation(conversationId); if (!source) throw new Error('对话不存在。'); const index = fromMessageId ? source.messages.findIndex(m => m.id === fromMessageId) : source.messages.length - 1; if (fromMessageId && index < 0) throw new Error('找不到分支起点消息。'); const result = createConversation({ title: title || `${source.title}（分支）` }); result.messages = source.messages.slice(0, index + 1).map(copy); return saveConversation(result) }
export function regenerateAssistant(conversationId, messageId) { const c = getConversation(conversationId); if (!c) throw new Error('对话不存在。'); const i = c.messages.findIndex(m => m.id === messageId); if (i < 0 || c.messages[i].role !== 'assistant') throw new Error('找不到 AI 回复。'); c.messages = c.messages.slice(0, i); return saveConversation(c) }
export const conversationStorageKey = key

