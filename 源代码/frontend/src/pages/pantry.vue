<template>
  <view class="page">
    <view class="heading">我的冰箱</view>
    <view v-if="error" class="message">{{ error }}<button v-if="!ready" class="small retry" @click="load">重试</button></view>
    <template v-if="ready">
      <view class="card overview">
        <view class="section first">库存概览</view>
        <view class="metrics">
          <view><text class="metric">{{ stockedCount }}</text><view class="meta">种食材</view></view>
          <view><text class="metric">{{ customCount }}</text><view class="meta">自定义</view></view>
          <view><text class="metric" :class="{ warn: shopping.length }">{{ shopping.length }}</text><view class="meta">待采购</view></view>
        </view>
        <view v-if="priorityRows.length" class="priority">
          <view class="meta">优先消耗提醒 · 本周会用到</view>
          <view v-for="item in priorityRows" :key="item.id" class="subline row">
            <text>{{ item.name }}</text>
            <text class="meta">计划需 {{ item.grams }} 克 · 冰箱有 {{ item.stock }} 克</text>
          </view>
        </view>
      </view>

      <view class="card quick-card">
        <view class="section first">快速添加</view>
        <input v-model="search" class="search" placeholder="搜食材，如鸡蛋、番茄、菠菜" aria-label="搜索冰箱食材" maxlength="40" />
        <view class="meta">{{ search.trim() ? '找到这些食材' : '常用食材，点一下添加' }}</view>
        <view class="chips quick-list">
          <button v-for="item in suggestions" :key="item.id" class="chip" @click="changeCatalog(item, 1)">＋ {{ item.name }} · 1{{ catalogUnit(item.id).unit }}</button>
        </view>
        <view v-if="search.trim() && !suggestions.length" class="meta">没找到？可以自己写名称、数量和单位。</view>
        <button class="secondary custom-trigger" @click="openCustomForm">＋ 自定义添加食材</button>
        <button class="secondary photo-trigger" :disabled="photoBusy" @click="pickPhotoForPantry">
          {{ photoBusy ? '正在识别照片…' : '拍照添加食材（AI 草案）' }}
        </button>
        <view v-if="photoError" class="message">{{ photoError }}<button v-if="photoSetupNeeded" class="small" @click="go('api-settings')">去连接 AI</button></view>
        <view v-if="photoDraft.length" class="card photo-draft">
          <view class="section first">识别到的食材</view>
          <view class="meta">请核对食材和重量；照片看不出重量时，请先填写。新食材会存到自定义分类。</view>
          <view v-for="(item, index) in photoDraft" :key="index" class="photo-row">
            <input :value="item.name" class="field photo-name" maxlength="40" placeholder="食材名称"
              @input="updatePhotoRow(index, 'name', $event)" />
            <view class="row photo-amount">
              <input :value="item.grams" class="field photo-grams" type="number" placeholder="克数"
                @input="updatePhotoRow(index, 'grams', $event)" />
              <text class="meta">克</text>
              <text class="meta photo-match">{{ matchLabel(item.name) }}</text>
              <button class="small" @click="photoDraft.splice(index, 1)">移除</button>
            </view>
          </view>
          <button class="primary" :disabled="photoBusy" @click="applyPhotoDraft">全部放进冰箱</button>
          <button class="secondary" @click="resetPhotoDraft">取消</button>
        </view>
        <view v-if="showCustomForm" class="custom-add">
          <view class="section first">自己添加</view>
          <input v-model="customName" class="search" placeholder="食材名称，例如牛肝菌、荞麦面" aria-label="新食材名称" maxlength="40" />
          <view class="row custom-fields">
            <input v-model="customAmount" class="amount-input" type="number" placeholder="数量" aria-label="新食材数量" />
            <text class="meta">{{ unitLabels[unitIndex] }}</text>
          </view>
          <view class="chips unit-choices"><button v-for="(unit, index) in unitLabels" :key="unit" class="chip unit-chip" :class="{ picked: unitIndex === index }" @click="unitIndex = index">{{ unit }}</button></view>
          <view class="meta">选个顺手的单位，重量会自动换算。</view>
          <button class="primary" @click="addCustom">放进冰箱</button>
        </view>
      </view>

      <view class="section">我的库存 · {{ stockedCount }} 种</view>
      <view v-if="!stockedCount" class="message">冰箱还是空的。试试上方的常用食材，点一下就能加入。</view>
      <view v-for="group in stockedGroups" :key="group.id" class="group">
        <button class="group-head" @click="toggleGroup(group.id)">
          <text>{{ group.label }} · {{ group.items.length }} 种</text>
          <text aria-hidden="true">{{ isOpen(group.id) ? '收起 ▲' : '展开 ▼' }}</text>
        </button>
        <view v-if="isOpen(group.id)" class="group-body">
          <view v-for="item in group.items" :key="item.id" class="subline row stock-row">
            <view class="stock-main"><view>{{ item.name }}</view><view class="meta">{{ displayAmount(household.stock[item.id], catalogUnit(item.id)) }}</view></view>
            <view class="row controls">
              <button class="small" :aria-label="'减少' + item.name" @click="changeCatalog(item, -1)">−</button>
              <button class="small" :aria-label="'增加' + item.name" @click="changeCatalog(item, 1)">＋</button>
              <button class="small" :aria-label="'移除' + item.name" @click="removeCatalog(item)">移除</button>
            </view>
          </view>
        </view>
      </view>
      <view v-if="household.custom.length" class="group">
        <button class="group-head" @click="toggleGroup('custom')">
          <text>自己添加的食材 · {{ household.custom.length }} 种</text>
          <text aria-hidden="true">{{ isOpen('custom') ? '收起 ▲' : '展开 ▼' }}</text>
        </button>
        <view v-if="isOpen('custom')" class="group-body">
          <view v-for="item in household.custom" :key="item.id" class="subline custom-row">
            <view class="row"><input :value="item.name" class="custom-name" maxlength="40" aria-label="自定义食材名称" @blur="renameCustom(item.id, $event.detail.value)" /><button class="small" @click="removeCustom(item.id)">移除</button></view>
            <view class="row"><text class="meta">{{ displayAmount(item.grams, customUnit(item.unit)) }}</text><view class="row controls"><button class="small" @click="changeCustom(item, -1)">−</button><button class="small" @click="changeCustom(item, 1)">＋</button></view></view>
          </view>
        </view>
      </view>

      <button class="secondary" @click="showCatalog = !showCatalog">{{ showCatalog ? '收起完整食材库 ▲' : '添加更多食材 · 完整食材库 ▼' }}</button>
      <view v-if="showCatalog">
        <view v-for="group in groupedCatalog" :key="group.id" class="group">
          <button class="group-head" @click="toggleGroup('catalog-' + group.id)">
            <text>{{ group.label }} · {{ group.items.length }} 种</text>
            <text aria-hidden="true">{{ isOpen('catalog-' + group.id) ? '收起 ▲' : '展开 ▼' }}</text>
          </button>
          <view v-if="isOpen('catalog-' + group.id)" class="chips catalog-chips">
            <button v-for="item in group.items" :key="item.id" class="chip" @click="changeCatalog(item, 1)">＋ {{ item.name }} · 1{{ catalogUnit(item.id).unit }}</button>
          </view>
        </view>
      </view>
      <view class="meta note">采购量按常见包装和份量估算。</view>

      <view class="section">采购清单</view>
      <view class="card shop-card">
        <view class="row">
          <view class="meta">{{ weekLabel }} 的计划与库存对比</view>
          <button class="small" @click="go('plan?date=' + anchor)">去计划</button>
        </view>
        <view v-if="!weekEntries.length" class="message">这一周还没有安排菜，先去计划页安排再回来采购。</view>
        <view v-else-if="!shopping.length" class="message">冰箱食材够用，暂时不用采购。</view>
        <view v-for="item in shopping" :key="item.id" class="subline shop-row">
          <view class="shop-main">
            <view>{{ item.name }}</view>
            <view class="meta">计划需 {{ item.grams }} 克 · 冰箱有 {{ item.stock }} 克</view>
          </view>
          <button class="small buy" @click="purchased(item)">需买 {{ item.buy }} 克 · 已买</button>
        </view>
      </view>
      <button class="secondary" @click="go('select?pantry=1')">用冰箱食材找菜谱</button>
    </template>
  </view>
  <!-- #ifdef MP-WEIXIN -->
  <MpPrimaryNav active="pantry" />
  <!-- #endif -->
  <GlobalAiAssistant page="pantry" />
