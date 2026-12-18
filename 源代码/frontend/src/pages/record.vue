<template>
  <view class="page">
    <view class="heading">饮食与身体记录</view>
    <view v-if="error" class="message">{{ error }}<button class="small" @click="load">重试</button></view>
    <template v-else>
      <view class="row date-row">
        <button class="small" @click="move(-1)">前一天</button>
        <picker mode="date" :value="date" :end="today" @change="setDate">
          <view class="small">{{ date }}　⌄</view>
        </picker>
        <button class="small" :disabled="date === today" @click="move(1)">后一天</button>
      </view>

      <view class="chips tabs">
        <button class="chip" :class="{ picked: tab === 'food' }" @click="tab = 'food'">饮食记录</button>
        <button class="chip" :class="{ picked: tab === 'body' }" @click="tab = 'body'">身体记录</button>
      </view>

      <template v-if="tab === 'food'">
        <view v-if="actualDay.length" class="section">从计划确认吃过</view>
        <view v-for="item in actualDay" :key="item.key" class="subline row">
          <view>{{ item.title }} · {{ label(meals, item.meal) }} · {{ item.servings || 1 }} 人份</view>
          <button class="small" @click="removeActual(item.key)">撤销已吃</button>
        </view>
        <view v-if="actualDay.length" class="meta">其他食物可按克数补记。</view>

        <view class="section">实际吃过的食物</view>
        <view v-if="!day.foods.length && !actualDay.length" class="meta">记下今天吃了什么吧。</view>
        <view v-for="item in day.foods" :key="item.key" class="subline row">
          <view>
            <view>{{ item.name }} · {{ label(meals, item.meal) }}</view>
            <view class="meta">{{ label(groups, item.group) }} · {{ item.grams }} 克</view>
          </view>
          <button class="small" @click="removeFood(item.key)">删除</button>
        </view>
        <view v-if="day.foods.length" class="meta totals">
          {{ groups.filter((g) => totals[g.id]).map((g) => g.label + ' ' + totals[g.id] + ' 克').join(' · ') }}
        </view>
        <button class="secondary" @click="toggleComplete">{{ day.foodLogComplete ? '✓ 当日饮食已完整记录（点击撤销）' : '我已完整记录这一天吃的食物' }}</button>
        <view class="meta">确认后，营养信息齐全的日子会计入周报平均值。</view>
        <button class="secondary" @click="foodOpen = !foodOpen">{{ foodOpen ? '收起' : '记录一项食物' }}</button>
        <button class="secondary" :disabled="recognizing" @click="pickPhoto">
          {{ recognizing ? '正在识别照片…' : '拍照识别食物（AI 草案）' }}
        </button>
        <view v-if="recognizeError" class="message">{{ recognizeError }}<button v-if="photoSetupNeeded" class="small" @click="go('api-settings')">去连接 AI</button></view>
        <view v-if="draftFoods.length" class="card draft-card">
          <view class="section draft-title">识别结果草案</view>
          <view class="meta">照片识别的份量为估算值，请核对食物、重量和餐次。</view>
          <view class="chips draft-meals">
            <button v-for="item in meals" :key="item.id" class="chip" :class="{ picked: draftMeal === item.id }"
              @click="draftMeal = item.id">{{ item.label }}</button>
          </view>
          <view v-for="(item, index) in draftFoods" :key="index" class="draft-row">
            <input v-model="item.name" class="field draft-name" maxlength="40" placeholder="食物名称" />
            <view class="draft-amount">
              <input v-model="item.grams" class="field draft-grams" type="number" placeholder="克数" />
              <text class="meta">克</text>
            </view>
            <view class="chips">
              <button v-for="group in groups" :key="group.id" class="chip tiny"
                :class="{ picked: item.group === group.id }" @click="item.group = group.id">{{ group.label }}</button>
            </view>
            <view class="row draft-actions">
              <text class="meta">置信度 {{ Math.round((item.confidence || 0) * 100) }}% · {{ item.estimated ? '估算重量' : '' }}</text>
              <button class="small" @click="removeDraft(index)">移除</button>
            </view>
          </view>
          <button class="primary" @click="saveDraft">确认写入饮食记录</button>
          <button class="secondary" :disabled="pantryBusy" @click="saveDraftToPantry">
            {{ pantryBusy ? '正在放进冰箱…' : '这批食材放进冰箱' }}
          </button>
          <button class="secondary" @click="clearDraft">放弃这次识别</button>
        </view>
        <view v-if="foodOpen" class="card">
          <view class="meta">餐次</view>
          <view class="chips">
            <button v-for="item in meals" :key="item.id" class="chip" :class="{ picked: food.meal === item.id }" @click="food.meal = item.id">{{ item.label }}</button>
          </view>
          <view class="meta field-label">食物类别</view>
          <view class="chips">
            <button v-for="item in groups" :key="item.id" class="chip" :class="{ picked: food.group === item.id }" @click="food.group = item.id">{{ item.label }}</button>
          </view>
          <view class="meta field-label">食物名称</view>
          <input v-model="food.name" class="field" maxlength="80" placeholder="例如米饭" />
          <view class="meta field-label">克数</view>
          <input v-model="food.grams" class="field" type="number" placeholder="例如150" />
          <button class="primary" @click="saveFood">保存饮食记录</button>
        </view>
      </template>

      <template v-else>
        <view class="section">这一天的身体情况</view>
        <view v-if="day.physical" class="card">
          <view>{{ label(conditions, day.physical.condition) }}</view>
          <view v-if="day.physical.weight !== null" class="meta">体重 {{ day.physical.weight }} 千克</view>
          <view v-if="day.physical.waistCm != null" class="meta">腰围 {{ day.physical.waistCm }} 厘米</view>
          <view v-if="day.physical.bodyFatPercent != null" class="meta">体脂率 {{ day.physical.bodyFatPercent }}%</view>
          <view v-if="day.physical.steps != null" class="meta">步数 {{ day.physical.steps }}</view>
          <view v-if="day.physical.activityMinutes !== null" class="meta">已活动 {{ day.physical.activityMinutes }} 分钟</view>
          <view v-if="day.physical.trainingKind && day.physical.trainingKind !== 'UNRECORDED'" class="meta">今天安排：{{ label(trainingKinds, day.physical.trainingKind) }}</view>
          <view v-if="day.physical.trainingKind && !['UNRECORDED', 'REST'].includes(day.physical.trainingKind)" class="meta">{{ day.physical.trainingCompleted ? '已完成训练' : '未确认完成训练' }}</view>
          <view v-if="day.physical.activityKcal != null" class="meta">手动记录运动消耗 {{ day.physical.activityKcal }} 千卡</view>
          <view v-if="day.physical.strengthSets != null" class="meta">力量训练 {{ day.physical.strengthSets }} 组</view>
          <view v-if="day.physical.trainingPerformance" class="meta">训练表现：{{ day.physical.trainingPerformance }}</view>
          <view v-if="day.physical.notes" class="copy note">备注与照护医嘱：{{ day.physical.notes }}</view>
        </view>
        <view v-else class="message">这一天还没有身体记录。</view>
        <button class="secondary" @click="editPhysical">编辑身体记录</button>
        <view v-if="bodyOpen" class="card">
          <view class="meta">体重（千克），可留空</view>
          <input v-model="body.weight" class="field" type="digit" placeholder="例如 65.5" />
          <view class="meta field-label">腰围（厘米），可留空</view>
          <input v-model="body.waistCm" class="field" type="digit" placeholder="例如 75" />
          <view class="meta field-label">体脂率（%），可留空</view>
          <input v-model="body.bodyFatPercent" class="field" type="digit" placeholder="例如 22.5" />
          <view class="meta field-label">每日步数，可留空</view>
          <input v-model="body.steps" class="field" type="number" placeholder="例如 8000" />
          <view class="meta field-label">实际活动时长（分钟），可留空</view>
          <input v-model="body.activityMinutes" class="field" type="number" placeholder="例如 20" />
          <view class="meta field-label">今天的训练安排</view>
          <view class="chips">
            <button v-for="item in trainingKinds" :key="item.id" class="chip" :class="{ picked: body.trainingKind === item.id }" @click="body.trainingKind = item.id">{{ item.label }}</button>
          </view>
          <button v-if="!['UNRECORDED', 'REST'].includes(body.trainingKind)" class="secondary" @click="body.trainingCompleted = !body.trainingCompleted">{{ body.trainingCompleted ? '✓ 今天实际完成了训练' : '今天实际完成了训练' }}</button>
          <view class="meta field-label">运动消耗（千卡），可留空</view>
          <input v-model="body.activityKcal" class="field" type="number" placeholder="按运动设备读数手动填写" />
          <view class="meta field-label">力量训练组数，可留空</view>
          <input v-model="body.strengthSets" class="field" type="number" placeholder="例如 12" />
          <view class="meta field-label">训练表现，可留空</view>
          <input v-model="body.trainingPerformance" class="field" maxlength="200" placeholder="例如深蹲 40kg × 8 次，状态良好" />
          <view class="meta">可填手表或运动软件显示的消耗。</view>
          <view class="meta field-label">身体状态</view>
          <view class="chips">
            <button v-for="item in conditions" :key="item.id" class="chip" :class="{ picked: body.condition === item.id }" @click="body.condition = item.id">{{ item.label }}</button>
          </view>
          <view class="meta field-label">备注与照护医嘱，仅保存在设备上</view>
          <textarea v-model="body.notes" class="field notes" maxlength="500" placeholder="记录当天的情况和医护人员给出的要求" />
          <button class="primary" @click="saveBody">保存身体记录</button>
          <button v-if="day.physical" class="secondary" @click="clearBody">清除身体记录</button>
        </view>
        <button class="secondary" @click="go('profile')">查看身体基础资料</button>
      </template>

      <view v-if="date === today" class="card">
        <view class="section advice-title">今日建议</view>
        <view class="meta">只发送目标、身体状态、活动分钟和近七天食物类别克数；食物名称、体重与备注留在本机。</view>
        <view class="meta">本次采用：{{ label(goals, activeTodayGoal) }}</view>
        <button class="primary" :disabled="busy" @click="generate">{{ busy ? '正在分析…' : '生成今日建议' }}</button>
        <view v-if="adviceError" class="message">{{ adviceError }}</view>
        <view v-if="advice">
          <view class="accent">{{ advice.source }}</view>
          <view class="copy">{{ advice.summary }}</view>
          <view class="section">下一餐</view>
          <view class="copy">{{ advice.diet }}</view>
          <view class="section">活动安排</view>
          <view class="copy">{{ advice.activity }}</view>
        </view>
      </view>
    </template>
  </view>
