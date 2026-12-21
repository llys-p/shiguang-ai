<template>
  <view class="page">
    <view class="heading">批量整理视频笔记</view>
    <view class="meta">每条先单独一行放原视频网址或编号，再粘贴总结或字幕。下一条直接另起一行。只保存到当前角色，已有笔记会跳过。</view>
    <view class="chips">
      <button class="small" @click="template">复制视频编号清单</button>
      <!-- #ifdef H5 -->
      <button class="small" @click="choose">选择字幕文件</button>
      <!-- #endif -->
    </view>
    <!-- #ifdef H5 -->
    <view class="meta">文件名以视频编号开头，例如 av22017190.srt，支持 TXT、SRT 和 VTT。</view>
    <!-- #endif -->
    <textarea class="batch" v-model="raw" :maxlength="-1" placeholder="av22017190&#10;食材：……&#10;做法：……" @input="report = ''" />
    <view v-if="report" class="message">{{ report }}</view>
    <button class="secondary" :disabled="!ready" @click="commit">保存 {{ ready }} 条笔记</button>
    <view v-for="(row, i) in rows" :key="i" class="card">
      <view class="title">{{ row.video ? row.video.author + ' · ' + row.video.label : row.id }}</view>
      <view class="meta">{{ row.reason || '待保存' }} · {{ row.body.length }} 字</view>
      <view class="preview">{{ row.body.slice(0, 100) }}</view>
    </view>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
import { splitNotes, importNotes } from '../lesson-import'
import recipes from '../creator-recipes.json'
import { lessonId } from '../lesson-notes'
const raw = ref(''), report = ref(''), version = ref(0)
const rows = computed(() => { version.value; return splitNotes(raw.value) })
const ready = computed(() => rows.value.filter(r => !r.reason).length)
function commit() {
  const result = importNotes(raw.value)
  report.value = '已保存 ' + result.saved + ' 条' + (result.failed ? '，保存失败 ' + result.failed + ' 条，请检查空间' : '')
  version.value++
}
function template() {
  uni.setClipboardData({ data: recipes.flatMap(r => r.videos.map(lessonId)).join('\n\n') })
}
// #ifdef H5
function choose() {
  const input = document.createElement('input')
  input.type = 'file'
  input.multiple = true
  input.accept = '.txt,.srt,.vtt'
  input.onchange = async () => {
    let skipped = 0
    for (const file of input.files) {
      const id = file.name.match(/^(BV[a-zA-Z0-9]{10}|av\d+|\d{16,20})(?=[._ -])/)
      if (!id || file.size > 100000 || !/\.(txt|srt|vtt)$/i.test(file.name)) { skipped++; continue }
      try {
        const body = await file.text()
        raw.value += '\n' + id[1] + '\n' + body + '\n'
      } catch { skipped++ }
    }
    report.value = skipped ? '跳过 ' + skipped + ' 个文件，请检查文件名、格式和大小（最多 100 KB）' : ''
  }
  input.click()
}
// #endif
</script>
<style scoped>
.chips { margin: 20rpx 0 }
.batch { width: 100%; height: 350rpx; margin: 22rpx 0; background: #fffdf6; border: 1px solid #efdbc5; border-radius: 20rpx; padding: 20rpx; box-sizing: border-box }
.preview { margin-top: 12rpx; overflow-wrap: anywhere; font-size: 26rpx }
</style>