</template>
<script setup>
// #ifdef MP-WEIXIN
import MpPrimaryNav from '../components/MpPrimaryNav.vue'
// #endif
import GlobalAiAssistant from '../components/GlobalAiAssistant.vue'
import { computed, ref } from 'vue'
import { onLoad, onShow } from '@dcloudio/uni-app'
import { api, go, toast } from '../kitchen'
import { addPantryGrams, addShoppingItem, findCatalogIngredient, ingredientNameKey, newCustomIngredientId, pantryForCatalog, pantryName, readHousehold, replaceStock, shoppingNeeds } from '../household'
import { pickPhoto as choosePhoto, recognizePhoto } from '../photo-intake'
import { groupIngredients } from '../ingredient-groups'
import { getPlanEntries, planWeekDates, todayDate } from '../meal-plan'
import { catalogUnit, customUnit, customUnitChoices, displayAmount, stepAmount } from '../pantry-units'

const catalog = ref([]), household = ref({ stock: {}, custom: [], customLinks: {}, cooked: [] })
const error = ref(''), ready = ref(false), search = ref(''), showCatalog = ref(false), unitIndex = ref(0)
const showCustomForm = ref(false), customName = ref(''), customAmount = ref('1')
const openGroups = ref([])
const anchor = ref(todayDate())
const unitLabels = customUnitChoices.map(item => item.unit)
const popular = [2, 1, 21, 9, 11, 18, 4, 8]
const exactCatalog = computed(() => findCatalogIngredient(search.value.trim(), catalog.value))
const suggestions = computed(() => {
  const text = search.value.trim()
  if (!text) return popular.flatMap(id => catalog.value.find(item => item.id === id) || [])
  return catalog.value.filter(item => item.name.includes(text) || item.id === exactCatalog.value?.id).slice(0, 12)
})
const stockedGroups = computed(() => groupIngredients(catalog.value.filter(item => household.value.stock[item.id] > 0)))
const customCount = computed(() => household.value.custom.filter(item => item.grams > 0).length)
const stockedCount = computed(() => stockedGroups.value.reduce((count, group) => count + group.items.length, customCount.value))
const groupedCatalog = computed(() => groupIngredients(catalog.value))
const weekDates = computed(() => planWeekDates(anchor.value))
const planEntries = ref([])
const weekEntries = computed(() => planEntries.value.filter(entry => weekDates.value.includes(entry.date)))
const shopping = computed(() => {
  try { return shoppingNeeds(weekEntries.value, household.value).filter(item => item.buy) }
  catch { return [] }
})
const weekIngredients = computed(() => {
  const totals = new Map()
  for (const entry of weekEntries.value) {
    for (const item of entry.detail.ingredients) {
      const row = totals.get(item.id) || { id: item.id, name: item.name, grams: 0 }
      row.grams += item.grams
      totals.set(item.id, row)
    }
  }
  return [...totals.values()]
})
const priorityRows = computed(() => weekIngredients.value
  .map(item => ({ ...item, stock: Math.max(0, household.value.stock[item.id] || 0) }))
  .filter(item => item.stock > 0))
