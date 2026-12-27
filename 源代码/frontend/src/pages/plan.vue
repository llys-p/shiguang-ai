<template>
  <view class="page journal sg-plan">
    <view class="heading">饮食计划</view>
    <view class="calendar-panel card">
    <view class="week-nav">
      <button class="small" @click="moveWeek(-7)">上一周</button>
      <button class="small" :class="{ picked: currentWeek }" @click="openThisWeek">本周</button>
      <button class="small" @click="moveWeek(7)">下一周</button>
    </view>
    <view class="week-range">{{ rangeLabel }}</view>
    <view class="days">
      <button
        v-for="day in days"
        :key="day.date"
        class="day-chip"
        :class="{ picked: day.date === selectedDate, today: day.date === today }"
        @click="selectDate(day.date)"
      >
        <view class="day-name">{{ day.weekday }}</view>
        <view class="day-num">{{ day.day }}</view>
        <view class="day-dot" :class="{ filled: day.planned > 0 }" />
      </button>
    </view>

    </view>
    <view v-if="readError" class="message">{{ readError }}<button class="small retry" @click="refresh">重试</button></view>
    <template v-else>
      <view v-if="actionError" class="message">{{ actionError }}</view>
      <view v-if="planNotice" class="message" aria-live="polite">{{ planNotice }}</view>

      <view class="row day-head">
        <view>
          <view class="section first">{{ selectedLabel }}</view>
          <view class="meta">{{ selectedDone }}/{{ selectedEntries.length }} 已吃</view>
        </view>
        <text v-if="selectedDate === today" class="today-tag">今天</text>
      </view>

      <view class="row arrange-row">
        <button class="primary arrange" :disabled="planning" @click="arrangeDay">{{ planning ? '正在安排…' : 'AI 安排这一天' }}</button>
        <button class="secondary arrange" :disabled="planning" @click="arrangeWeek">AI 安排本周</button>
      </view>
      <view v-if="dayEnergy?.targetKcal || dayNutrition?.listedItems" class="card nutrition-day">
        <view class="row">
          <view class="section first">计划摄入 · 按计划份量</view>
          <button v-if="dayNutrition?.listedItems" class="small" @click="showNutrition = !showNutrition">{{ showNutrition ? '收起' : '营养详情' }}</button>
        </view>
        <view v-if="dayEnergy?.targetKcal" class="meta">目标 {{ dayEnergy.targetKcal }} kcal／日 · 蛋白质 {{ dayEnergy.proteinGrams }} g／日</view>
        <view v-if="dayNutrition?.complete" class="subline">约 {{ dayNutrition.total.kcal }} kcal · 蛋白质 {{ dayNutrition.total.protein }} g</view>
        <view v-else-if="dayNutrition?.listedItems" class="meta">还有 {{ dayNutrition.listedItems - dayNutrition.coveredItems }} 道菜待补充营养信息</view>
        <view v-if="showNutrition && dayNutrition?.listedItems" class="meta">
          <view v-if="dayNutrition.complete">碳水 {{ dayNutrition.total.carbs }} g · 脂肪 {{ dayNutrition.total.fat }} g · 纤维 {{ dayNutrition.total.fiber }} g</view>
          <template v-else>
            <view v-if="dayNutrition.coveredItems">其中 {{ dayNutrition.coveredItems }} 道菜合计约 {{ dayNutrition.knownOnly.kcal }} kcal</view>
            <view v-for="(row,index) in dayNutrition.items" :key="index">{{ selectedEntries[index]?.detail.dish.title }} · {{ row.complete ? '约 ' + row.total.kcal + ' kcal' : '待补充' }}</view>
            <view v-for="reason in dayNutrition.missing" :key="reason">{{ cleanReason(reason) }}</view>
          </template>
          普通菜按每人一份，留餐按安排份量估算。实际吃了多少，可在下方点“记吃”。
        </view>
      </view>
      <view class="meta">按目标、忌口和库存搭配，午晚餐各选至少两道菜。</view>

      <view v-if="leftoverRows.length" class="card">
        <view class="section">留餐备忘</view>
        <view class="meta">请先确认保存情况。移除备忘不会记吃或扣库存。</view>
        <view v-for="row in leftoverRows" :key="row.key" class="row">
          <text>{{ row.date }} · {{ row.title }} · {{ row.reserved.length ? "已安排" : "剩余 "+row.available+" 人份" }}</text>
          <button v-if="!row.reserved.length" class="small" @click="saveLeft(row,null)">移除</button>
        </view>
      </view>
      <view v-for="meal in dayMeals" :key="meal.id" class="card meal-card" :data-sg-meal="meal.id">
        <view class="row meal-head">
          <view><text class="meal-title">{{ meal.label }}</text><text class="meal-count">{{ meal.entries.length }}/{{ mealTarget(meal.id) }} 道</text></view>
          <view class="row meal-tools">
            <button class="small" @click="go('ai-meal?date=' + selectedDate + '&meal=' + meal.id)">推荐</button>
            <button class="small" @click="go('select?pantry=1&planDate=' + selectedDate)">自己选</button>
          </view>
        </view>
        <button v-if="selectedDate <= today && meal.entries.length > 1 && pendingRows(meal).length" class="small" @click="openMeal(meal)">整餐记吃</button>
        <view v-if="mealDraft?.id === meal.id && mealDraft.date === selectedDate" class="card">
          <view class="meta">实际吃下几人份？没吃填 0</view>
          <view v-for="row in mealDraft.rows" :key="row.entry.key" class="row">
            <text>{{ row.entry.detail.dish.title }}</text>
            <input style="width:120rpx;background:#fff" type="digit" v-model="row.servings"/>
          </view>
          <button class="small" @click="mealDraft=null">取消</button>
          <button class="small picked" @click="saveMeal">确认记吃</button>
        </view>
        <view v-if="meal.entries.length < mealTarget(meal.id)" class="meta empty">{{ meal.entries.length ? '还可搭配 ' + (mealTarget(meal.id) - meal.entries.length) + ' 道菜' : '待安排' }}</view>
        <view v-for="entry in meal.entries" :key="entry.key" class="entry">
          <image v-if="recipePhoto(entry.detail.dish.id, entry.detail.dish.title)" class="entry-photo" :src="recipePhoto(entry.detail.dish.id, entry.detail.dish.title).src" mode="aspectFill" lazy-load @click="openDetail(entry.key)" />
          <button class="entry-recipe" @click="openDetail(entry.key)">
            <view class="entry-title">{{ entry.detail.dish.title }} <text class="entry-arrow">›</text></view>
            <view v-if="entry.allergens.length" class="conflict">过敏提醒 · 含{{ entry.allergens.join('、') }}，请勿食用</view>
            <view v-if="entry.conflict.length" class="conflict">含忌口：{{ entry.conflict.join('、') }}</view>
            <view v-if="recipeNutrition[entry.key]?.complete" class="meta">{{ entry.leftoverKey ? "本次留餐" : "每份" }}约 {{ recipeNutrition[entry.key].total.kcal }} kcal · 蛋白质 {{ recipeNutrition[entry.key].total.protein }} g</view>
          </button>
          <view class="entry-actions">
            <button v-if="!entry.leftoverKey && !household.cooked.includes(entry.key)" class="small" aria-label="已做并扣库存" @click="cook(entry)">做</button>
            <text v-else-if="entry.leftoverKey" class="small done">留餐 {{ entry.leftoverPortion }} 份</text>
            <text v-else class="small done">已做</text>
            <button v-if="entry.date <= today && !eaten.some(row => row.key === entry.key)" class="small" aria-label="记录已吃" @click="eat(entry)">记吃</button>
            <text v-else-if="eaten.some(row => row.key === entry.key)" class="small done">已吃</text>
            <button class="small more-trigger" aria-label="更多操作" @click="toggleMore(entry.key)">⋯</button>
          </view>
          <view v-if="expanded.includes(entry.key)" class="more">
            <view class="entry-detail">{{ entry.detail.batchText || (entry.detail.servings+' 人份') }} · 约 {{ entry.detail.dish.minutes }} 分钟</view>
            <button v-if="household.cooked.includes(entry.key) && !leftovers.some(row=>row.key===entry.key)" class="small" @click="keepLeft(entry)">留作下餐</button>
            <button v-if="household.deductions?.[entry.key] && !leftovers.some(row=>row.key===entry.key)" class="small" @click="restoreCook(entry)">撤销已做</button>
            <button class="small" :class="{ picked: feedback.some(row => row.dishId === entry.detail.dish.id && row.rating === 'like') }" @click="rate(entry, 'like')">喜欢</button>
            <button class="small" :class="{ picked: feedback.some(row => row.dishId === entry.detail.dish.id && row.rating === 'dislike') }" @click="rate(entry, 'dislike')">不喜欢</button>
            <button class="small" @click="confirmRemove(entry)">移除</button>
          </view>
        </view>
      </view>

      <!-- #ifdef H5 -->
      <section v-if="desktop" class="sg-week-spread" aria-labelledby="sg-week-title">
        <header><div><h2 id="sg-week-title">一周餐表</h2><p>对照七天的三餐，选择一格查看当天的安排。</p></div><span class="sg-week-legend">— 未安排</span></header>
        <table aria-label="本周早餐午餐晚餐安排"><thead><tr><th scope="col">餐次</th><th v-for="day in days" :key="day.date" scope="col" :class="{selected:day.date===selectedDate}">{{ day.weekday }}<small>{{ day.date.slice(5).replace('-','/') }}</small></th></tr></thead>
          <tbody><tr v-for="meal in desktopWeekMeals" :key="meal.id"><th scope="row">{{ meal.label }}</th><td v-for="cell in meal.cells" :key="cell.date"><button :class="{selected:cell.date===selectedDate,filled:cell.count}" :title="cell.summary" :aria-label="cell.description" @click="visitPlannedMeal(cell.date,meal.id)"><span>{{ cell.first || '—' }}</span><small v-if="cell.count>1">+{{ cell.count-1 }}</small></button></td></tr></tbody></table>
      </section>
      <!-- #endif -->
      <view class="card week-card">
        <view class="section first">本周概览</view>
        <view class="metrics">
          <view><text class="metric">{{ weekEntries.length }}</text><view class="meta">已安排</view></view>
          <view><text class="metric">{{ weekDone }}</text><view class="meta">已吃</view></view>
          <view><text class="metric">{{ shoppingCount }}</text><view class="meta">待采购</view></view>
        </view>
        <view v-if="shoppingRows.length" class="summary">
          <view v-for="item in shoppingRows.slice(0, 4)" :key="item.id" class="subline row">
            <text>{{ item.name }}</text><text class="meta">需买 {{ item.buy }} 克</text>
          </view>
        </view>
        <view v-else class="meta">按本周尚未做的菜和冰箱库存，暂时不需要采购。</view>
        <button class="secondary" @click="go('pantry?week=' + anchor)">查看本周食材需求与采购清单</button>
        <button class="secondary" @click="go('dashboard?date=' + anchor)">查看本周饮食报告</button>
      </view>
      <view v-if="!weekEntries.length" class="message">这周还没有安排。可以点「AI 安排这一天」，或到冰箱按现有食材挑菜。</view>
    </template>
  </view>
  <!-- #ifdef MP-WEIXIN -->
  <MpPrimaryNav active="plan" />
  <!-- #endif -->
  <GlobalAiAssistant page="plan" :selected-date="selectedDate" />
