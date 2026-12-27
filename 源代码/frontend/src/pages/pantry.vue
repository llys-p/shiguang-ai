<template>
  <view class="page" id="food-top">
    <view v-if="receipt" class="stock-receipt" role="status" aria-live="polite">{{ receipt }}</view>
    <view class="pantry-title">
      <view><view class="heading">我的冰箱</view>
      <text v-if="ready" class="meta">库存概览</text></view>
      <button v-if="ready" class="photo-trigger" :disabled="photoBusy" @click="pickPhotoForPantry">{{ photoBusy ? '正在识别照片…' : '拍照添加食材' }}</button>
    </view>
    <view v-if="photoError && !photoDraft.length" class="message">{{ photoError }}<button v-if="photoSetupNeeded" class="small" @click="go('api-settings')">去连接 AI</button></view>
    <view v-if="error" class="message">{{ error }}<button v-if="!ready" class="small retry" @click="load">重试</button></view>
    <template v-if="ready">
      <view class="shelf-nav">
        <button v-for="tab in sections" :key="tab.key" class="shelf-link" :class="{ current: currentSection === tab.key }"
          :aria-pressed="currentSection === tab.key" @click="selectSection(tab.key)">
          <text class="nav-icon" aria-hidden="true">{{ tab.icon }}</text>
          <text>{{ tab.name }}</text>
          <text v-if="tab.key === 'stock' || tab.key === 'shop'" class="badge metric">{{ tab.key === 'stock' ? stockedCount : shopping.length }}</text>
        </button>
      </view>
      <!-- #ifdef H5 -->
      <section v-if="desktop && currentSection === 'stock'" class="sg-pantry-overview" aria-label="库存快速查看">
        <h2 class="sg-overview-head">库存速览</h2>
        <button class="sg-overview-tile" :class="{selected:zoneFilter==='全部'}" @click="focusZone('全部')"><span>现有食材</span><strong>{{ stockedCount }} <small>种</small></strong><span>查看全部库存 ›</span></button>
        <button class="sg-overview-tile" :class="{selected:zoneFilter==='临期'}" @click="focusZone('临期')"><span>需要核对日期</span><strong>{{ desktopDueCount }} <small>项</small></strong><span>查看到期状态 ›</span></button>
        <button class="sg-overview-tile" @click="selectSection('shop')"><span>本周采购缺口</span><strong>{{ shopping.length }} <small>种</small></strong><span>{{ weekEntries.length ? '按已安排的菜谱查看' : '尚未安排本周菜谱' }} ›</span></button>
        <div v-if="stockedCount" class="sg-storage-map"><h3>存放位置</h3><p>按食材种类计数，选一个位置查看库存。</p><button v-for="zone in desktopStorageZones" :key="zone.label" :aria-pressed="zoneFilter===zone.label" @click="focusZone(zone.label)"><span>{{ zone.label }}</span><span class="sg-zone-track" aria-hidden="true"><i :style="{width:zone.percent+'%'}"></i></span><b>{{ zone.count }} 种</b></button></div>
      </section>
      <!-- #endif -->
      <view v-if="currentSection === 'stock'" id="pantry-stock" class="stock-section pantry-part">
        <view class="shelf-heading">
          <view class="section">我的库存 · {{ stockedCount }} 种</view>
          <text v-if="customCount" class="meta">自定义 {{ customCount }} 种</text>
        </view>
        <view v-if="!stockedCount" class="empty-shelf">
          <text>还没有食材</text>
          <!-- #ifdef H5 -->
          <text v-if="desktop" class="sg-empty-note">先选几样家里已有的食材，就能按储存位置查看，并用它们找菜谱。</text>
          <!-- #endif -->
          <button class="small picked" @click="selectSection('add')">去添加</button>
        </view>
        <view v-if="stockedCount" class="chips zone-list">
          <button v-for="zone in zones" :key="zone" class="chip" :class="{picked: zoneFilter === zone}" @click="zoneFilter = zone">{{ zone }}</button>
        </view>
        <view v-if="dueItems.length" class="message"><button class="stock-toggle" :aria-expanded="showDue" @click="showDue = !showDue">核对日期 · {{ dueItems.length }} 项　{{ showDue ? '收起' : '查看 ›' }}</button><view v-if="showDue">{{ dueItems.join('、') }}</view></view>
        <view v-if="stockedCount && !stockCategories.length" class="meta">这个分区还没有食材</view>
        <view v-if="stockCategories.length" class="stock-category-buttons" aria-label="库存分类">
          <button v-for="group in stockCategories" :key="group.id" class="stock-category"
            :class="{ picked: activeStockCategory?.id === group.id }" :aria-pressed="activeStockCategory?.id === group.id"
            @click="stockCategory = group.id">
            <text aria-hidden="true">{{ group.id === 'all' ? '🧺' : icons[group.id] || icons.other }}</text>
            <text>{{ group.label }}</text>
            <text class="stock-count">{{ group.count }}</text>
          </button>
        </view>
        <!-- #ifdef H5 -->
        <view v-if="desktop && activeStockCategory" class="sg-stock-tools">
          <input v-model="stockSearch" placeholder="输入名称，查找当前分类的食材" aria-label="搜索当前库存分类" maxlength="40" />
          <button v-if="stockSearch" @click="stockSearch=''">清空</button>
          <text class="sg-stock-result" aria-live="polite">{{ visibleStockButtons.length }} / {{ stockButtons.length }} 种</text>
          <button class="sg-stock-sort" :aria-pressed="dueFirst" @click="dueFirst = !dueFirst">{{ dueFirst ? '✓ 日期优先' : '日期优先' }}</button>
        </view>
        <view v-if="desktop && activeStockCategory && !visibleStockButtons.length" class="sg-stock-empty">当前分类没有匹配的食材。<button @click="stockSearch=''">清除搜索</button></view>
        <!-- #endif -->
        <view v-if="activeStockCategory" id="pantry-stock-list" class="stock-list"
          :aria-label="activeStockCategory.label + '库存'">
          <template v-for="item in visibleStockButtons" :key="item.id">
            <view class="stock-tile-pair" :id="'stock-food-'+item.id">
            <button class="stock-row" :class="{ chosen: stockId === item.id, due: item.status }"
              :aria-expanded="stockId === item.id" @click="toggleStock(item.id)">
              <view class="stock-name"><text aria-hidden="true">{{ ingredientIcon(item) }}</text>{{ item.name }}</view>
              <view class="stock-amount">{{ item.amountText }}</view>
              <view v-if="item.status" class="stock-warning">{{ item.status }}</view>
            </button>
            <button v-if="item.guideKey" class="stock-guide-link" :aria-label="'查看'+item.name+'百科'" @click="openStockGuide(item)">百科 ›</button>
            </view>
            <view v-if="stockId === item.id" class="stock-detail" :class="{ 'custom-row': item.customItem }">
              <view class="row">
                <input v-if="item.customItem" :value="item.name" class="custom-name" maxlength="40" aria-label="自定义食材名称" @blur="renameCustom(item.id, $event.detail.value)" />
                <text v-else class="detail-title">{{ item.name }}</text>
                <button class="small" @click="toggleStock(item.id)">收起</button>
              </view>
              <view class="row stock-controls">
                <button class="small" :aria-label="'减少' + item.name" @click="adjustStock(item,-1)">−</button>
                <text>{{ item.amountText }}</text>
                <button class="small" :aria-label="'增加' + item.name" @click="adjustStock(item,1)">＋</button>
                <button class="small remove-item" :aria-label="'移除' + item.name" @click="item.customItem ? removeCustom(item.id) : removeCatalog(item)">移除</button>
              </view>
              <button v-if="!item.customItem || item.grams" class="storage-link" @click="editStorage(item)">{{ storageLabel(item) }}</button>
              <view v-if="editingStorage" class="card storage-edit">
                <view class="title">{{ editingStorage.name }} · 保存信息</view>
                <view class="chips">
                  <button v-for="zone in zones.slice(1,4)" :key="zone" class="chip" :class="{picked: storageForm.zone === zone}" @click="storageForm.zone = storageForm.zone === zone ? '' : zone">{{ zone }}</button>
                </view>
                <view v-for="field in dateFields" :key="field.key" class="row">
                  <picker mode="date" :value="storageForm[field.key] || todayDate()" @change="storageForm[field.key] = $event.detail.value">
                    <view class="storage-date">{{ field.label }} · {{ storageForm[field.key] || '选择日期' }} ›</view>
                  </picker>
                  <button v-if="storageForm[field.key]" class="small" @click="storageForm[field.key] = ''">清除</button>
                </view>
                <view class="meta">按包装填写，同种食材分批买入时先记最早到期日。</view>
                <view class="row"><button class="small" @click="editingStorage = null">取消</button><button class="small picked" @click="commitStorage">保存日期与分区</button></view>
              </view>
            </view>
          </template>
        </view>
        <view v-if="priorityRows.length" class="priority">
          <button class="stock-toggle" :aria-expanded="showPriority" @click="showPriority = !showPriority">本周优先消耗 · {{ priorityRows.length }} 种　{{ showPriority ? '收起' : '查看 ›' }}</button>
          <view v-for="item in (showPriority ? priorityRows : [])" :key="item.id" class="subline row">
            <text>{{ item.name }}</text>
            <text class="meta">计划需 {{ item.grams }} 克 · 冰箱有 {{ item.stock }} 克</text>
          </view>
        </view>
        <button class="secondary use-stock" @click="go('select?pantry=1')">用冰箱食材找菜谱</button>
      </view>
      <view v-else-if="currentSection === 'add'" id="pantry-add" class="pantry-part">
        <view class="card quick-card">
          <view class="section first">快速添加</view>
          <input v-model="search" class="search" placeholder="搜食材，如鸡蛋、番茄、菠菜" aria-label="搜索冰箱食材" maxlength="40" />
          <view class="meta">{{ search.trim() ? '找到这些食材' : '常用食材，点一下添加' }}</view>
          <view class="quick-list">
            <button v-for="item in suggestions" :key="item.id" class="chip stock-add" :class="{stocked:household.stock[item.id]}" @click="changeCatalog(item, 1)"><view class="food-icon" aria-hidden="true">{{ ingredientIcon(item) }}</view><view class="add-label">＋ {{ item.name }} · 1{{ catalogUnit(item.id).unit }}</view><view class="stock-amount">{{ household.stock[item.id] ? '已有'+displayAmount(household.stock[item.id],catalogUnit(item.id)) : '未添加' }}</view></button>
          </view>
          <view v-if="search.trim() && !suggestions.length" class="meta">没找到？可以自己写名称、数量和单位。</view>
          <button class="secondary custom-trigger" @click="openCustomForm">＋ 自定义添加食材</button>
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

        <view v-if="!search.trim()" class="catalog-all">
          <view class="section">全部食材 · {{ catalog.length }} 种</view>
          <view class="chips jump-links">
            <button v-for="group in groupedCatalog" :key="group.id" class="chip" @click="jumpGroup(group.id)">{{ icons[group.id] }} {{ group.label }}</button>
          </view>
          <view v-for="group in groupedCatalog" :key="group.id" class="group">
            <view :id="'food-'+group.id" class="group-anchor" />
            <view class="row group-head">
              <text>{{ icons[group.id] }} {{ group.label }} · {{ group.items.length }} 种</text>
              <button class="back-top" @click="jumpGroup('top')">返回顶部 ↑</button>
            </view>
            <view class="catalog-chips">
              <button v-for="item in group.items" :key="item.id" class="chip stock-add" :class="{stocked:household.stock[item.id]}" @click="changeCatalog(item, 1)"><view class="food-icon" aria-hidden="true">{{ ingredientIcon(item) }}</view><view class="add-label">＋ {{ item.name }} · 1{{ catalogUnit(item.id).unit }}</view><view class="stock-amount">{{ household.stock[item.id] ? '已有'+displayAmount(household.stock[item.id],catalogUnit(item.id)) : '未添加' }}</view></button>
            </view>
          </view>
        </view>
      </view>
      <view v-else-if="currentSection === 'guide'" id="pantry-encyclopedia" class="pantry-part">
        <PantryFoodGuide :selected="guideKey" :from-stock="guideViaStock" @choose="chooseGuide" @return-stock="backToGuideStock" @view-recipe="openGuideRecipe" />
      </view>
      <view v-else id="pantry-shop" class="pantry-part">
        <view class="section">采购清单</view>
        <view class="card shop-card">
          <view class="row">
            <view class="meta">{{ weekLabel }} 的计划与库存对比</view>
            <button class="small" @click="go('plan?date=' + anchor)">去计划</button>
          </view>
          <view v-if="kitchenShopWarning" class="message">{{ kitchenShopWarning }}</view>
          <view v-if="!weekEntries.length && !shopping.length" class="message">还没有待购食材。可在菜谱详情加入缺料，也可从本周计划生成清单。</view>
          <view v-else-if="!shopping.length" class="message">冰箱食材够用，暂时不用采购。</view>
          <view v-if="shopping.length" class="chips">
            <button v-if="weighedShopping.length" class="small" @click="startBatch">{{ batch ? '取消批量' : '按实购量入库' }}</button>
            <button class="small" @click="copyShopping">复制清单</button>
          </view>
          <view v-if="shopping.length" class="shop-zone-panel" aria-label="超市分区">
            <view class="shop-zone-head"><text class="shop-zone-title">按超市分区买</text><text class="meta" aria-live="polite">共 {{ shopping.length }} 项待购</text></view>
            <view class="stock-category-buttons shop-zone-buttons">
              <button v-for="zone in shopView.tabs" :key="zone.id" class="stock-category shop-zone-button"
                :class="{picked:shopView.selected === zone.id}" :aria-pressed="shopView.selected === zone.id"
                @click="shopZone = zone.id">
                <text aria-hidden="true">{{ zone.icon }}</text><text>{{ zone.label }}</text><text class="stock-count">{{ zone.count }}</text>
              </button>
            </view>
            <view v-if="shopView.selected !== 'all'" class="meta shop-zone-current" aria-live="polite">本区 {{ shopView.rows.length }} 项待购</view>
            <view v-if="batch" class="meta shop-zone-batch">已选 {{ shopBatchCount }} 项（含其他分区），切换分区不会取消勾选。</view>
            <view v-if="!shopView.rows.length" class="shop-zone-empty"><text>本分区没有待购食材。</text><button class="small" @click="shopZone='all'">查看全部</button></view>
          </view>
          <view v-if="shopView.rows.length" class="shop-grid">
          <view v-for="item in shopView.rows" :key="item.id" class="subline shop-row">
            <view class="shop-main">
              <view>{{ item.name }}</view>
              <view v-if="item.unitOnly" class="meta">原用量：{{ item.amountText }}<text v-if="item.stock"> · 冰箱有 {{ item.stock }} 克，按原单位核对</text></view>
              <view v-else class="meta">{{ item.manualKeys.length ? (item.fromPlan ? '菜谱与计划需' : '菜谱需') : '计划需' }} {{ item.grams }} 克 · 冰箱有 {{ item.stock }} 克</view>
            </view>
            <button v-if="item.unitOnly" class="small buy sg-shop-raw-done" @click="completeRaw(item)">已备齐 · 移出清单</button>
            <view v-else-if="batch && batch[item.id]" class="row">
              <button class="small" :class="{picked: batch[item.id]?.checked}" @click="batch[item.id].checked = !batch[item.id].checked">{{ batch[item.id]?.checked ? '✓' : '选' }}</button>
              <input class="buy-input" type="number" :aria-label="item.name + '实购克数'" v-model="batch[item.id].amount" />克
            </view>
            <button v-else class="small buy" @click="purchased(item)">需买 {{ item.buy }} 克 · 已买</button>
          </view>
          </view>
          <button v-if="batch" class="primary" @click="finishBatch">确认选中项入库</button>
        </view>
        <view class="meta note">{{ hasUnitShopping ? '杯、个、适量等保留配方原单位；标记备齐只移出清单，不自动改库存。' : '采购量按常见包装和份量估算。' }}</view>

      </view>
    </template>
  </view>
  <!-- #ifdef MP-WEIXIN -->
  <MpPrimaryNav active="pantry" />
  <!-- #endif -->
  <view v-if="photoDraft.length" class="photo-mask" @touchmove.stop>
    <view class="photo-draft" role="dialog" aria-modal="true" aria-label="识别到的食材">
      <view class="row">
        <view class="section first">识别到的食材</view>
        <button class="small" @click="resetPhotoDraft">取消</button>
      </view>
      <view class="meta">点名称勾选，± 调数量。换单位从 1 份起算。</view>
      <view class="row photo-toolbar">
        <text>已选 {{ selectedFoods.length }} / {{ photoDraft.length }} 项</text>
        <button class="small" @click="selectAllPhotos">{{ allPhotos ? '清空选择' : '全选' }}</button>
        <button class="small" @click="editingPhoto = !editingPhoto">{{ editingPhoto ? '返回多选' : '修改名称和重量' }}</button>
      </view>
      <scroll-view class="photo-scroll" scroll-y :scroll-into-view="photoTarget">
        <view v-if="!editingPhoto" class="photo-grid">
          <view v-for="(item, index) in photoDraft" :key="index" class="quantity-card" :class="{chosen:item.selected}">
            <button class="photo-choice" :aria-pressed="item.selected" @click="togglePhoto(item)">
              <text>{{ ingredientIcon(item) }}</text>
              <text class="choice-name">{{ item.name || '待填名称' }}</text>
              <text class="check">{{ item.selected ? '✓' : '○' }}</text>
            </button>
            <view class="photo-step">
              <button :aria-label="'减少' + item.name" @click="stepPhoto(item,-1)">−</button>
              <button class="unit-select" :aria-label="'切换' + item.name + '的单位'" @click="unitRow = unitRow === item ? null : item">{{ photoQuantity(item) }} ▾</button>
              <button :aria-label="'增加' + item.name" @click="stepPhoto(item,1)">＋</button>
            </view>
          </view>
        </view>
        <view v-else>
          <view v-for="(item, index) in photoDraft" :id="'food-' + index" :key="index" class="photo-row">
            <view class="row photo-amount">
              <button class="small" :class="{picked:item.selected}" :aria-pressed="item.selected" @click="togglePhoto(item)">{{ item.selected ? '✓' : '○' }}</button>
              <input :value="item.name" class="field photo-name" maxlength="40" placeholder="食材名称" @input="updatePhotoRow(index, 'name', $event)" />
              <input :value="item.grams" class="field photo-grams" type="number" placeholder="克数" @input="updatePhotoRow(index, 'grams', $event)" />
              <text class="meta">克</text>
            </view>
            <text class="meta photo-match">{{ matchLabel(item.name) }}</text>
          </view>
        </view>
      </scroll-view>
      <view v-if="unitRow && !editingPhoto" class="unit-tray">
        <view class="row"><text>{{ unitRow.name }} · 选择单位</text><button class="small" @click="unitRow = null">收起</button></view>
        <view class="unit-options">
          <button v-for="(unit, i) in unitRow.units" :key="unit.unit" class="small" :class="{picked:unitRow.unitIndex === i}" @click="changePhotoUnit(unitRow,i)">{{ unit.unit }}</button>
        </view>
      </view>
      <view v-if="photoError" class="message" role="alert">{{ photoError }}</view>
      <button class="primary photo-save" :disabled="photoBusy || !selectedFoods.length" @click="applyPhotoDraft">{{ allPhotos ? '全部放进冰箱' : '放进冰箱（' + selectedFoods.length + '）' }}</button>
    </view>
  </view>
  <GlobalAiAssistant page="pantry" :disabled="!!photoDraft.length" />
