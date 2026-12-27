<template>
  <view class="workbench">
    <view class="topbar">
      <view class="top-identity"><button class="back" aria-label="返回" @click="returnToSource">‹</button><view class="identity-copy"><view class="brand"><XiaoguangAvatar :pose="sending || photoBusy?'think':loadError || photoError?'care':savedGlow?'happy':'idle'" :size="33" :still="xgStill" /> 小光</view><button class="role-line" @click="go('roles')">正在陪伴 {{ role.avatar }} {{ role.name }} · 切换角色</button></view></view>
      <view class="top-actions"><button class="history-trigger" @click="go('recommendation-preferences')">推荐偏好</button><button class="round" aria-label="新建对话" @click="newConversation">＋</button><button class="history-trigger" @click="historyOpen = true">历史</button></view>
    </view>

    <view class="privacy">
      <button class="privacy-toggle" :aria-expanded="privacyOpen" @click="privacyOpen = !privacyOpen"><text>隐私说明</text>{{ privacyOpen ? '收起' : '›' }}</button>
      <view v-if="privacyOpen">启用 AI 后，当前角色的身体资料、目标、偏好、饮食和运动记录、库存、留餐、口味摘要、计划与近期对话会发送给所选模型。本地推荐无需连接模型。</view>
    </view>
    <view class="mode-tabs"><button :class="{ active: !localMode }" @click="localMode = false">AI 推荐与对话</button><button :class="{ active: localMode }" @click="showLocal">本地推荐</button></view>
    <view v-if="loadError" class="notice error">{{ loadError }}</view>

    <scroll-view v-if="localMode" class="local-panel" scroll-y>
      <LeftoverChoice />
      <view class="local-heading">先用冰箱里的食材找一餐</view>
      <view class="local-copy">按人数、厨具和忌口筛选。</view>
      <button class="local-adjust" @click="go('select?pantry=1')">调整食材、人数和口味　›</button>
      <view v-if="localLoading" class="notice">正在匹配本地菜谱…</view>
      <view v-else-if="localError" class="notice error">{{ localError }}<button class="small" @click="loadLocal">重试</button></view>
      <RecipeRecommendations v-else-if="localRecipes.length" grid :block="{ recipes: localRecipes }" @select="selectRecipe" />
      <view v-else class="notice">先往冰箱加点食材，或手动选几样。</view>
    </scroll-view>

    <scroll-view v-show="!localMode" class="conversation" scroll-y :scroll-top="conversationScrollTop" :scroll-into-view="bottomId" :scroll-with-animation="true">
      <view v-if="!messages.length" class="welcome"><view class="ask-hero">
          <image class="ask-photo" src="/static/recipe-images/1.jpg" mode="aspectFill" />
          <view class="ask-caption">
            <view class="welcome-title"><XiaoguangAvatar pose="wave" :size="59" :still="xgStill" /> 今天想怎么照顾自己？</view>
            <view class="welcome-copy">告诉我想吃什么，或者让我翻翻冰箱。</view>
          </view>
        </view>
        <view v-if="!draft.trim()" class="ask-list">
          <view class="ask-label">试试这样问 · 点选后可编辑</view>
          <button v-for="idea in ideas" :key="idea.title" class="ask-idea" :disabled="sending || photoBusy" @click="draft = idea.prompt">
            <image v-if="idea.photo" class="ask-thumb" :src="idea.photo" mode="aspectFill" /><view v-else class="ask-thumb idea-letter">{{idea.title.slice(0,1)}}</view>
            <view class="ask-text">{{ idea.title }}<view class="ask-sub">{{ idea.subtitle }}</view></view>
            <text class="ask-arrow">↗</text>
          </button>
        </view></view>
      <view v-for="message in messages" :id="message.id" :key="message.id" class="message-row" :class="[message.role, { 'with-recipes': hasRecipeGrid(message) }]">
        <view v-if="message.role === 'assistant'" class="avatar assistant-avatar"><XiaoguangAvatar :pose="message.xgFailure || message.error?'care':'happy'" :size="27" still /></view>
        <view class="bubble-wrap"><view v-if="message.role === 'assistant'" class="assistant-byline"><text>小光</text><text v-if="message.source" class="source" :class="message.source === 'AI' ? 'ai' : 'rule'">{{ message.source === 'AI' ? 'AI 建议' : '规则建议' }}</text></view>
          <view class="bubble" :class="message.role"><textarea v-if="message.role === 'user' && editingId === message.id" v-model="editingText" class="edit-input" :maxlength="500" :auto-height="true" /><text v-else-if="message.role === 'user'">{{ message.content }}</text><template v-else><BlockRenderer :blocks="message.blocks" @confirm="confirmAction" @cancel="dismissProfileChange" @recipe-select="selectRecipe" @recipe-combo-select="selectCombo" @recipe-draft-open="openRecipeDraft" @recipe-draft-select="selectRecipeDraft" /><view v-if="message.photoFoods?.length" class="photo-foods"><view v-if="!message.photoApplied" v-for="(food, index) in message.photoFoods" :key="index" class="photo-food"><input v-model="food.name" maxlength="40" placeholder="食材名" /><input v-model="food.grams" type="number" placeholder="克数" /><text>克</text></view><button v-if="!message.photoApplied" class="photo-apply" @click="applyChatPhoto(message)">确认放进冰箱</button><button class="photo-ask" @click="askFromPhoto(message)">用这些食材推荐一餐</button></view></template></view>
          <LeftoverChoice v-if="message.id === savedMessageId" />
          <view class="message-tools"><template v-if="message.role === 'user'"><button v-if="editingId === message.id" class="message-tool" :disabled="sending" @click="saveEdit(message)">重新生成</button><button v-if="editingId === message.id" class="message-tool" @click="cancelEdit">取消</button><button v-else class="message-tool" :disabled="sending" @click="beginEdit(message)">编辑</button></template><template v-else><button class="message-tool" :disabled="sending" @click="regenerate(message)">重新生成</button><button class="message-tool" :disabled="sending" @click="branchFrom(message)">分支</button></template></view>
          <view v-if="message.error" class="message-error">{{ message.error }}</view>
        </view>
        <view v-if="message.role === 'user'" class="avatar user-avatar">{{ role.avatar }}</view>
      </view>
      <view v-if="sending" id="thinking" class="message-row assistant"><view class="avatar assistant-avatar"><XiaoguangAvatar pose="think" :size="28" :still="xgStill" /></view><view class="thinking"><text class="pulse" /><text class="pulse" /><text class="pulse" /> 小光在想…</view></view>
      <view id="conversation-end" class="end-spacer" />
    </scroll-view>

    <view v-show="!localMode" class="composer"><view v-if="draftKitchenMatch && !sending" class="atlas-intent"><text>广场已有这道菜</text><button class="small" @click="openDraftRecipe">{{draftKitchenMatch.title}} ›</button></view><view class="quick"><button v-for="prompt in quickPrompts" :key="prompt" class="quick-item" :disabled="sending" @click="send(prompt)">{{ prompt }}</button></view><view v-if="photoError" class="notice error">{{ photoError }}<button v-if="photoNeedsSetup" class="small" @click="go('api-settings')">去连接 AI</button></view><view class="input-row"><button class="photo-button" :disabled="sending || photoBusy" aria-label="发送食材照片" @click="sendPhoto">{{ photoBusy ? '…' : '📷' }}</button><textarea v-model="draft" class="input" :maxlength="500" :auto-height="true" :disabled="sending || photoBusy" placeholder="问个做菜问题，或者和小光聊聊" confirm-type="send" @confirm="sendDraft" /><button class="send" :disabled="sending || photoBusy || !draft.trim()" @click="sendDraft">{{ sending ? '…' : '发送' }}</button></view></view>

    <!-- #ifdef H5 -->
    <aside v-if="desktop" class="sg-ai-context" aria-label="AI 饮食工作台侧面板">
      <section class="sg-ai-context-card">
        <div class="sg-board-heading"><h2>本次饮食上下文</h2></div>
        <div class="sg-ai-user"><strong>{{ role.avatar }} {{ role.name }}</strong><button @click="go('roles')">切换角色 ›</button></div>
        <div class="sg-ai-stat"><span>现有食材</span><b>{{ desktopSnapshot ? desktopSnapshot.count+' 种' : '待读取' }}</b><button @click="go('pantry')">查看 ›</button></div>
        <div v-if="desktopSnapshot?.due.length" class="sg-ai-due">{{ desktopSnapshot.due.length }} 种食材需要核对标注日期</div>
        <div class="sg-ai-stat"><span>推荐偏好</span><button @click="go('recommendation-preferences')">调整 ›</button></div>
        <div class="sg-ai-stat"><span>AI 连接</span><button @click="go('api-settings')">{{ aiConfigured ? '已配置 · 设置' : '未配置 · 设置' }} ›</button></div>
        <button class="sg-ai-local" @click="localMode ? (localMode=false) : showLocal()">{{ localMode ? '切换回 AI 对话' : '无需模型，查看本地推荐' }} ›</button>
      </section>
      <section class="sg-ai-context-card">
        <div class="sg-board-heading"><h2>常用任务</h2><span>先填入，确认后发送</span></div>
        <button v-for="prompt in quickPrompts" :key="prompt" class="sg-ai-task" :disabled="sending || photoBusy" @click="prepareDesktopPrompt(prompt)"><span>{{ prompt }}</span><b>↗</b></button>
      </section>
      <section class="sg-ai-context-card sg-ai-conversations">
        <div class="sg-board-heading"><h2>最近对话</h2><button :disabled="sending || photoBusy" @click="historyOpen=true;localMode=false">管理 ›</button></div>
        <button class="sg-ai-new" :disabled="sending || photoBusy" @click="startDesktopConversation">＋ 开始新对话</button>
        <button v-for="item in conversations.slice(0,8)" :key="item.id" class="sg-ai-recent" :class="{active:item.id===conversationId}" :disabled="sending || photoBusy" @click="switchDesktopConversation(item.id)">
          <strong>{{ item.title }}</strong><small>{{ formatTime(item.updatedAt) }}</small>
        </button>
        <div v-if="!conversations.length" class="meta">这里会显示当前角色的本机对话。</div>
      </section>
    </aside>
    <!-- #endif -->
    <view v-if="!localMode && historyOpen" class="history-mask" @click.self="historyOpen = false"><view class="history-panel"><view class="history-head"><view><text class="history-title">对话历史</text><text class="history-sub">仅保存在当前角色的设备上</text></view><button class="close" @click="historyOpen = false">×</button></view><view v-if="conversations.length" class="history-list"><view v-for="item in conversations" :key="item.id" class="history-item" :class="{ active: item.id === conversationId }"><button class="history-open" @click="openConversation(item.id)"><view class="history-name">{{ item.title }}</view><view class="history-date">{{ formatTime(item.updatedAt) }}</view></button><button class="history-delete" @click="removeConversation(item.id)">删除</button></view></view><view v-else class="no-history">还没有历史对话。</view><button class="new-history" @click="newConversation">开始新对话</button></view></view>
    <RecipePlanPicker v-if="selectedRecipe" :recipe="selectedRecipe" @close="selectedRecipe = null" @added="recipeAdded" />
  </view>
