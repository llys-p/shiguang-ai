import {nextTick,onMounted,onBeforeUnmount} from 'vue'
import {onShow} from '@dcloudio/uni-app'
import {XG_JUMP,takeXgJump} from './xiaoguang'
// One-shot in-memory intents cover both tab navigation and tapping a reminder on the same tab.
export function useXgTarget(page,apply){
  function consume(){nextTick(()=>{const q=takeXgJump(page);if(q)apply(q)})}
  onShow(consume)
  onMounted(()=>{uni.$on(XG_JUMP,consume);consume()})
  onBeforeUnmount(()=>uni.$off(XG_JUMP,consume))
}
