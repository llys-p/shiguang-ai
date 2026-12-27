<template>
  <view v-if="embed" class="tutorial-player">
    <template v-if="!playing">
      <VideoCover v-if="$slots.default" :zoom="zoom" @play="playing = true" @zoom="$emit('zoom')"><slot /></VideoCover>
      <button v-else class="small picked" @click="playing = true">▶ 播放视频教程</button>
    </template>
    <view v-else>
      <view ref="stage" :class="{ vertical: isDouyin }">
        <iframe class="film" :style="isDouyin ? portraitStyle : null" :key="replay" :src="playerUrl" title="烹饪视频教程"
        allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>
      </view>
      <view class="player-actions">
        <button v-if="reference" class="small picked show-reference" @click="stop">看图文</button>
        <button v-else-if="hasGuide || chapters.length" class="small picked" @click="reading = !reading">{{ reading ? '收起图文' : '看图文' }}</button>
        <a class="small standalone" :href="standaloneUrl" target="_blank" rel="noopener noreferrer" @click="stop">独立播放</a>
        <a v-if="reference" class="small standalone" :href="url" target="_blank" rel="noopener noreferrer" @click="stop">B站原片 ↗</a>
        <button v-else class="small" @click="stop">收起视频</button>
      </view>
      <view v-if="reference" class="flow-hint">点「看图文」查看原片重点，点时间回看对应片段。</view>
      <view v-if="reading && chapters.length" class="chapters">
        <view class="chapter-heading">完整做法 · {{ flow.length }} 步</view>
        <view class="flow-hint">食光整理 · 点时间看原片重点</view>
        <view class="chapter-tabs">
          <view v-for="(step,i) in flow" :key="i" class="flow-row" :class="{marked: step.clip}">
            <text class="step-index">{{ i+1 }}</text>
            <view class="instruction">{{ step.text }}</view>
            <template v-if="step.clip">
              <button class="small" :class="{picked: step.clip === chapter}" @click="selection = step.index">
                <text>{{ step.clip.label }}</text><text class="stamp">{{ timeAt(step.clip.start) }}</text>
              </button>
              <view v-if="step.clip === chapter" class="step-note">
                <image class="step-art" :src="stepArt(chapter.label)" mode="aspectFit" />
                <view>
                  <view class="cue">{{ chapter.cue || (timeAt(chapter.start) + ' · ' + chapter.label) }}</view>
                  <view v-if="chapter.quote" class="excerpt">原片摘录「{{ chapter.quote }}」</view>
                  <view class="step-tip">食光提醒 · {{ chapter.tip }}</view>
                </view>
                <view v-if="isDouyin" class="meta">在上方视频拖到 {{ timeAt(chapter.start) }} 看这一步</view>
                <button v-else class="picked replay" @click="playPart">▶ 从 {{ timeAt(chapter.start) }} 播放</button>
              </view>
            </template>
          </view>
        </view>
        <button class="small back-film" @click="backToFilm">返回视频 ↑</button>
      </view>
    </view>
    <OriginalGuide v-if="reference && !playing" :guide="reference" :active="lastPoint" @seek="playReference" />
  </view>
</template>
<script setup>
import OriginalGuide from './OriginalGuide.vue'
import originals from '../original-guides.json'
import { stepArt } from '../step-art'
import VideoCover from './VideoCover.vue'
import { computed, ref, watch, onUnmounted, nextTick } from 'vue'
import parts from '../bilibili-parts.json'
import library from '../tutorial-chapters.json'
import flows from '../tutorial-flows.json'