</template>

<script setup>
import { remainder, tasteProfile } from '../meal-advice'
import { useXgTarget } from '../xiaoguang-target'
// #ifdef MP-WEIXIN
import MpPrimaryNav from '../components/MpPrimaryNav.vue'
// #endif
import GlobalAiAssistant from '../components/GlobalAiAssistant.vue'
import { computed, ref } from 'vue'
// #ifdef H5
import { nextTick } from 'vue'
import { useDesktopWorkspace } from '../desktop-context'
// #endif
import { onLoad, onShow } from '@dcloudio/uni-app'
import { api, getProfile, go } from '../kitchen'
import { recipePhoto } from '../recipe-photos'
import { removeGuestPlan, syncGuestPlans, withGuestCredential } from '../guest-plan'
import { stockSignals, undoCooked, markCooked, readHousehold, shoppingNeeds } from '../household'
import { effectiveGoal } from '../goal-periods'
import { rateRecipe, readActualMeals, readRecipeFeedback, recordEaten, recordMeal, readLeftovers, setLeftover } from '../progress'
import {
  getPlanEntries, mealTarget, planMeals, planWeekDates, removePlanEntry,
  savePlanEntry, shiftPlanDate, todayDate,
} from '../meal-plan'
import { currentRole } from '../roles'
import { planNutritionFood } from '../meal-plan'
import { estimateCurrentEnergy, nutritionSummary } from '../energy'

