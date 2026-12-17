<template>
  <view class="page">
    <view class="heading">我的</view>
    <view v-if="error" class="message">{{ error }}<button class="small retry" @click="load">重试</button></view>
    <template v-else>
      <view class="card role-card">
        <view class="row">
          <view class="role-main">
            <view class="avatar">{{ role.avatar }}</view>
            <view>
              <view class="title">{{ role.name }}</view>
              <text class="goal">{{ goalLabel }}</text>
            </view>
          </view>
          <button class="small" @click="go('roles')">角色档案</button>
        </view>
        <view v-if="role.habits" class="meta">{{ role.habits }}</view>
        <view v-if="roles.length > 1" class="chips switch">
          <button v-for="item in roles" :key="item.id" class="chip" :class="{ picked: item.id === role.id }" @click="pickRole(item.id)">
            {{ item.avatar }} {{ item.name }}
          </button>
        </view>
        <button class="summary" @click="go('profile')">
          <view class="row">
            <text>{{ measurements || '完善基础档案' }}</text>
            <text class="edit">{{ measurements ? '编辑 ›' : '查看能量目标 ›' }}</text>
          </view>
          <view v-if="energy?.status === 'READY'" class="targets">
            <view>每日目标　<text class="kcal">{{ energy.targetKcal }}</text> kcal</view>
            <view class="target-line">蛋白质 {{ energy.proteinGrams }} g · 碳水 {{ energy.carbGrams }} g · 脂肪 {{ energy.fatGrams }} g · 纤维 {{ energy.fiberGrams }} g</view>
          </view>
          <view v-else-if="energy?.status === 'UNSUPPORTED'" class="target-line">{{ energy.notes[0] }}</view>
          <view v-else-if="energy?.status === 'RANGE_ONLY'" class="target-line">每日预计消耗 {{ energy.tdeeLowKcal }}–{{ energy.tdeeHighKcal }} kcal</view>
          <view v-else-if="energyError" class="target-line">能量目标暂时无法加载</view>
        </button>
      </view>

      <view class="rows">
        <button class="link-row" :aria-expanded="expanded === 'goal'" @click="toggle('goal')">
          <text>目标与计划</text><text class="hint">{{ goalSummary }}　{{ expanded === 'goal' ? '−' : '＋' }}</text>
        </button>
        <view v-if="expanded === 'goal'" class="subrows">
          <button @click="go('goal')">饮食目标　›</button>
          <button @click="go('plan')">饮食计划　›</button>
        </view>
        <button class="link-row" :aria-expanded="expanded === 'body'" @click="toggle('body')">
          <text>身体数据</text><text class="hint">{{ bodySummary }}　{{ expanded === 'body' ? '−' : '＋' }}</text>
        </button>
        <view v-if="expanded === 'body'" class="subrows">
          <button @click="go('profile')">基础档案　›</button>
          <button @click="go('record?date=' + today + '&tab=body')">体重与训练记录　›</button>
          <button @click="go('profile?section=advanced')">高级身体与训练档案　›</button>
        </view>
        <button class="link-row" @click="go('profile?section=preferences')">
          <text>饮食偏好与忌口</text><text class="hint">{{ profileSummary }}　›</text>
        </button>
        <button class="link-row" @click="go('recommendation-preferences')">
          <text>推荐策略</text><text class="hint">按你的喜好选菜　›</text>
        </button>
        <button class="link-row" @click="go('profile?section=kitchen')">
          <text>厨房设备</text><text class="hint">{{ profile.tools.length }} 件厨具 · {{ profile.servings }} 人份　›</text>

        </button>
      </view>

      <view class="rows">
        <button class="link-row" @click="go('record?date=' + today)"><text>饮食记录</text><text class="hint">›</text></button>
        <button class="link-row" @click="go('trends')"><text>身体趋势</text><text class="hint">体重与目标调整　›</text></button>
        <button class="link-row" @click="go('dashboard')"><text>每周报告</text><text class="hint">›</text></button>
        <button class="link-row" @click="go('library')"><text>我的菜谱与收藏</text><text class="hint">›</text></button>
        <button class="link-row" @click="go('ai-memory')"><text>AI 记忆</text><text class="hint">{{ memorySummary }}　›</text></button>
      </view>
      <view class="rows">
        <button class="link-row" :aria-expanded="expanded === 'settings'" @click="toggle('settings')">
          <text>更多设置</text><text class="hint">数据与隐私　{{ expanded === 'settings' ? '−' : '＋' }}</text>
        </button>
        <view v-if="expanded === 'settings'" class="subrows">
          <button @click="go('settings')">个人设置与数据管理　›</button>
          <button :disabled="demoBusy" @click="showDemo">{{ demoBusy ? '正在准备演示记录…' : '查看两周演示记录　›' }}</button>
          <view class="meta privacy">演示记录会保存在独立角色中，可在角色档案删除。</view>
          <view class="meta privacy">冰箱由家人共用，饮食和身体记录按角色保存。为他人建档前，请先取得同意。</view>
          <view class="meta privacy">使用 AI 时，身体档案、饮食记录和趋势摘要会发给服务端，并可能发给已配置的模型。</view>
        </view>
        <button class="link-row" @click="go('api-settings')">
          <text>API 设置</text><text class="hint">{{ apiKeyConfigured ? '已填写密钥' : '连接 AI' }}　›</text>
        </button>
      </view>
    </template>
  </view>
  <!-- #ifdef MP-WEIXIN -->
  <MpPrimaryNav active="personal" />
  <!-- #endif -->
  <GlobalAiAssistant page="personal" />