</template>

<script setup>
// #ifdef H5
import { useDesktopWorkspace, inventoryOverview } from '../desktop-context'
// #endif
import { tasteProfile } from '../meal-advice'
import { atlasIntent } from '../atlas-recipes'
import LeftoverChoice from '../components/LeftoverChoice.vue'
import { computed, nextTick, ref, onBeforeUnmount } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import XiaoguangAvatar from '../components/XiaoguangAvatar.vue'
import { loadXg } from '../xiaoguang'
import BlockRenderer from '../components/ai-workbench/BlockRenderer.vue'
import RecipeRecommendations from '../components/ai-workbench/RecipeRecommendations.vue'
import RecipePlanPicker from '../components/ai-workbench/RecipePlanPicker.vue'
import { api, toast, go, getProfile } from '../kitchen'
import { readHousehold, stockSignals } from '../household'
import { currentRole, roleStorageKey } from '../roles'
import { saveRecipe } from '../recipe-studio'
import { explicitDraftQuery, composeKitchenDraft, kitchenGenerationFailure, kitchenContextBlocks, kitchenHistoryTurn, kitchenReplySource } from '../kitchen-dialogue'
import { hasAiKey } from '../ai-settings'
import { buildAiContext, buildWorkbenchContext, contextHash } from '../ai-workbench-context'
import { energyInput, actualFoods } from '../energy'
import { selfReportedTrend } from '../health-trends'
import { readTargetAdjustment } from '../target-adjustment'
import { todayDate, getPlanEntries, shiftPlanDate } from '../meal-plan'
import { effectiveGoal } from '../goal-periods'
import { readActualMeals } from '../progress'
import { readWellness } from '../wellness'
import { listConversations, getConversation, createConversation, saveConversation, editMessage, regenerateAssistant, branchConversation, deleteConversation } from '../ai-workbench-sessions'
import { discoverProfileChange } from '../ai-workbench-profile'
import { createActionProposal, normalizeBackendProposal, executeAction } from '../ai-workbench-actions'
import { removeGuestPlan, persistLocalBuiltinPlan, withGuestCredential } from '../guest-plan'
import { rememberFromText } from '../ai-memory'
import { temporaryRecommendation, previewRecommendationPreference } from '../recommendation-preferences'
import { recentViews } from '../plaza'
import { pickPhoto, recognizePhoto } from '../photo-intake'
import { addPantryGrams } from '../household'