const weekdays = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']
const breakfastRecipeIds = [29, 32, 33, 34, 35]
const today = ref(todayDate())
const anchor = ref(today.value)
const selectedDate = ref(today.value)
const entries = ref([])
const avoid = ref([]), allergies = ref([])
const readError = ref('')
const actionError = ref('')
const planNotice = ref('')
const planning = ref(false)
const household = ref({ stock: {}, cooked: [] })
const eaten = ref([])
const feedback = ref([])
const expanded = ref([])
const role = ref(currentRole())
const cleanReason = reason => reason.replace(/^菜谱 \d+：/, '')
const showNutrition = ref(false)
let nutritionRequest = 0
const dayEnergy = ref(null), dayNutrition = ref(null), recipeNutrition = ref({})

const dates = computed(() => planWeekDates(anchor.value))
const currentWeek = computed(() => dates.value.includes(today.value))
const weekEntries = computed(() => entries.value.filter((entry) => dates.value.includes(entry.date)))
const shoppingRows = computed(() => shoppingNeeds(weekEntries.value, household.value).filter((item) => item.buy))
const shoppingCount = computed(() => shoppingRows.value.length)
const weekDone = computed(() => weekEntries.value.filter((entry) => eaten.value.some((row) => row.key === entry.key)).length)
const rangeLabel = computed(() => {
  const visible = dates.value.filter(Boolean)
  const start = visible[0]
  const end = visible[visible.length - 1]
  const upper = start.slice(0, 4) === end.slice(0, 4) ? shortDate(end) : fullDate(end)
  return fullDate(start) + ' — ' + upper
})
const days = computed(() => dates.value.flatMap((date, index) => {
  if (!date) return []
  return [{
    date,
    weekday: weekdays[index],
    day: Number(date.slice(8)),
    planned: weekEntries.value.filter((entry) => entry.date === date).length,
  }]
}))
// #ifdef H5
const desktop = useDesktopWorkspace()
const desktopWeekMeals = computed(() => {
  const slots = new Map()
  for (const entry of weekEntries.value) {
    const key = entry.date + ':' + entry.meal
    if (!slots.has(key)) slots.set(key, [])
    slots.get(key).push(entry.detail?.dish?.title || '已安排菜谱')
  }
  return planMeals.map(meal => ({
    ...meal, cells: days.value.map(day => {
      const names = slots.get(day.date + ':' + meal.id) || []
      const summary = names.length ? names.join('、') : '未安排'
      return { date:day.date, first:names[0] || '', count:names.length, summary,
        description:day.weekday + day.date.slice(5) + '，' + meal.label + '：' + summary + '。查看该餐' }
    })
  }))
})
async function visitPlannedMeal(date, meal) {
  selectDate(date)
  await nextTick()
  const target = [...document.querySelectorAll('.sg-plan .meal-card')].find(el => el.dataset.sgMeal === meal && el.getClientRects().length)
  if (target) {
    const action = target.querySelector('.meal-tools [tabindex],.meal-tools button,.meal-tools uni-button')
    target.scrollIntoView({block:'center', behavior:window.matchMedia('(prefers-reduced-motion:reduce)').matches ? 'instant' : 'smooth'})
    action?.focus({preventScroll:true})
  }
}
// #endif
const selectedEntries = computed(() => weekEntries.value.filter((entry) => entry.date === selectedDate.value))
const selectedDone = computed(() => selectedEntries.value.filter((entry) => eaten.value.some((row) => row.key === entry.key)).length)
const selectedLabel = computed(() => {
  const day = days.value.find((item) => item.date === selectedDate.value)
  return (day ? day.weekday + ' · ' + shortDate(selectedDate.value) : shortDate(selectedDate.value))
})
const ingredientId = item => household.value.customLinks?.[item.id]?.id ?? item.id
const dayMeals = computed(() => planMeals.map((meal) => ({
  ...meal,
  entries: selectedEntries.value.filter((entry) => entry.meal === meal.id).map((entry) => ({
    ...entry,
    allergens: entry.detail.ingredients.filter(item => allergies.value.includes(ingredientId(item))).map(item => item.name),
    conflict: entry.detail.ingredients.filter(item => avoid.value.includes(ingredientId(item)) && !allergies.value.includes(ingredientId(item))).map(item => item.name),
  })),
})))

