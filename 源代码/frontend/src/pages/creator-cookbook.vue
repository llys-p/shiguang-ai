<template>
  <view class="page">
    <view class="heading">今天想怎么做？</view>
    <view class="filters scenes">
      <button v-for="tag in tags" :key="tag" class="chip" :class="{ picked: scene === tag }" @click="scene = scene === tag ? '' : tag">{{ tag }}</button>
    </view>
    <view class="row actions">
      <button class="chip" :class="{picked: onlyNew}" @click="onlyNew = !onlyNew">新收录</button>
      <button class="chip" :class="{picked: onlyGuides}" @click="onlyGuides = !onlyGuides">实拍图文</button>
      <button class="chip" :class="{picked: onlyNotes}" @click="onlyNotes = !onlyNotes">有笔记 · {{ noted.size }}</button>
    </view>
    <input v-model="query" class="search" placeholder="搜菜名、食材或博主" confirm-type="search" />
    <view class="filters">
      <button v-for="p in platforms" :key="p" class="chip" :class="{ picked: platform === p }" @click="platform = p">{{ p }}</button>
      <picker :range="authors" :value="authorIndex" @change="authorIndex = Number($event.detail.value)">
        <view class="chip author">{{ authors[authorIndex] }} ▾</view>
      </picker>
    </view>
    <view class="row">
      <text class="meta">{{ results.length }} 道菜 · {{ count }} 条视频</text>
      <button v-if="scene || onlyNew || onlyGuides || onlyNotes || query || authorIndex || platform !== platforms[0]" class="small" @click="reset">清除筛选</button>
    </view>
    <view v-if="!count" class="message">没有匹配的教程，试试换个平台或只搜食材。</view>
    <CreatorRecipes v-for="item in results" :key="item.id" :entry="item" />
  </view>
</template>
<script setup>
import { ref, computed } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { noteStatus } from '../lesson-notes'
import recipes from '../creator-catalog'
import { platformOf } from '../creator-lessons'
import CreatorRecipes from '../components/CreatorRecipes.vue'

const onlyNew = ref(false)
const onlyNotes = ref(false), noted = ref(new Set())
onShow(() => {
  noted.value = new Set(recipes.flatMap(r => r.videos.filter(noteStatus).map(v => v.url)))
})
const tags = ['学生省钱', '上班快手', '厨房新手', '一人食', '家庭共享', '健身备餐', '少厨具']
const scene = ref(''), onlyGuides = ref(false)
const platforms = ['全部', '抖音', 'B站']
const authors = ['全部博主', ...new Set(recipes.flatMap(r => r.videos.map(v => v.author)))]
const query = ref(''), platform = ref(platforms[0]), authorIndex = ref(0)
const results = computed(() => {
  const words = query.value.toLowerCase().trim().split(/\s+/)
  return [...recipes].sort((a,b) => Number(!!b.guide) - Number(!!a.guide)).filter(r => (!scene.value || r.tags.includes(scene.value)) &&
    (!onlyGuides.value || r.guide)).map(r => ({
    ...r,
    videos: r.videos.filter(v =>
      (!onlyNew.value || v.originalOnly) &&
      (!onlyNotes.value || noted.value.has(v.url)) &&
      (platform.value === platforms[0] || platformOf(v) === platform.value) &&
      (!authorIndex.value || v.author === authors[authorIndex.value]) &&
      words.every(word => [r.title, v.author, v.label, r.guide?.ingredients, r.guide?.portion, ...r.tags].join(' ').toLowerCase().includes(word))),
  })).filter(r => r.videos.length)
})
const count = computed(() => results.value.reduce((n, r) => n + r.videos.length, 0))
function reset() {
  scene.value = ''
  onlyNew.value = false
  onlyGuides.value = false
  onlyNotes.value = false
  query.value = ''
  platform.value = platforms[0]
  authorIndex.value = 0
}
</script>
<style scoped>
.scenes .chip { padding: 14rpx 20rpx }
.actions { flex-wrap: wrap; gap: 8rpx; margin: 14rpx 0 22rpx }
.search { background: #fffdf6; border: 1px solid #efd5bb; border-radius: 36rpx; padding: 20rpx 28rpx; font-size: 28rpx }
.filters { display: flex; align-items: center; flex-wrap: wrap; gap: 12rpx; margin: 22rpx 0 }
.filters .chip { font-size: 26rpx }
.author { max-width: 240rpx; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; vertical-align: middle }
</style>