function hasRecipeGrid(message) { return message.role === 'assistant' && message.blocks?.some(block => ['recipe_recommendation', 'meal_combo', 'recipe_comparison'].includes(block.type) && block.recipes?.length > 1) }
const role = ref({ name: '我', avatar: '🌿' }), messages = ref([]), conversations = ref([]), conversationId = ref('')
const ideas = [
  { title: '用现有食材搭一餐', subtitle: '翻翻冰箱，优先用掉快过期的菜', photo: '', prompt: '用冰箱里的食材帮我搭一餐，优先用快过期的食材。' },
  { title: '猜猜我的口味', subtitle: '从最近的饮食记录里找灵感', photo: '', prompt: '根据我最近的饮食记录和反馈，我喜欢哪些口味？推荐一道没试过的菜。' },
  { title: '训练后怎么吃？', subtitle: '结合今天的摄入，安排下一餐', photo: '/static/recipe-images/8.jpg', prompt: '结合我今天的摄入和饮食目标，推荐一顿训练后的餐食。' }
]
const draft = ref(''), sending = ref(false), historyOpen = ref(false), loadError = ref(''), bottomId = ref('conversation-end'), conversationScrollTop = ref(0), editingId = ref(''), editingText = ref(''), loadedRoleId = ref('')
const localMode = ref(false), localRecipes = ref([]), localLoading = ref(false), localError = ref(''), selectedRecipe = ref(null)
const privacyOpen = ref(false)
function openDraftRecipe(){const card=draftKitchenMatch.value;if(card)go('detail?id='+card.id)}
const draftKitchenMatch=computed(()=>atlasIntent(draft.value))
const pendingRecipeQuery = ref(''), draftBusy = ref(false)
const photoBusy = ref(false), photoError = ref(''), photoNeedsSetup = ref(false)

const quickPrompts = ['炒青菜为什么容易出水？','我今天有点累，陪我聊聊','安排明天三餐','安排未来七天饮食计划','推荐高蛋白晚餐','优先用冰箱食材','看看我今天吃得如何']
const conversation = computed(() => conversations.value.find(item => item.id === conversationId.value))

