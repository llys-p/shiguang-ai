<template>
  <view v-if="!disabled" class="global-ai" ref="xgHost">
    <AiDock v-if="!open && !focused" :page="page" @ask="show" />
    <view v-if="open && !selectedRecipe" class="ai-mask">
      <view class="ai-backdrop" @click="close" />
      <view class="ai-panel" role="dialog" aria-modal="true" aria-label="问小光">
        <view class="panel-top"><view class="xg-identity"><XiaoguangAvatar :pose="sending?'think':error?'care':greeting?'wave':recentMessages.length&&recentMessages[recentMessages.length-1].role==='assistant'?'happy':'idle'" :size="43" :still="xgStill" /><view><text class="panel-title">小光 · 食光助手</text><text class="panel-sub">{{ pageName }} · 当前角色</text></view></view><button data-xg-kb="1" role="button" tabindex="0" class="icon-btn" aria-label="关闭" @click="close">×</button></view>
        <XiaoguangInbox @motion="xgStill = $event" @visit="close" />
        <view class="suggestions"><button data-xg-kb="1" role="button" :tabindex="(sending) ? -1 : 0" v-for="hint in hints" :key="hint" class="suggestion" :disabled="sending" @click="send(hint)">{{ hint }}</button></view>
        <scroll-view class="quick-history" :class="{ empty: !recentMessages.length }" scroll-y :scroll-into-view="'quick-end'">
          <view v-if="!recentMessages.length" class="quick-empty">小光在这儿。想问锅里的火候，想搭一顿饭，或者就聊两句，都可以。</view>
          <view v-for="message in recentMessages" :key="message.id" class="quick-message" :class="message.role">
            <view v-if="message.role === 'user'">{{ message.content }}</view>
            <BlockRenderer v-else :blocks="visibleBlocks(message)" @recipe-select="chooseRecipe" @recipe-combo-select="chooseCombo" @recipe-draft-open="openQuickDraft" @recipe-draft-select="selectQuickDraft" />
          </view>
          <view v-if="sending" class="quick-message assistant">正在整理建议…</view>
          <view id="quick-end" />
        </scroll-view>
        <view v-if="error" class="quick-error">{{ error }}</view>
        <view class="composer"><input v-model="draft" :disabled="sending" placeholder="问问做法、火候，或聊点别的" confirm-type="send" @focus="focused = true" @blur="focused = false" @confirm="sendDraft" /><button data-xg-kb="1" role="button" :tabindex="(sending || !draft.trim()) ? -1 : 0" :disabled="sending || !draft.trim()" @click="sendDraft">发送</button></view>
        <button data-xg-kb="1" role="button" tabindex="0" class="expand" @click="expand">展开完整 AI 工作台 ›</button>
      </view>
    </view>
    <RecipePlanPicker v-if="selectedRecipe" :recipe="selectedRecipe" @close="selectedRecipe = null" @added="selectedRecipe = null" />
  </view>
