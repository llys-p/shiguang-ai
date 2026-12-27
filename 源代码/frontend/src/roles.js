const ROLES_KEY = 'sg.roles'

export const DEFAULT_ROLE_ID = 'me'
export const roleAvatars = ['🌿', '🍳', '🥗', '🍲', '🌾', '🍋', '🐟', '🍎']
export const roleBudgets = [
  { id: '', label: '不记录' },
  { id: 'light', label: '经济实惠' },
  { id: 'normal', label: '日常开销' },
  { id: 'free', label: '不太计较' },
]

// 每个角色私有的本机数据；默认角色继续使用原有键名，旧数据无需迁移。
const privateBases = [
  'profile', 'query', 'library', 'mealPlan', 'wellness',
  'sampleHistory', 'tastePaused', 'leftovers', 'actualMeals', 'recipeFeedback', 'goalPeriods', 'bodyProfile',
  'aiConversations', 'aiActionReceipts',
  'targetAdjustment',
  'planGuestToken', 'plazaSearchHistory', 'plazaRecent',
  'plazaFavorites', 'plazaFavoritesUnified',
  'aiMemories', 'kitchenShoppingV1', 'xiaoguangV1',
]

const defaultRole = () => ({
  id: DEFAULT_ROLE_ID,
  name: '我',
  avatar: '🌿',
  budget: '',
  habits: '',
  note: '',
  createdAt: 0,
})

const validName = (value) =>
  typeof value === 'string' && value.trim().length >= 1 && value.trim().length <= 12
const validRole = (role) =>
  role && typeof role.id === 'string' && /^[a-z0-9-]{2,24}$/.test(role.id) &&
  validName(role.name) && typeof role.avatar === 'string' &&
  typeof role.budget === 'string' && typeof role.habits === 'string' &&
  typeof role.note === 'string'

function read() {
  let saved
  try {
    saved = uni.getStorageSync(ROLES_KEY)
  } catch {
    throw new Error('无法读取角色资料，请重试。')
  }
  if (saved === '' || saved == null) return { activeId: DEFAULT_ROLE_ID, items: [defaultRole()] }
  if (!saved || !Array.isArray(saved.items) || !saved.items.every(validRole) ||
      new Set(saved.items.map((role) => role.id)).size !== saved.items.length) {
    throw new Error('角色资料无法读取。')
  }
  const items = saved.items.map((role) => ({ ...role }))
  if (!items.some((role) => role.id === DEFAULT_ROLE_ID)) items.unshift(defaultRole())
  const activeId = items.some((role) => role.id === saved.activeId)
    ? saved.activeId
    : DEFAULT_ROLE_ID
  return { activeId, items }
}

function persist(next) {
  try {
    uni.setStorageSync(ROLES_KEY, next)
  } catch {
    throw new Error('角色资料未能保存，请检查设备空间。')
  }
  return next
}

export function readRoles() {
  return read()
}

export function currentRole() {
  const data = read()
  return data.items.find((role) => role.id === data.activeId) || data.items[0]
}

export function currentRoleId() {
  return currentRole().id
}

export function roleStorageKey(base, roleId = currentRoleId()) {
  return roleId === DEFAULT_ROLE_ID ? `sg.${base}` : `sg.role.${roleId}.${base}`
}

export function roleDataKeys(roleId = currentRoleId()) {
  return privateBases.map((base) => roleStorageKey(base, roleId))
}

export function switchRole(id) {
  const data = read()
  if (!data.items.some((role) => role.id === id)) throw new Error('这个角色不存在。')
  persist({ ...data, activeId: id })
  if(typeof uni.$emit==='function')uni.$emit('sg:xg-role')
  return id
}

export function createRole({ name, avatar = roleAvatars[0] }) {
  const clean = typeof name === 'string' ? name.trim() : ''
  if (!validName(clean)) throw new Error('角色名称请填写 1 至 12 个字。')
  const data = read()
  if (data.items.some((role) => role.name === clean)) {
    throw new Error('已经有同名角色，换一个称呼吧。')
  }
  const id = 'r-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6)
  const role = { id, name: clean, avatar, budget: '', habits: '', note: '', createdAt: Date.now() }
  persist({ activeId: id, items: [...data.items, role] })
  return role
}

export function updateRole(id, patch) {
  const data = read()
  const target = data.items.find((role) => role.id === id)
  if (!target) throw new Error('这个角色不存在。')
  const next = { ...target }
  if (patch.name !== undefined) {
    const clean = String(patch.name).trim()
    if (!validName(clean)) throw new Error('角色名称请填写 1 至 12 个字。')
    if (data.items.some((role) => role.id !== id && role.name === clean)) {
      throw new Error('已经有同名角色，换一个称呼吧。')
    }
    next.name = clean
  }
  if (patch.avatar !== undefined) next.avatar = String(patch.avatar)
  if (patch.budget !== undefined) next.budget = String(patch.budget)
  if (patch.habits !== undefined) next.habits = String(patch.habits).slice(0, 60)
  if (patch.note !== undefined) next.note = String(patch.note).slice(0, 120)
  if (!validRole(next)) throw new Error('角色资料不完整，请检查后重试。')
  persist({ ...data, items: data.items.map((role) => (role.id === id ? next : role)) })
  return next
}

export function deleteRole(id) {
  if (id === DEFAULT_ROLE_ID) throw new Error('默认角色「我」不能删除。')
  const data = read()
  if (!data.items.some((role) => role.id === id)) throw new Error('这个角色不存在。')
  const keys = roleDataKeys(id)
  try {
    for (const key of keys) uni.removeStorageSync(key)
  } catch {
    throw new Error('清除角色数据失败，请重试。')
  }
  persist({
    activeId: data.activeId === id ? DEFAULT_ROLE_ID : data.activeId,
    items: data.items.filter((role) => role.id !== id),
  })
  return read()
}

export function clearRoleData(id = currentRoleId()) {
  try {
    for (const key of roleDataKeys(id)) uni.removeStorageSync(key)
  } catch {
    throw new Error('清除本机记录失败，请重试。')
  }
  return id
}

export function exportRoleData(id = currentRoleId()) {
  const role = read().items.find((item) => item.id === id)
  const data = {}
  for (const key of roleDataKeys(id)) {
    try {
      data[key] = uni.getStorageSync(key) || null
    } catch {
      data[key] = null
    }
  }
  return { role, exportedAt: new Date().toISOString(), scope: '本机角色私有数据（冰箱库存为家庭共享，不含在内）', data }
}