</template>
<script setup>
// #ifdef H5
import { useDesktopWorkspace, inventoryOverview } from '../desktop-context'
// #endif
// #ifdef MP-WEIXIN
import MpPrimaryNav from '../components/MpPrimaryNav.vue'
// #endif
import GlobalAiAssistant from '../components/GlobalAiAssistant.vue'
import { useXgTarget } from '../xiaoguang-target'
import PantryFoodGuide from '../components/PantryFoodGuide.vue'
import { foodKey } from '../pantry-food-guide'
import { computed, ref, watch, nextTick } from 'vue'
import { onLoad, onShow, onHide, onUnload } from '@dcloudio/uni-app'
import { api, go, toast } from '../kitchen'
import { isCustomIngredientId, usableStock, purchaseBatch, saveStorage, storageStatus, addPantryGrams, addShoppingItem, findCatalogIngredient, ingredientNameKey, newCustomIngredientId, pantryForCatalog, pantryName, readHousehold, replaceStock, shoppingNeeds } from '../household'
import { pickPhoto as choosePhoto, recognizePhoto } from '../photo-intake'
import { groupIngredients, ingredientIcon, groupIcons as icons } from '../ingredient-groups'
import { isPlanDate, getPlanEntries, planWeekDates, todayDate } from '../meal-plan'
import { catalogUnit, customUnit, customUnitChoices, displayAmount, stepAmount } from '../pantry-units'
import { supermarketShoppingView } from '../shopping-zones'
import { finishKitchenShopping, kitchenShoppingLine, kitchenShoppingRows, readKitchenShopping } from '../kitchen-shopping'