function safeText(value, max = 2400) { return typeof value === 'string' ? value.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max) : '' }
function makeId(prefix) { return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8) }
function persisted() { return conversations.value }
function save() { try { const item = conversation.value; if (item) saveConversation({ ...item, messages: messages.value.map(message => ({ ...message, content: safeText(message.content || blocksToContent(message.blocks), 20000), createdAt: message.createdAt || new Date().toISOString() })) }); conversations.value = listConversations() } catch { loadError.value = '当前对话未能保存到本机。请检查设备空间；离开页面可能丢失本次内容。' } }
function load() {
  try { const nextRole = currentRole(); const switched = loadedRoleId.value && loadedRoleId.value !== nextRole.id; role.value = nextRole; conversations.value = listConversations(); const active = !switched && conversationId.value && conversations.value.some(item => item.id === conversationId.value) ? conversationId.value : conversations.value[0]?.id; if (active) openConversation(active, false); else newConversation(false); loadedRoleId.value = nextRole.id; loadError.value = '' }
  catch (e) { loadError.value = (e.message || '无法读取本机对话。') + ' 请清理本机异常对话数据后重试。'; conversations.value = []; conversationId.value = ''; messages.value = [] }
}
function newConversation(close = true) { try { if (conversations.value.length >= 20) throw new Error('已保存 20 个对话。请先删除不需要的历史对话，再新建。'); const item = createConversation({ title: '新的饮食对话' }); conversations.value = listConversations(); conversationId.value = item.id; messages.value = []; if (close) historyOpen.value = false; scrollEnd() } catch (e) { loadError.value = safeText(e?.message, 120) || '无法新建本机对话。'; historyOpen.value = false; toast(loadError.value) } }
function openConversation(id, close = true) { const item = getConversation(id); if (!item) return; conversationId.value = item.id; messages.value = item.messages || []; if (close) historyOpen.value = false; scrollEnd() }
function blocksToContent(blocks) { return Array.isArray(blocks) ? blocks.filter(x => x?.type === 'text' || x?.type === 'suggestion').map(x => safeText(x.content, 2400)).filter(Boolean).join('\n') : '' }
function updateConversation() { const item = conversation.value; if (!item) return; item.messages = messages.value; const first = messages.value.find(x => x.role === 'user'); if (first) item.title = safeText(first.content, 26); save() }
function scrollEnd() { nextTick(() => { conversationScrollTop.value += 100000; bottomId.value = 'conversation-end' }) }
function parseInline(content) {
  const text = safeText(content); if (!text) return []
  const blocks = [], tag = /\[(建议|分析)\]([\s\S]{1,1200}?)\[\/\1\]/g; let at = 0, match
  while ((match = tag.exec(text))) { const before = text.slice(at, match.index).trim(); if (before) blocks.push({ type: 'text', content: before }); blocks.push(match[1] === '建议' ? { type: 'suggestion', content: safeText(match[2], 1200) } : { type: 'reasoning_summary', title: '推荐分析', content: safeText(match[2], 1200).split(/\n|；/).map(x => x.trim()).filter(Boolean).slice(0, 12), collapsible: true }); at = tag.lastIndex }
  const tail = text.slice(at).trim(); if (tail) blocks.push({ type: 'text', content: tail }); return blocks
}
function normalizeBlocks(result) {
  const raw = Array.isArray(result?.blocks) ? result.blocks : []
  const blocks = raw.filter(x => x && typeof x === 'object' && typeof x.type === 'string').map(block => {
    if (block.type === 'text' || block.type === 'suggestion') return { type: block.type, content: safeText(block.content) }
    if (block.type === 'reasoning_summary') { const lines = Array.isArray(block.content) ? block.content : block.reasoning; return { type: block.type, title: safeText(block.title, 80), content: Array.isArray(lines) ? lines.map(x => safeText(x, 260)).filter(Boolean).slice(0, 12) : [] } }
    if (block.type === 'meal_plan_preview') return { type: block.type, entries: Array.isArray(block.entries) ? block.entries : Array.isArray(block.data) ? block.data : [], change: block.data && !Array.isArray(block.data) && typeof block.data === 'object' ? block.data : null, title: safeText(block.title, 80) || '计划草案' }
    if (block.type === 'shopping_list') return { type: block.type, items: Array.isArray(block.items) ? block.items : Array.isArray(block.data) ? block.data : [], title: safeText(block.title, 80) || '预计采购缺口' }
    return block
  }).filter(x => x.type !== 'text' || x.content)
  return blocks.length ? blocks : parseInline(result?.content || '')
}
function bindActionProposals(blocks) {
  return blocks.map(block => {
    if (block.type !== 'action_confirmation' || !block.proposal) return block
    try { return { ...block, proposal: normalizeBackendProposal(block.proposal) } }
    catch (e) { return { ...block, proposal: { ...block.proposal, status: 'failed', error: safeText(e?.message, 100) } } }
  })
}
function historyForApi(question) { return messages.value.slice(-12).map(m=>kitchenHistoryTurn(m,question)).filter(x=>x.content) }
const hasLeftover = memory => memory?.source==='leftover'
const showSavedMeal = computed(()=>{
  const question = [...messages.value].reverse().find(m=>m.role==='user')?.content || ''
  return /下一餐|下顿|下一顿|吃什么|吃啥|剩菜|留餐|怎么搭配|推荐.*餐|这顿|这餐/.test(question) && !/(不要|不想|不吃|不用|不要用|别用).{0,5}(剩菜|留餐)/.test(question)
})
const savedMessageId = computed(()=>{
  const last = messages.value[messages.value.length-1]
  return showSavedMeal.value && last?.role==='assistant' && last.contextSnapshot?.memories?.some(hasLeftover) ? last.id : null
})
function requestContext() {
  const context = buildAiContext()
  if (!showSavedMeal.value) context.memories = context.memories.filter(m=>!hasLeftover(m))
  const date = todayDate()
  context.energyInput = energyInput(date)
  context.actualFoods = actualFoods(date, getPlanEntries(), readActualMeals(), readWellness().days[date] || { foods: [] })
  context.selfReportedTrend = selfReportedTrend(readWellness(), date)
  const confirmedAdjustment = readTargetAdjustment()
  if (confirmedAdjustment && confirmedAdjustment.goal === context.energyInput.goal)
    context.confirmedTargetAdjustment = confirmedAdjustment
  const wellness = readWellness(), plan = getPlanEntries(), eaten = readActualMeals()
  context.recentActualDays = Array.from({ length: 7 }, (_, i) => {
    const dayDate = shiftPlanDate(date, i - 6), day = wellness.days[dayDate] || { foods: [] }
    return { date: dayDate, foodLogComplete: !!day.foodLogComplete,
      foods: actualFoods(dayDate, plan, eaten, day).slice(0, 100) }
  })
  const last = [...messages.value].reverse().find(message => message.role === 'assistant' &&
    message.blocks?.some(block => ['recipe_recommendation', 'single_recipe', 'meal_combo', 'recipe_comparison'].includes(block.type)))
  const ids = last?.blocks?.filter(block => ['recipe_recommendation', 'single_recipe', 'meal_combo', 'recipe_comparison'].includes(block.type)).flatMap(block => block.recipes || [])
    .map(recipe => recipe?.id).filter(id => Number.isInteger(id) && id > 0).slice(0, 3) || []
  if (ids.length) context.lastRecipeIds = ids
  return context
}
async function send(message, { appendUser = true } = {}) {
  const text = safeText(message, 500); if (!text || sending.value) return
  if (appendUser && messages.value.length >= 79) { const notice = '当前对话接近 80 条消息上限。请新建或分支对话后继续，以保留已有历史。'; loadError.value = notice; toast(notice); return }
  const requestConversationId = conversationId.value
  const requestRoleId = role.value.id
  if (appendUser) { const userMessage = { id: makeId('user'), role: 'user', content: text, createdAt: new Date().toISOString() }; messages.value = [...messages.value, userMessage] }
  draft.value = ''; updateConversation(); sending.value = true; scrollEnd()
  const stillActive = () => conversationId.value === requestConversationId && role.value.id === requestRoleId
  try {
    const directRecipe = pendingRecipeQuery.value || explicitDraftQuery(text)
    if (directRecipe) {
      const dishQuery = directRecipe; pendingRecipeQuery.value = ''
      const context = requestContext()
      let blocks
      try { blocks = await composeKitchenDraft(dishQuery,context,text) } catch (e) { throw new Error(kitchenGenerationFailure(e)) }
      if (!stillActive()) return
      messages.value = [...messages.value, { id: makeId('assistant'), role: 'assistant', content: blocksToContent(blocks), createdAt: new Date().toISOString(), contextSnapshot: context, responseType: 'AI_RECIPE_DRAFT', source: kitchenReplySource(blocks), blocks }]
      updateConversation(); return
    }
    const change = await discoverProfileChange(text)
    if (!stillActive() || currentRole().id !== requestRoleId) return
    if (change) {
      const hash = contextHash(buildWorkbenchContext())
      const pending = messages.value.some(row => row.blocks?.some(block =>
        block.proposal?.type === 'profile_update' && block.proposal.status === 'pending' &&
        block.proposal.contextHash === hash &&
        JSON.stringify(block.proposal.payload) === JSON.stringify(change.payload)))
      const reply = change.reply || (pending ? '上面有一条相同的修改，确认一次就好。' : '要把这条信息记下来吗？')
      const blocks = [{ type: 'text', content: reply }]
      if (!change.reply && !pending) {
        blocks.push({ type: 'action_confirmation', proposal: createActionProposal({ type: 'profile_update', ...change }) })
      }
      messages.value = [...messages.value, { id: makeId('assistant'), role: 'assistant', content: reply,
        createdAt: new Date().toISOString(), source: '', blocks }]
      updateConversation()
      return
    }
    const context = requestContext()
    const recallTaste = /(?:平时|平常|通常|记得|喜欢|偏爱|爱吃|喜好|偏好|口味|常吃)/.test(text) &&
      /(?:喜欢吃什么|爱吃什么|常吃什么|平时吃什么|什么口味|哪些口味|口味偏好|我的口味|饮食偏好)/.test(text) &&
      !/(?:推荐|安排|换一道|怎么做|做法|下一餐|明天|今晚|今天|这顿|帮我选)/.test(text)
    const question = recallTaste ? '根据我之前吃过的食物和主动反馈，回答口味问题。只概括有记录的喜好与不喜欢，区分推测，不列菜单。用户问题：'+text.slice(0,400) : text
    const { result: response } = await withGuestCredential(true, credential => api('/ai/workbench',
      { message: question, history: historyForApi(text).slice(0, -1), context, temporaryRecommendation: temporaryRecommendation() },
      { headers: { Authorization: `Bearer ${credential}`, 'X-Shiguang-Features': 'recipe-discovery' } }))
    if (!stillActive()) return
    const discovery = response?.blocks?.find(block => block?.type === 'recipe_discovery')?.data?.query
    let blocks = bindActionProposals(normalizeBlocks(response)).filter(block => block.type !== 'recipe_discovery')
    let source = response?.source === 'AI' ? 'AI' : 'RULE_FALLBACK'
    let responseType = response?.responseType
    if (recallTaste && (source !== 'AI' || blocks.some(b=>b.content==='我找到了几道菜，点开就能看做法。'))) {
      const notes = context.memories.filter(m=>m.type==='PREFERENCE' || m.source==='meal_history').map(m=>m.content)
      blocks = [{type:'text',content:notes.length ? '从你的反馈和记录来看，'+notes.join('；') : '目前还没有足够的口味记录。你可以在菜谱详情标记喜欢或不喜欢。'}]
      source = 'RULE_FALLBACK'
      responseType = 'CONVERSATION'
    }
    if (typeof discovery === 'string' && discovery.trim()) {
      try {
        const generatedBlocks = await composeKitchenDraft(discovery,context,text)
        if (!stillActive()) return
        blocks = generatedBlocks; source = kitchenReplySource(generatedBlocks); responseType = 'AI_RECIPE_DRAFT'
      } catch (error) {
        if (!stillActive()) return
        blocks = [{type:'text',content:kitchenGenerationFailure(error)}]; source='RULE_FALLBACK'
      }
    } else if (!recallTaste) {
      blocks = kitchenContextBlocks(response,blocks,text)
    }
    if (!blocks.length) throw new Error('食光助手没有返回可展示的建议。')
    try { const learned = rememberFromText(text).created; if (learned.length) blocks.push({ type: 'memory_update', title: '已记住这些信息', data: learned }) } catch { /* 记忆写入失败不影响本轮回复 */ }
    messages.value = [...messages.value, { id: makeId('assistant'), role: 'assistant', content: blocksToContent(blocks), createdAt: new Date().toISOString(), contextSnapshot: context, responseType, source, blocks }]
    updateConversation() }

  catch (e) { if (!stillActive()) return; const reason = safeText(e?.message, 180) || '请稍后重试'; const blocks = [{ type: 'text', content: `这次没有完成：${reason}` }]; messages.value = [...messages.value, { id: makeId('assistant'), role: 'assistant', content: blocksToContent(blocks), createdAt: new Date().toISOString(), source: '', xgFailure:true, blocks }]; updateConversation() }
  finally { sending.value = false; scrollEnd() }
}
function sendDraft() { send(draft.value) }
async function sendPhoto() {
  if (sending.value || photoBusy.value) return
  photoError.value = ''; photoNeedsSetup.value = false
  try {
    const status = await api('/ai/status')
    if (!status?.configured) { photoError.value = '拍照识别需要先连接 AI。'; photoNeedsSetup.value = true; return }
    const path = await pickPhoto(); if (!path) return
    photoBusy.value = true
    const requestConversationId = conversationId.value, requestRoleId = role.value.id
    const result = await recognizePhoto(path, 'lunch', 'PANTRY')
    if (requestConversationId !== conversationId.value || requestRoleId !== currentRole().id) return
    if (messages.value.length > 77) throw new Error('当前对话已满，请新建对话后再发送照片。')
    const names = result.foods.map(food => food.name).join('、')
    messages.value = [...messages.value,
      { id: makeId('user'), role: 'user', content: '请看看这张冰箱食材照片。', createdAt: new Date().toISOString() },
      { id: makeId('assistant'), role: 'assistant', source: 'AI', content: `照片里识别到：${names}。请核对食材和重量。`, blocks: [{ type: 'text', content: `照片里识别到：${names}。请核对食材和重量。` }], photoFoods: result.foods, createdAt: new Date().toISOString() }]
    updateConversation(); scrollEnd()
  } catch (error) { photoError.value = error?.message || '照片识别失败，请重试。' }
  finally { photoBusy.value = false }
}
async function applyChatPhoto(message) {
  try {
    if (!message.photoFoods?.length) return
    const items = message.photoFoods.map(food => ({ name: food.name, grams: food.grams === '' ? 0 : Number(food.grams) }))
    const catalog = await api('/catalog')
    addPantryGrams(items, catalog.ingredients)
    message.photoApplied = true
    message.blocks = [{ type: 'text', content: '已放进冰箱：' + items.map(item => item.name).join('、') }]
    updateConversation(); toast('已放进冰箱')
  } catch (error) { photoError.value = error?.message || '入库失败，请核对克数。' }
}
function askFromPhoto(message) {
  const names = message.photoFoods?.map(food => food.name).filter(Boolean) || []
  if (names.length) send('请根据刚才照片里的' + names.join('、') + '，结合我的目标和库存推荐一餐，并说明理由。')
}
function beginEdit(message) { editingId.value = message.id; editingText.value = message.content }
function cancelEdit() { editingId.value = ''; editingText.value = '' }
async function saveEdit(message) {
  const next = safeText(editingText.value, 500); if (!next || sending.value) return
  try {
    const saved = editMessage(conversationId.value, message.id, next)
    const index = saved.messages.findIndex(item => item.id === message.id)
    messages.value = saved.messages.slice(0, index + 1); editingId.value = ''; editingText.value = ''; updateConversation()
    await send(next, { appendUser: false })
  } catch (e) { toast(safeText(e?.message, 100) || '消息未能编辑。') }
}
async function regenerate(message) {
  if (sending.value) return
  try {
    const saved = regenerateAssistant(conversationId.value, message.id)
    const prompt = saved.messages[saved.messages.length - 1]
    if (!prompt || prompt.role !== 'user') throw new Error('找不到对应的提问。')
    messages.value = saved.messages; updateConversation(); await send(prompt.content, { appendUser: false })
  } catch (e) { toast(safeText(e?.message, 100) || '无法重新生成。') }
}
function branchFrom(message) {
  try { if (conversations.value.length >= 20) throw new Error('已保存 20 个对话。请先删除不需要的历史对话，再创建分支。'); const branch = branchConversation(conversationId.value, { fromMessageId: message.id }); conversations.value = listConversations(); conversationId.value = branch.id; messages.value = branch.messages || []; toast('已创建对话分支'); scrollEnd() }
  catch (e) { toast(safeText(e?.message, 100) || '无法创建分支。') }
}
function removeConversation(id) {
  try { deleteConversation(id); conversations.value = listConversations(); if (id === conversationId.value) { if (conversations.value.length) openConversation(conversations.value[0].id, false); else newConversation(false) } } catch (e) { toast(safeText(e?.message, 100) || '无法删除对话。') }
}
function dismissProfileChange(proposal) {
  if (proposal.type !== 'profile_update' || proposal.status !== 'pending' || proposal.roleId !== currentRole().id) return
  proposal.status = 'cancelled'
  updateConversation()
}
async function confirmAction(proposal) {
  if (!proposal || proposal.status === 'executed' || proposal.status === 'executing') return
  proposal.status = 'executing'; updateConversation()
  try {
    if (proposal.type === 'add_plan_entry') proposal.payload.detail = await api('/recipes/' + proposal.payload.recipeId + '?servings=' + proposal.payload.servings)
    if (proposal.type === 'replace_plan_slot') proposal.payload.detail = await api('/recipes/' + proposal.payload.recipeId + '?servings=' + proposal.payload.servings)
    if (proposal.type === 'batch_plan') {
      const entries = proposal.payload.entries
      if (!Array.isArray(entries) || !entries.length || entries.length > 35) throw new Error('计划预览包含无效餐次。')
      const details = new Map()
      await Promise.all(entries.map(async entry => {
        const key = `${entry.recipeId}:${entry.servings}`
        if (!details.has(key)) details.set(key, api('/recipes/' + entry.recipeId + '?servings=' + entry.servings))
        entry.detail = await details.get(key)
      }))
    }
    if (proposal.type === 'remove_plan_slot' || proposal.type === 'replace_plan_slot') {
      const current = buildWorkbenchContext()
      if (!proposal.receipt && (proposal.roleId !== current.role.id || proposal.contextHash !== contextHash(current)))
        throw new Error('角色或计划已变化，请重新预览后再确认。')
      const { date, meal } = proposal.payload
      const serverEntries = getPlanEntries().filter(entry => entry.date === date && entry.meal === meal && entry.serverId)
      for (const entry of serverEntries) await removeGuestPlan(entry.serverId)
    }
    const receipt = executeAction(proposal, { confirm: true })
    if (!receipt?.executedAt) throw new Error('操作未获得执行回执。')
    proposal.receipt = receipt
    if (proposal.type === 'replace_plan_slot') {
      const { date, meal } = proposal.payload
      const replacement = getPlanEntries().find(entry => entry.date === date && entry.meal === meal &&
        entry.detail.dish.id === proposal.payload.recipeId)
      if (replacement) await persistLocalBuiltinPlan(replacement)
    }
    proposal.status = 'executed'
    if (proposal.type === 'profile_update') {
      const position = messages.value.findIndex(row => row.blocks?.some(block => block.proposal === proposal))
      const original = position > 0 && messages.value[position - 1]?.role === 'user'
        ? messages.value[position - 1].content : ''
      try {
        const learned = rememberFromText(original).created
        if (learned.length) messages.value[position].blocks.push({ type: 'memory_update', data: learned })
      } catch { /* Profile update remains confirmed even if optional memory fails. */ }
    }
    updateConversation()
    if (proposal.type === 'profile_update') toast('档案已更新')
    else if (proposal.type === 'add_diary_food') toast('已记录到当天饮食')
    else if (proposal.type === 'add_plan_entry' || proposal.type === 'batch_plan') toast('已加入饮食计划')
    else if (proposal.type === 'remove_plan_slot' || proposal.type === 'replace_plan_slot') toast('饮食计划已调整')
    else if (proposal.type === 'pantry_set' || proposal.type === 'pantry_add') toast('冰箱库存已更新')
    else if (proposal.type === 'set_dislike') toast('饮食偏好已更新')
    else if (proposal.type === 'set_goal') toast('饮食目标已更新')
  } catch (e) { proposal.status = 'failed'; proposal.error = safeText(e?.message, 120) || '操作未完成，请重新生成后再确认。'; updateConversation(); toast(proposal.error) }
}
async function saveDraftForPlan(draft) {
  if (!draft || draftBusy.value) return null
  if(Number.isSafeInteger(draft.xgLocalRecipeId)&&draft.xgLocalRecipeId>0)return {id:draft.xgLocalRecipeId,recipe:draft}
  const ownerId=currentRole().id, chatId=conversationId.value
  if (draft.xgSavedOwner===ownerId && Number.isSafeInteger(draft.xgSavedId) && draft.xgSavedId>0) return {id:draft.xgSavedId,recipe:draft}
  draftBusy.value = true
  try {
    const saved = await saveRecipe({ ...draft, source: draft.source || 'AI_GENERATED' })
    if (currentRole().id!==ownerId || conversationId.value!==chatId || !Number.isSafeInteger(saved?.id) || saved.id<=0) return null
    draft.xgSavedOwner=ownerId; draft.xgSavedId=saved.id
    try { updateConversation() } catch { toast('菜谱已保存，但未能在对话中记录，请到我的原创菜谱打开。') }
    return saved
  } catch (e) { toast(safeText(e?.message, 120) || '菜谱保存失败'); return null }
  finally { draftBusy.value = false }
}
async function openRecipeDraft(draft, action) {
  if(Number.isSafeInteger(draft?.xgLocalRecipeId)&&draft.xgLocalRecipeId>0){go('detail?id='+draft.xgLocalRecipeId+'&servings='+draft.servings);return}
  const saved = await saveDraftForPlan(draft)
  if (!saved) return
  if (action === 'edit') { uni.navigateTo({ url: '/pages/recipe-studio?mode=ai&id=' + saved.id }); return }
  go('detail?id=' + saved.id)
}
async function selectRecipeDraft(draft) {
  const saved = await saveDraftForPlan(draft)
  if (!saved) return
  selectedRecipe.value = { id: saved.id, title: saved.recipe?.title || draft.title, servings: Number(saved.recipe?.servings) || Number(draft.servings) || 2 }
  toast(draft.xgLocalRecipeId?'请选择日期和餐次':'已存入我的原创菜谱，请选择日期和餐次')
}
function selectRecipe(recipe) { if (Number.isInteger(recipe?.id) && recipe.id > 0) selectedRecipe.value = recipe }
function selectCombo(recipes) { if (Array.isArray(recipes) && recipes.length > 1) selectedRecipe.value = { title: '整餐搭配', recipes, servings: getProfile().servings } }
const xgStill=ref(false),savedGlow=ref(false)
let glowTimer
onBeforeUnmount(()=>clearTimeout(glowTimer))
function recipeAdded() { savedGlow.value=true;clearTimeout(glowTimer);glowTimer=setTimeout(()=>{savedGlow.value=false},2400);selectedRecipe.value = null; toast('已加入饮食计划；可到计划页查看') }
function returnToSource() {
  if (getCurrentPages().length > 1) {
    uni.navigateBack({ delta: 1, fail: () => go('home') })
  } else go('home')
}
function showLocal() { localMode.value = true; loadLocal() }
async function loadLocal() {
  if (localLoading.value) return
  localLoading.value = true; localError.value = ''; localRecipes.value = []
  try {
    const profile = getProfile(), {stock, priority} = stockSignals(readHousehold())
    const ingredients = Object.keys(stock).map(Number).filter(id => Number.isInteger(id) && id > 0 && stock[id] > 0)
    if (!ingredients.length) return
    const taste = tasteProfile(profile)
    const results = await previewRecommendationPreference({
      query: { servings: profile.servings, ingredients, tools: profile.tools, avoid: profile.avoid, stockGrams: stock, priorityIngredients: priority.slice(0,100) },
      temporary: temporaryRecommendation(), likedIngredients: taste.likes,
      dislikedIngredients: profile.dislikes || [], recentRecipeIds: recentViews(), goal: effectiveGoal(todayDate()) })
    localRecipes.value = results.filter(({recipe})=>!taste.disliked.has(recipe.dish.id)).slice(0, 6).map(({ recipe: item }) => ({ id: item.dish.id, title: item.dish.title,
      intro: item.dish.intro, minutes: item.dish.minutes, servings: profile.servings,
      matchPercent: item.percent, reason: item.missing.length
        ? `会用到冰箱里的食材，还缺${item.missing.length}项；已按当前推荐偏好排序`
        : '主要食材已齐，可以直接做',
      missingIngredients: item.missing.map(line => ({ id: line.id, name: line.name, grams: line.deficitGrams })) }))
  } catch (e) { localError.value = e.message || '本地推荐未完成。' }
  finally { localLoading.value = false }
}
function formatTime(time) { try { const date = new Date(time); return (date.getMonth() + 1) + '月' + date.getDate() + '日' } catch { return '' } }
/**
 * 从美食广场 / 菜谱详情过来时，只把这条待发送的问题填进输入框，
 * 由用户确认后再发送：不在用户不知情的情况下消耗 AI 调用。
 */
