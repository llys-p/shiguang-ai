import recipes from './creator-recipes.json'
import { lessonId, parseNote, readNote, saveNote } from './lesson-notes'

const videos = recipes.flatMap(r => r.videos)
const byId = new Map(videos.map(v => [lessonId(v), v]))
const header = /^(?:https?:\/\/(?:www\.)?(bilibili|douyin)\.com\/video\/)?(BV[A-Za-z0-9]{10}|av\d+|\d{16,20})\/?(?:[?#]\S*)?$/i

export function splitNotes(text) {
  const rows = []
  for (const line of text.split(/\r?\n/)) {
    const match = line.trim().match(header)
    if (match) {
      const [, site, id] = match
      const video = byId.get(id)
      const accepted = video && (!site || video.url.startsWith('https://www.' + site.toLowerCase() + '.com/'))
      rows.push({ id, video: accepted ? video : null, lines: [] })
    } else if (line.trim().startsWith('http') || (!rows.length && line.trim())) {
      rows.push({ id: '无法识别的来源', lines: [] })
    } else if (rows.length) rows[rows.length - 1].lines.push(line)
  }
  const seen = new Set()
  return rows.map(({ id, video, lines }) => {
    const body = lines.join('\n').trim()
    let reason = ''
    if (!video) reason = '未匹配视频'
    else if (seen.has(id)) reason = '本批重复'
    else if (body.length > 12000) reason = '超过 12000 字'
    else {
      const parsed = parseNote(body)
      if (!parsed.steps.length && !parsed.ingredients.length) reason = '没有正文'
      else {
        seen.add(id)
        try { if (readNote(video)) reason = '已有本机笔记' }
        catch { reason = '读取失败' }
      }
    }
    return { video, id, body, reason }
  })
}
export function importNotes(text) {
  let saved = 0, failed = 0
  for (const row of splitNotes(text)) {
    if (row.reason) continue
    try { saveNote(row.video, row.body); saved++ } catch { failed++ }
  }
  return { saved, failed }
}
