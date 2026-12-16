<template>
  <view class="page profile">
    <view class="heading">个人档案</view>
    <view class="meta">{{ role.name }} · 按需填写，随时可以补充</view>
    <view v-if="loading" class="message">正在读取档案…</view>
    <view v-else-if="loadError" class="message">{{ loadError }}<button class="small" @click="load">重试</button></view>
    <template v-else>
      <view class="tabs">
        <button v-for="item in tabs" :key="item.id" :class="{ selected: section === item.id }"
          :aria-pressed="section === item.id" @click="section = item.id">{{ item.label }}</button>
      </view>
      <template v-if="section === 'basic'">
        <view class="card">
          <view class="measurements">
            <view v-for="field in basics" :key="field.id">
              <view class="label">{{ field.label }}</view>
              <input class="field" :type="field.type" :aria-label="field.aria"
                v-model="bodyDraft[field.id]" :placeholder="field.unit" />
            </view>
          </view>
          <view v-if="weightDate" class="meta">体重取自 {{ weightDate }}，修改后将记入今天。</view>
          <view class="label">生理性别 · 用于估算能量</view>
          <view class="chips">
            <button v-for="item in formulaSexes" :key="item.id" class="chip" :class="{ picked: bodyDraft.formulaSex === item.id }" @click="bodyDraft.formulaSex = item.id">{{ item.label }}</button>
          </view>
          <view class="label">日常活动</view>
          <view class="chips">
            <button v-for="item in activityLevels" :key="item.id" class="chip" :class="{ picked: bodyDraft.activityLevel === item.id }" @click="bodyDraft.activityLevel = item.id">{{ item.label }}</button>
          </view>
          <view class="label">饮食目标</view>
          <GoalCards v-model="goal" />
          <view v-if="goal === 'RECOVERY'" class="message">当前为病后护理，饮食请遵循专业指导。</view>
        </view>
        <view class="card screening">
          <view class="title">能量目标适用情况</view>
          <view class="meta">计算前请确认，可先跳过。</view>
          <view class="chips">
            <button v-for="item in specialCases" :key="item.id" class="chip" :class="{ picked: bodyDraft.special === item.id }" @click="bodyDraft.special = item.id">{{ item.label }}</button>
          </view>
          <view v-if="bodyDraft.special && bodyDraft.special !== 'none' || bodyDraft.age && Number(bodyDraft.age) < 19" class="message">未满 19 岁、孕哺期或需要特殊照护时，饮食目标请咨询专业人员。</view>
        </view>
        <button v-if="energy?.status === 'READY'" class="secondary" @click="showBasis = !showBasis">已保存档案的计算依据 {{ showBasis ? '−' : '＋' }}</button>
        <view v-if="showBasis && energy?.status === 'READY'" class="card">
          <view>静息消耗估算 {{ energy.reeKcal }} 千卡／日</view>
          <view v-for="note in energy.notes" :key="note" class="meta">{{ note }}</view>
        </view>
      </template>
      <template v-if="section === 'preferences'">
        <view class="card">
          <view class="title">喜欢的口味</view>
          <view class="chips">
            <button v-for="name in flavors" :key="name" class="chip" :class="{ picked: draft.flavors.includes(name) }" @click="toggle('flavors', name)">{{ name }}</button>
          </view>
          <button class="secondary" @click="showPreferences = !showPreferences">{{ showPreferences ? '收起食材喜好' : '设置喜欢和不喜欢的食材' }}</button>
          <view v-if="showPreferences">
            <view v-for="name in draft.dislikedNames" :key="name" class="row subline">
              <text>不喜欢{{ name }}</text><button class="small" @click="toggle('dislikedNames', name)">移除</button>
            </view>
            <input v-model="preferenceSearch" class="field" placeholder="搜索食材" aria-label="搜索食材偏好" />
            <view v-for="item in filteredIngredients" :key="item.id" class="subline row">
              <text>{{ item.name }}</text>
              <view v-if="restricted(item.id)" class="meta">已避开</view>
              <view v-else class="row"><button v-for="key in preferenceKeys" :key="key.id" class="small" :class="{ picked: draft[key.id].includes(item.id) }" @click="togglePreference(key.id, item.id)">{{ key.label }}</button></view>
            </view>
          </view>
          <view v-for="group in restrictions" :key="group.id">
            <button class="secondary" :aria-label="'展开或收起' + group.label" @click="group.open = !group.open">{{ group.label }} · 已选 {{ draft[group.id].length }} 种　{{ group.open ? '收起' : '展开' }}</button>
            <view v-if="group.id === 'allergies' && (group.open || draft.allergies.length)" class="risk">过敏食材会从推荐中排除。严重过敏请同时核对配料表和交叉接触风险。</view>
            <view v-if="group.open" class="chips">
              <button v-for="item in catalog.ingredients" :key="item.id" class="chip" :class="{ picked: draft[group.id].includes(item.id) }" @click="toggle(group.id, item.id)">{{ item.name }}</button>
            </view>
          </view>
        </view>
        <view class="card">
          <view v-for="group in options" :key="group.id">
            <view class="label">{{ group.label }}</view>
            <view class="chips">
              <button v-for="item in group.values" :key="item.id" class="chip" :class="{ picked: draft[group.id] === item.id }" @click="draft[group.id] = draft[group.id] === item.id ? '' : item.id">{{ item.label }}</button>
            </view>
          </view>
        </view>
      </template>
      <view v-if="section === 'kitchen'" class="card">
        <view class="row">
          <text class="title">常用人数</text>
          <view class="row">
            <button class="small" :disabled="draft.servings <= 1" @click="draft.servings--">−</button>
            <text>{{ draft.servings }} 人</text>
            <button class="small" :disabled="draft.servings >= 12" @click="draft.servings++">＋</button>
          </view>
        </view>
        <view class="label">常用厨具</view>
        <view class="chips">
          <button v-for="item in catalog.tools" :key="item.id" class="chip" :class="{ picked: draft.tools.includes(item.id) }" @click="toggle('tools', item.id)">{{ item.name }}</button>
        </view>
        <view v-if="!draft.tools.length" class="meta">请至少选择一件常用厨具。</view>
      </view>
      <view v-if="section === 'advanced'" class="card">
        <view class="title">身体与训练</view>
        <view v-for="field in advanced" :key="field.id" class="row input-row">
          <text>{{ field.label }}</text>
          <input class="field" v-model="bodyDraft[field.id]" :type="field.type" :aria-label="field.label" :placeholder="field.unit" />
        </view>
        <view class="row input-row"><text>久坐工作或学习</text><switch :checked="bodyDraft.sedentary === true" @change="bodyDraft.sedentary = $event.detail.value" /></view>
        <view v-for="group in training" :key="group.id">
          <view class="label">{{ group.label }}</view>
          <view class="chips">
            <button v-for="item in group.values" :key="item.id" class="chip" :class="{ picked: bodyDraft[group.id] === item.id }" @click="bodyDraft[group.id] = bodyDraft[group.id] === item.id ? null : item.id">{{ item.label }}</button>
          </view>
        </view>
        <view class="row input-row"><text>规律力量训练</text><switch :checked="bodyDraft.strengthTraining === true" @change="bodyDraft.strengthTraining = $event.detail.value" /></view>
        <button class="secondary" @click="go('goal?period=1')">设置目标周期</button>
        <button class="secondary" @click="go('trends')">查看历史身体记录</button>
      </view>
      <view class="actions">
        <view v-if="saveError" class="risk">{{ saveError }}</view>
        <button class="primary save" :loading="saving" :disabled="saving" @click="submit">保存画像</button>
        <button class="skip" @click="back">暂时跳过</button>
      </view>
    </template>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import GoalCards from '../components/GoalCards.vue'