const sections = [
  { key: 'stock', name: '我的库存', icon: '🧺' },
  { key: 'add', name: '添加食材', icon: '🥕' },
  { key: 'shop', name: '去采购', icon: '🛒' },
  { key: 'guide', name: '食材百科', icon: '📖' },
]
const currentSection = ref('stock')
const guideKey = ref(''), guideViaStock = ref(false), guideStockId = ref(null)
function chooseGuide(key) {
  guideKey.value=key
  nextTick(()=>uni.pageScrollTo({scrollTop:0,duration:0}))
}
function openStockGuide(item) {
  if(!item.guideKey)return
  selectSection('guide'); guideViaStock.value=true; guideStockId.value=item.id; chooseGuide(item.guideKey)
}
function backToGuideStock() {
  const id=guideStockId.value; selectSection('stock')
  if(id!==null)nextTick(()=>uni.pageScrollTo({selector:'#stock-food-'+id,duration:0}))
}
function openGuideRecipe(id) { if(Number.isSafeInteger(id)&&id>0)go('detail?id='+id) }
const shopZone = ref('all')
const shopView = computed(() => supermarketShoppingView(shopping.value, catalog.value, shopZone.value))
const shopBatchCount = computed(() => batch.value ? shopping.value.filter(item => batch.value[item.id]?.checked).length : 0)
const stockCategory = ref('')
function selectSection(key) {
  guideKey.value=''; guideViaStock.value=false; guideStockId.value=null
  if (key !== 'shop') batch.value = null
  currentSection.value = key
}
const catalog = ref([]), household = ref({ stock: {}, custom: [], customLinks: {}, cooked: [] })
const error = ref(''), ready = ref(false), search = ref(''), unitIndex = ref(0)
const showCustomForm = ref(false), customName = ref(''), customAmount = ref('1')
const anchor = ref(todayDate())
const unitLabels = customUnitChoices.map(item => item.unit)
const popular = [2, 1, 21, 9, 11, 18, 4, 8, 19]
const exactCatalog = computed(() => findCatalogIngredient(search.value.trim(), catalog.value))
const suggestions = computed(() => {
  const text = search.value.trim()
  if (!text) return popular.flatMap(id => catalog.value.find(item => item.id === id) || [])
  return catalog.value.filter(item => item.name.includes(text) || item.id === exactCatalog.value?.id)
})
const stockedGroups = computed(() => groupIngredients(catalog.value.filter(item => household.value.stock[item.id] > 0)))
const customCount = computed(() => household.value.custom.filter(item => item.grams > 0).length)
const zones = ['全部', '冷藏', '冷冻', '常温', '临期', '未分区']
const zoneFilter = ref('全部'), editingStorage = ref(null), storageForm = ref({})
const dateFields = [{key:'bought',label:'购买日期'}, {key:'expires',label:'到期日期'}]
const dueItems = computed(() => Object.values(household.value.storage || {}).filter(meta => storageStatus(meta)).map(meta => meta.name + ' ' + storageStatus(meta)))
function storageLabel(item) {
  const meta = household.value.storage?.[item.id]
  return [meta?.zone, meta?.expires, storageStatus(meta)].filter(Boolean).join(' · ') || '分区与日期 ›'
}
function editStorage(item) {
  editingStorage.value = item
  storageForm.value = { zone:'', bought:'', expires:'', ...household.value.storage?.[item.id] }
  nextTick(() => uni.pageScrollTo({selector:'.stock-detail',duration:180}))
}
function commitStorage() {
  const {zone,bought,expires} = storageForm.value
  try {
    household.value = saveStorage(editingStorage.value, zone, bought, expires)
    editingStorage.value = null
    zoneFilter.value = '全部'
    toast('保存信息已更新')
  } catch (e) { toast(e.message) }
}
function inZone(item) {
  const meta = household.value.storage?.[item.id]
  if (zoneFilter.value === '临期') return !!storageStatus(meta)
  return zoneFilter.value === '全部' || (meta?.zone || '未分区') === zoneFilter.value
}
const stockCategories = computed(() => {
  const groups = [...stockedGroups.value, {
    id: 'custom', label: '自定义', items: household.value.custom.filter(item => item.grams > 0)
  }].map(group => {
    const items = group.items.filter(inZone)
    return { ...group, items, count: items.length }
  }).filter(group => group.count)
  if (!groups.length) return []
  const items = groups.flatMap(group => group.items)
  return [{ id: 'all', label: '全部', items, count: items.length }, ...groups]
})
const activeStockCategory = computed(() =>
  stockCategories.value.find(group => group.id === stockCategory.value) || stockCategories.value[0])
