<template>
  <view class="page">
    <view class="heading">AI 记忆</view>
    <view v-if="error" class="message">{{ error }}<button class="small retry" @click="load">重试</button></view>
    <template v-else>
      <view class="card intro">
        <view class="title">只记住当前角色「{{ roleName }}」的信息</view>
        <view class="meta">AI 在对话里听你说过的重要偏好会记录在这里，只保存在本机，不会同步到其他角色。临时需求到期后自动失效，被新信息取代的旧记忆会保留记录但不再参与推荐。</view>
        <view class="counts"><text class="pill">生效中 {{ counts.active }}</text><text class="pill muted">全部 {{ counts.total }}</text></view>
      </view>

      <view v-if="taste" class="card">
        <view class="row"><text class="title">从饮食记录了解口味</text>
          <button class="small" @click="toggleTaste">{{ taste.learning ? '暂停学习' : '开启学习' }}</button>
        </view>
        <view class="meta">{{ taste.learning ? '参考近 30 天的实际记吃，最近一周更重要。喜欢和不喜欢优先。' : '已暂停推测，仍参考你主动给出的反馈。' }}</view>
        <view v-for="note in taste.notes" :key="note" class="content">{{ note }}</view>
        <view v-if="!taste.notes.length" class="meta">在菜谱详情点喜欢，或在计划里记录吃过的菜。</view>
      </view>
      <view class="card add-card">
        <view class="title">手动添加一条记忆</view>
        <view class="type-row">
          <button v-for="item in memoryTypes" :key="item.id" class="chip" :class="{ picked: draftType === item.id }" @click="draftType = item.id">{{ item.label }}</button>
        </view>
        <view class="add-row">
          <input v-model="draftContent" class="add-input" maxlength="120" placeholder="例如：不喜欢吃香菜" />
          <button class="small primary" :disabled="!draftContent.trim()" @click="add">添加</button>
        </view>
      </view>

      <view v-if="!items.length" class="card empty">还没有记忆。可以在 AI 智能推荐里说「我减脂，不喜欢吃香菜，晚上都在食堂吃」，也可以在上方手动添加。</view>
      <view v-for="item in items" :key="item.id" class="card memory-card" :class="{ inactive: item.status !== 'active' }">
        <view class="row-head">
          <text class="type">{{ typeLabel(item.type) }}</text>
          <text class="status" :class="item.status">{{ statusLabel(item.status) }}</text>
        </view>
        <view class="content">{{ item.content }}</view>
        <view class="meta">
          {{ sourceLabel(item.source) }} · 置信度 {{ Math.round(item.confidence * 100) }}% · 更新于 {{ formatTime(item.updatedAt) }}
          <text v-if="item.expiresAt"> · 有效至 {{ item.expiresAt }}</text>
        </view>
        <view class="actions">
          <button v-if="item.status !== 'superseded'" class="small" @click="toggle(item)">{{ item.status === 'active' ? '停用' : '启用' }}</button>
          <button class="small danger" @click="remove(item)">删除</button>
        </view>
      </view>
    </template>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { tasteProfile } from '../meal-advice'
import { roleStorageKey, currentRole } from '../roles'
import { toast } from '../kitchen'
import { memoryTypes, memoryTypeLabel, memoryStatusLabel, listMemories, memoryCount, addMemory, setMemoryStatus, deleteMemory } from '../ai-memory'

const error = ref(''), items = ref([]), counts = ref({ active: 0, total: 0 }), draftType = ref('PREFERENCE'), draftContent = ref('')
const roleName = ref(currentRole().name)
const typeLabel = memoryTypeLabel
const statusLabel = memoryStatusLabel
const sources = { user_explicit: '用户明确表达', user_corrected: '用户纠正', user_manual: '手动添加', ai_inferred: '行为推测' }
const sourceLabel = value => sources[value] || '用户填写'

