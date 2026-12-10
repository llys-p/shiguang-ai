<template>
  <view class="page banquet">
    <view class="lede">
      按人数、场景和忌口，从菜谱库里配一桌凉菜、热菜、汤和主食，再把整桌食材合并成一份采购清单。
      菜单由数据规则组合，不做营养或费用估算。
    </view>

    <view class="card form">
      <view class="field-label">来几个人</view>
      <view class="stepper">
        <button class="step" @click="changePeople(-1)">−</button>
        <input v-model.number="people" class="people-input" type="number" />
        <button class="step" @click="changePeople(1)">＋</button>
        <text class="meta">人（2–30 人）</text>
      </view>

      <view class="field-label">什么场合</view>
      <view class="chips">
        <button v-for="item in scenes" :key="item.value" class="chip" :class="{ picked: scene === item.value }"
          @click="scene = item.value">{{ item.label }}</button>
      </view>

      <view class="field-label">到场的人</view>
      <view class="chips">
        <button class="chip" :class="{ picked: elders }" @click="elders = !elders">有老人</button>
        <button class="chip" :class="{ picked: kids }" @click="kids = !kids">有小孩</button>
      </view>
      <view class="meta">勾选后会避开辣味菜，并优先蒸、煮这类口感偏软的做法。</view>

      <view class="field-label">忌口食材</view>
      <input v-model="avoidKeyword" class="field" placeholder="输入食材名查找，比如香菜、花生" />
      <view v-if="avoidKeyword" class="chips">
        <button v-for="item in avoidMatches" :key="'a-' + item.id" class="chip"
          :class="{ picked: avoid.includes(item.id) }" @click="toggleAvoid(item.id)">{{ item.name }}</button>
      </view>
      <view v-if="avoid.length" class="chips">
        <text class="meta">已忌口</text>
        <button v-for="id in avoid" :key="'s-' + id" class="chip picked" @click="toggleAvoid(id)">
          {{ ingredientName(id) }} ✕
        </button>
      </view>

      <view class="field-label">这次能用的厨具</view>
      <view class="chips">
        <button v-for="tool in tools" :key="tool.id" class="chip" :class="{ picked: selectedTools.includes(tool.id) }"
          @click="toggleTool(tool.id)">{{ tool.name }}</button>
      </view>
      <view class="meta">不选则按家里现有厨具全部可用；选了就只用勾选的这些。</view>

      <view class="field-label">单道菜最多用多少分钟</view>
      <view class="chips">
        <button v-for="item in minuteOptions" :key="item" class="chip" :class="{ picked: maxMinutes === item }"
          @click="maxMinutes = maxMinutes === item ? 0 : item">{{ item }} 分钟以内</button>
      </view>

      <button class="primary" :disabled="busy" @click="compose">{{ busy ? '正在配菜…' : (menu ? '重新配一桌' : '生成一桌菜单') }}</button>
      <view v-if="error" class="message">{{ error }}</view>
    </view>

    <template v-if="menu">
      <view class="row summary-head">
        <text class="section first">这一桌 {{ menu.totalDishes }} 道菜</text>
        <text class="meta">{{ menu.servings }} 人份 · 全部来自菜谱库</text>
      </view>

      <view v-for="group in menu.groups" :key="group.key" class="group">
        <view class="group-title">{{ group.label }} · {{ group.items.length }} 道</view>
        <view v-for="item in group.items" :key="item.id" class="card dish">
          <view class="dish-head">
            <text class="dish-title" @click="openRecipe(item)">{{ item.title }}</text>
            <text class="dish-meta">{{ item.minutes }} 分钟 · {{ item.kindLabel }}</text>
          </view>
          <view class="dish-reason">{{ item.reason }}</view>
          <view class="ingredient-line">
            <text v-for="line in item.ingredients.slice(0, 4)" :key="line.id" class="ingredient">
              {{ line.name }} {{ line.grams }}g
            </text>
            <text v-if="item.ingredients.length > 4" class="meta">等 {{ item.ingredients.length }} 样</text>
          </view>
          <view class="actions">
            <button class="small ghost" @click="openRecipe(item)">看做法</button>
            <button class="small ghost" @click="toggleSwap(item.id)">
              {{ swapping === item.id ? '收起换菜' : '换一道' }}
            </button>
            <button class="small solid" @click="offerPlan(item)">加入计划</button>
          </view>
          <view v-if="swapping === item.id" class="swaps">
            <view v-if="!item.alternatives.length" class="meta">这一类暂时没有别的菜可换，可以让条件放宽一点再配。</view>
            <button v-for="alt in item.alternatives" :key="'alt-' + alt.id" class="chip swap"
              @click="swapDish(group.key, item.id, alt.id)">{{ alt.title }}</button>
            <view v-if="item.alternatives.length" class="meta">换菜只替换这一道，其余菜和采购清单不变。</view>
          </view>
        </view>
      </view>

      <view class="section">采购汇总</view>
      <view class="meta">同一食材已经跨菜合并，按 {{ menu.servings }} 人份计算；冰箱里已有的会先抵掉。</view>
      <view class="card shopping">
        <view v-for="line in shoppingRows" :key="line.ingredientId" class="shop-line">
          <view class="shop-main">
            <text class="shop-name">{{ line.name }}</text>
            <text class="shop-grams">共 {{ line.grams }}g</text>
          </view>
          <view class="shop-sub">
            <text v-if="line.buy > 0" class="need">需买 {{ line.buy }}g</text>
            <text v-else class="ready">冰箱够用</text>
            <text class="meta">用于 {{ line.usedBy.slice(0, 2).join('、') }}{{ line.usedBy.length > 2 ? ' 等' : '' }}</text>
          </view>
        </view>
      </view>

      <view class="card notes">
        <view v-for="note in menu.notes" :key="note" class="note">· {{ note }}</view>
      </view>
      <button class="small" @click="goPlaza">回美食广场挑单道菜</button>
    </template>

    <RecipePlanPicker v-if="picking" :recipe="picking" @close="picking = null" @added="planAdded" />
  </view>
