<template>
  <view v-if="items.length" class="card">
    <view class="row">
      <view class="title">{{ entry ? current.title : dish ? '博主视频' : '跟着博主做家常菜' }}</view>
      <button v-if="!dish && !entry" class="small" @click="go('plaza')">美食广场 ›</button>
      <button v-if="entry" class="small" @click="detail">图文做法 ›</button>
    </view>
    <!-- #ifdef H5 -->
    <VideoCover v-if="entry" class="entry-cover" @play="go('lesson?id=' + lessonId(current.videos[0]) + '&play=1')">
      <image class="cover" :src="current.photo.src" mode="aspectFill" lazy-load />
    </VideoCover>
    <!-- #endif -->
    <!-- #ifndef H5 -->
    <image v-if="entry" class="cover" :src="current.photo.src" mode="aspectFill" lazy-load @click="detail" />
    <!-- #endif -->
    <scroll-view v-if="!dish && !entry" scroll-x class="rail">
      <view v-for="item in items" :key="item.id" class="tile" :class="{ chosen: current.id === item.id }" @click="selected = item.id">
        <image :src="item.photo.src" mode="aspectFill" />
        <view>{{ item.title }}</view>
      </view>
    </scroll-view>
    <view v-if="!dish && !current.guide" class="meta">
      {{ current.photo.kind === 'licensed' ? current.photo.author + ' · ' + current.photo.license : 'AI 菜品示意图' }}
      <text v-if="current.photo.source" class="credit" @click="copy(current.photo.source)">复制图文来源</text>
    </view>
    <view class="meta">{{ current.guide ? current.guide.portion + ' · HowToCook' : current.tags.join(' · ') }}</view>
    <view class="tip">食光小贴士 · {{ current.tip }}</view>
    <view v-for="video in current.videos" :key="video.url" class="lesson">
      <view class="summary" @click="go('lesson?id=' + lessonId(video))">
        <view>{{ video.label }}</view>
        <view class="meta">{{ platformOf(video) }} · {{ video.author }}</view>
        <view class="note-link">{{ statuses[video.url] || (video.originalOnly ? '分段解析与原片' : current.guide ? '实拍图文与视频笔记' : '查看做法与视频') }} ›</view>
      </view>
      <!-- #ifdef H5 -->
      <button class="small watch" @click="open(video.url)">看原片 ↗</button>
      <!-- #endif -->
      <button class="small" @click="copy(video.url)">复制链接</button>
    </view>
    <button v-if="dish || entry" class="secondary" @click="adapt">让 AI 调整做法</button>
    <button v-else class="secondary" @click="detail">查看{{ current.title }}图文做法</button>
  </view>
</template>
<script setup>
// #ifdef H5
import VideoCover from './VideoCover.vue'
// #endif
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { lessonId, noteStatus } from '../lesson-notes'
import recipes from '../creator-catalog'
import { recipePhoto } from '../recipe-photos'
import { go, getProfile, cookbookImage } from '../kitchen'
import { platformOf, requestAdaptation } from '../creator-lessons'

const props = defineProps({ dish: Object, entry: Object })
const refresh = ref(0)
onShow(() => { refresh.value++ })
const statuses = computed(() => {
  refresh.value
  return Object.fromEntries((current.value?.videos || []).map(v => [v.url, noteStatus(v)]))
})
const selected = ref(recipes[0].id)
const items = computed(() => (props.entry ? [props.entry] : recipes)
  .filter(r => !props.dish || (r.id === Number(props.dish.id) && r.title === props.dish.title))
  .map(r => ({ ...r, photo: r.guide ? { src: cookbookImage(r.guide.pics[0]), kind: 'licensed', author: 'HowToCook 社区', license: 'Unlicense', source: r.guide.source } : recipePhoto(r.id, r.title) }))
  .filter(r => r.photo))
const current = computed(() => items.value.find(r => r.id === selected.value) || items.value[0])
function detail() {
  if (current.value.guide) return go('lesson?id=' + lessonId(current.value.videos[0]))
  go('detail?id=' + current.value.id + '&servings=' + getProfile().servings)
}
function adapt() {
  const recipe = current.value
  if (recipe.videos.length === 1) return requestAdaptation(recipe, recipe.videos[0])
  uni.showActionSheet({
    itemList: recipe.videos.map(v => v.author + ' · ' + v.label),
    success: ({ tapIndex }) => requestAdaptation(recipe, recipe.videos[tapIndex]),
  })
}
function copy(url) {
  uni.setClipboardData({ data: url, fail: () => uni.showToast({ title: '复制失败，请重试', icon: 'none' }) })
}
function open(url) {
  // #ifdef H5
  window.open(url, '_blank', 'noopener,noreferrer')
  // #endif
  // #ifndef H5
  copy(url)
  // #endif
}
</script>
<style scoped>
.note-link { color: #9e4924; font-size: 24rpx; margin-top: 6rpx }
.entry-cover { margin:18rpx 0 6rpx }
.cover { display:block; width: 100%; height: 330rpx; border-radius: 18rpx }
.rail { white-space: nowrap; margin: 20rpx 0 10rpx; width: 100% }
.tile { display: inline-block; width: 187rpx; text-align: center; margin-right: 14rpx; border-radius: 18rpx; overflow: hidden; background: #fff0df; font-size: 25rpx; line-height: 56rpx }
.tile image { display: block; width: 100%; height: 130rpx }
.chosen { background: #a44c28; color: white }
.tip { color: #80432a; font-size: 26rpx; margin: 18rpx 0; line-height: 1.6 }
.lesson { display: flex; align-items: center; gap: 8rpx; padding: 18rpx 0; border-top: 1px solid #f1e0cd; font-size: 27rpx }
.lesson button { flex: none; margin: 0; padding: 16rpx 14rpx; font-size: 25rpx }
.lesson .watch { background: #a44c28; color: #fff }
.summary { flex: 1; line-height: 1.5; min-width: 0; cursor: pointer }
.credit { margin-left: 12rpx; text-decoration: underline }
</style>