</template>
<script setup>
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { api, go } from '../kitchen'
import { addPantryGrams } from '../household'
import { pickPhoto as choosePhoto, recognizePhoto } from '../photo-intake'
import { effectiveGoal } from '../goal-periods'
import { shiftPlanDate, todayDate } from '../meal-plan'
import { readActualMeals, undoEaten } from '../progress'
import {
  addDiaryFood, clearPhysicalRecord, deleteDiaryFood, diaryMeals, emptyPhysicalRecord,
  foodGroupTotals, foodGroups, readWellness, savePhysicalRecord, setFoodLogComplete, wellnessAdviceInput,
  wellnessConditions, wellnessGoals, trainingKinds,
} from '../wellness'

const goals = wellnessGoals, groups = foodGroups, meals = diaryMeals, conditions = wellnessConditions
const today = todayDate()
const date = ref(today)
const tab = ref('food')
const data = ref({ goal: null, days: {} })
const error = ref(''), adviceError = ref(''), advice = ref(null), busy = ref(false)
const foodOpen = ref(false), bodyOpen = ref(false)
const recognizing = ref(false), recognizeError = ref(''), draftFoods = ref([]), draftMeal = ref('dinner'), photoSetupNeeded = ref(false)
const pantryBusy = ref(false)
const food = ref({ meal: 'dinner', group: 'STAPLE', name: '', grams: '' })
const body = ref({ weight: '', waistCm: '', bodyFatPercent: '', steps: '', activityMinutes: '', activityKcal: '', strengthSets: '', trainingPerformance: '', trainingCompleted: false, trainingKind: 'UNRECORDED', condition: 'UNRECORDED', notes: '' })
const activeTodayGoal = ref('BALANCE')
const actualMeals = ref([])
const day = computed(() => data.value.days[date.value] || { foods: [], physical: null, foodLogComplete: false })
const actualDay = computed(() => actualMeals.value.filter((item) => item.date === date.value))
const totals = computed(() => foodGroupTotals(day.value.foods))
const label = (items, id) => items.find((item) => item.id === id)?.label || id

