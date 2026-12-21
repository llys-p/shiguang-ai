import { roleStorageKey } from './roles'

// Edited from the linked public platform transcripts. Keys are video IDs, not dish IDs.
const prepNotes = {
  '7548696038954110217': '食材：番茄、鸡蛋\n做法：想让汤汁带沙感，优先挑熟透的粉色番茄。\n切去果蒂，按喜欢的大小分块。鸡蛋打散，暂不放盐。',
  '7227805769582791968': '食材：土豆 1 个、紫洋葱 1 个、瘦肉、青椒 1 个、小米辣、葱白、蒜\n做法：土豆洗净去皮，切成硬币厚度的片。\n洋葱剥去外层干皮，瘦肉和蒜分开切片，辣椒斜切。',
}
export const prepOnly = video => Boolean(prepNotes[lessonId(video)])
const examples = {
  ...prepNotes,
  '7263013618990517523': '食材：土豆 500 克、蒜、辣椒丝、青椒丝、米醋 40 克、陈醋 5 克、盐、味精、香油\n做法：土豆切匀丝，喜欢清脆口感可用清水浸泡约 15 分钟，洗净沥干。\n小火炒香蒜和辣椒，调大火倒入土豆丝。\n炒至略透亮，加入盐、味精和两种醋。放青椒丝，炒熟后淋香油。',
  '7262236632365993250': '食材：茄子、玉米粉、青豆、蒜、姜、酱油、红薯淀粉、盐、味精、胡椒粉\n做法：茄子改刀后裹玉米粉，青豆另锅煮熟。\n茄子炸至外层上色、里面变软，捞出沥油。\n用一部分蒜和姜、酱油、淀粉及调味料兑汁。青豆入锅，加汁和少量热水。\n倒回茄子裹匀芡汁，临出锅再撒一遍蒜末。',
  '7475985546930687270': '食材：鸡蛋 4 个、温水、盐、猪油、肉末、姜、豆瓣酱、甜面酱、生抽、水淀粉、葱花\n做法：按蛋液和水体积 1:1.5 调匀，加盐后过滤，放少许猪油。\n盖盘，水开后中火蒸 8 至 10 分钟，关火再焖 4 分钟，确认蛋羹凝固熟透。\n肉末炒熟，加入姜和两种酱炒香，加水和生抽煮开，用水淀粉收汁。\n肉酱浇在蒸蛋上，最后点缀葱花。',
}
export const lessonId = video => video.url.split('/').pop()
export const defaultNote = video => examples[lessonId(video)] || ''
const key = video => roleStorageKey('lesson.' + lessonId(video))
export function readNote(video) {
  const text = uni.getStorageSync(key(video))
  return typeof text === 'string' ? text : ''
}
export function saveNote(video, text) {
  if (text) uni.setStorageSync(key(video), text)
  else uni.removeStorageSync(key(video))
}

export function noteStatus(video) {
  try { if (readNote(video)) return '我的笔记' } catch {}
  if (prepOnly(video)) return '备菜节选'
  return defaultNote(video) ? '查看图文笔记' : ''
}

// Keep unknown quantities and prose intact. No inferred ingredients or timings.
export function parseNote(text) {
  const ingredients = [], steps = []
  let list = steps
  for (let line of text.replace(/\r/g, '').split(/\n|[；;]|。/)) {
    line = line.trim()
    if (!line || /^(WEBVTT|\d+$|\d{1,2}:\d\d.*-->)/.test(line)) continue
    line = line.replace(/<[^>]+>/g, '').replace(/\*\*/g, '')
      .replace(/^(?:(?:\[\d{1,2}:\d\d(?::\d\d)?\]|\d{1,2}:\d\d(?::\d\d)?(?=\s))|[-*•#]+|第[一二三四五六七八九十\d]+步[：:]?|\d+[、.)](?!\d))\s*/, '').trim()
    const heading = line.match(/^(食材准备|食材|用料|主料|配料|调料|做法|制作步骤|步骤|小贴士|技巧)(?:[：:]\s*|$)/)
    if (heading) {
      list = /^(食材|用料|主料|配料|调料)/.test(heading[1]) ? ingredients : steps
      line = line.slice(heading[0].length)
    } else if (/^(将|把|锅中|起锅|先|加入|倒入|放入|切|炒|蒸|煮)/.test(line)) list = steps
    if (line && line !== list[list.length - 1]) list.push(line)
  }
  return { ingredients, steps }
}