</template>
<script setup>
import { computed, ref, onBeforeUnmount, nextTick, watch } from 'vue'
import XiaoguangAvatar from './XiaoguangAvatar.vue'
import XiaoguangInbox from './XiaoguangInbox.vue'
import { xgActivateKey } from '../xiaoguang'
import { onShow } from '@dcloudio/uni-app'
import { api, go, toast } from '../kitchen'
import { explicitDraftQuery, composeKitchenDraft, kitchenGenerationFailure, kitchenContextBlocks, kitchenHistoryTurn, kitchenReplySource } from '../kitchen-dialogue'
import { saveRecipe } from '../recipe-studio'
import { currentRole } from '../roles'
import { buildAiContext } from '../ai-workbench-context'
import { listConversations, getConversation, createConversation, saveConversation } from '../ai-workbench-sessions'
import { temporaryRecommendation } from '../recommendation-preferences'
import { withGuestCredential } from '../guest-plan'
import AiDock from './AiDock.vue'
import BlockRenderer from './ai-workbench/BlockRenderer.vue'
import RecipePlanPicker from './ai-workbench/RecipePlanPicker.vue'
const props = defineProps({ page: { type: String, required: true }, search: { type: String, default: '' }, selectedDate: { type: String, default: '' }, category: { type: String, default: '' }, disabled: { type: Boolean, default: false } })
const open = ref(false), focused = ref(false), draft = ref(''), sending = ref(false), error = ref(''), messages = ref([]), conversationId = ref(''), selectedRecipe = ref(null)
const promptMap = {
  home: ['下一餐吃什么？', '今天还需要补充什么？', '帮我调整晚餐'],
  plan: ['调整这顿饭', '优化今天的搭配', '安排接下来一周'],
  plaza: ['推荐类似菜谱', '用冰箱食材改一下', '帮我创造一道新菜'],
  pantry: ['这些食材能做什么？', '帮我消耗库存', '还要买什么？'],
  personal: ['分析近期饮食', '看看我的目标', '给我新的饮食方案'],
}
const names = { home: '今日', plan: '计划', plaza: '美食广场', pantry: '冰箱', personal: '我的' }
const hints = computed(() => promptMap[props.page] || promptMap.home)
const pageName = computed(() => names[props.page] || '当前页面')
const recentMessages = computed(() => messages.value.slice(-6))
const id = type => `${type}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`
function visibleBlocks(message) { return Array.isArray(message.blocks) ? message.blocks.filter(block => block.type !== 'recipe_discovery' && block.type !== 'action_confirmation') : [{ type: 'text', content: message.content }] }
let owner = currentRole().id
let sequence = 0
function syncRole() {
  if (owner === currentRole().id) return
  owner = currentRole().id
  sequence++
  sending.value = false
  selectedRecipe.value = null
  messages.value = []
  conversationId.value = draft.value = error.value = ''
  close()
}
function load() {
  syncRole()
  const current = listConversations()[0] || createConversation({ title: '新的饮食对话' })
  conversationId.value = current.id
  messages.value = getConversation(current.id)?.messages || []
}
function persist() {
  const conversation = getConversation(conversationId.value)
  if (!conversation) throw new Error('对话已失效，请重新打开')
  conversation.messages = messages.value
  if (conversation.title === '新的饮食对话') conversation.title = messages.value.find(message => message.role === 'user')?.content?.slice(0, 30) || conversation.title
  return saveConversation(conversation).version
}
const xgHost=ref(null)
// #ifdef H5
// Uni-view wraps its @keydown payload; use the actual bubbling DOM event from this component only.
function nativeKey(e){
  if(e.isComposing||e.keyCode===229)return
  const host=xgHost.value?.$el||xgHost.value
  if(!host||!host.contains(e.target))return
  const dialog=open.value&&host.querySelector('.ai-panel')
  if(dialog&&e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return}
  if(dialog&&e.key==='Tab'){
    const buttons=Array.from(dialog.querySelectorAll('[data-xg-kb]:not([tabindex="-1"]),input:not([disabled]),textarea:not([disabled]),a[href]')).filter(el=>el.getClientRects().length&&!el.hasAttribute('disabled'))
    if(buttons.length){
      const first=buttons[0],last=buttons[buttons.length-1],current=document.activeElement
      if(e.shiftKey?(current===first||!dialog.contains(current)):(current===last||!dialog.contains(current))){e.preventDefault();(e.shiftKey?last:first).focus({preventScroll:true});return}
    }
  }
  xgActivateKey(e)
}
watch(xgHost,(node,_old,onCleanup)=>{
  const el=node?.$el||node
  if(!el?.addEventListener)return
  el.addEventListener('keydown',nativeKey)
  onCleanup(()=>el.removeEventListener('keydown',nativeKey))
},{flush:'post'})
// #endif
function focusWithin(selector){
// #ifdef H5
nextTick(()=>{const el=xgHost.value?.$el||xgHost.value;el?.querySelector?.(selector)?.focus?.({preventScroll:true})})
// #endif
}
const xgStill=ref(false),greeting=ref(true)
let greetingTimer
onBeforeUnmount(()=>clearTimeout(greetingTimer))
function show() { clearTimeout(greetingTimer);greeting.value=true;greetingTimer=setTimeout(()=>{greeting.value=false},2400);try { load(); error.value = ''; open.value = true } catch (e) { error.value = e.message || '对话暂时不可用'; open.value = true } focusWithin('.icon-btn') }
function close() { const wasOpen=open.value;open.value=false;focused.value=false;if(wasOpen)focusWithin('.ai-float') }
function expand() { if (sending.value) { uni.showToast({title:'请等当前回复完成',icon:'none'}); return } close(); go('ai-workbench') }
function chooseRecipe(recipe) { if (Number.isInteger(recipe?.id)) selectedRecipe.value = recipe }
function chooseCombo(recipes) { if (Array.isArray(recipes) && recipes.length > 1) selectedRecipe.value = { title: '整餐搭配', recipes } }
let savingQuickDraft = false
async function persistQuickDraft(d, action) {
  if (!d || savingQuickDraft || sending.value) return
  if(Number.isSafeInteger(d.xgLocalRecipeId)&&d.xgLocalRecipeId>0){
    if(action==='plan'){chooseRecipe({id:d.xgLocalRecipeId,title:d.title,servings:d.servings});toast('请选择日期和餐次')}
    else {close();go('detail?id='+d.xgLocalRecipeId+'&servings='+d.servings)}
    return
  }
  savingQuickDraft=true
  const roleId=currentRole().id,chatId=conversationId.value
  try {
    const alreadySaved=d.xgSavedOwner===roleId && Number.isSafeInteger(d.xgSavedId) && d.xgSavedId>0
    const saved=alreadySaved?{id:d.xgSavedId,recipe:d}:await saveRecipe({...d,source:d.source||'AI_GENERATED'})
    if(currentRole().id!==roleId || chatId!==conversationId.value || !Number.isSafeInteger(saved?.id) || saved.id<=0)return
    if(!alreadySaved) {d.xgSavedOwner=roleId;d.xgSavedId=saved.id;try{persist()}catch{toast('菜谱已保存，请在我的原创菜谱查看。')}}
    if(action==='plan'){chooseRecipe({id:saved.id,title:saved.recipe?.title||d.title,servings:saved.recipe?.servings||d.servings||2});toast('已存入我的原创菜谱，请选择日期和餐次')}
    else {close();if(action==='edit')uni.navigateTo({url:'/pages/recipe-studio?mode=ai&id='+saved.id});else go('detail?id='+saved.id)}
  } catch(e) { error.value=String(e?.message||'保存菜谱失败，请重试。').slice(0,130) } finally { savingQuickDraft=false }
}
function openQuickDraft(d,action){return persistQuickDraft(d,action)}
function selectQuickDraft(d){return persistQuickDraft(d,'plan')}
function sendDraft() { send(draft.value) }
async function send(raw) {
  const text = String(raw || '').trim().slice(0, 500)
  if (!text || sending.value) return
  if (!conversationId.value) load()
  if (messages.value.length >= 78) { error.value = '这段对话已满，请进入完整工作台新建对话。'; return }
  const activeConversation = conversationId.value
  const ticket = ++sequence
  let savedVersion
  function canAppend() {
    return ticket === sequence && owner === currentRole().id && activeConversation === conversationId.value &&
      getConversation(activeConversation)?.version === savedVersion
  }
  const history = messages.value.slice(-12).map(message=>kitchenHistoryTurn(message,text)).filter(message=>message.content)
  messages.value.push({ id: id('user'), role: 'user', content: text, createdAt: new Date().toISOString() })
  draft.value = ''; error.value = ''; sending.value = true
  try {
    savedVersion = persist()
    const context = buildAiContext()
    const directRecipe=explicitDraftQuery(text)
    let result
    if(directRecipe) { result={source:'RULE_FALLBACK',blocks:[{type:'recipe_discovery',data:{query:directRecipe}}]} }
    else { ({ result } = await withGuestCredential(true, token => api('/ai/workbench', {
      message: text, history, context, temporaryRecommendation: temporaryRecommendation(),
      pageContext: { page: props.page, search: props.search?.slice(0, 40) || null,
        selectedDate: props.selectedDate || null, category: props.category || null },
    }, { headers: { Authorization: `Bearer ${token}`, 'X-Shiguang-Features': 'recipe-discovery' } }))) }
    if (!canAppend()) return
    const discovery = result.blocks?.find(block => block.type === 'recipe_discovery')
    let blocks = (result.blocks || []).filter(block => block.type !== 'recipe_discovery')
    let replySource=result.source
    if(discovery) {
      const query=String(discovery.data?.query||'').trim().slice(0,120)
      if(query) {
        try {
          const prepared=await composeKitchenDraft(query,context,text)
          if(!canAppend()) return
          blocks=prepared; replySource=kitchenReplySource(prepared)
        } catch(e) {
          if(!canAppend()) return
          blocks=[{type:'text',content:kitchenGenerationFailure(e)}]; replySource='RULE_FALLBACK'
        }
      }
    } else { blocks=kitchenContextBlocks(result,blocks,text) }
    const content = blocks.filter(block => block.type === 'text').map(block => block.content).join('\n') || result.content || '已找到一些建议，展开工作台查看。'
    messages.value.push({ id: id('assistant'), role: 'assistant', content, blocks, source: replySource, createdAt: new Date().toISOString() })
    persist()
  } catch (e) {
    if (ticket !== sequence || owner !== currentRole().id) return
    const content = e.message || 'AI 暂时没有回应'
    try {
      if (!savedVersion) { error.value = content; return }
      if (!canAppend()) return
      if (messages.value[messages.value.length - 1]?.role === 'assistant') { error.value = content; return }
      messages.value.push({ id: id('assistant'), role: 'assistant', content, blocks: [{ type: 'text', content }], createdAt: new Date().toISOString() })
      persist()
    } catch { error.value = '未能保存这次对话，请检查本机存储空间。' }
  } finally {
    if (ticket === sequence) sending.value = false
  }
}
onShow(() => { syncRole(); if (open.value) { try { load() } catch { /* show current panel */ } } })
</script>
<style scoped>
.ai-mask{position:fixed;inset:0;z-index:20;background:rgba(33,37,27,.36);display:flex;align-items:end}.ai-panel{width:100%;max-height:80vh;display:flex;flex-direction:column;box-sizing:border-box;padding:24rpx 25rpx calc(24rpx + env(safe-area-inset-bottom));border-radius:30rpx 30rpx 0 0;background:#fffaf2;animation:rise 240ms ease-out}.panel-top{display:flex;align-items:center;justify-content:space-between}.panel-title{font-size:32rpx;font-weight:700;color:#35583d}.panel-sub{display:block;font-size:22rpx;color:#748472}.icon-btn{margin:0;background:transparent;color:#6b7568;font-size:36rpx}.suggestions{display:flex;gap:10rpx;overflow-x:auto;padding:18rpx 0}.suggestion{flex:none;margin:0;padding:9rpx 14rpx;border-radius:99rpx;background:#eaf1e5;color:#456b4d;font-size:22rpx}.quick-history{height:38vh;min-height:160rpx;background:#f8f7ee;border-radius:20rpx;padding:12rpx;box-sizing:border-box}.quick-message{max-width:92%;padding:15rpx 17rpx;margin:10rpx 0;border-radius:15rpx;font-size:25rpx;line-height:1.5;white-space:pre-wrap}.quick-message.user{margin-left:auto;background:#dfe9d9}.quick-message.assistant{background:white}.quick-error{color:#9a4d36;font-size:23rpx;padding:7rpx}.composer{display:flex;gap:10rpx;margin-top:15rpx}.composer input{flex:1;height:72rpx;box-sizing:border-box;background:white;border:1px solid #d9e4d7;border-radius:14rpx;padding:0 16rpx;font-size:24rpx}.composer button{margin:0;padding:0 23rpx;background:#5e8967;color:white;border-radius:14rpx;font-size:24rpx}.expand{margin:12rpx 0 0;padding:8rpx;background:transparent;color:#527c5b;font-size:23rpx}@keyframes rise{from{transform:translateY(28rpx);opacity:.7}to{transform:translateY(0);opacity:1}}@media(prefers-reduced-motion:reduce){.ai-panel{animation:none}}
.ai-mask{z-index:1001;top:0;bottom:0;left:0;right:0;align-items:flex-end}.ai-backdrop{position:absolute;top:0;bottom:0;left:0;right:0}.ai-panel{position:relative;z-index:1}.quick-history.empty{height:22vh}.quick-empty{padding:28rpx 14rpx;color:#728372;font-size:24rpx;line-height:1.6}
.xg-identity{display:flex;align-items:center;gap:9px;min-width:0}.ai-panel{overflow-y:auto}.quick-history{flex-shrink:1;min-height:64px}.suggestions,.composer,.expand,.panel-top{flex-shrink:0}
</style>
