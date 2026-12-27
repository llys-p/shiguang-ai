<template>
  <view v-if="!typing" class="dock-area">
    <button data-xg-kb="1" role="button" tabindex="0" ref="button" class="ai-float" aria-label="问小光，厨房助手" title="问小光 · 点击对话，拖动调整位置"
      :class="{ left:x<.5,moving,strolling:theatre==='walk'&&!still&&!systemStill,paying:watching }" :style="position" :data-xg-interaction="moving?'drag':(still||systemStill?'still':(pressed?'press':(watching?'watch':'idle'))) "
      @touchstart="beginTouch" @touchmove.stop.prevent="moveTouch" @touchend="finish"
      @touchcancel="cancel" @click="activate">
      <view class="xg-interactive-face" :style="faceTransform"><XiaoguangAvatar :pose="act" :size="54" :still="still || systemStill || moving" /></view>
    </button>
    <view v-if="notice && !moving" class="xg-toast" @mouseenter="holdNotice" @mouseleave="resumeNotice" @focusin="holdNotice" @focusout="resumeNotice" :class="{left:x<.5}" :style="noticePosition" role="status" aria-live="polite">
      <view class="xg-top"><text class="xg-sun">✦</text> 小光提醒<button data-xg-kb="1" role="button" tabindex="0" class="xg-x" aria-label="收起提醒" @click="clearNotice">×</button></view>
      <view class="xg-title">{{notice.title}}</view><view class="xg-msg">{{notice.body}}</view>
      <button data-xg-kb="1" role="button" tabindex="0" class="xg-go" @click="visitHint">{{notice.action}} ›</button>
      <view class="xg-quiet"><button data-xg-kb="1" role="button" tabindex="0" @click="muteOnce('later')">30 分钟后</button><button data-xg-kb="1" role="button" tabindex="0" @click="muteOnce('today')">今天略过</button></view>
    </view>
  </view>
</template>

<script setup>
import { computed, ref, watch, onMounted, onBeforeUnmount } from 'vue'
import { onShow, onHide } from '@dcloudio/uni-app'

import XiaoguangAvatar from './XiaoguangAvatar.vue'
import {loadXg,activePage,autoPick,noteXg,jumpXg,XG_CHANGE} from '../xiaoguang'
const emit = defineEmits(['ask'])
const button = ref(null)
const key = 'sg.aiDock.v1'
const x = ref(1), y = ref(.79), moving = ref(false), typing = ref(false)
const clamp = n => Math.min(1, Math.max(0, n))
const position = computed(() => ({
  left: x.value * 100 + '%', top: y.value * 100 + '%',
  transform: 'translate(' + (-100 * x.value) + '%, ' + (-100 * y.value) + '%)'
}))
// Only the foreground dock may claim a reminder. No timer fires on a hidden page.
const props=defineProps({page:{type:String,required:true}})
const notice=ref(null),still=ref(false),snapshotOwner=ref('')
const noticePosition=computed(()=>({[x.value<.5?'left':'right']:'64px',top:(y.value*100)+'%',transform:'translateY('+(-100*y.value)+'%)'}))
let pulse=null,opening=null,timeout=null,visible=true,mounted=false