function shortDate(value) {
  const [, month, day] = value.split('-')
  return Number(month) + '月' + Number(day) + '日'
}
function fullDate(value) {
  return Number(value.slice(0, 4)) + '年' + shortDate(value)
}

const leftovers = ref([]), mealDraft = ref(null)
const leftoverRows = computed(()=>leftovers.value.map(row=>({...row,...remainder(row,entries.value,eaten.value)}))
  .filter(row=>row.available>0 || row.reserved.length))
function pendingRows(meal) {
  return meal.entries.filter(entry=>!eaten.value.some(row=>row.key===entry.key))
}
function openMeal(meal) {
  mealDraft.value = {id:meal.id,date:selectedDate.value,rows:pendingRows(meal).map(entry=>({entry,servings:String(entry.leftoverPortion || 1)}))}
}
function saveMeal() {
  try {
    const items = mealDraft.value.rows.map(({entry,servings})=>({entry,servings:String(servings).trim() ? Number(servings) : NaN})).filter(row=>row.servings!==0)
    if (!items.length) throw new Error('请填写吃下的份量')
    eaten.value = recordMeal(items)
    mealDraft.value = null
    actionError.value = ''
    loadNutrition()
  } catch (e) { actionError.value = e.message }
}
function saveLeft(entry,amount) {
  try { leftovers.value = setLeftover(entry,amount); actionError.value = '' }
  catch (e) { actionError.value = e.message }
}
function keepLeft(entry) {
  if (leftovers.value.some(row=>row.key===entry.key)) {
    actionError.value='这道菜已登记过留餐，请核对留餐备忘或记吃记录'
    return
  }
  uni.showModal({title:'还剩几人份？',editable:true,placeholderText:'例如 0.5',success:({confirm,content})=>{
    if (!confirm) return
    const amount = Number(content)
    const consumed = eaten.value.find(row=>row.key===entry.key)?.servings || 0
    if (amount + consumed > entry.detail.servings) {
      actionError.value='已吃和留餐合计不能超过制作份量'
      return
    }
    saveLeft(entry, amount)
  }})
}
function refresh() {
  leftovers.value = []
  mealDraft.value = null
  today.value = todayDate()
  readError.value = ''
  actionError.value = ''
  try {
    role.value = currentRole()
    entries.value = getPlanEntries()
    const profile = getProfile()
    avoid.value = profile.exclusions
    allergies.value = profile.allergies
    household.value = readHousehold()
    eaten.value = readActualMeals()
    leftovers.value = readLeftovers()
    feedback.value = readRecipeFeedback()
    loadNutrition()
  } catch (e) {
    readError.value = e.message
  }
}
async function loadNutrition() {
  const request = ++nutritionRequest
  showNutrition.value = false
  dayNutrition.value = null
  dayEnergy.value = null
  recipeNutrition.value = {}
  const date = selectedDate.value, roleId = currentRole().id
  const day = entries.value.filter(entry => entry.date === date)
  const foods = day.map(entry => planNutritionFood(entry.detail, entry.leftoverPortion || 1))
  try {
    const [energy, summary] = await Promise.all([
      estimateCurrentEnergy(date),
      nutritionSummary(foods, true),
    ])
    if (request !== nutritionRequest || date !== selectedDate.value || roleId !== currentRole().id) return
    dayEnergy.value = energy; dayNutrition.value = summary
    recipeNutrition.value = Object.fromEntries(day.map((entry, i) => [entry.key, summary.items[i]]))
  } catch (e) {
    if (request === nutritionRequest && roleId === currentRole().id) actionError.value = '暂时无法读取营养信息，请重试。'
  }
}

