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
      <view class="meta">计划吃了什么由计划页安排；这里记录实际吃了什么，两者不会自动互相覆盖。</view>

      <view class="chips tabs">
        <button class="chip" :class="{ picked: tab === 'food' }" @click="tab = 'food'">饮食记录</button>
        <button class="chip" :class="{ picked: tab === 'body' }" @click="tab = 'body'">身体记录</button>
      </view>

      <template v-if="tab === 'food'">
        <view class="section">从计划确认吃过</view>
        <view v-if="!actualDay.length" class="meta">这一天还没有从计划里确认吃过的菜。</view>
        <view v-for="item in actualDay" :key="item.key" class="subline row">
          <view>{{ item.title }} · {{ label(meals, item.meal) }}</view>
          <button class="small" @click="removeActual(item.key)">撤销已吃</button>
        </view>
        <view v-if="actualDay.length" class="meta">确认吃过只记录菜名与餐次；如需食物类别和克数，请在下方另行记录。</view>

        <view class="section">实际吃过的食物</view>
        <view v-if="!day.foods.length" class="message">这一天还没有饮食记录。</view>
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
        <button class="secondary" @click="foodOpen = !foodOpen">{{ foodOpen ? '收起' : '记录一项食物' }}</button>
        <button class="secondary" :disabled="recognizing" @click="pickPhoto">
          {{ recognizing ? '正在识别照片…' : '拍照识别食物（AI 草案）' }}
        </button>
        <view v-if="recognizeError" class="message">{{ recognizeError }}</view>
        <view v-if="draftFoods.length" class="card draft-card">
          <view class="section draft-title">识别结果草案</view>
          <view class="meta">AI 只根据照片给出估算。请核对名称、克数和餐次，确认后才会写入本机饮食记录。</view>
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
          <view v-if="day.physical.activityMinutes !== null" class="meta">已活动 {{ day.physical.activityMinutes }} 分钟</view>
          <view v-if="day.physical.trainingKind && day.physical.trainingKind !== 'UNRECORDED'" class="meta">今天安排：{{ label(trainingKinds, day.physical.trainingKind) }}</view>
          <view v-if="day.physical.activityKcal != null" class="meta">手动记录运动消耗 {{ day.physical.activityKcal }} 千卡</view>
          <view v-if="day.physical.notes" class="copy note">备注与照护医嘱：{{ day.physical.notes }}</view>
        </view>
        <view v-else class="message">这一天还没有身体记录。</view>
        <button class="secondary" @click="editPhysical">编辑身体记录</button>
        <view v-if="bodyOpen" class="card">
          <view class="meta">体重（千克），可留空</view>
          <input v-model="body.weight" class="field" type="digit" placeholder="例如 65.5" />
          <view class="meta field-label">实际活动时长（分钟），可留空</view>
          <input v-model="body.activityMinutes" class="field" type="number" placeholder="例如 20" />
          <view class="meta field-label">今天的训练安排</view>
          <view class="chips">
            <button v-for="item in trainingKinds" :key="item.id" class="chip" :class="{ picked: body.trainingKind === item.id }" @click="body.trainingKind = item.id">{{ item.label }}</button>
          </view>
          <view class="meta field-label">运动消耗（千卡），可留空</view>
          <input v-model="body.activityKcal" class="field" type="number" placeholder="按运动设备读数手动填写" />
          <view class="meta">这里只记录你填写的数值；不会根据活动分钟数推算千卡。</view>
          <view class="meta field-label">身体状态</view>
          <view class="chips">
            <button v-for="item in conditions" :key="item.id" class="chip" :class="{ picked: body.condition === item.id }" @click="body.condition = item.id">{{ item.label }}</button>
          </view>
          <view class="meta field-label">备注与照护医嘱，仅保存在设备上</view>
          <textarea v-model="body.notes" class="field notes" maxlength="500" placeholder="记录当天的情况和医护人员给出的要求" />
          <button class="primary" @click="saveBody">保存身体记录</button>
          <button v-if="day.physical" class="secondary" @click="clearBody">清除身体记录</button>
        </view>
        <view class="meta">身体数据属于当前角色的私有记录，可在这里查看或删除；完整资料在「我的 → 身体数据 / 饮食偏好」里调整。</view>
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
import { effectiveGoal } from '../goal-periods'
import { shiftPlanDate, todayDate } from '../meal-plan'
import { readActualMeals, undoEaten } from '../progress'
import {
  addDiaryFood, clearPhysicalRecord, deleteDiaryFood, diaryMeals, emptyPhysicalRecord,
  foodGroupTotals, foodGroups, readWellness, savePhysicalRecord, wellnessAdviceInput,
  wellnessConditions, wellnessGoals, trainingKinds,
} from '../wellness'