</template>
<script setup>
// #ifdef MP-WEIXIN
import MpPrimaryNav from '../components/MpPrimaryNav.vue'
// #endif
import GlobalAiAssistant from '../components/GlobalAiAssistant.vue'
import { computed, ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { getProfile, go } from '../kitchen'
import { latestWeight, readBodyProfile } from '../body-profile'
import { effectiveGoal, readGoalPeriods } from '../goal-periods'
import { todayDate } from '../meal-plan'
import { currentRole, readRoles, switchRole } from '../roles'
import { readWellness, wellnessGoals } from '../wellness'
import { estimateCurrentEnergy } from '../energy'
import { hasAiKey } from '../ai-settings'
import { memoryCount } from '../ai-memory'
import { openDemoData } from '../demo-data'

const today = ref(todayDate())
const energy = ref(null)
const energyError = ref(false)
const expanded = ref('')
const weight = ref(null)
let loadVersion = 0

function toggle(group) {
  expanded.value = expanded.value === group ? '' : group
}
const error = ref('')
const role = ref(currentRole())
const roles = ref([])
const profile = ref({ servings: 2, tools: [], avoid: [], likes: [], dislikes: [] })
const body = ref({})
const periods = ref([])
const goal = ref('BALANCE')
const apiKeyConfigured = ref(false)
const memorySummary = ref('查看、停用或删除 AI 记住的偏好')
const goalLabel = computed(() => wellnessGoals.find((item) => item.id === goal.value)?.label || '均衡饮食')
const goalSummary = computed(() => periods.value.length ? goalLabel.value + ' · ' + periods.value.length + ' 个阶段' : goalLabel.value)
const measurements = computed(() => {
  const parts = []
  if (body.value.heightCm) parts.push(body.value.heightCm + ' 厘米')
  if (weight.value) parts.push(weight.value.weightKg + ' 千克')
  return parts.join(' · ')
})
const bodySummary = computed(() => weight.value
  ? '体重 ' + weight.value.weightKg + ' 千克'
  : body.value.heightCm || body.value.age ? '继续完善' : '还没有填写身体数据')
const profileSummary = computed(() => {
  const parts = []
  if (profile.value.allergies?.length) parts.push('过敏 ' + profile.value.allergies.length + ' 种')
  if (profile.value.exclusions?.length) parts.push('忌口 ' + profile.value.exclusions.length + ' 种')
  return parts.join(' · ') || '口味与食材'
})

async function load() {
  const version = ++loadVersion
  error.value = ''
  energy.value = null
  energyError.value = false
  today.value = todayDate()
  try {
    const data = readRoles()
    roles.value = data.items
    const activeRole = currentRole()
    if (activeRole.id !== role.value.id) expanded.value = ''
    role.value = activeRole
    profile.value = getProfile()
    body.value = readBodyProfile()
    weight.value = latestWeight(body.value, readWellness(), today.value)
    periods.value = readGoalPeriods()
    goal.value = effectiveGoal(today.value)
    apiKeyConfigured.value = hasAiKey()
    try {
      const memories = memoryCount()
      memorySummary.value = memories.active ? '生效中 ' + memories.active + ' 条 · 点击查看或管理' : '还没有 AI 记忆，可在对话中直接告诉我偏好'
    } catch { memorySummary.value = '查看、停用或删除 AI 记住的偏好' }
  } catch (e) {
    error.value = e.message
    return
  }
  if (!body.value.age || !body.value.heightCm || !weight.value) return
  const roleId = role.value.id
  try {
    const estimate = await estimateCurrentEnergy(today.value)
    if (version === loadVersion && roleId === currentRole().id) energy.value = estimate
  } catch {
    if (version === loadVersion) energyError.value = true
  }
}
function pickRole(id) {
  try {
    if (id === role.value.id) return
    switchRole(id)
    load()
  } catch (e) {
    error.value = e.message
  }
}
const demoBusy = ref(false)
async function showDemo() {
  if (demoBusy.value) return
  demoBusy.value = true
  try {
    await openDemoData()
    await load()
    go('dashboard')
  } catch (error) {
    uni.showToast({ title: error?.message || '演示记录暂时无法加载', icon: 'none' })
  } finally { demoBusy.value = false }
}
onShow(load)
</script>
<style scoped>
.heading { font-size: 48rpx }
.role-card { padding: 24rpx; border-radius: 30rpx }
.role-main { display: flex; align-items: center; gap: 20rpx; min-width: 0; flex: 1 }
.title { overflow-wrap: anywhere; line-height: 1.3 }
.avatar { width: 92rpx; height: 92rpx; border-radius: 50%; background: #e7efdc; display: flex; align-items: center; justify-content: center; font-size: 44rpx; flex: none }
.goal, .edit { color: #44623d; font-size: 26rpx }
.edit { flex: none }
.switch { margin-top: 18rpx }
.summary { width: 100%; margin: 22rpx 0 0; border-radius: 20rpx; padding: 22rpx; font-size: 28rpx; line-height: 1.5; background: #eef3e7; color: #394f34; text-align: left }
.targets { margin-top: 14rpx; padding-top: 10rpx; border-top: 1px solid #d9e4cf }
.kcal { font-size: 42rpx; font-weight: 650 }
.target-line { font-size: 25rpx; line-height: 1.6; margin-top: 6rpx }
.rows { margin-top: 22rpx; background: #fffcf6; border: 1px solid #ead8c2; border-radius: 26rpx; overflow: hidden }
.link-row, .subrows button { width: 100%; display: flex; align-items: center; justify-content: space-between; gap: 12rpx; text-align: left; background: transparent; border-radius: 0; padding: 24rpx 26rpx; margin: 0; color: #4b3a32; font-size: 29rpx; line-height: 1.45; min-height: 92rpx }
.link-row + .link-row { border-top: 1px solid #f1e8dc }
.hint { color: #786755; font-size: 24rpx; text-align: right }
.subrows { background: #f0f4ec; padding: 4rpx 0 }
.subrows button { font-size: 28rpx; padding-left: 42rpx; color: #385732 }
.privacy { padding: 0 26rpx 18rpx }
.retry { margin-left: 12rpx }
</style>