const weekLabel = computed(() => {
  const dates = weekDates.value
  return Number(dates[0].slice(5, 7)) + '月' + Number(dates[0].slice(8)) + '日 — ' + Number(dates[6].slice(5, 7)) + '月' + Number(dates[6].slice(8)) + '日'
})

function isOpen(id) { return openGroups.value.includes(id) }
function toggleGroup(id) {
  openGroups.value = isOpen(id) ? openGroups.value.filter(value => value !== id) : [...openGroups.value, id]
}

async function load() {
  ready.value = false; error.value = ''
  try {
    const items = await api('/catalog')
    const stored = readHousehold()
    catalog.value = items.ingredients
    const matched = pantryForCatalog(stored, catalog.value)
    household.value = matched.custom.length !== stored.custom.length
      ? replaceStock(matched.stock, matched.custom, matched.customLinks) : matched
    planEntries.value = getPlanEntries()
    ready.value = true
  } catch (e) { error.value = e.message }
}
function changeCatalog(item, delta) {
  try {
    const stock = { ...readHousehold().stock }
    stock[item.id] = stepAmount(stock[item.id] || 0, catalogUnit(item.id), delta)
    household.value = replaceStock(stock)
    error.value = ''
  } catch (e) { error.value = e.message }
}
function removeCatalog(item) {
  try {
    const stock = { ...readHousehold().stock }
    delete stock[item.id]
    household.value = replaceStock(stock)
    error.value = ''
  } catch (e) { error.value = e.message }
}
function changeCustom(item, delta) {
  try {
    const current = readHousehold()
    const custom = current.custom.map(row => row.id === item.id
      ? { ...row, grams: stepAmount(row.grams, customUnit(row.unit), delta) } : row)
    household.value = replaceStock(current.stock, custom)
    error.value = ''
  } catch (e) { error.value = e.message }
}
function openCustomForm() {
  if (!showCustomForm.value && search.value.trim() && !exactCatalog.value) customName.value = search.value.trim()
  showCustomForm.value = !showCustomForm.value
}
function addCustom() {
  try {
    const name = pantryName(customName.value)
    const amount = Number(customAmount.value)
    if (!Number.isInteger(amount) || amount < 1 || amount > 100) throw new Error('请输入 1 至 100 的整数数量。')
    const current = readHousehold()
    const catalogMatch = findCatalogIngredient(name, catalog.value)
    if (catalogMatch) {
      const stock = { ...current.stock }
      stock[catalogMatch.id] = stepAmount(stock[catalogMatch.id] || 0, catalogUnit(catalogMatch.id), amount)
      household.value = replaceStock(stock)
      error.value = ''; customName.value = ''; customAmount.value = '1'; showCustomForm.value = false
      toast('已放进冰箱：' + catalogMatch.name)
      return
    }
    const unit = unitLabels[unitIndex.value]
    const existing = current.custom.find(item => ingredientNameKey(item.name) === ingredientNameKey(name))
    const custom = existing ? current.custom.map(item => item.id === existing.id
      ? { ...item, grams: stepAmount(item.grams, customUnit(item.unit), amount) } : item)
      : [...current.custom, { id: newCustomIngredientId(), name, unit, grams: stepAmount(0, customUnit(unit), amount) }]
    household.value = replaceStock(current.stock, custom)
    error.value = ''; search.value = ''; customName.value = ''; customAmount.value = '1'; showCustomForm.value = false
    toast('已放进冰箱：' + name)
  } catch (e) { error.value = e.message }
}
const photoBusy = ref(false), photoDraft = ref([]), photoError = ref(''), photoSetupNeeded = ref(false)

