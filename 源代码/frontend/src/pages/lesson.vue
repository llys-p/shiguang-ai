<template>
  <view v-if="video" class="page">
    <view class="heading">{{ recipe.guide ? recipe.title : video.label }}</view>
    <view v-if="recipe.guide" class="meta">{{ video.label }}</view>
    <view class="meta">{{ platformOf(video) }} · {{ video.author }}</view>
    <!-- #ifdef H5 -->
    <TutorialPlayer v-if="!textOnly" @active="playerOpen = $event" @reading="reading = $event" :has-guide="true" ref="tutorialPlayer" :url="video.url" zoom @zoom="preview(0)" :auto-start="autoStart">
      <image class="hero" :src="photo.src" mode="widthFix" />
    </TutorialPlayer>
    <VideoChoices v-if="!textOnly && !editing" :videos="recipe.videos" :selected="video.url" @choose="switchLesson" />
    <!-- #endif -->
    <view v-show="!playerOpen || reading">
    <!-- #ifndef H5 -->
    <image v-if="!textOnly" class="hero" :src="photo.src" mode="widthFix" @click="preview(0)" />
    <OriginalGuide v-if="!textOnly && originals[lessonId(video)]" :guide="originals[lessonId(video)]" />
    <!-- #endif -->
    <view v-if="recipe.guide" class="meta">下方图文改编自 HowToCook（Unlicense）· 与视频做法独立</view>
    <view v-else class="meta">配图为{{ recipe.title }}示意 · {{ photo.author ? photo.author + ' · ' + photo.license : 'AI 生成' }}</view>
    <button v-if="photo.source" class="small" @click="copy(photo.source)">复制图文来源</button>
    <view class="chips">
      <!-- #ifdef H5 -->
      <button class="small picked" @click="open">看原视频 ↗</button>
      <!-- #endif -->
      <button class="small" @click="copy(video.url)">复制视频链接</button>
      <button v-if="!recipe.guide" class="small" @click="go('detail?id=' + recipe.id + '&servings=' + getProfile().servings)">食光基础做法</button>
    </view>
    <view v-if="recipe.guide" class="card">
      <view class="row">
        <view class="title">{{ recipe.guide.portion }}</view>
        <button class="small" @click="playerOpen = false; textOnly = !textOnly">{{ textOnly ? '显示图片' : '纯文字' }}</button>
      </view>
      <view class="title">食材与用量</view>
      <view class="guide-copy">{{ recipe.guide.ingredients }}</view>
      <view class="title">跟着做</view>
      <view v-for="(step,i) in recipe.guide.steps" :key="i" class="guide-step">
        <view class="line"><text>{{ i + 1 }}</text>{{ step }}</view>
        <image v-if="!textOnly && photos[i+1]" class="process" :src="photos[i+1]" mode="widthFix" lazy-load @click="preview(i+1)" />
      </view>
      <view class="meta">{{ recipe.tip }}</view>
      <button class="secondary" @click="requestAdaptation(recipe,video)">让 AI 调整做法</button>
    </view>
    <view v-if="base && (!source || prepOnly(video)) && !validPreview" class="card">
      <view class="title">食光对照菜谱 · {{ recipe.title }}</view>
      <view class="meta">{{ base.servings }} 人份 · 项目基础版，与视频做法可能不同</view>
      <view class="meta">{{ baseIngredients }}</view>
      <view v-for="(step,i) in base.steps" :key="i" class="base-step">{{ i+1 }}. {{ step }}</view>
    </view>
    <button v-if="!editing && !source" class="secondary" @click="editing = true">写笔记</button>
    <view v-if="editing" class="card">
      <view class="title">写笔记</view>
      <textarea v-model="draft" class="notes" :maxlength="12000" placeholder="记下火候、调味，或下次想试的做法…" />
      <view class="meta">{{ draft.length }} / 12000</view>
      <view class="chips">
        <button class="small picked" :disabled="!valid" @click="save">保存笔记</button>
        <button class="small" @click="cancel">取消</button>
      </view>
    </view>
    <view v-if="valid" class="card">
      <view class="meta">{{ editing ? '笔记预览' : saved ? '我的笔记' : prepOnly(video) ? '平台文稿 · 仅备菜节选' : '平台公开文稿整理 · 未核对原片' }}</view>
      <view v-if="note.ingredients.length" class="title">食材与调味</view>
      <view>{{ note.ingredients.join('、') }}</view>
      <view v-if="note.steps.length" class="title">做法与要点</view>
      <view v-for="(line,i) in note.steps" :key="i" class="line"><text>{{ i+1 }}</text>{{ line }}</view>
      <view v-if="!editing" class="chips">
        <button class="small" @click="editing = true">编辑笔记</button>
        <button v-if="saved" class="small" @click="remove">删除本机笔记</button>
      </view>
    </view>
    <button v-if="!editing && valid" class="secondary" @click="requestAdaptation(recipe,video)">带笔记去 AI 调整</button>
    </view>
  </view>