const goals = wellnessGoals, groups = foodGroups, meals = diaryMeals, conditions = wellnessConditions
const today = todayDate()
const date = ref(today)
const tab = ref('food')
const data = ref({ goal: null, days: {} })
const error = ref(''), adviceError = ref(''), advice = ref(null), busy = ref(false)
const foodOpen = ref(false), bodyOpen = ref(false)
const recognizing = ref(false), recognizeError = ref(''), draftFoods = ref([]), draftMeal = ref('dinner')
const food = ref({ meal: 'dinner', group: 'STAPLE', name: '', grams: '' })
const body = ref({ weight: '', activityMinutes: '', activityKcal: '', trainingKind: 'UNRECORDED', condition: 'UNRECORDED', notes: '' })
const activeTodayGoal = ref('BALANCE')
const actualMeals = ref([])
const day = computed(() => data.value.days[date.value] || { foods: [], physical: null })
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

/** 只把照片交给后端识别，识别结果停留在草案状态，必须由本人确认后才写记录。 */
function fileToBase64(path) {
  // #ifdef H5
  return fetch(path).then((response) => response.blob()).then((blob) => new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result).split(',')[1] || '')
    reader.onerror = () => reject(new Error('照片读取失败，请重试。'))
    reader.readAsDataURL(blob)
  }))
  // #endif
  // #ifdef MP-WEIXIN
  return new Promise((resolve, reject) => {
    uni.getFileSystemManager().readFile({
      filePath: path,
      encoding: 'base64',
      success: (res) => resolve(res.data),
      fail: () => reject(new Error('照片读取失败，请重试。')),
    })
  })
  // #endif
}

function pickPhoto() {
  if (recognizing.value) return
  recognizeError.value = ''
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['camera', 'album'],
    success: async (res) => {
      const path = Array.isArray(res.tempFilePaths) ? res.tempFilePaths[0] : ''
      if (!path) return
      recognizing.value = true
      try {
        const base64 = await fileToBase64(path)
        if (!base64) throw new Error('照片读取失败，请重试。')
        const mime = /\.png$/i.test(path) ? 'png' : 'jpeg'
        const result = await api('/food-recognition',
          { image: 'data:image/' + mime + ';base64,' + base64, meal: draftMeal.value },
          { timeout: 60000 })
        const foods = Array.isArray(result?.foods) ? result.foods : []
        if (!foods.length) throw new Error('没有识别出可以确认的食物，请换一张更清楚的照片。')
        draftFoods.value = foods.map((item) => ({
          name: String(item.name || '').slice(0, 40),
          grams: String(item.grams ?? ''),
          group: item.group || 'OTHER',
          confidence: Number(item.confidence) || 0,
          estimated: result.estimated !== false,
        }))
      } catch (e) {
        draftFoods.value = []
        recognizeError.value = e.message || '照片识别失败，请稍后重试。'
      } finally {
        recognizing.value = false
      }
    },
  })
}

function removeDraft(index) {
  draftFoods.value = draftFoods.value.filter((_, at) => at !== index)
}

function clearDraft() {
  draftFoods.value = []
  recognizeError.value = ''
}

function saveDraft() {
  const items = draftFoods.value.map((item) => ({
    name: String(item.name || '').trim(),
    grams: Number(item.grams),
    group: item.group,
    meal: draftMeal.value,
  }))
  if (!items.length) return
  for (const item of items) {
    if (!item.name || item.name.length > 80) {
      uni.showToast({ title: '请先填写食物名称', icon: 'none' })
      return
    }
    if (!Number.isInteger(item.grams) || item.grams < 1 || item.grams > 5000) {
      uni.showToast({ title: '克数请填写 1 至 5000 的整数', icon: 'none' })
      return
    }
  }
  try {
    for (const item of items) addDiaryFood(date.value, item)
    draftFoods.value = []
    changed()
    uni.showToast({ title: '已写入饮食记录', icon: 'none' })
  } catch (e) {
    uni.showToast({ title: e.message, icon: 'none' })
  }
}
function editPhysical() {
  const current = day.value.physical || emptyPhysicalRecord()
  body.value = {
    weight: current.weight === null ? '' : String(current.weight),
    activityMinutes: current.activityMinutes === null ? '' : String(current.activityMinutes),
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
.field { width: 100%; background: #f2f1e7; border-radius: 10rpx; padding: 15rpx; margin-top: 8rpx; min-height: 75rpx; box-sizing: border-box }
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
