<template>
  <view class="page">
    <view class="heading">角色档案</view>
    <view class="copy">为家人或自己分别建立角色。目标、忌口、身体数据、计划和记录各自独立；冰箱库存由全家共用。</view>
    <view v-if="error" class="message">{{ error }}<button class="small" @click="load">重试</button></view>

    <view class="section">我的角色 · {{ items.length }} 个</view>
    <view v-for="item in items" :key="item.id" class="card role-item" :class="{ active: item.id === currentId }">
      <view class="row">
        <view class="role-main">
          <view class="avatar">{{ item.avatar }}</view>
          <view class="role-text">
            <view class="title">{{ item.name }}<text v-if="item.id === currentId" class="tag">当前</text></view>
            <view class="meta">{{ summary(item) }}</view>
          </view>
        </view>
        <view class="row actions">
          <button v-if="item.id !== currentId" class="small" @click="pick(item.id)">切换</button>
          <button class="small" @click="edit(item)">编辑</button>
          <button v-if="item.id !== 'me'" class="small" @click="remove(item)">删除</button>
        </view>
      </view>
    </view>

    <view v-if="editing" class="card edit-card">
      <view class="section first">编辑「{{ draft.name }}」</view>
      <view class="meta">角色名称</view>
      <input v-model="draft.name" class="field" maxlength="12" placeholder="例如 妈妈" />
      <view class="meta field-label">头像</view>
      <view class="chips">
        <button v-for="avatar in roleAvatars" :key="avatar" class="chip avatar-chip" :class="{ picked: draft.avatar === avatar }" @click="draft.avatar = avatar">{{ avatar }}</button>
      </view>
      <view class="meta field-label">就餐预算</view>
      <view class="chips">
        <button v-for="budget in roleBudgets" :key="budget.id" class="chip" :class="{ picked: draft.budget === budget.id }" @click="draft.budget = budget.id">{{ budget.label }}</button>
      </view>
      <view class="meta field-label">就餐习惯（可选，如「晚餐在家吃」）</view>
      <input v-model="draft.habits" class="field" maxlength="60" placeholder="例如 工作日只在晚上在家吃" />
      <view class="meta field-label">备注（可选，保留在本机）</view>
      <textarea v-model="draft.note" class="field notes" maxlength="120" placeholder="例如 周末由家人做饭" />
      <view class="meta">备注仅供查看，不参与推荐；过敏或忌口请到「我的 → 饮食偏好与忌口」设置。</view>
      <button class="primary" @click="saveEdit">保存角色资料</button>
      <button class="secondary" @click="editing = false">取消</button>
    </view>

    <view class="card create-card">
      <view class="section first">新建角色</view>
      <view class="meta">逐步完善即可：先填称呼和头像，年龄、身高、目标稍后再补。</view>
      <input v-model="newRole.name" class="field" maxlength="12" placeholder="角色名称，例如 妈妈" />
      <view class="chips field-label">
        <button v-for="avatar in roleAvatars" :key="avatar" class="chip avatar-chip" :class="{ picked: newRole.avatar === avatar }" @click="newRole.avatar = avatar">{{ avatar }}</button>
      </view>
      <button class="primary" @click="create">创建并切换到新角色</button>
      <view class="meta">新角色的目标、身体数据与记录是空的，不会沿用当前角色的内容。</view>
    </view>

    <view class="meta foot">姓名、体重、身体备注与长期忌口清单不会直接发给选菜模型；当天训练与活动汇总会参与选菜。若在 AI 输入框填写敏感信息，文字会随请求发送。为其他真实人物建档前，请先取得对方同意。</view>
  </view>
</template>
<script setup>
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { go } from '../kitchen'
import {
  createRole, deleteRole, readRoles, roleAvatars, roleBudgets, switchRole, updateRole,
} from '../roles'

const items = ref([])
const currentId = ref('me')
const error = ref('')
const editing = ref(false)
const draft = ref({ id: '', name: '', avatar: '', budget: '', habits: '', note: '' })
const newRole = ref({ name: '', avatar: roleAvatars[1] })

const budgetLabel = (id) => roleBudgets.find((item) => item.id === id)?.label || '不记录'
function summary(item) {
  const parts = [budgetLabel(item.budget)]
  if (item.habits) parts.push(item.habits)
  if (item.id === currentId.value) parts.push('正在使用')
  return parts.join(' · ')
}
function load() {
  try {
    const data = readRoles()
    items.value = data.items
    currentId.value = data.activeId
    error.value = ''
  } catch (e) { error.value = e.message }
}
function pick(id) {
  try { switchRole(id); load(); uni.showToast({ title: '已切换角色', icon: 'none' }) }
  catch (e) { error.value = e.message }
}
function edit(item) {
  draft.value = { id: item.id, name: item.name, avatar: item.avatar, budget: item.budget, habits: item.habits, note: item.note }
  editing.value = true
}
function saveEdit() {
  try {
    updateRole(draft.value.id, {
      name: draft.value.name, avatar: draft.value.avatar, budget: draft.value.budget,
      habits: draft.value.habits, note: draft.value.note,
    })
    editing.value = false
    load()
    uni.showToast({ title: '角色资料已保存', icon: 'none' })
  } catch (e) { error.value = e.message }
}
function create() {
  try {
    const role = createRole({ name: newRole.value.name, avatar: newRole.value.avatar })
    newRole.value = { name: '', avatar: roleAvatars[1] }
    load()
    uni.showToast({ title: '已创建角色「' + role.name + '」', icon: 'none' })
  } catch (e) { error.value = e.message }
}
function remove(item) {
  uni.showModal({
    title: '删除角色',
    content: '将删除「' + item.name + '」在本机的目标、身体数据、计划与记录，且无法恢复。确定删除？',
    cancelText: '取消',
    confirmText: '删除',
    confirmColor: '#a74b28',
    success: ({ confirm }) => {
      if (!confirm) return
      try { deleteRole(item.id); load() }
      catch (e) { error.value = e.message }
    },
  })
}
onShow(load)
</script>
<style scoped>
.role-item { padding: 22rpx 24rpx }
.role-item.active { border-color: #779282; background: #f6f8ef }
.role-main { display: flex; align-items: center; gap: 16rpx; min-width: 0; flex: 1 }
.avatar { width: 72rpx; height: 72rpx; border-radius: 50%; background: #e4e9dd; display: flex; align-items: center; justify-content: center; font-size: 38rpx; flex: none }
.role-text { min-width: 0 }
.tag { margin-left: 12rpx; font-size: 22rpx; color: #254c38; background: #e4e9dd; border-radius: 20rpx; padding: 2rpx 12rpx; font-weight: 400 }
.actions { flex: none; gap: 8rpx; flex-wrap: wrap }
.actions .small { font-size: 24rpx; padding: 8rpx 16rpx }
.field { width: 100%; box-sizing: border-box; min-height: 74rpx; margin-top: 8rpx; padding: 14rpx; border-radius: 10rpx; background: #f2f1e7 }
.notes { min-height: 120rpx }
.field-label { margin-top: 20rpx }
.avatar-chip { font-size: 32rpx; padding: 6rpx 16rpx }
.create-card .first, .edit-card .first { margin-top: 0 }
.foot { margin-top: 26rpx }
</style>