function updatePhotoRow(index, field, event) {
  const row = photoDraft.value[index]
  if (!row) return
  row[field] = event.detail.value
  error.value = ''
}

function matchLabel(name) {
  const hit = findCatalogIngredient(String(name || '').trim(), catalog.value)
  return hit ? '目录：' + hit.name : '按自定义食材保存'
}

async function pickPhotoForPantry() {
  if (photoBusy.value) return
  photoError.value = ''
  photoSetupNeeded.value = false
  try {
    const status = await api('/ai/status')
    if (!status?.configured) {
      photoError.value = '拍照识别需要先连接 AI；也可以继续手动添加食材。'
      photoSetupNeeded.value = true
      return
    }
  } catch (e) { photoError.value = e.message || '暂时无法检查 AI 连接'; return }
  const path = await choosePhoto()
  if (!path) return
  photoBusy.value = true
  try {
    const result = await recognizePhoto(path, 'lunch', 'PANTRY')
    photoDraft.value = result.foods
  } catch (e) {
    photoDraft.value = []
    photoError.value = e.message || '照片识别失败，请稍后重试。'
  } finally {
    photoBusy.value = false
  }
}

function resetPhotoDraft() {
  photoDraft.value = []
  photoError.value = ''
}

/** 只有点了这个按钮才会改库存；识别结果本身只是草案。 */
function applyPhotoDraft() {
  if (photoBusy.value) return
  try {
    const items = photoDraft.value.map((item) => ({ name: item.name, grams: Number(item.grams) }))
    const { matched, created } = addPantryGrams(items, catalog.value)
    household.value = readHousehold()
    photoDraft.value = []
    photoError.value = ''
    error.value = ''
    const parts = []
    if (matched.length) parts.push('目录食材 ' + matched.length + ' 种（' + matched.join('、') + '）')
    if (created.length) parts.push('自定义 ' + created.length + ' 种（' + created.join('、') + '）')
    toast('已放进冰箱：' + parts.join('，'))
  } catch (e) {
    error.value = e.message
  }
}

