<template>
  <view class="xgi">
    <button data-xg-kb="1" role="button" tabindex="0" class="xgi-head" :aria-expanded="expanded" @click="toggle"><view class="xgi-dot" /> 小光提醒<text class="xgi-count">{{ summary }}</text><text class="xgi-caret">{{ expanded?'收起':'查看' }} ›</text></button>
    <view v-if="expanded" class="xgi-inside">
      <view class="xgi-intro">只在使用食光时提醒。21:00–07:00 安静，今天不看的事项不会反复弹出。</view>
      <view v-for="row in rows" :key="row.id" class="xgi-line">
        <view class="xgi-copy"><text class="xgi-name">{{row.title}}</text><text>{{row.body}}</text></view>
        <button data-xg-kb="1" role="button" tabindex="0" class="xgi-link" @click="visit(row)">{{row.action}} ›</button>
      </view>
      <text v-if="!rows.length" class="xgi-none">{{emptyText}}</text>
      <button data-xg-kb="1" role="button" tabindex="0" class="xgi-pref" :aria-pressed="prefs.enabled" @click="change('enabled',!prefs.enabled)">主动提醒<text>{{prefs.enabled?'开启':'关闭'}}</text></button>
      <view v-if="prefs.enabled" class="xgi-types"><button data-xg-kb="1" role="button" tabindex="0" v-for="g in GROUPS" :key="g.id" :aria-pressed="prefs.groups[g.id]" :class="{off:!prefs.groups[g.id]}" @click="change(g.id,!prefs.groups[g.id])">{{prefs.groups[g.id]?'✓ ':''}}{{g.label}}</button></view>
      <button data-xg-kb="1" role="button" tabindex="0" class="xgi-pref" :aria-pressed="prefs.still" @click="change('still',!prefs.still)">减少小光动效<text>{{prefs.still?'开启':'关闭'}}</text></button>
    </view>
  </view>
</template>
<script setup>
import {computed,ref,onMounted,onBeforeUnmount} from 'vue'
import {GROUPS,loadXg,setXgPref,jumpXg,XG_CHANGE} from '../xiaoguang'
import {cleanPrefs} from '../xiaoguang-rules'
const emit=defineEmits(['motion','visit'])
const expanded=ref(false),prefs=ref(cleanPrefs()),rows=ref([]),owner=ref(''),reason=ref('')
const summary=computed(()=>reason.value?'暂不可用':!prefs.value.enabled?'已静音':rows.value.length?rows.value.length+' 条线索':'暂无待办')
const emptyText=computed(()=>reason.value||'今天暂时没有符合条件的提醒，有变化我再告诉你。')
function sync(){try{const s=loadXg();owner.value=s.owner;prefs.value=s.prefs;rows.value=s.items.filter(r=>s.prefs.groups[r.group]&&!s.ledger.dismissed[r.id]);reason.value='';emit('motion',s.prefs.still)}catch{rows.value=[];reason.value='提醒资料暂不可读，原有数据没有改动。'}}
function toggle(){sync();expanded.value=!expanded.value}
function change(key,v){try{if(setXgPref(owner.value,key,v))sync();else sync()}catch{uni.showToast({title:'设置未保存，请稍后再试',icon:'none'})}}
function visit(row){if(jumpXg(owner.value,row)){emit('visit')}else sync()}
onMounted(()=>{sync();uni.$on(XG_CHANGE,sync)})
onBeforeUnmount(()=>uni.$off(XG_CHANGE,sync))
</script>
<style scoped>
.xgi{margin:8px 0 0;border:1px solid #e6ddca;background:#faf7ef;border-radius:12px;font-size:12px;color:#4c4939}
.xgi-head,.xgi-pref,.xgi-link,.xgi-types button{margin:0;border:0;line-height:1.45}
.xgi-head::after,.xgi-pref::after,.xgi-link::after,.xgi-types button::after{border:0}
.xgi-head{display:flex;align-items:center;gap:6px;width:100%;background:transparent;padding:8px 12px;text-align:left;font-size:13px;font-weight:650;color:#4a5945}
.xgi-dot{width:7px;height:7px;background:#ce833b;border-radius:50%}.xgi-count{font-size:11px;font-weight:400;color:#776b5a}.xgi-caret{margin-left:auto;font-size:11px;color:#60765a}
.xgi-inside{padding:0 12px 8px;max-height:28vh;overflow:auto}.xgi-intro,.xgi-none{display:block;font-size:11px;color:#75695c;line-height:1.6}.xgi-line{display:flex;align-items:center;gap:8px;justify-content:space-between;padding:8px 0;border-bottom:1px solid #e6ddca}.xgi-copy{min-width:0;display:flex;flex-direction:column;gap:3px;font-size:11px}.xgi-name{font-size:13px;font-weight:650}.xgi-link{flex:none;color:#36573e;background:#e2ecd9;font-size:11px;padding:6px 8px;border-radius:8px}.xgi-pref{display:flex;justify-content:space-between;width:100%;background:transparent;padding:7px 0;color:#534b3e;font-size:12px}.xgi-pref text{font-weight:650;color:#496b4c}.xgi-types{display:flex;flex-wrap:wrap;gap:5px}.xgi-types button{font-size:11px;padding:4px 7px;border-radius:15px;background:#dfead7;color:#35513d}.xgi-types .off{background:#eee9df;color:#746a5d}
.xgi button:focus-visible{outline:2px solid #52704c;outline-offset:-2px}
</style>
