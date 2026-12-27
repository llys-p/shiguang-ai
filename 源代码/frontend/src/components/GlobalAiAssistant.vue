<template>
  <view v-if="!disabled" class="global-ai">
    <AiDock v-if="!open && !focused" @ask="show" />
    <view v-if="open && !selectedRecipe" class="ai-mask">
      <view class="ai-backdrop" @click="close" />
      <view class="ai-panel">
        <view class="panel-top"><view><text class="panel-title">食光助手</text><text class="panel-sub">{{ pageName }} · 当前角色</text></view><button class="icon-btn" aria-label="关闭" @click="close">×</button></view>
        <view class="suggestions"><button v-for="hint in hints" :key="hint" class="suggestion" :disabled="sending" @click="send(hint)">{{ hint }}</button></view>
        <scroll-view class="quick-history" :class="{ empty: !recentMessages.length }" scroll-y :scroll-into-view="'quick-end'">
          <view v-if="!recentMessages.length" class="quick-empty">说说你想吃什么，我会参考当前页面和你的饮食资料。</view>
          <view v-for="message in recentMessages" :key="message.id" class="quick-message" :class="message.role">
            <view v-if="message.role === 'user'">{{ message.content }}</view>
            <BlockRenderer v-else :blocks="visibleBlocks(message)" @recipe-select="chooseRecipe" @recipe-combo-select="chooseCombo" />
          </view>
          <view v-if="sending" class="quick-message assistant">正在整理建议…</view>
          <view id="quick-end" />
        </scroll-view>
        <view v-if="error" class="quick-error">{{ error }}</view>
        <view class="composer"><input v-model="draft" :disabled="sending" placeholder="想吃什么？直接告诉我" confirm-type="send" @focus="focused = true" @blur="focused = false" @confirm="sendDraft" /><button :disabled="sending || !draft.trim()" @click="sendDraft">发送</button></view>
        <button class="expand" @click="expand">展开完整 AI 工作台 ›</button>
      </view>
    </view>
    <RecipePlanPicker v-if="selectedRecipe" :recipe="selectedRecipe" @close="selectedRecipe = null" @added="selectedRecipe = null" />
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { api, go } from '../kitchen'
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
function show() { try { load(); error.value = ''; open.value = true } catch (e) { error.value = e.message || '对话暂时不可用'; open.value = true } }
function close() { open.value = false; focused.value = false }
function expand() { if (sending.value) { uni.showToast({title:'请等当前回复完成',icon:'none'}); return } close(); go('ai-workbench') }
function chooseRecipe(recipe) { if (Number.isInteger(recipe?.id)) selectedRecipe.value = recipe }
function chooseCombo(recipes) { if (Array.isArray(recipes) && recipes.length > 1) selectedRecipe.value = { title: '整餐搭配', recipes } }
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
  const history = messages.value.slice(-12).map(message => ({ role: message.role,
    content: String(message.content || '').slice(0, 1000) })).filter(message => message.content)
  messages.value.push({ id: id('user'), role: 'user', content: text, createdAt: new Date().toISOString() })
  draft.value = ''; error.value = ''; sending.value = true
  try {
    savedVersion = persist()
    const context = buildAiContext()
    const { result } = await withGuestCredential(true, token => api('/ai/workbench', {
      message: text, history, context, temporaryRecommendation: temporaryRecommendation(),
      pageContext: { page: props.page, search: props.search?.slice(0, 40) || null,
        selectedDate: props.selectedDate || null, category: props.category || null },
    }, { headers: { Authorization: `Bearer ${token}`, 'X-Shiguang-Features': 'recipe-discovery' } }))
    if (!canAppend()) return
    const discovery = result.blocks?.find(block => block.type === 'recipe_discovery')
    const blocks = (result.blocks || []).filter(block => block.type !== 'recipe_discovery')
    if (discovery) {
      const query = String(discovery.data?.query || '').trim().slice(0, 60)
      if (query) { uni.setStorageSync('sg.aiRecipeQuery', query); uni.setStorageSync('sg.aiHandoff', text) }
      blocks.push({ type: 'text', content: '我能继续搜索并生成这道菜的做法，请展开完整工作台继续。' })
    }
    const content = blocks.filter(block => block.type === 'text').map(block => block.content).join('\n') || result.content || '已找到一些建议，展开工作台查看。'
    messages.value.push({ id: id('assistant'), role: 'assistant', content, blocks, source: result.source, createdAt: new Date().toISOString() })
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
</style>