function consumeHandoff() {
  let pending = '', recipeQuery = ''
  try { pending = uni.getStorageSync('sg.aiHandoff'); recipeQuery = uni.getStorageSync('sg.aiRecipeQuery') } catch { pending = '' }
  if (typeof recipeQuery === 'string' && recipeQuery.trim()) {
    pendingRecipeQuery.value = safeText(recipeQuery, 60) || ''
    try { uni.removeStorageSync('sg.aiRecipeQuery') } catch { /* ignore */ }
  }
  if (typeof pending !== 'string' || !pending.trim()) return
  try { uni.removeStorageSync('sg.aiHandoff') } catch { /* 交接内容已读出，清理失败不影响使用 */ }
  if (sending.value || !conversation.value) return
  draft.value = safeText(pending, 500)
  if (!draft.value) { draft.value = ''; return }
  toast('已带入菜谱，确认后点发送')
}
// #ifdef H5
const desktop = useDesktopWorkspace(1240), desktopSnapshot = ref(null), aiConfigured = ref(false)
function prepareDesktopPrompt(prompt) {
  if (sending.value || photoBusy.value) return
  localMode.value=false
  if (draft.value.trim()) {
    const combined = draft.value.trim()+'\n'+prompt
    if (combined.length > 500) { toast('当前问题已接近 500 字，请先修改'); return }
    draft.value=combined
  } else draft.value=prompt
}
function startDesktopConversation() {
  if (draft.value.trim()) { toast('请先发送或清空正在编辑的问题'); return }
  if (sending.value || photoBusy.value) return
  newConversation()
  localMode.value=false
}
function switchDesktopConversation(id) {
  if (id === conversationId.value) { localMode.value=false; return }
  if (draft.value.trim()) { toast('请先发送或清空正在编辑的问题'); return }
  if (sending.value || photoBusy.value) return
  openConversation(id)
  localMode.value=false
}
// #endif
onShow(() => {
    try{xgStill.value=loadXg().prefs.still}catch{}
  load()
  // #ifdef H5
  try { desktopSnapshot.value=inventoryOverview(readHousehold()) } catch { desktopSnapshot.value=null }
  try { aiConfigured.value=hasAiKey() } catch { aiConfigured.value=false }
  // #endif
  if (localMode.value) loadLocal()
  consumeHandoff()
})
</script>