const stockId = ref(null), showPriority = ref(false), showDue = ref(false)
const stockButtons = computed(() => {
  const group = activeStockCategory.value
  return (group?.items || []).map(item => {
    const customItem = isCustomIngredientId(item.id)
    return {
      ...item, customItem, guideKey:foodKey(item),
      amountText: customItem ? displayAmount(item.grams, customUnit(item.unit)) : displayAmount(household.value.stock[item.id], catalogUnit(item.id)),
      status: storageStatus(household.value.storage?.[item.id])
    }
  })
})
function toggleStock(id) {
  editingStorage.value = null
  stockId.value = stockId.value === id ? null : id
}
function adjustStock(item, delta) {
  if (item.customItem) changeCustom(item, delta)
  else changeCatalog(item, delta)
}
watch([currentSection, zoneFilter, stockCategory], () => toggleStock(null))
// #ifdef H5
const desktop = useDesktopWorkspace()
const stockSearch = ref(''), dueFirst = ref(false)
const desktopDueCount = computed(()=>inventoryOverview(household.value).due.length)
const desktopStorageZones = computed(() => {
  const byZone = new Map(['冷藏', '冷冻', '常温', '未分区'].map(label => [label, 0]))
  const items = [...stockedGroups.value.flatMap(group => group.items), ...household.value.custom.filter(item => item.grams > 0)]
  for (const item of items) {
    const zone = household.value.storage?.[item.id]?.zone
    const key = byZone.has(zone) ? zone : '未分区'
    byZone.set(key, byZone.get(key) + 1)
  }
  return Array.from(byZone, ([label, count]) => ({ label, count, percent: items.length ? Math.round(100 * count / items.length) : 0 }))
})
function focusZone(zone) { selectSection('stock'); zoneFilter.value=zone; stockCategory.value='all'; stockSearch.value='' }
watch([zoneFilter,stockCategory], ()=>{stockSearch.value=''})
const visibleStockButtons = computed(()=>{
  if(!desktop.value) return stockButtons.value
  const keyword = stockSearch.value.trim().normalize('NFKC').toLowerCase()
  const rows = stockButtons.value.filter(item=>item.name.normalize('NFKC').toLowerCase().includes(keyword) || (keyword && findCatalogIngredient(keyword,catalog.value)?.id===item.id))
  if (dueFirst.value) rows.sort((a,b)=>{
    const x=household.value.storage?.[a.id]?.expires || '9999-99-99'
    const y=household.value.storage?.[b.id]?.expires || '9999-99-99'
    return x.localeCompare(y)
  })
  return rows
})
// #endif
// #ifndef H5
const visibleStockButtons = stockButtons
// #endif
watch(visibleStockButtons, rows => {
  if (!rows.some(item => item.id === stockId.value)) toggleStock(null)
})
const stockedCount = computed(() => stockedGroups.value.reduce((count, group) => count + group.items.length, customCount.value))
const groupedCatalog = computed(() => groupIngredients(catalog.value))
const weekDates = computed(() => planWeekDates(anchor.value))
const planEntries = ref([])
const weekEntries = computed(() => planEntries.value.filter(entry => weekDates.value.includes(entry.date)))
const kitchenShopState = ref({version:1, items:[], done:[]}), kitchenShopWarning = ref('')
function refreshKitchenShopping() {
  try { kitchenShopState.value = readKitchenShopping(); kitchenShopWarning.value = '' }
  catch (e) { kitchenShopState.value = {version:1, items:[], done:[]}; kitchenShopWarning.value = e.message }
}
const shopping = computed(() => {
  try { return kitchenShoppingRows(weekEntries.value, household.value, kitchenShopState.value) }
  catch { return shoppingNeeds(weekEntries.value, household.value).filter(item => item.buy).map(row => ({...row,manualKeys:[],planTokens:[],fromPlan:true})) }
})
const weighedShopping = computed(() => shopping.value.filter(item => !item.unitOnly))
const hasUnitShopping = computed(() => shopping.value.some(item => item.unitOnly))
function resolveShopping(rows) {
  if (!rows.some(row=>row.manualKeys?.length || row.planTokens?.length)) return
  kitchenShopState.value = finishKitchenShopping(rows, household.value)
}
function completeRaw(item) {
  try { resolveShopping([item]); toast('已从清单移除，冰箱库存未变') }
  catch(e) { toast(e.message) }
}
const weekIngredients = computed(() => {
  const totals = new Map()
  for (const entry of weekEntries.value) {
    if (entry.leftoverKey || household.value.cooked.includes(entry.key)) continue
    for (const item of entry.detail.ingredients) {
      const row = totals.get(item.id) || { id: item.id, name: item.name, grams: 0 }
      row.grams += item.grams
      totals.set(item.id, row)
    }
  }
  return [...totals.values()]
})
const priorityRows = computed(() => weekIngredients.value
  .map(item => ({ ...item, stock: usableStock(household.value,item.id) }))
  .filter(item => item.stock > 0))
