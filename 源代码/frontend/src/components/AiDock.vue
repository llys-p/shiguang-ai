<template>
  <view v-if="!typing" class="dock-area">
    <button ref="button" class="ai-float" aria-label="问 AI" title="点击问 AI · 拖动调整位置"
      :class="{ left: x < .5, moving }" :style="position"
      @touchstart="beginTouch" @touchmove.stop.prevent="moveTouch" @touchend="finish"
      @touchcancel="cancel" @click="activate">
      <text class="spark">✦</text><text>AI</text>
    </button>
  </view>
</template>

<script setup>
import { computed, ref, onMounted, onBeforeUnmount } from 'vue'
import { onShow, onHide } from '@dcloudio/uni-app'

const emit = defineEmits(['ask'])
const button = ref(null)
const key = 'sg.aiDock.v1'
const x = ref(1), y = ref(.79), moving = ref(false), typing = ref(false)
const clamp = n => Math.min(1, Math.max(0, n))
const position = computed(() => ({
  left: x.value * 100 + '%', top: y.value * 100 + '%',
  transform: 'translate(' + (-100 * x.value) + '%, ' + (-100 * y.value) + '%)'
}))
let start, ignoreUntil = 0
function restore() {
  try {
    const saved = uni.getStorageSync(key)
    if ((saved.x === 0 || saved.x === 1) && Number.isFinite(saved.y)) {
      x.value = saved.x
      y.value = clamp(saved.y)
    }
  } catch { /* Storage may be unavailable in a private window. */ }
}
function begin(point, event) {
  if (start || !point) return
  ignoreUntil = 0
  const info = uni.getWindowInfo()
  let width = info.windowWidth - 24, height = info.windowHeight - 24 - 56
  // #ifdef MP-WEIXIN
  height -= uni.upx2px(100) + (info.safeAreaInsets?.bottom || 0)
  // #endif
  // #ifdef H5
  const el = event.currentTarget
  if (el?.parentElement) {
    width = el.parentElement.clientWidth - el.offsetWidth
    height = el.parentElement.clientHeight - el.offsetHeight
  }
  // #endif
  start = { x: x.value, y: y.value, px: point.clientX, py: point.clientY,
    width: Math.max(1, width), height: Math.max(1, height) }
}
function move(point) {
  if (!start || !point) return
  const dx = point.clientX - start.px, dy = point.clientY - start.py
  if (!moving.value && dx * dx + dy * dy < 36) return
  moving.value = true
  x.value = clamp(start.x + dx / start.width)
  y.value = clamp(start.y + dy / start.height)
}
function beginTouch(event) {
  if (event.touches.length === 1) begin(event.touches[0], event)
  else cancel()
}
function moveTouch(event) { if (event.touches.length === 1) move(event.touches[0]) }
function beginMouse(event) {
  // #ifdef H5
  if (event.button !== 0 || event.sourceCapabilities?.firesTouchEvents) return
  begin(event, event)
  window.addEventListener('mousemove', move)
  window.addEventListener('mouseup', finish)
  window.addEventListener('blur', cancel)
  // #endif
}
function finish() {
  if (moving.value) {
    x.value = Math.round(x.value)
    try { uni.setStorageSync(key, { x: x.value, y: y.value }) } catch { /* Keep current position. */ }
  }
  release()
}
function cancel() {
  if (start) { x.value = start.x; y.value = start.y }
  release()
}
function release() {
  if (moving.value) ignoreUntil = Date.now() + 450
  moving.value = false
  start = null
  // #ifdef H5
  window.removeEventListener('mousemove', move)
  window.removeEventListener('mouseup', finish)
  window.removeEventListener('blur', cancel)
  // #endif
}
function activate() {
  if (!moving.value && Date.now() >= ignoreUntil) emit('ask')
}
function keyboard(event) { typing.value = event.height > 0 }
onMounted(() => {
  restore()
  // #ifdef H5
  button.value?.$el.addEventListener("mousedown", beginMouse)
  // #endif
  // #ifdef MP-WEIXIN
  uni.onKeyboardHeightChange(keyboard)
  // #endif
})
onShow(() => { typing.value = false; restore() })
onHide(cancel)
onBeforeUnmount(() => {
  cancel()
  // #ifdef H5
  button.value?.$el.removeEventListener("mousedown", beginMouse)
  // #endif
  // #ifdef MP-WEIXIN
  uni.offKeyboardHeightChange(keyboard)
  // #endif
})
</script>

<style scoped>
.dock-area {
  position: fixed; left: 0; right: 0; top: 12px; bottom: 12px;
  pointer-events: none; z-index: 9;
  /* #ifdef MP-WEIXIN */
  bottom: calc(100rpx + env(safe-area-inset-bottom) + 12px);
  /* #endif */
  /* #ifdef H5 */
  top: calc(var(--window-top, 44px) + 12px);
  bottom: calc(var(--window-bottom, 50px) + env(safe-area-inset-bottom) + 12px);
  /* #endif */
}
.ai-float {
  position:absolute; pointer-events:auto; touch-action:none; user-select:none;
  -webkit-touch-callout:none; cursor:grab; box-sizing:border-box;
  width:24px; height:56px; margin:0; padding:0; border:none;
  display:flex; flex-direction:column; align-items:center; justify-content:center; gap:3px;
  color:#fffdf1; font: bold 11px/1.1 sans-serif; border-radius:15px 0 0 15px;
  background:linear-gradient(155deg,#50835b,#245741); box-shadow:0 2px 7px #20463224;
  transition:left .18s ease-out,transform .18s ease-out,border-radius .18s ease;
}
.ai-float::after { border:none }
.ai-float.left { border-radius:0 15px 15px 0 }
.ai-float.moving { transition:none; cursor:grabbing; border-radius:15px; opacity:.87 }
.spark { color:#ffdf9a; font-size:17px }
@media(min-width:800px) { .ai-float { width:38px; height:66px; font-size:13px } }
@media(prefers-reduced-motion:reduce) { .ai-float { transition:none } }
</style>