import { api, getProfile, saveProfile, toast, go } from '../kitchen'
import { readBodyProfile, saveBodyProfile, normalizeBodyProfile, latestWeight } from '../body-profile'
import { estimateCurrentEnergy, saveCurrentEnergy, energyInput } from '../energy'
import { currentRole, roleStorageKey } from '../roles'
import { todayDate } from '../meal-plan'
import { readWellness, savePhysicalRecord, saveWellnessGoal } from '../wellness'
import { effectiveGoal } from '../goal-periods'
import { clearTargetAdjustment } from '../target-adjustment'

const tabs = [
  { id: 'basic', label: '基础档案' }, { id: 'preferences', label: '饮食偏好' },
  { id: 'kitchen', label: '厨房' }, { id: 'advanced', label: '高级' },
]
const basics = [
  { id: 'heightCm', label: '身高', aria: '身高', unit: '厘米', type: 'digit' },
  { id: 'weightKg', label: '体重', aria: '基础体重', unit: '公斤', type: 'digit' },
  { id: 'age', label: '年龄', aria: '年龄', unit: '岁', type: 'number' },
]
const advanced = [
  { id: 'targetWeightKg', label: '目标体重', unit: '公斤', type: 'digit' },
  { id: 'bodyFatPercent', label: '体脂率', unit: '%', type: 'digit' },
  { id: 'waistCm', label: '腰围', unit: '厘米', type: 'digit' },
  { id: 'averageSteps', label: '日均步数', unit: '步', type: 'number' },
  { id: 'workoutsPerWeek', label: '每周运动次数', unit: '次', type: 'number' },
  { id: 'workoutMinutes', label: '每次运动时长', unit: '分钟', type: 'number' },
]
const flavors = ['清淡', '鲜香', '酸甜', '微辣', '麻辣', '酸辣']
const preferenceKeys = [{ id: 'likes', label: '喜欢' }, { id: 'dislikes', label: '不喜欢' }]
const restrictions = ref([{ id: 'allergies', label: '过敏食材', open: false }, { id: 'exclusions', label: '长期忌口', open: false }])
const choices = names => names.map(name => ({ id: name, label: name }))
const options = [
  { id: 'budgetPreference', label: '饮食预算', values: [
    { id: 'economy', label: '经济实惠' }, { id: 'normal', label: '日常开销' }, { id: 'free', label: '灵活安排' },
  ] },
  { id: 'diningStyle', label: '就餐方式', values: choices(['在家做饭', '带饭', '在外就餐']) },
  { id: 'cookingLevel', label: '烹饪水平', values: choices(['刚开始学', '家常菜拿手', '乐于挑战']) },
]
const section = ref('basic')
const role = ref(currentRole())
const goal = ref('BALANCE')
const weightDate = ref('')
const showBasis = ref(false)
const saving = ref(false)
let initialBody, initialGoal, initialWeight
const draft = ref(null)
const catalog = ref({ ingredients: [], tools: [] })
const loading = ref(true)
const loadError = ref('')
const saveError = ref('')
const bodyDraft = ref(null), energy = ref(null), showPreferences = ref(false)
const preferenceSearch = ref('')
const filteredIngredients = computed(() => catalog.value.ingredients.filter(item => item.name.includes(preferenceSearch.value.trim())))
const formulaSexes = [{ id: 'undisclosed', label: '暂不选' }, { id: 'male', label: '男' }, { id: 'female', label: '女' }]
const activityLevels = [{ id: 'INACTIVE', label: '久坐' }, { id: 'LOW_ACTIVE', label: '低活动' }, { id: 'ACTIVE', label: '较活跃' }, { id: 'VERY_ACTIVE', label: '很活跃' }, { id: null, label: '自动判断' }]
const movementOptions = [{ id: 'LOW', label: '日常走动少' }, { id: 'MEDIUM', label: '日常走动一般' }, { id: 'HIGH', label: '日常走动多' }]
const workoutTypes = [{ id: 'NONE', label: '无运动' }, { id: 'STRENGTH', label: '力量' }, { id: 'CARDIO', label: '有氧' }, { id: 'MIXED', label: '混合' }]
const intensityOptions = [{ id: 'LOW', label: '低强度' }, { id: 'MEDIUM', label: '中强度' }, { id: 'HIGH', label: '高强度' }]
const specialCases = [{ id: 'none', label: '无特殊情况' }, { id: 'pregnant', label: '孕期' }, { id: 'nursing', label: '哺乳期' }, { id: 'care', label: '病后护理' }, { id: 'other', label: '其他特殊情况' }]