const weekLabel = computed(() => {
  const days = weekDates.value.filter(Boolean)
  const first = days[0], last = days[days.length-1]
  const label = day => Number(day.slice(5,7)) + '月' + Number(day.slice(8)) + '日'
  return first.slice(0,4) + '年' + label(first) + ' — ' +
    (first.slice(0,4) === last.slice(0,4) ? '' : last.slice(0,4) + '年') + label(last)
})

function jumpGroup(id) {
  uni.pageScrollTo({selector:'#food-'+id,duration:180})
}

// Only the public ingredient catalog is reusable. Refresh stock and plans on every visit.
let catalogUntil = 0
let pendingCatalog
async function load() {
  batch.value = null
  error.value = ''
  try {
    if (Date.now() >= catalogUntil) {
      pendingCatalog ||= api('/catalog').finally(() => { pendingCatalog = null })
      const items = await pendingCatalog
      catalog.value = items.ingredients
      catalogUntil = Date.now() + 60000
    }
    const stored = readHousehold()
    const matched = pantryForCatalog(stored, catalog.value)
    household.value = matched.custom.length !== stored.custom.length
      ? replaceStock(matched.stock, matched.custom, matched.customLinks) : matched
    planEntries.value = getPlanEntries()
    refreshKitchenShopping()
    ready.value = true

  } catch (e) { ready.value = false; error.value = e.message }
}
const receipt = ref('')
let receiptTimeout
function clearReceipt() {
  clearTimeout(receiptTimeout)
  receipt.value = ''
}
onHide(clearReceipt)
onUnload(clearReceipt)
function confirmChange(name, delta, grams, unit) {
  clearReceipt()
  receipt.value = '✓ ' + name + (delta > 0 ? ' +' + delta + unit.unit : ' 已更新') + ' · 现有' + displayAmount(grams, unit)
  receiptTimeout = setTimeout(clearReceipt, 1900)
}
function changeCatalog(item, delta) {
  clearReceipt()
  try {
    const stock = { ...readHousehold().stock }
    stock[item.id] = stepAmount(stock[item.id] || 0, catalogUnit(item.id), delta)
    household.value = replaceStock(stock)
    confirmChange(item.name, delta, stock[item.id], catalogUnit(item.id))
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
  clearReceipt()
  try {
    const current = readHousehold()
    const custom = current.custom.map(row => row.id === item.id
      ? { ...row, grams: stepAmount(row.grams, customUnit(row.unit), delta) } : row)
    household.value = replaceStock(current.stock, custom)
    const saved = custom.find(row=>row.id===item.id)
    if (saved) confirmChange(saved.name, delta, saved.grams, customUnit(saved.unit))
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

const unitRow = ref(null)
const editingPhoto = ref(false), photoTarget = ref('')
const selectedFoods = computed(() => photoDraft.value.filter(item => item.selected))
const allPhotos = computed(() => selectedFoods.value.length === photoDraft.value.length)
watch([photoDraft, editingPhoto], () => { unitRow.value = null })
function togglePhoto(item) {
  unitRow.value = null
  item.selected = !item.selected
  photoError.value = ''
}
function selectAllPhotos() {
  unitRow.value = null
  const selected = !allPhotos.value
  photoDraft.value.forEach(item => { item.selected = selected })
  photoError.value = ''
}
function photoUnits(name) {
  const hit = findCatalogIngredient(name, catalog.value)
  const existing = household.value.custom.find(row => ingredientNameKey(row.name) === ingredientNameKey(name))
  const fallback = /奶|酸奶|豆腐|鸡蛋液/.test(name) ? '盒' : /叶菜|菜苗|豆苗|小葱|香菜|青菜/.test(name) ? '把' : /苹果|橙子|梨|柠檬|鸡蛋|土豆|番茄/.test(name) ? '个' : '份'
  const main = hit ? catalogUnit(hit.id) : customUnit(existing?.unit || fallback)
  return [main, ...customUnitChoices.filter(choice => choice.unit !== main.unit)]
}
function initPhoto(item) {
  const units = photoUnits(item.name)
  return { ...item, units, unitIndex: 0, grams: item.grams || String(units[0].grams), suggested: !item.grams, selected: true }
}
function photoQuantity(item) {
  const unit = item.units[item.unitIndex]
  if (!Number(item.grams)) return '待填'
  if (item.suggested) return '默认1' + unit.unit
  const amount = Number(item.grams) / unit.grams
  return Number.isInteger(amount) ? amount + unit.unit : displayAmount(Number(item.grams), unit)
}
function setPhotoCount(item, count, index) {
  const grams = count * item.units[index].grams
  if (grams > 5000) { photoError.value = item.name + ' 一次最多添加 ' + Math.floor(5000 / item.units[index].grams) + item.units[index].unit; return }
  item.unitIndex = index
  item.grams = String(grams)
  item.suggested = false
  item.selected = true
  photoError.value = ''
}
function stepPhoto(item, delta) {
  unitRow.value = null
  const amount = Number(item.grams) / item.units[item.unitIndex].grams || 0
  const next = delta > 0 ? Math.floor(amount) + 1 : Math.ceil(amount) - 1
  if (next < 1) { if (item.selected) togglePhoto(item); return }
  setPhotoCount(item, next, item.unitIndex)
}
function changePhotoUnit(item, index) {
  unitRow.value = null
  if (index === item.unitIndex) return
  // A different package size starts at one package, never multiply a large piece count by a box.
  setPhotoCount(item, 1, index)
}
function updatePhotoRow(index, field, event) {
  const row = photoDraft.value[index]
  if (!row) return
  row[field] = event.detail.value
  if (field === 'name') {
    row.units = photoUnits(row.name)
    row.unitIndex = 0
    if (row.suggested) row.grams = String(row.units[0].grams)
  } else row.suggested = false
  photoError.value = ''
  photoTarget.value = ''
  error.value = ''
}

function matchLabel(name) {
  const hit = findCatalogIngredient(String(name || '').trim(), catalog.value)
  return hit ? '目录：' + hit.name : '按自定义食材保存'
}

async function pickPhotoForPantry() {
  if (photoBusy.value || photoDraft.value.length) return
  photoBusy.value = true
  photoError.value = ''
  photoSetupNeeded.value = false
  try {
    const status = await api('/ai/status')
    if (!status?.configured) {
      photoError.value = '拍照识别需要先连接 AI；也可以继续手动添加食材。'
      photoSetupNeeded.value = true
      return
    }
    const path = await choosePhoto()
    if (!path) return
    const result = await recognizePhoto(path, 'lunch', 'PANTRY')
    if (!result.foods?.length) throw new Error('没认出食材，请换一张照片试试。')
    editingPhoto.value = false
    photoTarget.value = ''
    photoDraft.value = result.foods.map(initPhoto)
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
  if (photoBusy.value || !selectedFoods.value.length) return
  try {
    const items = selectedFoods.value.map(item => ({ name: item.name, grams: Number(item.grams), unit: item.units[item.unitIndex].unit }))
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
    photoError.value = e.message
    const row = selectedFoods.value[Number(e.message.match(/第 (\d+) 项/)?.[1]) - 1]
    if (row) {
      editingPhoto.value = true
      nextTick(() => { photoTarget.value = 'food-' + photoDraft.value.indexOf(row) })
    }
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
const batch = ref(null)
function startBatch() {
  batch.value = batch.value ? null : Object.fromEntries(weighedShopping.value.map(item => [item.id, {...item, amount:String(item.buy), checked:true}]))
}
function finishBatch() {
  if (!batch.value) return
  try {
    const rows = Object.values(batch.value).filter(item => item.checked)
    household.value = purchaseBatch(rows)
    batch.value = null
    resolveShopping(rows)
    toast('已按实购量入库')
  } catch (e) { toast(e.message) }
}
function copyShopping() {
  uni.setClipboardData({data: [weekLabel.value + ' 采购清单', ...shopping.value.map(kitchenShoppingLine)].join('\n')})
}
function purchased(item) {
  try {
    household.value = addShoppingItem(item)
    resolveShopping([item])
    error.value = ''
    toast('已补入冰箱 ' + item.name)
  } catch (e) { error.value = e.message }
}
useXgTarget('pantry',q=>{ if(q.section==='shop'){anchor.value=q.day;shopZone.value='all';selectSection('shop')}else{selectSection('stock');zoneFilter.value='临期';stockCategory.value='all';showDue.value=true} })
onLoad((params) => {
  if (params?.week && isPlanDate(params.week)) { anchor.value = params.week; selectSection('shop') }
})
onShow(() => {
  // #ifdef H5
  const desktopView = uni.getStorageSync('sg.desktopPantryView')
  if (desktopView === 'all' || desktopView === 'due') {
    uni.removeStorageSync('sg.desktopPantryView')
    focusZone(desktopView==='due' ? '临期' : '全部')
  }
  // #endif
  const week = uni.getStorageSync('sg.pendingShoppingWeek')
  if (week) {
    uni.removeStorageSync('sg.pendingShoppingWeek')
    if (isPlanDate(week)) { anchor.value = week; selectSection('shop') }
  }
  load()
})
</script>
<style scoped>
/* Native inventory tiles retain their existing quantity action. The second button is an independent, one-tap guide shortcut. */
.stock-tile-pair{min-width:0;display:flex;flex-direction:column;align-self:stretch;overflow:hidden;border-radius:12px;background:#f4f8ed;border:1px solid #dce6d3}
.stock-tile-pair .stock-row{flex:1;border:0;border-radius:0}
.stock-tile-pair .stock-guide-link{width:100%;margin:0;min-height:24px;padding:2px 4px;border:0;border-top:1px solid #dce6d3;border-radius:0;background:#ebf2e3;color:#3e6046;font-size:11px;font-weight:550;line-height:1.45}
.stock-guide-link::after{border:none}
#pantry-encyclopedia{grid-column:1/-1;min-width:0}
@media(max-width:400px){.shelf-nav .shelf-link{padding-left:0;padding-right:0;font-size:12px}.shelf-nav .badge{right:2px;font-size:10px;min-width:13px;line-height:14px}.shelf-nav .nav-icon{font-size:19px}}

.stock-receipt {position:fixed;top:calc(var(--window-top,0px) + 18rpx);left:50%;transform:translateX(-50%);max-width:88vw;width:max-content;z-index:99;background:#28583c;color:#fff;padding:16rpx 28rpx;border-radius:28rpx;box-shadow:0 6rpx 24rpx #25382725;font-size:26rpx;pointer-events:none;overflow-wrap:anywhere}
.chip.stocked {background:#e3efdb;color:#28583c;box-shadow:inset 0 0 0 1px #afc6a6}
.quick-list,.catalog-chips {display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:12rpx}
.chip.stock-add {display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;height:auto;min-width:0;padding:12rpx 2rpx;border-radius:22rpx;font-size:23rpx;transition:background .16s,transform .16s}
.chip.stock-add:active {transform:scale(.96)}
.food-icon {font-size:44rpx;line-height:1.3}
.jump-links .chip {padding:10rpx 16rpx;font-size:24rpx}
.back-top {margin:0;padding:12rpx 0 12rpx 18rpx;color:#487055;background:transparent;font-size:24rpx;line-height:1.4}
@media(min-width:620px){.quick-list,.catalog-chips{grid-template-columns:repeat(4,minmax(0,1fr))}}
.chip .add-label {pointer-events:auto;line-height:1.5}
.stock-amount {font-size:22rpx;line-height:1.4;opacity:.82}

.buy-input { width:110rpx; padding:12rpx; background:#fff; border:1px solid #b6c4ab; border-radius:16rpx }
.storage-link { background:transparent; color:#386347; font-size:24rpx; padding:10rpx 0; margin:0; text-align:left; line-height:1.4 }
.storage-date { padding:22rpx 0; color:#45654b }
.zone-list { margin:16rpx 0; display:grid; grid-template-columns:repeat(5,minmax(0,1fr)) minmax(0,1.3fr); gap:8rpx }
.zone-list .chip { width:100%; min-width:0; margin:0; padding:12rpx 0; font-size:24rpx; line-height:1.35 }
.storage-edit .row { margin-top:12rpx }
.pantry-title { display:flex; align-items:center; justify-content:space-between }
.pantry-title .heading { margin:0; font-size:42rpx }
.shelf-nav { position:sticky; top:var(--window-top, 0px); z-index:5; display:flex; gap:8rpx; padding:12rpx 0; background:#fff6e9 }
.shelf-link { flex:1; min-width:0; display:flex; align-items:center; justify-content:center; flex-direction:column; gap:6rpx; margin:0; padding:16rpx 2rpx; font-size:27rpx; line-height:1.35; font-weight:600; border-radius:24rpx; color:#745443; background:#fffcf6; border:1px solid #ebddcc }
.shelf-link::after { border:none }
.shelf-link.current { background:#e2efd9; border-color:#7da176; color:#27583c }
.nav-icon { font-size:42rpx }
.badge { position:absolute; top:10rpx; right:12rpx; min-width:32rpx; border-radius:40rpx; font-size:22rpx; line-height:32rpx; padding:0 5rpx; background:#f6e6d4 }
.current .badge { background:#376848; color:white }
.shelf-heading, .empty-shelf { display:flex; align-items:center; justify-content:space-between; margin:22rpx 0 16rpx }
.shelf-heading .section, .quick-card .first { margin:0 }
.empty-shelf { background:#fffdf7; border-radius:22rpx; padding:24rpx }
.empty-shelf button { margin:0 }
.stock-category-buttons { display:flex; align-items:center; flex-wrap:wrap; gap:10rpx; margin:0 0 14rpx }
.stock-category { display:inline-flex; flex:none; align-items:center; justify-content:center; gap:8rpx; margin:0; min-height:60rpx; padding:7rpx 16rpx; border:1px solid #ead8c2; border-radius:999rpx; color:#745443; background:#fffcf6; font-size:25rpx; line-height:1.25 }
.stock-category::after { border:none }
.stock-category.picked { color:#27583c; background:#e2efd9; border-color:#7da176; font-weight:600 }
.stock-category .stock-count { color:inherit; opacity:.8; font-size:22rpx }
.stock-list { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); grid-auto-flow:row dense; gap:12rpx; margin:18rpx max(0px, calc(25px - 36rpx)) }
.stock-list .stock-row { width:100%; min-width:0; margin:0; padding:14rpx 6rpx; border:1px solid #dce6d3; border-radius:22rpx; background:#f4f8ed; color:#274e36; line-height:1.4; box-sizing:border-box; display:flex; flex-direction:column; justify-content:center; align-items:center }
.stock-name { max-width:100%; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; font-size:26rpx; font-weight:650 }
.stock-name text { margin-right:5rpx }
.stock-amount { font-size:23rpx; margin-top:3rpx; color:#526e50; overflow-wrap:anywhere }
.stock-list .due { background:#fff1dd; border-color:#eab982 }
.stock-warning { font-size:21rpx; color:#9a4422 }
.stock-list .chosen { background:#25583f; color:white; border-color:#25583f }
.chosen .stock-amount { color:#e2f2d2 }
.chosen .stock-warning { color:#ffe0a9 }
.stock-detail { grid-column:1/-1; padding:20rpx; background:#fffefa; border-radius:24rpx; border:1px solid #dce6d3; min-width:0 }
.stock-detail .row { gap:12rpx }
.detail-title { font-weight:bold; overflow-wrap:anywhere }
.stock-detail .stock-controls { justify-content:flex-start; margin:16rpx 0 8rpx; font-size:27rpx }
.stock-controls .small { margin:0; min-width:64rpx }
.stock-controls .remove-item { margin-left:auto; color:#a74428 }
.stock-detail .storage-link { width:100%; overflow-wrap:anywhere }
.stock-toggle { background:none; padding:0; text-align:left; margin:0; font-size:25rpx; line-height:1.5; color:#824826 }
@media(min-width:540px){.stock-list {grid-template-columns:repeat(5,minmax(0,1fr))}}
@media(min-width:740px){.stock-list {grid-template-columns:repeat(6,minmax(0,1fr))}}
.priority { padding:16rpx 24rpx; background:#fff0d6; border-radius:18rpx; margin:18rpx 0 }
.quick-card { margin-top:22rpx }
.use-stock { color:#305c41; background:#e4efd9 }
.search { box-sizing: border-box; width: 100%; min-height: 80rpx; margin: 16rpx 0; padding: 16rpx; border-radius: 12rpx; background: #fff6e9 }
.quick-list { margin: 14rpx 0 }
.custom-add { margin-top: 20rpx }
.custom-trigger { margin-top: 18rpx }
.custom-fields { gap: 16rpx; margin-bottom: 12rpx }
.amount-input { box-sizing: border-box; min-height: 74rpx; padding: 16rpx; border-radius: 12rpx; background: #fff6e9 }
.amount-input { flex: 1; min-width: 0 }
.unit-choices { margin: 10rpx 0 16rpx }
.unit-chip { min-width: 82rpx }
.group { position:relative; margin:12rpx 0 }
.group-anchor { position:absolute; top:-175rpx; width:1px; height:1px; pointer-events:none }
.group-head { padding:16rpx 0 0; font-weight:650;font-size:29rpx }


.controls { flex: none; gap: 8rpx; flex-wrap: wrap }
.controls button { min-width: 58rpx }

.custom-name { flex: 1; min-width: 0; padding: 10rpx; border-radius: 8rpx; background: #fff6e9 }
.catalog-chips { margin: 10rpx 0 6rpx }
.note { margin: 24rpx 0 }
.shop-card { padding: 22rpx 24rpx }
.shop-row { display: flex; align-items: center; justify-content: space-between; gap: 12rpx }
.shop-main { min-width: 0; flex: 1 }
.buy { flex: none; font-size: 24rpx; padding: 10rpx 16rpx }
.retry { margin-left: 10rpx }
.photo-trigger { margin:0; background:#28573e; color:white; font-size:24rpx; line-height:1.5; padding:12rpx 20rpx; border-radius:30rpx }
.photo-mask { position:fixed; inset:0; z-index:1500; background:rgba(22,42,32,.42); display:flex; align-items:flex-end; justify-content:center; overscroll-behavior:contain }
.photo-draft { width:100%; max-width:600px; box-sizing:border-box; background:#fffaf1; border-radius:38rpx 38rpx 0 0; padding:28rpx 28rpx calc(24rpx + env(safe-area-inset-bottom)); max-height:88vh; display:flex; flex-direction:column }
.photo-toolbar { gap:8rpx; padding:20rpx 0; flex-wrap:wrap; color:#28573e; font-size:24rpx }
.photo-toolbar .small { margin:0; font-size:23rpx; padding:10rpx 16rpx }
.photo-toolbar text { margin-right:auto }
.photo-scroll { min-height:0; max-height:49vh; overscroll-behavior:contain }
.photo-grid { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:12rpx }
.quantity-card { padding:6rpx 12rpx 12rpx; background:white; border:1px solid #e6ddcf; color:#776e62; border-radius:22rpx }
.quantity-card.chosen { background:#e8f3df; color:#235236; border-color:#74a170 }
.quantity-card .photo-choice { display:flex; align-items:center; gap:8rpx; width:100%; margin:0; padding:10rpx 0 14rpx; line-height:1.4; text-align:left; color:inherit; background:none; font-size:29rpx }
.choice-name { overflow-wrap:anywhere; font-size:27rpx; font-weight:650; flex:1; min-width:0 }
.photo-step { display:flex; align-items:center; background:#fffdf7; border-radius:18rpx }
.photo-step button { margin:0; padding:0; width:62rpx; line-height:64rpx; font-size:34rpx; background:transparent; color:#245741 }
.unit-tray { padding-top:14rpx; font-size:25rpx; color:#254735 }
.unit-options { display:flex; flex-wrap:wrap; gap:10rpx; margin-top:10rpx }
.unit-options .small { margin:0; padding:10rpx 17rpx }
.photo-step .unit-select { flex:1; min-width:0; line-height:1.3; padding:12rpx 0; text-align:center; font-size:24rpx; color:#325d40; overflow-wrap:anywhere }
.photo-row { padding:12rpx 0; border-top:1px solid #ebece2 }
.photo-amount { gap:10rpx }
.photo-name, .photo-grams { min-width:0; box-sizing:border-box; margin:6rpx 0; padding:12rpx; height:72rpx; border-radius:14rpx; background:#fff; border:1px solid #e9dfce; font-size:27rpx }
.photo-name { flex:1 }
.photo-grams { width:145rpx }
.photo-match { color:#6a7059 }
.photo-draft .photo-save { width:100%; margin:24rpx 0 0; background:#28573e; border-radius:24rpx; color:white }
.photo-draft .photo-save[disabled] { opacity:.5 }
@media(max-height:480px) { .photo-draft { max-height:94vh; padding:10px } .photo-toolbar {padding:4px 0} .photo-draft .photo-save { margin-top:6px } }


/* Shopping zones reuse the stock category button language; no collapsible rows. */
.shop-zone-panel{margin:12rpx 0 10rpx;padding:14rpx 0;border-top:1px solid #eee2cf;border-bottom:1px solid #eee2cf}
.shop-zone-head,.shop-zone-empty{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:8rpx 16rpx}
.shop-zone-title{font-weight:650;color:#334f3b;font-size:27rpx;line-height:1.4}
.shop-zone-buttons{display:flex;flex-wrap:wrap;gap:9rpx;margin:12rpx 0 6rpx}
.shop-zone-button{flex:0 0 auto;min-height:42px;white-space:nowrap;box-sizing:border-box;margin:0;line-height:1.35;padding:10rpx 15rpx}
.shop-zone-current,.shop-zone-batch{margin:8rpx 0;line-height:1.5;overflow-wrap:anywhere}
.shop-zone-batch{color:#426047}
.shop-zone-empty{min-height:68rpx;padding:14rpx 8rpx;line-height:1.5;color:#53664e;background:#f3f5eb;border-radius:14rpx;font-size:25rpx}

/* Keep category buttons thumb-sized and shopping tiles compact on handhelds. */
.shop-card>.row:first-child .small{flex:none;white-space:nowrap}
.shop-card .shop-zone-buttons{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:stretch;gap:9rpx}
.shop-card .shop-zone-button{display:flex;flex:none;min-width:0;width:100%;padding:7rpx 4rpx;gap:4rpx;white-space:normal;font-size:23rpx;line-height:1.3}
.shop-zone-button>text:first-child,.shop-zone-button .stock-count{flex:none}
.shop-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(270rpx,1fr));gap:14rpx;margin:13rpx 0 8rpx}
.shop-grid .shop-row{display:flex;flex-direction:column;align-items:stretch;justify-content:space-between;min-width:0;gap:8rpx;box-sizing:border-box;margin:0;padding:14rpx 12rpx;border:1px solid #e5dfd0;border-radius:18rpx;background:#fffefa;overflow-wrap:anywhere}
.shop-grid .shop-main{min-width:0;width:100%}
.shop-grid .shop-main>view:first-child{font-weight:650;color:#304e37}
.shop-grid .shop-main .meta{font-size:22rpx;line-height:1.4;margin-top:3rpx}
.shop-grid .shop-row .buy{align-self:stretch;margin:0;min-height:38px;white-space:normal;line-height:1.35}
.shop-grid .shop-row>.row{justify-content:flex-start;flex-wrap:wrap;gap:8rpx}
.shop-grid .buy-input{min-width:0;box-sizing:border-box;max-width:94rpx}
@media screen and (min-width:1024px){
  .shop-card .shop-zone-buttons{display:flex;flex-wrap:wrap;gap:8px}
  .shop-card .shop-zone-button{width:auto;padding:7px 12px;font-size:13px;gap:6px;white-space:nowrap}
  .shop-grid{grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:12px}
  .shop-grid .shop-row{padding:12px 14px;gap:8px}
  .shop-grid .shop-row .buy{align-self:flex-end;min-width:130px;min-height:34px}
}

</style>
