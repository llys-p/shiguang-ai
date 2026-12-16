import { currentRole, roleStorageKey } from './roles'
import { todayDate } from './meal-plan'

/**
 * V5.2 长期记忆：每个角色独立保存在本机，结构包含类型、来源、置信度、
 * 有效期与状态；只有用户明确表达的信息才会直接写入，临时需求带有效期，
 * 行为推测只能作为待确认的 INFERRED 记忆，不能覆盖用户明确确认的信息。
 */
const MAX_MEMORIES = 100
const MAX_CONTENT = 120

export const memoryTypes = [
  { id: 'PREFERENCE', label: '口味偏好' },
  { id: 'ALLERGEN', label: '过敏与禁忌' },
  { id: 'GOAL', label: '饮食目标' },
  { id: 'DINING_HABIT', label: '就餐习惯' },
  { id: 'COOKING_HABIT', label: '烹饪习惯' },
  { id: 'BUDGET', label: '预算偏好' },
  { id: 'TEMPORARY', label: '临时需求' },
  { id: 'CORRECTION', label: '明确纠正' },
  { id: 'INFERRED', label: 'AI 推测（待确认）' },
]
export const memoryTypeLabel = id => memoryTypes.find(item => item.id === id)?.label || '其他'
export const memoryStatusLabel = status => status === 'active' ? '生效中' : status === 'disabled' ? '已停用' : status === 'superseded' ? '已被更新' : '待确认'
const key = () => roleStorageKey('aiMemories')
const copy = value => value == null ? value : JSON.parse(JSON.stringify(value))
const newId = () => `mem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
const clean = (value, max = MAX_CONTENT) => typeof value === 'string' ? value.trim().slice(0, max) : ''
const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)

function roleId() { return currentRole().id }

function valid(item, activeRoleId) {
  return item && typeof item === 'object' && typeof item.id === 'string' && item.roleId === activeRoleId &&
    typeof item.type === 'string' && typeof item.content === 'string' && item.content.trim().length > 0 &&
    typeof item.source === 'string' && typeof item.confidence === 'number' && item.confidence >= 0 && item.confidence <= 1 &&
    ['active', 'disabled', 'superseded'].includes(item.status) &&
    typeof item.createdAt === 'string' && typeof item.updatedAt === 'string' &&
    (item.expiresAt === null || isDate(item.expiresAt))
}

function read() {
  let value
  try { value = uni.getStorageSync(key()) } catch { throw new Error('无法读取 AI 记忆，请稍后重试。') }
  if (value === '' || value == null) return []
  if (!Array.isArray(value) || value.length > MAX_MEMORIES) throw new Error('AI 记忆数据无法读取。')
  return value.filter(item => valid(item, roleId()))
}

function write(list) {
  try { uni.setStorageSync(key(), JSON.parse(JSON.stringify(list.slice(-MAX_MEMORIES)))) }
  catch { throw new Error('AI 记忆未能保存，请检查设备空间。') }
  return list
}

function addDays(date, days) {
  const [y, m, d] = date.split('-').map(Number)
  const value = new Date(y, m - 1, d, 12, 0, 0)
  value.setDate(value.getDate() + days)
  return `${value.getFullYear()}-${String(value.getMonth() + 1).padStart(2, '0')}-${String(value.getDate()).padStart(2, '0')}`
}

const KNOWN_TOOLS = ['微波炉', '烤箱', '空气炸锅', '炒锅', '电饭煲', '平底锅', '蒸锅', '破壁机', '高压锅']
const MEAL_WORD = { 早餐: '早餐', 早饭: '早餐', 午餐: '午餐', 午饭: '午餐', 中午: '午餐', 晚餐: '晚餐', 晚饭: '晚餐', 晚上: '晚餐' }

/**
 * 从一句自然语言中提取候选记忆。纯规则、可测试；宁缺毋滥，
 * 不确定的表达不生成长期偏好。检测到“今天/最近/这顿”等表述时只生成临时记忆。
 */
export function extractMemories(text, { date = todayDate() } = {}) {
  const source = typeof text === 'string' ? text.replace(/\s+/g, '') : ''
  if (!source) return []
  const corrected = /(其实|说错了|纠正|不对|现在|以后|改成|更正)/.test(source)
  const candidates = []
  const push = (type, keyValue, content, confidence, expiresAt = null, origin = corrected ? 'user_corrected' : 'user_explicit') => {
    if (!content || candidates.some(item => item.key === keyValue && item.content === content)) return
    candidates.push({ type, key: keyValue, content: content.slice(0, MAX_CONTENT), source: origin, confidence, expiresAt })
  }

  // 过敏原：仅明确说“过敏/不耐受”时才记录。
  let match = source.match(/对([\u4e00-\u9fa5A-Za-z]{1,8}?)(?:过敏|不耐受)/)
  if (match) push('ALLERGEN', `allergen:${match[1]}`, `对${match[1]}过敏`, 1)

  // 饮食目标：长期或阶段（最近/接下来一周）。
  if (!/(不打算|不想|不要|取消)(减脂|减肥|增肌|健身)/.test(source)) {
    const goal = /(减脂|减肥|体重管理)/.test(source) ? ['WEIGHT', '减脂']
      : /(增肌|健身训练|增肌期)/.test(source) ? ['FITNESS', '增肌']
        : /(均衡饮食)/.test(source) ? ['BALANCE', '均衡饮食']
          : /(病后恢复|病后护理)/.test(source) ? ['RECOVERY', '病后恢复'] : null
    if (goal) {
      const period = /(接下来一周|接下来这周|这一周|这周|这几天|最近一段时间|阶段|暂时)/.test(source)
      push('GOAL', 'goal', `当前饮食目标：${goal[1]}`, 0.95, period ? addDays(date, 7) : null)
    }
  }

  // 明确的喜欢 / 不喜欢：必须排除“不喜欢”被当成“喜欢”的情况。
  const cleanFood = raw => (raw || '').replace(/^吃/, '').replace(/[。，,！!？?了呢吧啊]+$/g, '').slice(0, 10)
  const TEMP_WORDS = /(今天|今晚|这顿|暂时|最近|这几天|这两天|这周)/
  const nearTemporary = index => TEMP_WORDS.test(source.slice(Math.max(0, index - 5), index))
  for (const dislikeMatch of source.matchAll(/(?:不太喜欢吃|不喜欢吃|不爱吃|不喜欢|讨厌吃|不想吃|不吃|忌口)([\u4e00-\u9fa5]{1,10})/g)) {
    const food = cleanFood(dislikeMatch[1])
    if (food && !/(饭|早餐|午餐|晚餐|东西)$/.test(dislikeMatch[1]) && food.length <= 8) {
      if (nearTemporary(dislikeMatch.index)) push('TEMPORARY', `temp:dislike:${food}`, `今天不想吃${food}`, 0.9, date)
      else push('PREFERENCE', `dislike:${food}`, `不喜欢吃${food}`, 0.95)
    }
  }
  for (const likeMatch of source.matchAll(/(?:现在)?(?:喜欢吃|爱吃|最爱吃|开始喜欢)([\u4e00-\u9fa5]{1,10})/g)) {
    const before = source.slice(Math.max(0, likeMatch.index - 1), likeMatch.index)
    if (/[不太别]/.test(before) || /不(?:太|怎么|大)?$/.test(source.slice(Math.max(0, likeMatch.index - 3), likeMatch.index))) continue
    const food = cleanFood(likeMatch[1])
    if (food && food.length <= 8) {
      if (nearTemporary(likeMatch.index)) push('TEMPORARY', `temp:like:${food}`, `最近想吃${food}`, 0.85, addDays(date, 7))
      else push('PREFERENCE', `like:${food}`, `喜欢吃${food}`, 0.95)
    }
  }

  // 就餐习惯：在哪儿吃、哪一餐通常在食堂/家里/外卖。
  let dining = source.match(/(早餐|早饭|午餐|午饭|中午|晚餐|晚饭|晚上)(?:通常|一般|都|基本|经常|平时)?(?:会|都)?在(学校食堂|公司食堂|食堂|家里|家|外面|餐馆|外卖)/)
  if (dining) {
    const meal = MEAL_WORD[dining[1]]
    const place = { 学校食堂: '学校食堂', 公司食堂: '公司食堂', 食堂: '食堂', 家里: '家里', 家: '家里', 外面: '外面', 餐馆: '餐馆', 外卖: '外卖' }[dining[2]]
    if (meal && place) push('DINING_HABIT', `dining:${meal}`, `${meal}通常在${place}吃`, 0.9)
  } else {
    let takeout = source.match(/(?:平时|一般|通常|经常|每天)?(?:点|吃)?(外卖)/)
    if (takeout && /(平时|一般|通常|经常|每天|上班|上课)/.test(source)) push('DINING_HABIT', 'dining:takeout', '经常吃外卖', 0.85)
  }

  // 烹饪习惯：厨具条件。
  for (const tool of KNOWN_TOOLS) {
    if (new RegExp(`(?:没有|不用|不会用|不用不了)${tool}`).test(source)) push('COOKING_HABIT', `cook:no:${tool}`, `没有${tool}`, 0.95)
    else if (new RegExp(`只有${tool}`).test(source)) push('COOKING_HABIT', `cook:only:${tool}`, `只有${tool}`, 0.9)
  }

  // 预算偏好。
  if (/(预算(?:比较|很|有点)?(?:紧|少|低|不够|有限)|省钱|省着花|便宜点|便宜一点|手头紧)/.test(source))
    push('BUDGET', 'budget:low', '预算偏紧，希望节省开支', 0.9)
  else if (/(不太在意价格|不太计较|预算充足|不差钱|预算够)/.test(source))
    push('BUDGET', 'budget:high', '预算比较宽裕', 0.85)

  // 临时需求：“最近想吃辣”“今晚想喝汤”；“不想吃/不吃”已由上面的偏好规则按临时条目处理。
  let temp = source.match(/(?:今天|今晚|这顿|最近|这几天)(?:有点)?(?:想吃|想喝)([\u4e00-\u9fa5]{1,10})/)
  if (temp) {
    const food = cleanFood(temp[1])
    if (food && !/不想/.test(temp[0])) {
      const expiry = /最近|这几天/.test(source) ? addDays(date, 7) : date
      push('TEMPORARY', `temp:want:${food}`, `近期想吃${food}`, 0.85, expiry)
    }
  }
  return candidates
}

/** 把提取到的新记忆写入当前角色，处理冲突：最近明确的长期信息覆盖旧信息，临时需求不覆盖长期偏好。 */
export function rememberFromText(text, options = {}) {
  const candidates = extractMemories(text, options)
  if (!candidates.length) return { created: [], superseded: [], memories: listMemories() }
  const date = options.date || todayDate()
  const all = read()
  const now = new Date().toISOString()
  const activeRoleId = roleId()
  const created = []
  const superseded = []
  for (const candidate of candidates) {
    if (candidate.type === 'ALLERGEN') {
      const exists = all.some(item => item.roleId === activeRoleId && item.key === candidate.key && item.status !== 'superseded')
      if (exists) continue
    }
    const conflicts = all.filter(item => item.roleId === activeRoleId && item.status === 'active' && (
      item.key === candidate.key ||
      (candidate.key.startsWith('like:') && item.key === candidate.key.replace('like:', 'dislike:')) ||
      (candidate.key.startsWith('dislike:') && item.key === candidate.key.replace('dislike:', 'like:'))
    ))
    const same = conflicts.find(item => item.content === candidate.content && item.expiresAt === candidate.expiresAt)
    if (same) continue
    if (candidate.type !== 'TEMPORARY') {
      const nextId = newId()
      for (const old of conflicts) {
        old.status = 'superseded'
        old.supersededBy = nextId
        old.updatedAt = now
        superseded.push(copy(old))
      }
    }
    const entry = {
      id: newId(), roleId: activeRoleId, type: candidate.type, key: candidate.key,
      content: clean(candidate.content), source: candidate.source, confidence: candidate.confidence,
      status: candidate.type === 'INFERRED' ? 'disabled' : 'active',
      createdAt: now, updatedAt: now, lastUsedAt: null, expiresAt: candidate.expiresAt || null,
    }
    created.push(entry)
    all.push(entry)
  }
  if (created.length) write(all)
  return { created: copy(created), superseded: copy(superseded), memories: listMemories() }
}

/** 供 AI 上下文使用的精简记忆：只含生效且未过期的条目，按重要程度排序并限制条数。 */
export function memoryContext(date = todayDate()) {
  const priority = { ALLERGEN: 0, GOAL: 1, PREFERENCE: 2, CORRECTION: 3, DINING_HABIT: 4, COOKING_HABIT: 5, BUDGET: 6, TEMPORARY: 7, INFERRED: 8 }
  return read()
    .filter(item => item.status === 'active' && (!item.expiresAt || item.expiresAt >= date))
    .sort((a, b) => (priority[a.type] ?? 9) - (priority[b.type] ?? 9) || String(b.updatedAt).localeCompare(String(a.updatedAt)))
    .slice(0, 12)
    .map(item => ({ type: item.type, content: item.content, source: item.source, confidence: item.confidence, expiresAt: item.expiresAt }))
}

export function listMemories() {
  return copy(read()).sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
}
export function activeMemories(date = todayDate()) {
  return listMemories().filter(item => item.status === 'active' && (!item.expiresAt || item.expiresAt >= date))
}
export function memoryCount() {
  const date = todayDate()
  const list = listMemories()
  return { active: list.filter(item => item.status === 'active' && (!item.expiresAt || item.expiresAt >= date)).length, total: list.length }
}

export function addMemory({ type = 'PREFERENCE', content }) {
  const text = clean(content)
  if (!text) throw new Error('请填写记忆内容。')
  if (!memoryTypes.some(item => item.id === type)) throw new Error('记忆类型无效。')
  const now = new Date().toISOString()
  const entry = { id: newId(), roleId: roleId(), type, key: `manual:${newId()}`, content: text, source: 'user_manual', confidence: 1, status: 'active', createdAt: now, updatedAt: now, lastUsedAt: null, expiresAt: null }
  const all = read(); all.push(entry); write(all)
  return copy(entry)
}
export function updateMemory(id, patch = {}) {
  const all = read()
  const target = all.find(item => item.id === id)
  if (!target) throw new Error('这条记忆不存在或已被删除。')
  if (patch.content !== undefined) {
    const text = clean(patch.content)
    if (!text) throw new Error('记忆内容不能为空。')
    target.content = text
  }
  if (patch.status !== undefined) {
    if (!['active', 'disabled'].includes(patch.status)) throw new Error('记忆状态无效。')
    target.status = patch.status
  }
  target.updatedAt = new Date().toISOString()
  write(all)
  return copy(target)
}
export function setMemoryStatus(id, status) { return updateMemory(id, { status }) }
export function deleteMemory(id) {
  const all = read()
  if (!all.some(item => item.id === id)) throw new Error('这条记忆不存在或已被删除。')
  write(all.filter(item => item.id !== id))
  return id
}
export function clearMemories() {
  try { uni.removeStorageSync(key()) } catch { throw new Error('清除 AI 记忆失败，请重试。') }
  return true
}
export const memoryStorageKey = key