// One small foreground performance at a time. The visible hit target follows the mascot.
// Browsing, modal chat, role/reminder activity and motion preferences always take priority.
const theatre=ref('idle'), systemStill=ref(false), pointerHeld=ref(false)
const watching=ref(false),pressed=ref(false),hello=ref(false),gazeX=ref(0),gazeY=ref(0)
const act=computed(()=>notice.value?notice.value.pose:(still.value||systemStill.value||moving.value?'idle':(pressed.value?'happy':(watching.value?(hello.value?'wave':'happy'):theatre.value))))
const faceTransform=computed(()=>{if(still.value||systemStill.value||moving.value)return {transform:'none'};const dx=watching.value?gazeX.value:0,dy=watching.value?gazeY.value:0;return {transform:'translate('+ (dx*3.2).toFixed(1)+'px,'+(dy*2.5+(pressed.value?2:0)).toFixed(1)+'px) rotate('+(dx*9).toFixed(1)+'deg) scale('+(pressed.value?'.88':'1')+')'}})
let gazeTimer=null,helloTimer=null,pointerSample=null,pointerBound=false
function resetAttention(resume=false){clearTimeout(helloTimer);clearTimeout(gazeTimer);helloTimer=null;gazeTimer=null;pointerSample=null;const was=watching.value;watching.value=false;pointerHeld.value=false;hello.value=false;gazeX.value=0;gazeY.value=0;if(resume&&was)wakePlay()}
function applyGaze(){
  gazeTimer=null;const e=pointerSample;pointerSample=null
  // #ifdef H5
  if(!e||still.value||systemStill.value||moving.value||notice.value||!isFront()){resetAttention(true);return}
  const box=button.value?.$el?.getBoundingClientRect?.();if(!box||box.width===0)return
  const dx=e.x-(box.left+box.width/2),dy=e.y-(box.top+box.height/2)
  if(dx*dx+dy*dy>(watching.value?128:106)**2){resetAttention(true);return}
  if(!watching.value){watching.value=true;pointerHeld.value=true;hello.value=true;helloTimer=setTimeout(()=>{hello.value=false},1350)}
  gazeX.value=Math.max(-1,Math.min(1,dx/54));gazeY.value=Math.max(-1,Math.min(1,dy/54))
  // #endif
}
function sampleGaze(e){if(e.pointerType&&e.pointerType!=='mouse'||!visible||!mounted||still.value||systemStill.value||typing.value||moving.value||notice.value)return;pointerSample={x:e.clientX,y:e.clientY};if(gazeTimer==null)gazeTimer=setTimeout(applyGaze,40)}
function leaveDocument(e){if(!e||!e.relatedTarget)resetAttention(true)}
function bindPointer(enable){
  // #ifdef H5
  if(typeof window==='undefined'||typeof document==='undefined'||pointerBound===enable)return
  pointerBound=enable
  if(enable){document.addEventListener('pointermove',sampleGaze,{passive:true});document.addEventListener('pointerout',leaveDocument,{passive:true});window.addEventListener('blur',leaveDocument)}
  else{document.removeEventListener('pointermove',sampleGaze);document.removeEventListener('pointerout',leaveDocument);window.removeEventListener('blur',leaveDocument);resetAttention()}
  // #endif
}
const programme=[['idle',3200],['walk',6800],['idle',3800],['read',7200],['idle',4400],['cook',7000],['idle',8500],['wave',1800]]
let cue=null,scene=0,media=null
function rest(){clearTimeout(cue);cue=null;scene=0;theatre.value='idle'}
function play(origin=0){
  clearTimeout(cue);cue=null
  if(!mounted||!visible||activePage()!==props.page||notice.value||still.value||systemStill.value||moving.value||typing.value||!isFront()){rest();return}
  scene=origin%programme.length;theatre.value=programme[scene][0]
  cue=setTimeout(()=>{if(pointerHeld.value){rest();return}play(scene+1)},programme[scene][1])
}
function wakePlay(){rest();if(!pointerHeld.value)play(0)}
function motionPref(e){systemStill.value=Boolean(e.matches);if(systemStill.value)resetAttention();wakePlay()}
watch([still,notice,typing],()=>{resetAttention();wakePlay()})