function moveWeek(offset) {
  const next = shiftPlanDate(anchor.value, offset)
  if (!next) return
  anchor.value = next
  selectedDate.value = planWeekDates(next)[0]
  planNotice.value = ''
  loadNutrition()
}
function openThisWeek() {
  today.value = todayDate()
  anchor.value = today.value
  selectedDate.value = today.value
  planNotice.value = ''
  loadNutrition()
}
function selectDate(date) {
  selectedDate.value = date
  planNotice.value = ''
  loadNutrition()
}
function openDetail(key) {
  go('detail?planKey=' + encodeURIComponent(key))
}
function toggleMore(key) {
  expanded.value = expanded.value.includes(key)
    ? expanded.value.filter((value) => value !== key)
    : [...expanded.value, key]
}
function cook(entry, allowShortage = false) {
  try { household.value = markCooked(entry, allowShortage); actionError.value = '' }
  catch (e) {
    if (!e.shortage) { actionError.value = e.message; return }
    uni.showModal({ title: '食材还没备齐', content: e.message + '。已用其他来源补齐？仅扣现有库存。', confirmText: '确认已做',
      success: ({confirm}) => { if (confirm) cook(entry, true) } })
  }
}
function restoreCook(entry) {
  if (leftovers.value.some(row=>row.key===entry.key)) { actionError.value='请先移除这道菜的留餐备忘'; return }
  try { household.value = undoCooked(entry.key); actionError.value = '' }
  catch (e) { actionError.value = e.message }
}
function eat(entry) {
  uni.showModal({ title: entry.leftoverKey ? '留餐共 '+entry.leftoverPortion+' 份，实际吃了多少？' : '实际吃下几人份？', editable: true, placeholderText: '例如 1 或 0.5', content: '', success: ({ confirm, content }) => {
    if (!confirm) return
    try { eaten.value = recordEaten(entry, Number(content)); actionError.value = '' }
    catch (e) { actionError.value = e.message }
  } })
}
function rate(entry, rating) {
  try {
    const current = feedback.value.find((row) => row.dishId === entry.detail.dish.id)?.rating
    feedback.value = rateRecipe(entry.detail.dish.id, current === rating ? 'clear' : rating, entry.detail)
    actionError.value = ''
  } catch (e) { actionError.value = e.message }
}
function confirmRemove(entry) {
  uni.showModal({
    title: '移除安排',
    content: '从饮食计划中移除「' + entry.detail.dish.title + '」？',
    cancelText: '取消',
    confirmText: '移除',
    confirmColor: '#a74b28',
    success: async ({ confirm }) => {
      if (!confirm) return
      actionError.value = ''
      try {
        if (entry.serverId) await removeGuestPlan(entry.serverId)
        entries.value = removePlanEntry(entry.key)
      }
      catch (e) { actionError.value = e.message }
    },
  })
}