const training = [
  { id: 'dailyMovement', label: '日常走动', values: movementOptions },
  { id: 'workoutType', label: '训练类型', values: workoutTypes },
  { id: 'workoutIntensity', label: '训练强度', values: intensityOptions },
]

onLoad(params => {
  if (tabs.some(tab => tab.id === params.section)) section.value = params.section
})
onShow(() => {
  if (draft.value && role.value.id === currentRole().id && !loadError.value) return
  load()
})
async function load() {
  loading.value = true
  loadError.value = ''
  try {
    role.value = currentRole()
    draft.value = getProfile()
    const wellness = readWellness()
    goal.value = initialGoal = wellness.goal || 'BALANCE'
    const body = readBodyProfile()
    const weight = latestWeight(body, wellness, todayDate())
    weightDate.value = weight?.date || ''
    initialWeight = weight?.weightKg ?? null
    bodyDraft.value = { ...body, weightKg: initialWeight, activityLevel: energyInput().activityLevel }
    for (const field of [...basics, ...advanced]) bodyDraft.value[field.id] ??= ''
    initialBody = JSON.stringify(bodyDraft.value)
    const [menu, estimate] = await Promise.all([api('/catalog'), estimateCurrentEnergy().catch(() => null)])
    catalog.value = menu
    energy.value = estimate
  } catch (e) { loadError.value = e.message }
  finally { loading.value = false }
}
function restricted(id) {
  return draft.value.allergies.includes(id) || draft.value.exclusions.includes(id)
}
function toggle(key, id) {
  const chosen = draft.value[key]
  draft.value[key] = chosen.includes(id) ? chosen.filter(value => value !== id) : [...chosen, id]
  if (['allergies', 'exclusions'].includes(key) && restricted(id)) {
    draft.value.likes = draft.value.likes.filter(value => value !== id)
    draft.value.dislikes = draft.value.dislikes.filter(value => value !== id)
  }
}
function togglePreference(key, id) {
  if (restricted(id)) return
  toggle(key, id)
  const other = key === 'likes' ? 'dislikes' : 'likes'
  draft.value[other] = draft.value[other].filter(value => value !== id)
}
function back() {
  if (saving.value) return
  if (getCurrentPages().length > 1) uni.navigateBack()
  else uni.reLaunch({ url: '/pages/home' })
}
async function submit() {
  if (saving.value) return
  saving.value = true
  saveError.value = ''
  const snapshot = new Map()
  try {
    const before = effectiveGoal(todayDate())
    if (role.value.id !== currentRole().id) throw new Error('角色已切换，请重新打开档案。')
    if (!draft.value.tools.length) {
      section.value = 'kitchen'
      throw new Error('请选择一件常用厨具。')
    }
    const changed = JSON.stringify(bodyDraft.value) !== initialBody
    const next = normalizeBodyProfile({ ...bodyDraft.value, activityPending: !bodyDraft.value.activityLevel })
    if (weightDate.value && next.weightKg == null) throw new Error('请在身体记录中修改历史体重。')
    for (const key of ['profile', 'wellness', 'bodyProfile', 'targetAdjustment'].map(base => roleStorageKey(base)).concat('sg.roles'))
      snapshot.set(key, uni.getStorageSync(key))
    if (changed) {
      if (weightDate.value && next.weightKg !== initialWeight) {
        const physical = readWellness().days[todayDate()]?.physical || {}
        savePhysicalRecord(todayDate(), { condition: 'UNRECORDED', notes: '', ...physical,
          weight: String(next.weightKg), activityMinutes: String(physical.activityMinutes ?? '') })
      }
      if (weightDate.value) next.weightKg = readBodyProfile().weightKg
      saveBodyProfile(next)
    }
    saveProfile(draft.value)
    if (goal.value !== initialGoal) saveWellnessGoal(goal.value)
    if (effectiveGoal(todayDate()) !== before) clearTargetAdjustment()
    snapshot.clear()
    if ((changed || initialGoal !== goal.value) && next.special != null) await saveCurrentEnergy()
    toast('已保存饮食画像')
    saving.value = false
    back()
  } catch (e) {
    for (const [key, value] of snapshot) {
      if (value === '' || value == null) uni.removeStorageSync(key)
      else uni.setStorageSync(key, value)
    }
    saveError.value = e.message
  } finally { saving.value = false }
}
</script>
<style scoped>
.profile { padding-top:24rpx }
.heading { font-size:48rpx; margin-bottom:8rpx }
.tabs { display:flex; background:#f2e9db; border-radius:24rpx; padding:7rpx; margin:24rpx 0 }
.tabs button { flex:1; font-size:26rpx; background:transparent; color:#705e4d; padding:0; margin:0; line-height:76rpx }
.tabs .selected { color:#385b41; background:#fffdf7; border-radius:19rpx; font-weight:650 }
.label { margin:26rpx 0 14rpx; font-size:28rpx; font-weight:600 }
.measurements { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:14rpx }
.measurements .label { margin-top:0 }
.field { width:100%; height:78rpx; border-radius:16rpx; background:#f7f2e8; box-sizing:border-box; padding:0 16rpx; font-size:29rpx }
.input-row { padding:14rpx 0; border-bottom:1px solid #f0e5d5 }
.input-row .field { width:200rpx; text-align:right }
.profile .chip { font-size:26rpx; padding:14rpx 20rpx }
.profile .picked { background:#42664c; border-color:#42664c; color:white }
.screening .chips { margin-top:16rpx }
.risk { color:#95451f; font-size:26rpx; margin:16rpx 0; line-height:1.5 }
.actions { position:sticky; bottom:0; padding:14rpx 0 calc(14rpx + env(safe-area-inset-bottom)); background:#fff6e9; z-index:3; display:flex; flex-wrap:wrap; align-items:center; gap:14rpx }
.actions .risk { width:100% }
.save { margin:0; flex:1; background:#42664c; border-radius:24rpx }
.skip { background:transparent; color:#74604e; font-size:27rpx; margin:0 }
</style>