let requestId = 0
function load() {
  try {
    data.value = readWellness()
    actualMeals.value = readActualMeals()
    activeTodayGoal.value = effectiveGoal(today)
    error.value = ''
  } catch (e) { error.value = e.message }
}
function changed() {
  requestId++
  busy.value = false
  advice.value = null
  adviceError.value = ''
  load()
}
function removeActual(key) {
  try { actualMeals.value = undoEaten(key) } catch (e) { error.value = e.message }
}
function move(days) {
  const next = shiftPlanDate(date.value, days)
  if (next && next <= today) { date.value = next; changed() }
}
function setDate(event) {
  if (event.detail.value <= today) { date.value = event.detail.value; changed() }
}
function saveFood() {
  try {
    addDiaryFood(date.value, food.value)
    food.value = { meal: food.value.meal, group: food.value.group, name: '', grams: '' }
    foodOpen.value = false
    changed()
  } catch (e) { uni.showToast({ title: e.message, icon: 'none' }) }
}
function removeFood(key) {
  try { deleteDiaryFood(date.value, key); changed() } catch (e) { error.value = e.message }
}
function toggleComplete() {
  try { setFoodLogComplete(date.value, !day.value.foodLogComplete); changed() }
  catch (e) { error.value = e.message }
}

/** 只把照片交给后端识别，识别结果停留在草案状态，必须由本人确认后才写记录。 */
async function pickPhoto() {
  if (recognizing.value) return
  recognizeError.value = ''
  photoSetupNeeded.value = false
  try {
    const status = await api('/ai/status')
    if (!status?.configured) {
      recognizeError.value = '拍照识别需要先连接 AI；也可以手动记录食物。'
      photoSetupNeeded.value = true
      return
    }
  } catch (e) { recognizeError.value = e.message || '暂时无法检查 AI 连接'; return }
  const path = await choosePhoto()
  if (!path) return
  recognizing.value = true
  try {
    const result = await recognizePhoto(path, draftMeal.value)
    draftFoods.value = result.foods
  } catch (e) {
    draftFoods.value = []
    recognizeError.value = e.message || '照片识别失败，请稍后重试。'
  } finally {
    recognizing.value = false
  }
}