</template>

<script setup>
import { computed, ref } from 'vue'
import { onLoad } from '@dcloudio/uni-app'
import RecipePlanPicker from '../components/ai-workbench/RecipePlanPicker.vue'
import { api, toast } from '../kitchen'
import { readHousehold, stockForIngredient } from '../household'

const scenes = [
  { value: 'family', label: '家庭聚餐' },
  { value: 'friends', label: '朋友小聚' },
  { value: 'festival', label: '节日请客' }
]
const minuteOptions = [30, 45, 60, 90]
const people = ref(6)
const scene = ref('family')
const elders = ref(false)
const kids = ref(false)
const avoid = ref([])
const avoidKeyword = ref('')
const selectedTools = ref([])
const maxMinutes = ref(0)
const ingredients = ref([])
const tools = ref([])
const menu = ref(null)
const shoppingRows = ref([])
const busy = ref(false)
const error = ref('')
const swapping = ref(0)
const picking = ref(null)

const avoidMatches = computed(() => {
  const term = avoidKeyword.value.trim()
  if (!term) return []
  return ingredients.value
    .filter((item) => item.name.includes(term) && !avoid.value.includes(item.id))
    .slice(0, 8)
})

function ingredientName(id) {
  return ingredients.value.find((item) => item.id === id)?.name || ('食材 ' + id)
}

function changePeople(delta) {
  const next = (Number(people.value) || 0) + delta
  people.value = Math.min(30, Math.max(2, next))
}

function toggleAvoid(id) {
  avoid.value = avoid.value.includes(id) ? avoid.value.filter((item) => item !== id) : [...avoid.value, id]
}

function toggleTool(id) {
  selectedTools.value = selectedTools.value.includes(id)
    ? selectedTools.value.filter((item) => item !== id)
    : [...selectedTools.value, id]
}

function shoppingFor(result) {
  const household = readHousehold()
  return result.shopping.map((line) => {
    const stock = stockForIngredient(household, line.ingredientId)
    return { ...line, stock, buy: Math.max(0, line.grams - stock) }
  })
}

async function compose() {
  if (busy.value) return
  busy.value = true
  error.value = ''
  swapping.value = 0
  try {
    const body = {
      servings: Math.min(30, Math.max(2, Number(people.value) || 2)),
      scene: scene.value,
      elders: elders.value,
      kids: kids.value,
      avoid: avoid.value,
      tools: selectedTools.value
    }
    if (maxMinutes.value) body.maxMinutes = maxMinutes.value
    const result = await api('/banquet', body)
    menu.value = result
    shoppingRows.value = shoppingFor(result)
    toast('已配好 ' + result.totalDishes + ' 道菜')
    setTimeout(scrollToResults, 260)
  } catch (e) {
    menu.value = null
    shoppingRows.value = []
    error.value = e.message || '这一桌没配出来，试着放宽忌口或厨具条件。'
  } finally {
    busy.value = false
  }
}

function toggleSwap(id) {
  swapping.value = swapping.value === id ? 0 : id
}

/** 生成后把视线带到菜单顶部，省得用户自己找结果在哪。 */
function scrollToResults() {
  try {
    uni.createSelectorQuery().select('.summary-head').boundingClientRect()
      .selectViewport().scrollOffset()
      .exec(([rect, view]) => {
        if (!rect || !view) return
        uni.pageScrollTo({ scrollTop: Math.max(0, view.scrollTop + rect.top - 24), duration: 260 })
      })
  } catch { /* 滚动失败不影响结果展示 */ }
}

/** 换一道只改这道菜：重算它的用量，并把整桌采购清单重新合并一次。 */
async function swapDish(groupKey, currentId, nextId) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  try {
    const body = {
      servings: menu.value.servings,
      scene: scene.value,
      elders: elders.value,
      kids: kids.value,
      avoid: avoid.value,
      tools: selectedTools.value
    }
    if (maxMinutes.value) body.maxMinutes = maxMinutes.value
    const fresh = await api('/banquet', body)
    const group = menu.value.groups.find((item) => item.key === groupKey)
    const replacement = (fresh.groups.find((item) => item.key === groupKey)?.items || [])
      .find((item) => item.id === nextId)
    if (!group || !replacement) {
      error.value = '这道菜在当前条件下已经配不出来，换一个试试。'
      return
    }
    group.items = group.items.map((item) => (item.id === currentId ? replacement : item))
    menu.value = { ...menu.value, groups: [...menu.value.groups] }
    shoppingRows.value = shoppingFor({
      ...menu.value,
      shopping: rebuildShopping(menu.value.groups)
    })
    swapping.value = 0
    toast('已换成「' + replacement.title + '」')
  } catch (e) {
    error.value = e.message || '换菜失败，请稍后再试。'
  } finally {
    busy.value = false
  }
}