</template>
<script setup>
// #ifndef H5
import OriginalGuide from '../components/OriginalGuide.vue'
import originals from '../original-guides.json'
// #endif
// #ifdef H5
import VideoChoices from '../components/VideoChoices.vue'
import TutorialPlayer from '../components/TutorialPlayer.vue'
const tutorialPlayer = ref(null)
onHide(() => tutorialPlayer.value?.stop())
// #endif
import { ref, computed } from 'vue'
import { onHide, onLoad } from '@dcloudio/uni-app'
import recipes from '../creator-catalog'
import { api, go, getProfile, toast, cookbookImage } from '../kitchen'
import { recipePhoto } from '../recipe-photos'
import { requestAdaptation, platformOf } from '../creator-lessons'
import { lessonId, prepOnly, defaultNote, readNote, saveNote, parseNote } from '../lesson-notes'
const recipe = ref(null), video = ref(null), saved = ref(''), draft = ref(''), editing = ref(false)
const reading = ref(false)
const playerOpen = ref(false)
const textOnly = ref(false)
const photos = computed(() => recipe.value?.guide?.pics.map(p => p && cookbookImage(p)) || [])
const photo = computed(() => recipe.value.guide
  ? { src: photos.value[0], source: recipe.value.guide.source }
  : recipePhoto(recipe.value.id, recipe.value.title))
function preview(index) {
  const urls = recipe.value.guide ? photos.value.filter(Boolean) : [photo.value.src]
  uni.previewImage({ current: photos.value[index] || photo.value.src, urls })
}
const source = computed(() => saved.value || defaultNote(video.value))
const note = computed(() => parseNote(draft.value))
const valid = computed(() => note.value.ingredients.length + note.value.steps.length > 0)
const base = ref(null)
const baseIngredients = computed(() => base.value?.ingredients.map(i => i.name + ' ' + i.grams + ' 克').join('、'))
const validPreview = computed(() => editing.value && valid.value)
const autoStart = ref(false)
function switchLesson(item) {
  uni.redirectTo({ url: '/pages/lesson?id=' + lessonId(item) + '&play=1' })
}
onLoad(({ id, play }) => {
  autoStart.value = play === '1'
  recipe.value = recipes.find(r => r.videos.some(v => lessonId(v) === id))
  if (!recipe.value) return toast('未找到对应视频')
  video.value = recipe.value.videos.find(v => lessonId(v) === id)
  try { saved.value = readNote(video.value) } catch { toast('读取笔记失败') }
  cancel()
  if (!recipe.value.guide && (!defaultNote(video.value) || prepOnly(video.value))) {
    api('/recipes/' + recipe.value.id + '?servings=' + getProfile().servings)
      .then(data => {
        if (data?.dish?.title === recipe.value.title && Array.isArray(data.ingredients) && Array.isArray(data.steps)) base.value = data
      }).catch(() => { base.value = null })
  }
})
function cancel() { draft.value = source.value; editing.value = false }
function save() {
  try {
    saveNote(video.value, draft.value.trim())
    saved.value = draft.value.trim()
    cancel()
  } catch { toast('保存失败，请检查本机存储') }
}
function remove() {
  uni.showModal({ title: '删除这条本机笔记？', success: res => {
    if (!res.confirm) return
    draft.value = ''
    save()
  } })
}
function copy(data) { uni.setClipboardData({ data }) }
// #ifdef H5
function open() { window.open(video.value.url, '_blank', 'noopener,noreferrer') }
// #endif
</script>
<style scoped>
.process { width: 100%; border-radius: 18rpx; margin-bottom: 12rpx }
.guide-copy { line-height: 1.8; color: #674535 }
.base-step { margin-top: 16rpx; line-height: 1.65 }
.hero { width: 100%; display:block; height:auto; border-radius: 24rpx }
.chips,.title { margin: 20rpx 0 10rpx }
.notes { width: 100%; height: 280rpx; background: #fff5e9; padding: 16rpx; margin-top: 18rpx; box-sizing: border-box; border-radius: 14rpx }
.line { line-height: 1.7; margin: 16rpx 0; overflow-wrap: anywhere }
.line text { color: #35694d; font-weight: bold; margin-right: 18rpx }
</style>