function renameCustom(id, value) {
  try {
    const name = pantryName(value)
    const current = readHousehold()
    household.value = replaceStock(current.stock, current.custom.map(item => item.id === id ? { ...item, name } : item))
    error.value = ''
  } catch (e) { error.value = e.message; household.value = readHousehold() }
}
function removeCustom(id) {
  try {
    const current = readHousehold()
    household.value = replaceStock(current.stock, current.custom.filter(item => item.id !== id))
    error.value = ''
  } catch (e) { error.value = e.message }
}
function purchased(item) {
  try {
    household.value = addShoppingItem(item)
    error.value = ''
    toast('已补入冰箱 ' + item.name)
  } catch (e) { error.value = e.message }
}
onLoad((params) => {
  if (params?.week && /^\d{4}-\d{2}-\d{2}$/.test(params.week)) anchor.value = params.week
})
onShow(load)
</script>
<style scoped>
.overview { padding: 22rpx 24rpx }
.overview .first { margin-top: 0 }
.metrics { display: flex; justify-content: space-between; gap: 12rpx; margin: 16rpx 0 8rpx }
.metrics > view { flex: 1; text-align: center }
.metric { color: #4b3a32; font-size: 38rpx; font-weight: 700 }
.metric.warn { color: #a74b28 }
.priority { margin-top: 10rpx }
.quick-card { margin-top: 22rpx }
.search { box-sizing: border-box; width: 100%; min-height: 80rpx; margin: 16rpx 0; padding: 16rpx; border-radius: 12rpx; background: #fff6e9 }
.quick-list { margin: 14rpx 0 }
.custom-add { margin-top: 20rpx }
.custom-trigger { margin-top: 18rpx }
.custom-fields { gap: 16rpx; margin-bottom: 12rpx }
.amount-input { box-sizing: border-box; min-height: 74rpx; padding: 16rpx; border-radius: 12rpx; background: #fff6e9 }
.amount-input { flex: 1; min-width: 0 }
.unit-choices { margin: 10rpx 0 16rpx }
.unit-chip { min-width: 82rpx }
.group { margin: 12rpx 0 }
.group-head { width: 100%; display: flex; justify-content: space-between; align-items: center; background: #fffcf6; border: 1px solid #ead8c2; border-radius: 16rpx; padding: 20rpx 24rpx; color: #4b3a32; font: inherit; font-weight: 650; font-size: 30rpx; line-height: 1.4 }
.group-body { margin-top: 6rpx; padding: 0 6rpx }
.stock-row { gap: 12rpx }
.stock-main { min-width: 0; flex: 1 }
.controls { flex: none; gap: 8rpx; flex-wrap: wrap }
.controls button { min-width: 58rpx }
.custom-row { margin: 14rpx 0 }
.custom-name { flex: 1; min-width: 0; padding: 10rpx; border-radius: 8rpx; background: #fff6e9 }
.catalog-chips { margin: 10rpx 0 6rpx }
.note { margin: 24rpx 0 }
.shop-card { padding: 22rpx 24rpx }
.shop-row { display: flex; align-items: center; justify-content: space-between; gap: 12rpx }
.shop-main { min-width: 0; flex: 1 }
.buy { flex: none; font-size: 24rpx; padding: 10rpx 16rpx }
.retry { margin-left: 10rpx }
.photo-trigger { margin-top: 12rpx }
.photo-draft { margin-top: 14rpx; padding: 20rpx 22rpx }
.photo-row { padding: 14rpx 0; border-top: 1px solid #ebece2 }
.photo-name, .photo-grams { width: 100%; box-sizing: border-box; margin: 8rpx 0; padding: 14rpx 18rpx; height: 72rpx; border-radius: 12rpx; background: #fffcf6; border: 1px solid #f2e5d5; font-size: 25rpx }
.photo-amount { align-items: center; gap: 10rpx; flex-wrap: wrap }
.photo-grams { width: 170rpx }
.photo-match { color: #aa5835 }
</style>