// The Douyin player uses a fixed 324 × 672 canvas, including its controls.
const stage = ref(null)
const scale = ref(1)
const portraitStyle = computed(() => ({
  width: '324px', height: '672px', transformOrigin: 'top left',
  transform: 'scale(' + scale.value + ')'
}))
watch(stage, (node, _, cleanup) => {
  if (!node || !isDouyin.value) return
  const el = node.$el || node
  const fit = () => { scale.value = el.getBoundingClientRect().width / 324 }
  fit()
  if (typeof ResizeObserver === 'undefined') return
  const observer = new ResizeObserver(fit)
  observer.observe(el)
  cleanup(() => observer.disconnect())
}, { flush: 'post' })
const props = defineProps({ url: String, hasGuide: Boolean, zoom: Boolean, autoStart: Boolean })
// Only reviewed public video IDs have notes. Never match on a dish title.
const videoId = computed(() => props.url?.match(/^https:\/\/www\.(?:bilibili|douyin)\.com\/video\/(BV[a-zA-Z0-9]{10}|av\d+|\d+)\/?$/)?.[1])
const reference = computed(() => originals[videoId.value])
const chapters = computed(() => library[videoId.value] || [])
const flow = computed(() => {
  const notes = chapters.value
  const rows = flows[videoId.value] || notes.map(n => ({text:n.label, start:n.start}))
  return rows.map(row => {
    const index = notes.findIndex(n => n.start === row.start)
    return { ...row, index, clip: notes[index] }
  })
})
function timeAt(seconds) {
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':')
}
const reading = ref(false), selection = ref(0), replay = ref(0), start = ref(0)
const chapter = computed(() => chapters.value[selection.value])
// F12 can change the primary pointer while this page stays mounted.
const coarse = typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)')
const touch = ref(!!coarse?.matches)
function syncPointer() { touch.value = coarse.matches }
coarse?.addEventListener?.('change', syncPointer)
onUnmounted(() => coarse?.removeEventListener?.('change', syncPointer))
const standaloneUrl = computed(() => embed.value + (start.value ? '&t=' + start.value : ''))
const playerUrl = computed(() => {
  // Keep CID on both layouts. The legacy mobile player resolves BV again and can show an error film.
  if (!touch.value || isDouyin.value) return standaloneUrl.value
  return embed.value + '&muted=1' + (start.value ? '&t=' + start.value : '')
})
watch(reading, value => emit('reading', value))
function playPart() {
  start.value = chapter.value.start
  replay.value++
  backToFilm()
}
function backToFilm() {
  reading.value = false
  const el = stage.value?.$el || stage.value
  el?.scrollIntoView?.({ block: 'center' })
}
const emit = defineEmits(['active', 'reading', 'zoom'])
const lastPoint = ref(0)
function playReference(seconds) {
  if (!reference.value?.points.some(point => point.start === seconds)) return
  lastPoint.value = start.value = seconds
  replay.value++
  playing.value = true
  nextTick(backToFilm)
}
const playing = ref(props.autoStart)
watch(playing, value => emit('active', value), { immediate: true })
const isDouyin = computed(() => /^https:\/\/www\.douyin\.com\/video\//.test(props.url))
const embed = computed(() => {
  const match = /^https:\/\/www\.bilibili\.com\/video\/(BV[a-zA-Z0-9]{10}|av\d+)\/?$/.exec(props.url)
  if (match) {
    const id = match[1]
    const param = id.startsWith('av') ? 'aid=' + id.slice(2) : 'bvid=' + id
    // Pair each video with its first part from the public video page.
    const part = parts[id] ? '&cid=' + parts[id] : '&p=1'
    return 'https://player.bilibili.com/player.html?' + param + part + '&autoplay=1&danmaku=0'
  }
  const douyin = /^https:\/\/www\.douyin\.com\/video\/(\d+)\/?$/.exec(props.url)
  return douyin ? 'https://open.douyin.com/player/video?vid=' + douyin[1] : ''
})
function stop() {
  playing.value = false
  reading.value = false
  selection.value = start.value = 0
}
watch(embed, () => { lastPoint.value = 0; stop() })
defineExpose({ stop })
</script>
<style scoped>
.tutorial-player { margin: 18rpx 0 }
.standalone { display:inline-flex; align-items:center; text-decoration:none }
.film { touch-action:manipulation; display:block; width:100%; aspect-ratio:16/9; height:auto; border:0; background:#181916; border-radius:18rpx; margin-bottom:14rpx }
.vertical { width:min(100%, 324px, 38vh); aspect-ratio:324/672; margin:0 auto 14rpx; overflow:hidden; border-radius:18rpx }
.player-actions { display:flex; flex-wrap:wrap; gap:12rpx }
.player-actions button, .chapter-tabs button { margin:0 }
.chapters { background:#f1f6eb; padding:22rpx; border-radius:22rpx; line-height:1.65; margin:18rpx 0 }
.chapter-heading, .cue { color:#315f42; font-weight:650 }
.chapter-tabs .small::after { pointer-events:none }
.chapter-tabs .small :deep(*) { pointer-events:auto }
.chapter-heading { font-size:34rpx }
.flow-hint { font-size:24rpx; color:#59725e; margin:4rpx 0 20rpx }
.flow-row { position:relative; padding:0 0 30rpx 60rpx; font-size:30rpx; color:#44392f }
.flow-row:not(:last-child)::before { content:''; position:absolute; left:21rpx; top:46rpx; bottom:0; border-left:2rpx solid #cddcc9 }
.step-index { position:absolute; left:0; top:2rpx; width:44rpx; height:44rpx; line-height:44rpx; border-radius:50%; background:#fff; color:#546b53; text-align:center; font-size:25rpx; font-weight:650 }
.marked .step-index { color:#fff; background:#416c4c }
.chapter-tabs .small, .step-note .replay { display:inline-flex; width:auto; align-items:center; gap:16rpx; font-size:26rpx; padding:12rpx 24rpx; line-height:1.35; margin-top:12rpx; border-radius:50rpx }
.stamp { font-size:24rpx; font-variant-numeric:tabular-nums }
.step-note { background:#fffaf1; padding:18rpx; margin-top:14rpx; border-radius:20rpx }
.step-art { width:64rpx; height:64rpx; float:right; margin-left:12rpx }
.excerpt { font-size:29rpx; color:#87452c; font-weight:600; margin:8rpx 0 }
.step-tip { font-size:28rpx; color:#454b40 }
.step-note .replay { background:#416c4c; color:#fff }
.cue { font-size:25rpx; margin-bottom:6rpx }
</style>