async function collectDishes(rounds) {
  const profile = getProfile()
  const { stock, priority } = stockSignals(readHousehold())
  const taste = tasteProfile(profile)
  const recent = entries.value.filter((entry) => entry.detail.dish.id > 0).slice(-8).map((entry) => entry.detail.dish.id)
  const dishes = []
  const seen = new Set()
  for (let round = 0; round < rounds; round++) {
    const { result: list } = await withGuestCredential(true, token => api('/ai/meal-suggestions', {
      servings: profile.servings,
      tools: profile.tools,
      avoid: profile.avoid,
      stockGrams: stock,
      priorityIngredients: priority.slice(0,100),
      requestText: '',
      goal: effectiveGoal(selectedDate.value),
      recentRecipeIds: [...new Set([...recent, ...seen])].slice(-20),
      likedIngredients: taste.likes,
      dislikedIngredients: profile.dislikes,
      dislikedRecipeIds: feedback.value.filter((row) => row.rating === 'dislike' && row.dishId > 0).map((row) => row.dishId),
    }, { headers: { Authorization: `Bearer ${token}` } }))
    for (const item of list || []) {
      if (seen.has(item.dish.id)) continue
      seen.add(item.dish.id)
      dishes.push(item.dish.id)
    }
    if (dishes.length >= rounds * 3) break
  }
  return dishes
}

async function detailsFor(ids) {
  const profile = getProfile()
  const details = []
  for (const id of ids) {
    try {
      details.push(await api('/recipes/' + id + '?servings=' + profile.servings))
    } catch { /* 单道菜谱读取失败时跳过，不影响其他空位 */ }
  }
  return details
}

async function breakfastDetails() {
  const profile = getProfile()
  const {stock} = stockSignals(readHousehold())
  const disliked = new Set(feedback.value.filter(row => row.rating === 'dislike').map(row => row.dishId))
  const details = (await detailsFor(breakfastRecipeIds)).filter(detail =>
    !disliked.has(detail.dish.id) &&
    detail.tools.every(tool => profile.tools.includes(tool.id)) &&
    detail.ingredients.every(item => !profile.avoid.includes(item.id)))
  return details.sort((a, b) => {
    const missing = detail => detail.ingredients.reduce((sum, item) => sum + Math.max(0, item.grams - (stock[item.id] || 0)), 0)
    return missing(a) - missing(b)
  })
}