/** 前端重算采购：同一食材跨菜求和，数据全部来自这次接口返回的菜品用量。 */
function rebuildShopping(groups) {
  const rows = new Map()
  for (const group of groups) {
    for (const item of group.items) {
      for (const line of item.ingredients) {
        const row = rows.get(line.id) || { ingredientId: line.id, name: line.name, grams: 0, usedBy: [] }
        row.grams += line.grams
        if (!row.usedBy.includes(item.title)) row.usedBy.push(item.title)
        rows.set(line.id, row)
      }
    }
  }
  return [...rows.values()].sort((a, b) => b.grams - a.grams)
}

function openRecipe(item) {
  uni.navigateTo({ url: '/pages/detail?id=' + item.id + '&servings=' + (menu.value?.servings || 2) })
}

function offerPlan(item) {
  picking.value = { id: item.id, title: item.title, servings: 2 }
}

function planAdded() {
  picking.value = null
  toast('已加入饮食计划')
}

function goPlaza() {
  uni.switchTab({ url: '/pages/plaza' })
}

onLoad(async () => {
  try {
    const catalog = await api('/catalog')
    ingredients.value = catalog.ingredients || []
    tools.value = catalog.tools || []
  } catch (e) {
    error.value = e.message || '菜谱目录读取失败，忌口和厨具先空着。'
  }
})
</script>

<style scoped>
.lede{margin:8rpx 0 22rpx;color:#785d4e;font-size:25rpx;line-height:1.7}
.form{margin-top:0}
.field-label{margin-top:22rpx;color:#aa5835;font-size:26rpx;font-weight:600}
.field{width:100%;box-sizing:border-box;margin-top:12rpx;padding:16rpx 20rpx;border-radius:14rpx;background:#fffcf6;border:1px solid #f2e5d5;font-size:25rpx;height:76rpx}
.stepper{display:flex;align-items:center;gap:12rpx;margin-top:12rpx}
.step{width:64rpx;height:64rpx;margin:0;padding:0;line-height:64rpx;border-radius:14rpx;background:#fbf2e8;color:#aa5835;font-size:32rpx}
.people-input{width:120rpx;height:64rpx;text-align:center;background:#fffcf6;border:1px solid #f2e5d5;border-radius:14rpx;font-size:28rpx}
.primary{margin-top:26rpx;background:#aa5835;color:#fff;border-radius:16rpx;font-size:28rpx}
.summary-head{align-items:baseline;margin-top:34rpx}
.group{margin-top:22rpx}
.group-title{font-size:27rpx;font-weight:650;color:#4b3a32;margin-bottom:10rpx}
.dish{margin:0 0 16rpx}
.dish-head{display:flex;align-items:baseline;justify-content:space-between;gap:12rpx}
.dish-title{font-size:31rpx;font-weight:700;color:#4b3a32}
.dish-meta{color:#8c6c58;font-size:22rpx;flex:none}
.dish-reason{margin-top:8rpx;color:#7d6b5c;font-size:24rpx;line-height:1.6}
.ingredient-line{display:flex;flex-wrap:wrap;gap:10rpx;margin-top:10rpx}
.ingredient{padding:4rpx 12rpx;border-radius:12rpx;background:#f1f3e6;color:#785d4e;font-size:22rpx}
.actions{display:flex;gap:12rpx;margin-top:16rpx}
.actions .small{flex:1;margin:0;padding:12rpx 8rpx;border-radius:14rpx;font-size:23rpx}
.ghost{background:#fbf2e8;color:#785d4e}
.solid{background:#aa5835;color:#fff}
.swaps{margin-top:14rpx;padding-top:14rpx;border-top:1px dashed #f2e5d5}
.swap{margin:0 10rpx 10rpx 0}
.shopping{margin-top:12rpx}
.shop-line{padding:14rpx 0;border-bottom:1px solid #eef0e6}
.shop-line:last-child{border-bottom:none}
.shop-main{display:flex;align-items:baseline;justify-content:space-between}
.shop-name{font-size:26rpx;color:#4b3a32}
.shop-grams{font-size:24rpx;color:#785d4e}
.shop-sub{display:flex;flex-wrap:wrap;gap:12rpx;margin-top:6rpx;align-items:baseline}
.need{color:#a66a43;font-size:23rpx}
.ready{color:#785d4e;font-size:23rpx}
.notes{margin-top:16rpx;background:#f4f6ee}
.note{color:#785d4e;font-size:23rpx;line-height:1.7}
</style>
