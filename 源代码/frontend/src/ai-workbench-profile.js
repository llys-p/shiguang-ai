import { api, getProfile, saveProfile } from './kitchen'
import { readWellness, emptyPhysicalRecord, savePhysicalRecord } from './wellness'
import { readBodyProfile, saveBodyProfile } from './body-profile'
import { todayDate } from './meal-plan'
import { currentRoleId } from './roles'

const numerals = '零一二三四五六七八九十'
const synonyms = { 鸡肉: '鸡胸肉', 鸡胸: '鸡胸肉', 西红柿: '番茄', 米饭: '大米' }

// Only a direct first-person statement may suggest a change. Goals, questions,
// temporary requests and another person's measurements stay in normal chat.
export async function discoverProfileChange(message) {
  const text = message.replace(/\s+/g, '').replace(/[。！!]+$/, '')
  const weight = text.match(/^我(?:现在|今天|目前)?(?:的)?(?:体重)?(?:是|为)?(\d{1,3}(?:\.\d{1,2})?)(公斤|千克|kg|斤)$/i)
  if (weight) {
    const kg = Number(weight[1]) / (weight[2] === '斤' ? 2 : 1)
    if (kg < 15 || kg > 350) return { reply: '这个体重超出了可记录范围，请核对数字和单位。' }
    const date = todayDate()
    const previous = readWellness().days[date]?.physical?.weight
    if (previous === kg) return { reply: '今天已经记过这个体重了。' }
    return { label: '今日体重 · ' + (previous ? previous + ' → ' : '') + kg + ' kg',
      payload: { field: 'weight', date, kg } }
  }
  const weekly = text.match(/^(?:我)?(?:最近|目前|现在)?(?:我)?(?:每周|一周)(?:练|做|进行)?([1-7一二两三四五六七])次力量(?:训练)?$/)
  if (weekly) {
    const count = Number(weekly[1]) || numerals.indexOf(weekly[1].replace('两', '二'))
    const body = readBodyProfile()
    if (body.workoutsPerWeek === count && body.workoutType === 'STRENGTH' && body.strengthTraining)
      return { reply: '训练档案里已经有这个安排了。' }
    return { label: '每周训练 · 力量训练 ' + count + ' 次', payload: { field: 'strength', count } }
  }
  if (/^(?:我)?(?:以后|今后|往后)(?:请|希望)?(?:尽量|多|优先)?(?:给我|帮我)?推荐(?:便宜|实惠|省钱|经济)(?:一?点|一些|实惠)?的(?:菜谱|菜|饭菜)$/.test(text)) {
    if (getProfile().budgetPreference === 'economy') return { reply: '已经设为优先省钱了。' }
    return { label: '饮食预算 · 优先省钱', payload: { field: 'economy' } }
  }
  const dislike = text.match(/^我(?:平时|一直)?(?:不喜欢吃|不爱吃|不喜欢)([\u4e00-\u9fff]{1,10})$/)
  if (!dislike || /今天|明天|这次|这顿|今晚|最近|暂时|如果|过敏|就|还是|或者|和|但|吗|呢|了|时|因为/.test(dislike[1])) return null
  const name = dislike[1]
  const roleId = currentRoleId()
  const { ingredients } = await api('/catalog')
  if (roleId !== currentRoleId()) return null
  const item = ingredients.find(row => row.name === (synonyms[name] || name))
  // Accept a small set of common missing ingredients without treating arbitrary prose as food.
  if (!item && !['香菜', '芫荽', '折耳根', '鱼腥草', '苦瓜', '芹菜', '茴香'].includes(name)) return null
  const profile = getProfile()
  if (item ? profile.dislikes.includes(item.id) || profile.avoid.includes(item.id) : profile.dislikedNames?.includes(name))
    return { reply: '你的饮食偏好里已经记下了。' }
  return { label: '不喜欢吃 · ' + (item?.name || name), payload: { field: 'dislike', name, ingredientId: item?.id } }
}

export function saveDiscoveredProfile(change) {
  const profile = getProfile()
  switch (change.field) {
    case 'weight': {
      if (change.date !== todayDate() || !Number.isFinite(change.kg) || change.kg < 15 || change.kg > 350)
        throw new Error('请重新确认今天的体重。')
      const physical = readWellness().days[change.date]?.physical || emptyPhysicalRecord()
      savePhysicalRecord(change.date, { ...physical, weight: String(change.kg), activityMinutes: String(physical.activityMinutes ?? '') })
      break
    }
    case 'strength':
      if (!Number.isInteger(change.count) || change.count < 1 || change.count > 7)
        throw new Error('请核对每周训练次数。')
      saveBodyProfile({ ...readBodyProfile(), workoutsPerWeek: change.count, workoutType: 'STRENGTH', strengthTraining: true })
      break
    case 'economy':
      saveProfile({ ...profile, budgetPreference: 'economy' })
      break
    case 'dislike':
      if (Number.isInteger(change.ingredientId) && change.ingredientId > 0) {
        saveProfile({ ...profile, likes: profile.likes.filter(id => id !== change.ingredientId),
          dislikes: [...new Set([...profile.dislikes, change.ingredientId])] })
      } else if (/^[\u4e00-\u9fff]{1,10}$/.test(change.name)) {
        saveProfile({ ...profile, dislikedNames: [...new Set([...(profile.dislikedNames || []), change.name])] })
      } else throw new Error('请核对食材名称。')
      break
    default: throw new Error('请重新说明想修改的资料。')
  }
  return { field: change.field }
}