<style scoped>
.privacy .privacy-toggle { display: flex; align-items: center; margin: 0; padding: 0; font-size: 23rpx; color: #785d4e; background: transparent; line-height: 1.6 }
.privacy .privacy-toggle::after { border: none }
.workbench{height:100vh;min-height:100vh;display:flex;flex-direction:column;max-width:900px;margin:0 auto;background:radial-gradient(circle at 92% 0,#fbf2e8 0,transparent 29%),#fff6e9;color:#4b3a32}.topbar{display:flex;align-items:center;justify-content:space-between;padding:34rpx 34rpx 16rpx}.brand{font-family:Georgia,'Songti SC',serif;font-size:43rpx;font-weight:700;letter-spacing:-1rpx}.brand-spark{color:#8c6c58;font-size:34rpx}.role-line{margin-top:6rpx;color:#785d4e;font-size:22rpx}.top-actions{display:flex;align-items:center;gap:10rpx}.round,.history-trigger{margin:0;border:1px solid #f2e5d5;background:#fffcf6;color:#aa5835}.round{width:62rpx;height:62rpx;padding:0;border-radius:50%;font-size:39rpx;line-height:58rpx}.history-trigger{padding:12rpx 18rpx;border-radius:99rpx;font-size:24rpx}.privacy{margin:0 34rpx;padding:12rpx 16rpx;border-radius:13rpx;background:#fbf2e8;color:#785d4e;font-size:21rpx;line-height:1.5}.privacy text{margin-right:9rpx;color:#785d4e;font-weight:650}.notice{margin:12rpx 34rpx;padding:13rpx;border-radius:12rpx;font-size:23rpx}.error{background:#fff0e9;color:#98583c}.conversation{flex:1;min-height:0;padding:30rpx 34rpx 12rpx}.welcome{padding:58rpx 24rpx 35rpx;text-align:center}.welcome-orb{display:grid;place-items:center;width:112rpx;height:112rpx;margin:0 auto 20rpx;border-radius:38rpx;background:#fbf2e8;font-size:58rpx;box-shadow:0 14rpx 30rpx rgba(69,105,68,.12)}.welcome-title{font-family:Georgia,'Songti SC',serif;color:#4b3a32;font-size:39rpx;font-weight:700}.welcome-copy{max-width:500rpx;margin:14rpx auto;color:#785d4e;font-size:26rpx;line-height:1.65}.message-row{display:flex;align-items:flex-start;gap:12rpx;margin:0 0 26rpx}.message-row.user{justify-content:flex-end}.avatar{display:grid;place-items:center;width:52rpx;height:52rpx;flex:none;border-radius:18rpx;font-size:27rpx}.assistant-avatar{background:#f2e5d5;color:#785d4e}.user-avatar{background:#aa5835;color:white}.bubble-wrap{max-width:83%}.assistant-byline{display:flex;align-items:center;gap:9rpx;margin:0 0 6rpx 5rpx;color:#785d4e;font-size:21rpx}.source{padding:2rpx 9rpx;border-radius:99rpx;font-size:18rpx}.source.ai{background:#f2e5d5;color:#785d4e}.source.rule{background:#eee9dd;color:#806e4a}.bubble{border-radius:24rpx;padding:20rpx 22rpx}.bubble.user{border-radius:24rpx 7rpx 24rpx 24rpx;background:#aa5835;color:#fff;font-size:28rpx;line-height:1.65}.bubble.assistant{border-radius:7rpx 24rpx 24rpx 24rpx;background:#fffcf6;border:1px solid #e5e2d6;box-shadow:0 8rpx 25rpx rgba(61,79,55,.06)}.message-error{margin:7rpx 4rpx;color:#a35b3e;font-size:21rpx}.thinking{padding:17rpx 20rpx;border-radius:7rpx 20rpx 20rpx;background:#fbf2e8;color:#785d4e;font-size:24rpx}.pulse{display:inline-block;width:8rpx;height:8rpx;margin-right:5rpx;border-radius:50%;background:#8c6c58;animation:blink 1.1s infinite}.pulse:nth-child(2){animation-delay:.15s}.pulse:nth-child(3){animation-delay:.3s}@keyframes blink{50%{opacity:.25}}.end-spacer{height:4rpx}.composer{flex:none;padding:14rpx 28rpx calc(20rpx + env(safe-area-inset-bottom));border-top:1px solid #e6e3d9;background:rgba(250,248,241,.96)}.quick{display:flex;gap:9rpx;overflow-x:auto;padding:0 5rpx 13rpx}.quick-item{flex:none;margin:0;padding:9rpx 14rpx;border:1px solid #f2e5d5;border-radius:99rpx;background:#fbf2e8;color:#785d4e;font-size:22rpx;white-space:nowrap}.input-row{display:flex;align-items:flex-end;gap:12rpx;padding:9rpx 10rpx 9rpx 18rpx;border:1px solid #f2e5d5;border-radius:24rpx;background:#fffcf6}.input{flex:1;min-height:43rpx;max-height:154rpx;padding:7rpx 0;color:#4b3a32;font-size:27rpx;line-height:1.45}.send{flex:none;margin:0;padding:13rpx 18rpx;border-radius:17rpx;background:#aa5835;color:#fff;font-size:24rpx}.send[disabled]{background:#dcc7b3;color:#f7f8f4}.history-mask{position:fixed;z-index:20;inset:0;display:flex;justify-content:flex-end;background:rgba(32,45,33,.26)}.history-panel{width:82%;max-width:570px;height:100%;padding:36rpx 28rpx;background:#fbf9f1;box-shadow:-12rpx 0 35rpx rgba(30,48,33,.12)}.history-head{display:flex;justify-content:space-between;align-items:flex-start}.history-title{display:block;font-family:Georgia,'Songti SC',serif;color:#4b3a32;font-size:38rpx;font-weight:700}.history-sub{color:#8c6c58;font-size:21rpx}.close{margin:0;padding:0 12rpx;background:transparent;color:#785d4e;font-size:51rpx;line-height:1}.history-list{margin-top:28rpx}.history-item{display:block;width:100%;padding:18rpx;margin:9rpx 0;border:1px solid #e3e4d9;border-radius:16rpx;background:#fffcf6;text-align:left}.history-item.active{border-color:#8c6c58;background:#fbf2e8}.history-name{overflow:hidden;color:#4b3a32;font-size:27rpx;font-weight:650;white-space:nowrap;text-overflow:ellipsis}.history-date{margin-top:5rpx;color:#8c6c58;font-size:21rpx}.no-history{margin:45rpx 0;text-align:center;color:#8c6c58;font-size:25rpx}.new-history{position:absolute;bottom:36rpx;left:28rpx;right:28rpx;margin:0;padding:20rpx;border-radius:16rpx;background:#aa5835;color:#fff;font-size:27rpx}@media(min-width:800px){.workbench{border-left:1px solid #e5e2d8;border-right:1px solid #e5e2d8}.conversation{padding-left:54rpx;padding-right:54rpx}.topbar{padding-left:54rpx;padding-right:54rpx}.privacy{margin-left:54rpx;margin-right:54rpx}.composer{padding-left:48rpx;padding-right:48rpx}.bubble-wrap{max-width:76%}}
.role-line{margin:6rpx 0 0;padding:0;border:0;background:transparent;color:#785d4e;font-size:22rpx;line-height:1.35}.edit-input{width:100%;min-height:48rpx;padding:0;background:transparent;color:#fff;font-size:28rpx;line-height:1.55}.message-tools{display:flex;gap:8rpx;margin:7rpx 4rpx}.user .message-tools{justify-content:flex-end}.message-tool{margin:0;padding:4rpx 10rpx;border:0;background:transparent;color:#8c6c58;font-size:20rpx;line-height:1.35}.history-item{display:flex!important;align-items:center;gap:8rpx;padding:10rpx 10rpx 10rpx 18rpx!important}.history-open{min-width:0;flex:1;margin:0;padding:6rpx 0;background:transparent;text-align:left}.history-delete{margin:0;padding:9rpx;background:transparent;color:#a46b4a;font-size:21rpx}
.conversation { box-sizing: border-box; width: 100%; max-width: 100%; min-width: 0; overflow: hidden }
.message-row, .bubble-wrap { min-width: 0 }
.message-row.assistant.with-recipes .bubble-wrap { width: calc(100% - 64rpx); max-width: calc(100% - 64rpx) }
.message-row.assistant.with-recipes .bubble { padding: 14rpx }
.bubble { overflow-wrap: anywhere }
.topbar { padding-top: calc(26rpx + env(safe-area-inset-top)) }
.top-identity { display: flex; align-items: center; min-width: 0; gap: 12rpx }
.topbar { padding-left: 20rpx; padding-right: 20rpx }
.top-actions { flex: none }
.identity-copy { min-width: 0 }
.identity-copy .role-line { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 100% }
.back { flex: none; width: 68rpx; height: 68rpx; margin: 0; padding: 0; border-radius: 50%; background: #f4e5d5; color: #86472c; font-size: 58rpx; line-height: 60rpx }
.back:active { background: #ebd4bd }
.back::after { border: 0 }
.workbench { height: calc(100vh - 50px); min-height: 0 }
.photo-foods{margin-top:14rpx}.photo-food{display:flex;align-items:center;gap:8rpx;margin:8rpx 0}.photo-food input{min-width:0;flex:2;padding:8rpx;border:1px solid #dfd2c1;border-radius:8rpx;background:#fff}.photo-food input[type=number]{flex:1}.photo-food text{font-size:21rpx}.photo-apply,.photo-ask{margin-top:10rpx;padding:8rpx;border-radius:12rpx;background:#e4efdf;color:#396744;font-size:22rpx}.photo-button{flex:none;margin:0;padding:0 10rpx;background:#f0e4d3;font-size:28rpx}
.mode-tabs { display: flex; gap: 8rpx; margin: 14rpx 34rpx 0; padding: 5rpx; border-radius: 18rpx; background: #f2e5d5 }
.mode-tabs button { min-width: 0; flex: 1; margin: 0; padding: 10rpx 4rpx; border-radius: 14rpx; background: transparent; color: #785d4e; font-size: 25rpx }
.mode-tabs button.active { background: #fffcf6; color: #4b3a32; font-weight: 700; box-shadow: 0 3rpx 12rpx rgba(43,73,45,.09) }
.local-panel { height: 0; flex: 1; min-height: 0; box-sizing: border-box; padding: 24rpx 24rpx 0 }
.local-heading { font-size: 33rpx; font-weight: 700; color: #4b3a32 }
.local-copy { margin: 10rpx 0 18rpx; color: #785d4e; font-size: 24rpx; line-height: 1.6 }
.local-adjust { margin: 0 0 18rpx; padding: 15rpx; border-radius: 14rpx; background: #aa5835; color: white; font-size: 26rpx }
.history-panel { box-sizing: border-box; display: flex; flex-direction: column; min-height: 0; padding-bottom: calc(36rpx + env(safe-area-inset-bottom)) }
.history-head { flex: none }
.history-list { flex: 1; min-height: 0; overflow-y: auto; overscroll-behavior: contain }
.no-history { flex: 1 }
.new-history { position: static; flex: none; width: 100%; margin: 18rpx 0 0 }
/* #ifdef MP-WEIXIN */
.workbench { height: calc(100vh - 100rpx - env(safe-area-inset-bottom)); min-height: 0 }
/* #endif */


.workbench .mode-tabs { background:#e9eee1; border-radius:23rpx; padding:7rpx }
.workbench .mode-tabs button.active,.workbench .send:not([disabled]) { background:#245741; color:white; border-radius:18rpx }
.conversation .welcome { padding:0 0 30rpx; text-align:left; max-width:100% }
.ask-hero { position:relative; overflow:hidden; background:#28563e; border-radius:32rpx }
.ask-photo { position:absolute; right:0; width:47%; height:100% }
.ask-caption { position:relative; padding:38rpx 28rpx; background:linear-gradient(90deg,#24543e 53%,transparent 95%) }
.ask-caption .welcome-title { color:#fffcef; font-size:35rpx; line-height:1.4 }
.ask-caption .welcome-copy { width:58%; margin:14rpx 0 0; color:#e5f0dd; font-size:25rpx }
.ask-label { margin:30rpx 4rpx 18rpx; color:#766d5f; font-size:24rpx }
.ask-idea { display:flex; align-items:center; gap:20rpx; margin:14rpx 0; padding:16rpx; background:#fffefa; border-radius:26rpx; border:1px solid #eee7da; line-height:1.5; text-align:left }
.ask-thumb { width:98rpx; height:98rpx; flex:none; border-radius:20rpx }
.ask-text { font-size:29rpx; font-weight:650; color:#294533 }
.ask-sub { font-size:23rpx; font-weight:400; color:#766d61; margin-top:4rpx }
.ask-arrow { margin-left:auto; color:#447558; padding:0 10rpx; font-size:34rpx }

.atlas-intent{display:flex;align-items:center;gap:12rpx;flex-wrap:wrap;margin-bottom:9rpx;color:#665d4d;font-size:23rpx}.atlas-intent .small{margin:0;padding:6rpx 16rpx;background:#eef2e4;color:#315d42}.idea-letter{display:grid;place-items:center;background:#edf0df;color:#45634d;font-weight:650}
.brand{display:flex;align-items:center;gap:4px}.assistant-avatar{background:transparent}.welcome-title .xg-face{vertical-align:middle}@media(prefers-reduced-motion:reduce){.pulse{animation:none!important}}
</style>
