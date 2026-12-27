<template>
  <view class="cook-screen">
    <view class="row">
      <text class="meta">{{ detail.dish.title }} · {{ detail.batchText || (detail.servings+" 人份") }}</text>
      <button class="small" @click="close">退出跟做</button>
    </view>
    <view class="row progress-head">
      <text>第 {{ step + 1 }} / {{ detail.steps.length }} 步</text>
      <text v-if="awake" class="meta">屏幕常亮</text>
    </view>
    <view class="track"><view :style="{width: ((step + 1) / detail.steps.length * 100) + '%'}" /></view>
    <view class="instruction">{{ detail.steps[step] }}</view>
    <view class="chips">
      <text v-for="item in visibleItems" :key="item.id" class="amount">{{ item.name }} {{ item.amountText || (item.grams + " 克") }}</text>
    </view>
    <view class="row progress-head">
      <button class="small" :disabled="!step" @click="step--">上一步</button>
      <button v-if="step + 1 < detail.steps.length" class="primary" @click="step++">下一步</button>
      <button v-else class="primary" @click="finish">完成跟做</button>
    </view>
    <view class="card">
      <view class="row">
        <input class="minutes" type="digit" v-model="minutes" aria-label="计时分钟数" /> 分钟
        <button class="small picked" @click="start">开始计时</button>
      </view>
      <view v-for="timer in timers" :key="timer.id" class="row timer">
        <text>第 {{ timer.step }} 步 · {{ clock(timer) }}</text>
        <button class="small" @click="remove(timer)">移除</button>
      </view>
      <view class="meta">退出跟做会清空计时，后台期间请自行留意时间。</view>
    </view>
    <!-- #ifdef H5 -->
    <button v-if="video" class="secondary" @click="showVideo = !showVideo">{{ showVideo ? '收起教程' : '看博主分段教程' }}</button>
    <TutorialPlayer v-if="video && showVideo" :url="video" auto-start />
    <!-- #endif -->
    <button class="secondary" @click="ask">问 AI 这一步</button>
  </view>
</template>
<script setup>
import { computed, ref, onMounted, onUnmounted } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import { go, toast } from '../kitchen'
// #ifdef H5
import TutorialPlayer from './TutorialPlayer.vue'
// #endif
const props = defineProps({detail:Object,video:String})
const emit = defineEmits(['finish','close'])
const step = ref(0), minutes = ref('3'), timers = ref([]), now = ref(Date.now())
const awake = ref(false), showVideo = ref(false)
const visibleItems = computed(() => {
  const used = props.detail.ingredients.filter(item => props.detail.steps[step.value].includes(item.name))
  return used.length ? used : props.detail.ingredients
})
let interval, lock, serial = 0, generation = 0
function clock(timer) {
  const seconds = Math.max(0, Math.ceil((timer.end - now.value) / 1000))
  return seconds ? Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2,'0') : '时间到'
}
function tick() {
  now.value = Date.now()
  for (const timer of timers.value) if (!timer.done && timer.end <= now.value) {
    timer.done = true
    toast('第 ' + timer.step + ' 步时间到')
  }
  if (!timers.value.some(t => !t.done)) clearInterval(interval)
}
function start() {
  const n = Number(minutes.value)
  if (!(n >= 0.1 && n <= 360)) return toast('请输入 0.1 至 360 分钟')
  if (timers.value.length >= 8) return toast('请先移除已完成的计时')
  now.value = Date.now()
  timers.value.push({id:++serial, step:step.value + 1, end:now.value + n * 60000})
  clearInterval(interval)
  interval = setInterval(tick, 500)
}
function remove(timer) { timers.value = timers.value.filter(t => t.id !== timer.id); tick() }
function leave(event) {
  if (!timers.value.some(t => !t.done)) return emit(event)
  uni.showModal({title:'仍有计时进行中',content:'退出后将清空计时。',success:r=>{if(r.confirm) emit(event)}})
}
function close() { leave('close') }
function finish() { leave('finish') }
function ask() {
  uni.setStorageSync('sg.aiHandoff', '我正在做' + props.detail.dish.title + '，第' + (step.value+1) + '步：' + props.detail.steps[step.value] + '。这一步怎么判断做好了？')
  go('ai-workbench')
}
async function resume() {
  tick()
  clearInterval(interval)
  if (timers.value.some(t=>!t.done)) interval = setInterval(tick, 500)
  const token = ++generation
  // #ifdef H5
  if (!navigator.wakeLock || lock || document.hidden) return
  try {
    const acquired = await navigator.wakeLock.request('screen')
    if (generation !== token) { await acquired.release(); return }
    lock = acquired
    awake.value = true
    acquired.addEventListener('release', () => { if (lock === acquired) { lock = null; awake.value = false } })
  } catch { awake.value = false }
  // #endif
  // #ifdef MP-WEIXIN
  uni.setKeepScreenOn({keepScreenOn:true,success:()=>{awake.value = true}})
  // #endif
}
function pause() {
  generation++
  clearInterval(interval)
  showVideo.value = false
  awake.value = false
  // #ifdef H5
  lock?.release().catch(()=>{})
  lock = null
  // #endif
  // #ifdef MP-WEIXIN
  uni.setKeepScreenOn({keepScreenOn:false})
  // #endif
}
onMounted(resume)
onShow(resume)
onHide(pause)
onUnmounted(pause)
</script>
<style scoped>
.cook-screen { position:fixed; inset:var(--window-top,0) 0 0; z-index:999; overflow:auto; background:var(--sg-cream,#fff6e9); padding:36rpx 36rpx calc(60rpx + env(safe-area-inset-bottom)); overscroll-behavior:contain }
.progress-head { margin:38rpx 0 18rpx; color:#356047; font-weight:600 }
.track { height:10rpx; background:#e4e0ce; border-radius:10rpx }
.track view { height:100%; background:#62875c; border-radius:inherit; transition:width .2s }
.instruction { font-size:46rpx; line-height:1.65; margin:38rpx 0; font-weight:600 }
.amount { font-size:26rpx; border-radius:15rpx; padding:10rpx 16rpx; background:#e6efdc }
.minutes { width:110rpx; padding:10rpx; background:#fff6e9; text-align:center }
.timer { font-size:36rpx; padding:16rpx 0; font-variant-numeric:tabular-nums }
.cook-screen .primary { margin:0 }
</style>
