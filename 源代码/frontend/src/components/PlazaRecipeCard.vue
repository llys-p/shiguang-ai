<template>
  <view class="recipe-card" :class="{ wide }">
    <view ref="thumb" class="thumb-wrap" @click="emit('open', card)">
      <view v-if="!nearby && photo" class="thumb" />
      <image v-else-if="photo && !photoFailed" class="thumb" :src="photo.src" mode="aspectFit" lazy-load @error="photoFailed = true" />
      <view v-else class="thumb placeholder">
        <text class="placeholder-text">{{ card.title.slice(0, 2) }}</text>
      </view>
      <button class="fav" :class="{ saved: favorite, pop: justSaved }" :aria-label="favorite ? '取消收藏' : '收藏这道菜'"
        @click.stop="emit('favorite', card)">{{ favorite ? '★' : '☆' }}</button>
    </view>
    <view class="body">
      <view class="title" @click="emit('open', card)">{{ card.title }}</view>
      <view class="meta">{{ card.minutes }} 分钟 · {{ card.kindLabel }}{{ card.tools.length ? ' · ' + card.tools[0] : '' }}</view>
      <view v-if="!compact" class="intro">{{ card.intro }}</view>
      <view v-if="!compact && card.ingredients.length" class="meta ingredients">{{ card.ingredients.join(' / ') }}</view>
      <view class="actions">
        <button class="small ghost" @click="emit('open', card)">看做法</button>
        <button class="small solid" @click="emit('add', card)">选这道</button>
      </view>
    </view>
  </view>
</template>
<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from 'vue'
import { recipePhoto,localRecipePhoto } from '../recipe-photos'

const props = defineProps({
  card: { type: Object, required: true },
  favorite: { type: Boolean, default: false },
  compact: Boolean,
  wide: { type: Boolean, default: false },
})
const emit = defineEmits(['open', 'favorite', 'add'])
const photo = computed(() => (nearby.value?recipePhoto:localRecipePhoto)(props.card.id, props.card.title))
const thumb = ref(null)
const nearby = ref(true)
// #ifdef H5
if (typeof IntersectionObserver !== 'undefined') nearby.value = false
let observer
onMounted(() => {
  if (nearby.value) return
  const el = thumb.value?.$el || thumb.value
  if (!el) { nearby.value = true; return }
  observer = new IntersectionObserver(entries => {
    if (entries.some(entry => entry.isIntersecting)) {
      nearby.value = true
      observer.disconnect()
    }
  }, { rootMargin: '180px 0px' })
  observer.observe(el)
})
onUnmounted(() => observer?.disconnect())
// #endif
const photoFailed = ref(false), justSaved = ref(false)
let popTimer = null
watch(() => props.card.id, () => { photoFailed.value = false })
watch(() => props.favorite, (next, previous) => { if (next && !previous) { justSaved.value = true; if (popTimer) clearTimeout(popTimer); popTimer = setTimeout(() => { justSaved.value = false }, 320) } })
onUnmounted(() => { if (popTimer) clearTimeout(popTimer) })
</script>
<style scoped>
.recipe-card{display:flex;flex-direction:column;min-width:0;overflow:hidden;background:white;box-shadow:0 6rpx 22rpx #7b3a1412;border-radius:26rpx;break-inside:avoid;animation:card-enter 240ms ease-out;transition:transform 180ms ease,box-shadow 180ms ease}.recipe-card:active{transform:scale(.985)}
.recipe-card.wide{flex-direction:row}
.thumb-wrap{position:relative;flex:none}
.thumb{display:block;width:100%;height:332rpx;background:#f8f0e5}
.recipe-card.wide .thumb{width:210rpx;height:100%;min-height:190rpx}
.placeholder{display:grid;place-items:center;background:linear-gradient(135deg,#fbf2e8,#f2e5d5)}
.placeholder-text{font-family:Georgia,'Songti SC',serif;color:#8c6c58;font-size:44rpx;font-weight:700}
.fav{position:absolute;top:10rpx;right:10rpx;margin:0;padding:0;width:56rpx;height:56rpx;line-height:52rpx;border:0;border-radius:50%;background:rgba(255,253,246,.88);color:#8c6c58;font-size:30rpx}
.fav.saved{color:#ec591c}
.fav.pop{animation:fav-pop 320ms ease-out}@keyframes fav-pop{45%{transform:scale(1.25)}100%{transform:scale(1)}}@keyframes card-enter{from{opacity:.7;transform:translateY(8rpx)}to{opacity:1;transform:translateY(0)}}
@media(prefers-reduced-motion:reduce){.recipe-card,.fav.pop{animation:none;transition:none}}
.body{display:flex;flex:1;flex-direction:column;min-width:0;padding:16rpx 18rpx 18rpx}
.title{font-size:30rpx;font-weight:650;color:#4b3a32;line-height:1.35}
.meta{margin-top:6rpx;color:#785d4e;font-size:22rpx}
.intro{margin-top:8rpx;color:#785d4e;font-size:23rpx;line-height:1.5;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.ingredients{color:#8c6c58}
.actions{display:flex;gap:10rpx;margin-top:auto;padding-top:12rpx}
.actions .small{flex:1;margin:0;padding:10rpx 8rpx;border-radius:12rpx;font-size:23rpx;line-height:1.3}
.ghost{background:#fbf2e8;color:#785d4e}
.solid{background:#dd5025;color:#fff}
</style>