function holdNotice(){clearTimeout(timeout)}
function resumeNotice(){clearTimeout(timeout);if(notice.value)timeout=setTimeout(clearNotice,18000)}
const clearNotice=()=>{clearTimeout(timeout);notice.value=null}
function isFront(){
  if(!mounted||!visible||typing.value||moving.value||activePage()!==props.page)return false
  // #ifdef H5
  if(document.hidden||/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName))return false
  // #endif
  return true
}
function check(){
  if(!isFront()){clearNotice();return}
  try{
    const now=Date.now(),s=loadXg(now);still.value=s.prefs.still
    if(snapshotOwner.value!==s.owner){clearNotice();snapshotOwner.value=s.owner}
    if(notice.value){
      if(!s.prefs.enabled||!s.prefs.groups[notice.value.group]||!s.items.some(i=>i.id===notice.value.id))clearNotice()
      return
    }
    const next=autoPick(s.items,s.prefs,s.ledger,now)
    if(!next)return
    notice.value=next
    if(!noteXg(s.owner,next.id,'show')){clearNotice();return}
    timeout=setTimeout(clearNotice,18000)
  }catch{clearNotice()}
}
function muteOnce(action){
  if(!notice.value)return
  const item=notice.value;clearNotice()
  try{noteXg(snapshotOwner.value,item.id,action)}catch{uni.showToast({title:'提醒设置未保存',icon:'none'})}
}
function visitHint(){
  const item=notice.value,snapshot=snapshotOwner.value
  clearNotice();if(!item)return
  try{const s=loadXg();if(s.owner===snapshot&&s.items.some(r=>r.id===item.id))jumpXg(snapshot,item)}catch{}
}
function stopLoop(){bindPointer(false);resetAttention();pressed.value=false;rest();clearTimeout(opening);clearInterval(pulse);pulse=null;clearNotice()}
function wake(){stopLoop();if(!mounted||!visible)return;bindPointer(true);wakePlay();opening=setTimeout(check,850);pulse=setInterval(check,30000)}
function dataChanged(){if(!mounted)return;try{const s=loadXg();still.value=s.prefs.still;if(s.owner!==snapshotOwner.value||!s.prefs.enabled||notice.value&&!s.prefs.groups[notice.value.group])clearNotice()}catch{clearNotice()}}
function roleChanged(){clearNotice();wake()}
function displayChanged(){
  // #ifdef H5
  if(document.hidden){stopLoop()}else wake()
  // #endif
}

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
  pressed.value=true
  ignoreUntil = 0
  const info = uni.getWindowInfo();let px0=x.value, py0=y.value
  let width = info.windowWidth - 60, height = info.windowHeight - 24 - 64
  // #ifdef MP-WEIXIN
  height -= uni.upx2px(100) + (info.safeAreaInsets?.bottom || 0)
  // #endif
  // #ifdef H5
  const el = button.value?.$el || event.currentTarget
  if (el?.parentElement) {
    width = el.parentElement.clientWidth - el.offsetWidth
    height = el.parentElement.clientHeight - el.offsetHeight
    const box=el.getBoundingClientRect(), parent=el.parentElement.getBoundingClientRect();px0=clamp((box.left-parent.left)/Math.max(1,width));py0=clamp((box.top-parent.top)/Math.max(1,height))
  }
  // #endif
  start = { x:px0,y:py0,anchorX:x.value,anchorY:y.value,px: point.clientX, py: point.clientY,
    width: Math.max(1, width), height: Math.max(1, height) }
}
function move(point) {
  if (!start || !point) return
  const dx = point.clientX - start.px, dy = point.clientY - start.py
  if (!moving.value && dx * dx + dy * dy < 36) return
  if(!moving.value){clearNotice();rest()}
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
  if (start) { x.value = start.anchorX; y.value = start.anchorY }
  release()
}
function release() {
  pressed.value=false;const wasMoving=moving.value; if (wasMoving) ignoreUntil = Date.now() + 450
  moving.value = false
  start = null
  if(wasMoving)wakePlay()
  // #ifdef H5
  window.removeEventListener('mousemove', move)
  window.removeEventListener('mouseup', finish)
  window.removeEventListener('blur', cancel)
  // #endif
}
function activate() {
  if (!moving.value && Date.now() >= ignoreUntil) { clearNotice();emit('ask') }
}
function keyboard(event) { typing.value = event.height > 0 }
onMounted(() => {
  mounted=true;restore();dataChanged();wake();uni.$on(XG_CHANGE,dataChanged);uni.$on('sg:xg-role',roleChanged)
  // #ifdef H5
  media=window.matchMedia?.('(prefers-reduced-motion: reduce)');if(media){motionPref(media);media.addEventListener?.('change',motionPref)}
  button.value?.$el.addEventListener("mousedown", beginMouse);document.addEventListener('visibilitychange',displayChanged)
  // #endif
  // #ifdef MP-WEIXIN
  uni.onKeyboardHeightChange(keyboard)
  // #endif
})
onShow(() => { visible=true;typing.value = false;restore();wake() })
onHide(()=>{visible=false;stopLoop();cancel()})
onBeforeUnmount(() => {
  mounted=false;stopLoop();uni.$off(XG_CHANGE,dataChanged);uni.$off('sg:xg-role',roleChanged);cancel()
  // #ifdef H5
  media?.removeEventListener?.('change',motionPref);media=null
  button.value?.$el.removeEventListener("mousedown", beginMouse);document.removeEventListener('visibilitychange',displayChanged)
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
/* The transparent button is only a hit target: no badge, caption, pill, shadow or plate. */
.ai-float,.ai-float.left,.ai-float.moving,.ai-float[plain],.ai-float:active,.ai-float:hover,.ai-float.button-hover{
  position:absolute;pointer-events:auto;touch-action:none;user-select:none;-webkit-touch-callout:none;-webkit-tap-highlight-color:transparent;
  padding:0;margin:0;width:60px;height:64px;min-height:44px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;
  outline-offset:-2px;border:0;border-radius:0;background:none!important;background-color:transparent!important;box-shadow:none!important;
  overflow:visible;cursor:grab;line-height:1;transition:none;color:inherit
}
.ai-float::before,.ai-float::after{border:0!important;box-shadow:none!important;background:transparent!important}
.ai-float.moving{cursor:grabbing}
.ai-float.strolling{animation:xg-travel-right 6.8s ease-in-out 1}
.ai-float.left.strolling{animation-name:xg-travel-left}
.ai-float.strolling.paying,.ai-float.strolling:hover,.ai-float.strolling:focus-visible{animation-play-state:paused}
@keyframes xg-travel-right{0%,100%{margin-left:0}40%,55%{margin-left:-34px}}
@keyframes xg-travel-left{0%,100%{margin-left:0}40%,55%{margin-left:34px}}
@media(min-width:800px){@keyframes xg-travel-right-wide{0%,100%{margin-left:0}40%,55%{margin-left:-58px}}@keyframes xg-travel-left-wide{0%,100%{margin-left:0}40%,55%{margin-left:58px}}.ai-float.strolling{animation-name:xg-travel-right-wide}.ai-float.left.strolling{animation-name:xg-travel-left-wide}}
@media(prefers-reduced-motion:reduce){.ai-float.strolling{animation:none!important}.ai-float{transition:none!important}}
.xg-toast{pointer-events:auto;position:absolute;z-index:1;box-sizing:border-box;width:216px;max-width:calc(100% - 74px);padding:11px 13px 7px;background:#fffcf2;color:#403b2b;border:1px solid #dccca5;border-radius:15px;box-shadow:0 8px 30px #56422421;text-align:left;line-height:1.45}
.xg-top{display:flex;gap:4px;align-items:center;color:#7b6642;font-size:11px;font-weight:650}.xg-sun{color:#c57928;font-size:12px}.xg-x{margin:-5px -6px -2px auto;display:flex;align-items:center;justify-content:center;width:29px;height:28px;padding:0;border:0;font-size:20px;font-weight:400;color:#726846;background:transparent}.xg-title{margin:2px 0 3px;font-size:14px;font-weight:700}.xg-msg{font-size:12px;color:#6a614f;overflow-wrap:anywhere}
.xg-go,.xg-quiet button{font-weight:600;margin:0;border:0;line-height:1.4}.xg-go{display:inline-block;margin:7px 0 2px;padding:5px 10px;border-radius:8px;font-size:12px;color:#fff;background:#426546}
.xg-quiet{display:flex;flex-wrap:wrap;gap:8px}.xg-quiet button{padding:4px 0;background:transparent;color:#766647;font-size:11px}.xg-toast button::after{border:0}.ai-float:focus-visible,.xg-toast button:focus-visible{outline:2px solid #58774f;outline-offset:1px}
@media(min-width:800px){.xg-toast{width:238px}}

.xg-quiet button{min-height:30px;padding:5px 2px}.xg-x{min-width:30px;min-height:30px}
.xg-interactive-face{display:inline-flex;align-items:center;justify-content:center;pointer-events:none;transform-origin:50% 83%;transition:transform .12s ease-out}
@media(prefers-reduced-motion:reduce){.xg-interactive-face{transform:none!important;transition:none!important}}
</style>