async function arrange({ scopeDays }) {
  if (planning.value) return
  planning.value = true
  actionError.value = ''
  planNotice.value = ''
  try {
    const slots = []
    for (const date of scopeDays) {
      for (const meal of planMeals) {
        const taken = entries.value.filter((entry) => entry.date === date && entry.meal === meal.id).length
        for (let i = taken; i < mealTarget(meal.id); i++) slots.push({ date, meal: meal.id })
      }
    }
    if (!slots.length) {
      planNotice.value = scopeDays.length > 1 ? '这一周每餐都安排好了，先去执行或调整吧。' : '这一天已经安排好，不需要再排。'
      return
    }
    const needsBreakfast = slots.some(slot => slot.meal === 'breakfast')
    const needsOther = slots.some(slot => slot.meal !== 'breakfast')
    const initialEnergy = await estimateCurrentEnergy(scopeDays[0])
    const ids = needsOther ? await collectDishes(initialEnergy.status === 'READY' ? 6 : scopeDays.length > 1 ? 3 : 2) : []
    const breakfast = needsBreakfast ? await breakfastDetails() : []
    if (!ids.length && !breakfast.length) {
      planNotice.value = '当前忌口、厨具和库存下没有可安排的菜谱，先调整条件再试。'
      return
    }
    let details = await detailsFor(ids)
    if (initialEnergy.status === 'READY') {
      const completeIds = await api('/nutrition/complete-recipes', undefined, { method: 'GET' })
      const extra = await detailsFor(completeIds.filter(id => !ids.includes(id) && !breakfastRecipeIds.includes(id)))
      const profile = getProfile()
      details = [...details, ...extra.filter(detail => detail.tools.every(tool => profile.tools.includes(tool.id)) &&
        detail.ingredients.every(item => !profile.avoid.includes(item.id)))]
    }
    if (!details.length && !breakfast.length) {
      planNotice.value = '菜谱详情读取失败，请稍后重试。'
      return
    }
    const candidates = [...details, ...breakfast]
    const [energyRows, nutritionRows] = await Promise.all([
      Promise.all(scopeDays.map(date => estimateCurrentEnergy(date))),
      Promise.all(candidates.map(detail => api(`/nutrition/recipes/${detail.dish.id}?servings=${detail.servings}`))),
    ])
    const energyByDate = new Map(scopeDays.map((date, i) => [date, energyRows[i]]))
    const candidateNutrition = new Map(candidates.map((detail, i) => [detail.dish.id, nutritionRows[i]]))
    const signals = stockSignals(household.value)
    const learned = new Set(tasteProfile().inferred)
    const ratings = new Map(feedback.value.map(row=>[row.dishId,row.rating]))
    const nutritionFit = (detail, slot) => {
      const target = energyByDate.get(slot.date), nutrition = candidateNutrition.get(detail.dish.id)
      const {stock,priority} = signals
      const needed = detail.ingredients.reduce((sum, item) => sum + item.grams, 0)
      const stocked = detail.ingredients.reduce((sum, item) => sum + Math.min(item.grams, (household.value.storage?.[item.id]?.expires || slot.date) < slot.date ? 0 : stock[item.id] || 0), 0)
      const rating = ratings.get(detail.dish.id)
      const urgent = detail.ingredients.some(item=>priority.includes(item.id) && household.value.storage[item.id].expires>=slot.date)
      const pantryFit = (detail.ingredients.some(item=>learned.has(item.id)) ? 1 : 0) + (needed ? 8 * stocked / needed : 0) + (urgent ? 3 : 0)
        + (rating === 'like' ? 2 : rating === 'dislike' ? -6 : 0)
      if (target?.status !== 'READY' || !nutrition?.complete) return pantryFit
      const share = slot.meal === 'breakfast' ? 0.25 : slot.meal === 'lunch' ? 0.35 / 2 : 0.40 / 2
      const kcalGap = Math.abs(Number(nutrition.perServing.kcal) - target.targetKcal * share)
      const proteinGap = Math.abs(Number(nutrition.perServing.protein) - target.proteinGrams * share)
      return pantryFit + 3 + Math.max(0, 8 - kcalGap / 80) + Math.max(0, 5 - proteinGap / 8)
    }
    let added = 0
    const arranged = [...entries.value]
    slots.forEach((slot, index) => {
      const sameMeal = arranged.filter(entry => entry.date === slot.date && entry.meal === slot.meal)
      const sameDay = arranged.filter(entry => entry.date === slot.date)
      const pool = slot.meal === 'breakfast' ? breakfast : details
      if (!pool.length) return
      const offset = index % pool.length
      const ordered = [...pool.slice(offset), ...pool.slice(0, offset)]
      const available = ordered.filter(detail => !sameMeal.some(entry => entry.detail.dish.id === detail.dish.id))
        .sort((a, b) => nutritionFit(b, slot) - nutritionFit(a, slot))
      const kind = (detail) => /汤|粥/.test(detail.dish.title) ? 'soup' : /饭|面/.test(detail.dish.title) ? 'staple' : 'dish'
      const detail = available.find(item =>
        !sameDay.some(entry => entry.detail.dish.id === item.dish.id) &&
        !sameMeal.some(entry => kind(entry.detail) === kind(item))) ||
        available.find(item => !sameDay.some(entry => entry.detail.dish.id === item.dish.id)) ||
        available.find(item => !sameMeal.some(entry => kind(entry.detail) === kind(item))) || available[0]
      if (!detail) return
      try {
        const result = savePlanEntry({ date: slot.date, meal: slot.meal, detail })
        if (result.added) { added++; arranged.push(result.entry) }
      } catch { /* 含忌口等情况跳过该空位 */ }
    })
    entries.value = getPlanEntries()
    loadNutrition()
    planNotice.value = '已按「' + role.value.name + '」的目标、忌口、厨具和库存新增 ' + added +
      ' 道菜（规则排餐）。' +
      (energyRows.some(row => row?.status === 'READY') && nutritionRows.some(row => row?.complete)
        ? ' 已参考每餐能量和蛋白质目标。' : '') +
      (added < slots.length ? ' 部分餐次还缺菜，请检查忌口或厨具条件。' : '')
  } catch (e) {
    actionError.value = e.message
  } finally {
    planning.value = false
  }
}

function arrangeDay() {
  arrange({ scopeDays: [selectedDate.value] })
}
function arrangeWeek() {
  arrange({ scopeDays: dates.value })
}