const taste=ref(null)
function toggleTaste() {
  try {
    uni.setStorageSync(roleStorageKey('tastePaused'),taste.value.learning)
    load()
  } catch { toast('设置未保存，请重试') }
}
function load() {
  error.value = ''
  try {
    roleName.value = currentRole().name
    taste.value = tasteProfile()
    items.value = listMemories()
    counts.value = memoryCount()
  } catch (e) { error.value = e.message || '无法读取 AI 记忆。' }
}
function add() {
  try {
    addMemory({ type: draftType.value, content: draftContent.value })
    draftContent.value = ''
    load()
    toast('已添加记忆')
  } catch (e) { toast(e.message || '没有添加成功') }
}
function toggle(item) {
  try {
    setMemoryStatus(item.id, item.status === 'active' ? 'disabled' : 'active')
    load()
  } catch (e) { toast(e.message || '操作未完成') }
}
function remove(item) {
  try {
    uni.showModal({
      title: '删除这条记忆？', content: item.content, confirmText: '删除', confirmColor: '#a35b3e',
      success: res => {
        if (!res.confirm) return
        try { deleteMemory(item.id); load(); toast('已删除') } catch (e) { toast(e.message || '删除未完成') }
      },
    })
  } catch (e) { toast(e.message || '删除未完成') }
}
function formatTime(value) {
  try { const date = new Date(value); return (date.getMonth() + 1) + '月' + date.getDate() + '日' } catch { return '' }
}
onShow(load)
</script>
<style scoped>
.intro { padding: 24rpx; }
.title { color: #2c4f38; font-size: 29rpx; font-weight: 700; }
.counts { display: flex; gap: 12rpx; margin-top: 16rpx; }
.pill { padding: 5rpx 14rpx; border-radius: 99rpx; background: #e4efde; color: #3f6b46; font-size: 22rpx; }
.pill.muted { background: #efede2; color: #7e7a68; }
.add-card { margin-top: 18rpx; padding: 24rpx; }
.type-row { display: flex; flex-wrap: wrap; gap: 10rpx; margin: 16rpx 0; }
.chip { margin: 0; padding: 8rpx 14rpx; border: 1px solid #d9e2d4; border-radius: 99rpx; background: #f5f8f2; color: #526a52; font-size: 22rpx; line-height: 1.3; }
.chip.picked { border-color: #7ba377; background: #e4efde; color: #2f5c3c; font-weight: 650; }
.add-row { display: flex; align-items: center; gap: 12rpx; }
.add-input { flex: 1; min-width: 0; height: 68rpx; padding: 0 18rpx; border: 1px solid #d6ded0; border-radius: 16rpx; background: #fffdf9; color: #2d4a38; font-size: 26rpx; }
.primary { margin: 0; padding: 15rpx 22rpx; border-radius: 14rpx; background: #315c44; color: #fff; font-size: 25rpx; }
.memory-card { margin-top: 16rpx; padding: 22rpx; }
.memory-card.inactive .content { color: #8a9587; }
.row-head { display: flex; justify-content: space-between; align-items: center; gap: 12rpx; }
.type { padding: 4rpx 12rpx; border-radius: 99rpx; background: #e7f1e2; color: #3f6f48; font-size: 21rpx; }
.status { color: #7c8e79; font-size: 21rpx; }
.status.active { color: #3f7a4b; }
.status.superseded { color: #9a8a6c; }
.content { margin-top: 10rpx; color: #2f4d39; font-size: 29rpx; line-height: 1.5; }
.actions { display: flex; gap: 10rpx; margin-top: 12rpx; }
.actions .small { margin: 0; padding: 8rpx 18rpx; border: 1px solid #d5dfd0; border-radius: 12rpx; background: #fafcf8; color: #46644c; font-size: 23rpx; }
.actions .danger { color: #9a5b3d; border-color: #ecd6c8; background: #fff8f3; }
.empty { margin-top: 18rpx; padding: 28rpx; color: #7f8d7b; font-size: 25rpx; line-height: 1.6; }
.retry { margin-left: 12rpx; }
</style>