function removeDraft(index) {
  draftFoods.value = draftFoods.value.filter((_, at) => at !== index)
}

function clearDraft() {
  draftFoods.value = []
  recognizeError.value = ''
}

function checkedDraftItems() {
  const items = draftFoods.value.map((item) => ({
    name: String(item.name || '').trim(),
    grams: Number(item.grams),
    group: item.group,
    meal: draftMeal.value,
  }))
  if (!items.length) return null
  for (const item of items) {
    if (!item.name || item.name.length > 80) {
      uni.showToast({ title: '请先填写食物名称', icon: 'none' })
      return null
    }
    if (!Number.isInteger(item.grams) || item.grams < 1 || item.grams > 5000) {
      uni.showToast({ title: '克数请填写 1 至 5000 的整数', icon: 'none' })
      return null
    }
  }
  return items
}

function saveDraft() {
  const items = checkedDraftItems()
  if (!items) return
  try {
    for (const item of items) addDiaryFood(date.value, item)
    draftFoods.value = []
    changed()
    uni.showToast({ title: '已写入饮食记录', icon: 'none' })
  } catch (e) {
    uni.showToast({ title: e.message, icon: 'none' })
  }
}

/** 同一份草案也能直接补进冰箱库存，适合“拍一下把买回来的菜入库”。 */
async function saveDraftToPantry() {
  const items = checkedDraftItems()
  if (!items || pantryBusy.value) return
  pantryBusy.value = true
  try {
    const catalog = await api('/catalog')
    const { matched, created } = addPantryGrams(
      items.map((item) => ({ name: item.name, grams: item.grams })),
      catalog.ingredients || [])
    draftFoods.value = []
    uni.showToast({
      title: '已放进冰箱 ' + (matched.length + created.length) + ' 种食材',
      icon: 'none',
    })
  } catch (e) {
    uni.showToast({ title: e.message, icon: 'none' })
  } finally {
    pantryBusy.value = false
  }
}
function editPhysical() {
  const current = day.value.physical || emptyPhysicalRecord()
  body.value = {
    weight: current.weight === null ? '' : String(current.weight),
    activityMinutes: current.activityMinutes === null ? '' : String(current.activityMinutes),
    waistCm: current.waistCm == null ? '' : String(current.waistCm),
    bodyFatPercent: current.bodyFatPercent == null ? '' : String(current.bodyFatPercent),
    steps: current.steps == null ? '' : String(current.steps),
    strengthSets: current.strengthSets == null ? '' : String(current.strengthSets),
    trainingPerformance: current.trainingPerformance || '',
    trainingCompleted: current.trainingCompleted || false,
    activityKcal: current.activityKcal == null ? '' : String(current.activityKcal),
    trainingKind: current.trainingKind || 'UNRECORDED',
    condition: current.condition,
    notes: current.notes,
  }
  bodyOpen.value = true
}
function saveBody() {
  try {
    savePhysicalRecord(date.value, body.value)
    bodyOpen.value = false
    changed()
  } catch (e) { uni.showToast({ title: e.message, icon: 'none' }) }
}
function clearBody() {
  try { clearPhysicalRecord(date.value); bodyOpen.value = false; changed() } catch (e) { error.value = e.message }
}
async function generate() {
  const thisRequest = ++requestId
  busy.value = true
  advice.value = null
  adviceError.value = ''
  try {
    const result = await api('/wellness/advice', wellnessAdviceInput({ ...data.value, goal: activeTodayGoal.value }, today))
    if (thisRequest === requestId) advice.value = result
  } catch (e) {
    if (thisRequest === requestId) adviceError.value = e.message
  } finally {
    if (thisRequest === requestId) busy.value = false
  }
}
onLoad((params) => {
  if (params?.date && params.date <= today && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) date.value = params.date
  if (params?.tab === 'body') tab.value = 'body'
})
onShow(load)
</script>
<style scoped>
.date-row, .tabs, .totals { margin-top: 26rpx }
.field-label { margin-top: 22rpx }
.field { width: 100%; background: #fff6e9; border-radius: 10rpx; padding: 15rpx; margin-top: 8rpx; min-height: 75rpx; box-sizing: border-box }
.notes { min-height: 130rpx }
.note { white-space: pre-wrap; margin-top: 14rpx }
.advice-title { margin-top: 0 }
.draft-card { padding: 22rpx 24rpx }
.draft-title { margin-top: 0 }
.draft-meals { margin: 14rpx 0 }
.draft-row { padding: 16rpx 0; border-top: 1px solid #ebece2 }
.draft-name { margin-top: 0 }
.draft-amount { display: flex; align-items: center; gap: 10rpx; margin-top: 10rpx }
.draft-grams { width: 180rpx; margin-top: 0 }
.chip.tiny { padding: 8rpx 16rpx; font-size: 22rpx }
.draft-actions { margin-top: 10rpx; align-items: center }
</style>