onLoad((params) => {
  if (params?.date && /^\d{4}-\d{2}-\d{2}$/.test(params.date)) {
    anchor.value = params.date
    selectedDate.value = params.date
  }
})
useXgTarget('plan',q=>{anchor.value=q.day;selectedDate.value=q.day})
onShow(() => {
  try {
    const pending = uni.getStorageSync('sg.pendingPlanDate')
    if (pending && /^\d{4}-\d{2}-\d{2}$/.test(pending)) {
      anchor.value = pending
      selectedDate.value = pending
      uni.removeStorageSync('sg.pendingPlanDate')
    }
  } catch { /* 仍可按本周查看 */ }
  refresh()
  syncGuestPlans().then(count => { if (count) refresh() }).catch(e => { actionError.value = e.message })
})
</script>
<style scoped>
.week-nav { display: flex; justify-content: space-between; gap: 12rpx }
.week-range { margin: 18rpx 0 16rpx; font-size: 28rpx; font-weight: 650; color: #4b3a32 }
.days { display: flex; gap: 10rpx; margin: 8rpx 0 22rpx }
.day-chip { flex: 1; min-width: 0; padding: 12rpx 4rpx; border-radius: 16rpx; background: #fffcf6; border: 1px solid #ead8c2; text-align: center; color: #4b3a32; font: inherit; line-height: 1.35; margin: 0 }
.day-chip.today { border-color: #dcc7b3 }
.day-chip.picked { background: #aa5835; color: #fff; border-color: #aa5835 }
.day-name { font-size: 24rpx }
.day-num { font-size: 30rpx; font-weight: 650 }
.day-dot { height: 8rpx; width: 8rpx; border-radius: 50%; margin: 8rpx auto 0; background: transparent }
.day-dot.filled { background: #a74b28 }
.day-chip.picked .day-dot.filled { background: #ffd9c9 }
.day-head { align-items: flex-start; margin-top: 10rpx }
.day-head .section { margin: 0 0 6rpx }
.today-tag { flex: none; font-size: 24rpx; padding: 2rpx 14rpx; border-radius: 20rpx; background: #f5e6d5; color: #4b3a32 }
.arrange-row { gap: 12rpx; margin: 14rpx 0 10rpx }
.arrange-row .primary, .arrange-row .secondary { flex: 1; margin: 0 }
.arrange { font-size: 28rpx; padding: 20rpx 10rpx }
.meal-card { padding: 15rpx 18rpx; margin: 12rpx 0 }
.meal-head { min-width: 0; gap: 8rpx }
.meal-tools { flex: none; gap: 6rpx }
.meal-tools .small { margin: 0; padding: 6rpx 10rpx; font-size: 22rpx }
.meal-title { font-size: 31rpx; font-weight: 650 }
.meal-count { margin-left: 10rpx; color: #8c6c58; font-size: 21rpx }
.empty { margin-top: 10rpx }
.entry { display: flex; align-items: center; flex-wrap: wrap; min-width: 0; gap: 8rpx; margin-top: 9rpx; padding: 8rpx 0 0; border-top: 1px solid #ebece2 }
.entry-photo { width: 100rpx; height: 100rpx; flex: none; border-radius: 12rpx }
.entry-recipe { min-width: 0; flex: 1; margin: 0; padding: 4rpx 0; text-align: left; background: transparent; color: #4b3a32; font: inherit; line-height: 1.35 }
.entry-title { overflow: hidden; font-weight: 650; font-size: 27rpx; white-space: nowrap; text-overflow: ellipsis }
.entry-arrow { color: #8c6c58 }
.conflict { color: #a74b28 }
.entry-actions { display: flex; flex: none; gap: 5rpx; margin-left: auto }
.entry-actions .small { min-width: 0; margin: 0; padding: 5rpx 8rpx; font-size: 20rpx }
.done { display: inline-block; background: #f5e6d5; color: #4b3a32; border-radius: 40rpx; padding: 5rpx 8rpx; font-size: 20rpx }
.more-trigger { font-size: 30rpx!important; line-height: 1!important }
.more { display: flex; align-items: center; flex-wrap: wrap; width: 100%; gap: 8rpx; padding: 7rpx 0 5rpx }
.entry-detail { flex: 1 0 100%; color: #7d6b5c; font-size: 22rpx }
.more .small { font-size: 22rpx; padding: 7rpx 12rpx; margin: 0 }
.week-card { padding: 22rpx 24rpx }
.metrics { display: flex; justify-content: space-between; gap: 12rpx; margin: 18rpx 0 }
.metrics > view { flex: 1; text-align: center }
.metric { color: #4b3a32; font-size: 38rpx; font-weight: 700 }
.summary { margin-top: 6rpx }
.retry { margin-left: 12rpx }


.journal .calendar-panel { padding:20rpx 14rpx 16rpx; background:linear-gradient(140deg,#fffef9,#eef4e8) }
.calendar-panel .week-nav { padding:0 10rpx }
.calendar-panel .days { gap:6rpx; margin:0 }
.calendar-panel .day-chip { border:0; border-radius:24rpx; padding:16rpx 0 12rpx; background:transparent; color:#465541 }
.calendar-panel .day-num { font-size:33rpx; margin:4rpx 0 8rpx; font-weight:650 }
.calendar-panel .day-dot.filled { background:#d48643 }
.calendar-panel .day-chip.picked { background:var(--pine); color:#fff; box-shadow:0 6rpx 14rpx #24574126 }
.calendar-panel .picked .day-dot.filled { background:#f9d29d }
.journal .meal-card { padding:22rpx; margin:18rpx 0 }
.meal-head .meal-title { font-size:32rpx; font-weight:700; color:#285940; border-left:8rpx solid #eda955; padding-left:14rpx }
.meal-head .small,.entry-actions .small { padding:10rpx 14rpx; font-size:23rpx }
.meal-card .entry { padding-top:18rpx; margin-top:16rpx; gap:14rpx }
.entry .entry-photo { width:116rpx; height:116rpx; border-radius:24rpx }
.entry .entry-actions { gap:9rpx }
@media(max-width:460px) { .entry .entry-actions { width:100%; justify-content:flex-end } }

</style>

