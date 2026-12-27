<template>
  <view class="page plaza" :class="{ resultsMode: searching }">
    <!-- #ifdef MP-WEIXIN -->
    <button v-if="searching && !nowOnly" class="plaza-return" @click="returnToPlaza">‹ 返回美食广场</button>
    <!-- #endif -->
    <!-- #ifdef H5 -->
    <button v-if="!desktop && searching && !nowOnly && !picking" class="plaza-return mobile-return" aria-label="返回美食广场" @click="returnToPlaza"><view class="return-arrow" /></button>
    <header v-if="desktop" class="sg-plaza-head"><div class="plaza-heading">
      <button v-if="desktop && searching && !nowOnly" class="plaza-return" aria-label="返回美食广场" @click="returnToPlaza"><view class="return-arrow" /></button>
      <div><h1>{{ pageTitle }}</h1><p v-if="!searching">从现有食材出发，也可以找一道想试的新菜。</p></div></div>
      <div v-if="!searching" class="sg-plaza-library"><button @click="go('library')">☆ 我的菜谱<span v-if="favoriteIds.size"> · {{ favoriteIds.size }} 已收藏</span></button><button @click="openStudio('list')">原创菜谱 ›</button></div>
    </header>
    <!-- #endif -->
    <template v-if="nowOnly">
      <button class="cook-now" @click="toggleNow">‹ 返回美食广场</button>
      <view class="row">
        <text class="section first">现在就能做</text>
        <view class="chips">
          <button class="small" :disabled="portions <= 1" @click="findNow(portions - 1)">−</button>
          <text>{{ portions }} 人份</text>
          <button class="small" :disabled="portions >= 12" @click="findNow(portions + 1)">＋</button>
        </view>
      </view>
      <view class="chips">
        <button v-for="mode in cookModes" :key="mode" class="chip" :class="{picked: mode === cookMode}" @click="cookMode = mode; findNow(portions)">{{ mode }}</button>
      </view>
      <view v-if="cookHints[cookMode]" class="meta">{{ cookHints[cookMode] }}</view>
      <view class="meta">按每道菜列出的用量单独核对，油盐等未列调料请自备。</view>
      <view v-if="nowBusy" class="message">正在核对冰箱库存…</view>
      <view v-else-if="nowError" class="message">{{ nowError }}<button class="small" @click="findNow(portions)">重试</button></view>
      <view v-else-if="!nowCards.length" class="message">
        这个条件下还没有合适的菜，试试换个分类或调整人数。
        <button class="small" @click="go('pantry')">去冰箱添加食材</button>
      </view>
      <view v-else class="grid">
        <PlazaRecipeCard v-for="card in nowCards" :key="card.id" :card="card" :favorite="favoriteIds.has(card.id)"
          @open="openRecipe" @favorite="toggleFavorite" @add="offerPlan" />
      </view>
    </template>
    <template v-else>
    <view class="searchbar">
      <view class="lens" /><input v-model="keyword" class="search-input" placeholder="搜菜名、食材或做法" confirm-type="search"
        @focus="openSuggestions" @confirm="runSearch" />
      <button class="search-btn" @click="runSearch">搜索</button>
      <button class="filter-toggle" :class="{ enabled: filterOpen }" @click="toggleFilters">筛选 {{ filterOpen ? '⌃' : '⌄' }}</button>
    </view>
    <view v-if="suggestions" class="suggestions">
      <view class="row"><text class="meta">{{ searchHistory.length ? '最近搜过' : '试试这些' }}</text>
        <button class="dismiss" @click="suggestions = false">收起 ⌃</button>
      </view>
      <view class="chips history">
        <button v-for="item in searchHistory" :key="item" class="chip" @click="pickKeyword(item)">{{ item }}</button>
      </view>
      <view v-if="suggestedWords.length" class="chips hot">
        <text v-if="searchHistory.length" class="hot-label">试试</text>
        <button v-for="item in suggestedWords" :key="item" class="chip" @click="pickKeyword(item)">{{ item }}</button>
      </view>
    </view>

    <view v-if="filterOpen && loadingFilters" class="meta">正在加载筛选项…</view>
    <view v-else-if="filterOpen" class="card filter-card">
      <view class="meta">烹饪方式</view>
      <view class="chips">
        <button v-for="item in filters.kinds" :key="item.value" class="chip"
          :class="{ picked: query.kind === item.value }" @click="pickFilter('kind', item.value)">
          {{ item.label }} {{ item.count }}
        </button>
      </view>
      <view class="meta field-label">口味</view>
      <view class="chips">
        <button v-for="item in filters.flavors" :key="item.value" class="chip"
          :class="{ picked: query.flavor === item.value }" @click="pickFilter('flavor', item.value)">
          {{ item.label }}
        </button>
      </view>
      <view class="meta field-label">时间上限</view>
      <view class="chips">
        <button v-for="item in filters.minutes" :key="item" class="chip"
          :class="{ picked: query.maxMinutes === item }" @click="pickFilter('maxMinutes', item)">≤ {{ item }} 分钟</button>
      </view>
      <view class="meta field-label">厨具</view>
      <view class="chips">
        <button v-for="item in filters.tools" :key="item.id" class="chip"
          :class="{ picked: query.tool === item.id }" @click="pickFilter('tool', item.id)">{{ item.name }}</button>
      </view>
      <button class="small reset" @click="resetFilters">清除筛选</button>
    </view>

    <!-- #ifdef H5 -->
    <div v-if="desktop && searching && desktopFilters.length" class="sg-applied-filters" aria-label="已选筛选条件">
      <strong>已选条件</strong>
      <button v-for="item in desktopFilters" :key="item.key" :aria-label="'移除'+item.label" @click="clearOneFilter(item.key)">{{ item.label }} <b>×</b></button>
      <button class="sg-clear-filters" @click="clearSearch">清空全部</button>
    </div>
    <!-- #endif -->
    <template v-if="!searching">
      <view class="browse-links">
        <button v-for="item in quickLinks" :key="item.label" @click="browse(item)">{{ item.label }}</button>
      </view>
      <view class="discover-actions">
        <button class="cook-now" @click="toggleNow"><text>现在就能做</text><text class="entry-arrow">›</text></button>
        <button class="creator-entry" @click="go('creator-cookbook')"><text>博主菜谱</text><text class="entry-arrow">›</text></button>
      </view>
    </template>
    <view v-if="error" class="message">{{ error }}<button class="small retry" @click="retry">重试</button></view>

    <template v-if="searching">
      <view class="result-head">
        <button v-for="mode in sortModes" :key="mode" :class="{ selected: sortMode === mode }" @click="changeSort(mode)">{{ mode }}</button>
        <text class="meta">{{ searchBusy ? '查找中' : resultTotal + ' 道' }}</text>
      </view>
      <view v-if="searchBusy && !results.length" class="message">正在找菜谱…</view>
      <view v-else-if="!searchError && !results.length" class="message empty-search">
        <view class="empty-title">还没有找到这道菜，试试让 AI 为你设计一份。</view>
        <view class="empty-sub">也可以自己写一份，或把别处的菜谱导入进来。</view>
        <view class="empty-actions">
          <button class="small solid" @click="aiCreate">AI 为我创造菜谱</button>
          <button class="small ghost" @click="createOwn">创建自己的菜谱</button>
        </view>
      </view>
      <view class="grid">
        <PlazaRecipeCard compact v-for="card in results" :key="card.id" :card="card" :favorite="favoriteIds.has(card.id)"
          @open="openRecipe" @favorite="toggleFavorite" @add="offerPlan" />
      </view>
      <button v-if="results.length < resultTotal && !searchError" class="secondary" :disabled="searchBusy" @click="loadMore">
        {{ searchBusy ? '加载中…' : '加载更多' }}
      </button>
      <button class="small back" @click="returnToPlaza">返回广场首页</button>
    </template>

    <template v-else>
      <view v-if="loading && !home" class="message">正在准备今天的美食广场…</view>

      <view v-if="featured.length" class="featured">
        <swiper class="featured-swiper" :current="featuredIndex" circular :autoplay="carouselPlaying && featured.length > 1" :interval="5000" :duration="260"  @touchstart="pauseCarousel" @change="featuredIndex = $event.detail.current">
          <swiper-item v-for="(card, i) in featured" :key="card.id">
            <view class="featured-card" :aria-label="card.title + '，' + card.intro" :class="'tone-' + i % 3" @click="openRecipe(card)">
              <image v-if="nearSlide(i) && recipePhoto(card.id, card.title) && !failedPhotos.has(card.id)" class="featured-image" :src="recipePhoto(card.id, card.title).src" mode="aspectFit" @error="photoFailed(card.id)" />
              <view v-else class="featured-image featured-fallback">{{ card.title.slice(0, 2) }}</view>
              <view class="featured-copy">
                <view class="featured-name" :class="{ long: card.title.length > 6 }">{{ card.title }}</view>
                <view class="cook-time">{{ card.kindLabel }} · {{ card.minutes }} 分钟</view>
                <view class="hero-link">看做法　→</view>
              </view>
            </view>
          </swiper-item>
        </swiper>
        <view class="ribbon"><text>✦</text><text>今日精选</text></view>
        <view class="pager"><view v-for="(card, i) in featured" :key="card.id" :class="{ current: i === featuredIndex }" /></view>
        <!-- #ifdef H5 -->
        <div v-if="desktop && featured.length > 1" class="sg-carousel-controls" aria-label="精选菜谱轮播">
          <button aria-label="上一道精选菜谱" @click="moveFeatured(-1)">‹</button>
          <span aria-live="polite">{{ featuredIndex+1 }} / {{ featured.length }}</span>
          <button aria-label="下一道精选菜谱" @click="moveFeatured(1)">›</button>
        </div>
        <!-- #endif -->

      </view>

      <view class="row section-row"><text class="section first">快捷分类</text><button class="table-link" @click="goBanquet">多人聚餐 ›</button></view>
      <view id="categories" class="food-types">
        <button v-for="group in categoryTiles" :key="group.key" class="food-type"
          :class="{ 'replica-tile': group.key === 'atlas-group-replica' }" @click="applyGroup(group)">
          <image v-if="group.cover && !failedPhotos.has(group.key)" class="dish" :src="group.cover"
            mode="aspectFill" @error="photoFailed(group.key)" />
          <view v-else class="dish dish-count">{{ group.count }} 道</view>
          <text>{{ group.key === 'protein' ? '蛋白主菜' : group.label }}</text>
          <text v-if="group.key === 'atlas-group-replica'" class="replica-hint">在家做同款饮品　›</text>
        </button>
      </view>

      <view class="feed-tabs">
        <button :class="{ selected: !showNew }" @click="showNew=false">精选推荐</button>
        <button :class="{ selected: showNew }" @click="showNew=true">新收录</button>
        <button @click="go('library')">我的收藏 ›</button>
      </view>
      <view class="feed-caption">{{ showNew ? '食光厨房 · 新收录' : '猜你喜欢' }}</view>
      <view class="grid">
        <PlazaRecipeCard compact v-for="card in (showNew ? additions : home?.guesses || [])" :key="'g-' + card.id" :card="card"
          :favorite="favoriteIds.has(card.id)" @open="openRecipe" @favorite="toggleFavorite" @add="offerPlan" />
      </view>

      <view class="banquet-entry card co-create-card">
        <view class="banquet-title">找不到想吃的？开放式菜谱库</view>
        <view class="meta">AI 共创、自己写、外部导入的菜谱都保存在「我的原创菜谱」，也能加入饮食计划</view>
        <view class="co-create-grid">
          <button class="co-create-btn" @click="openStudio('ai')">✨ AI 共创菜谱</button>
          <button class="co-create-btn" @click="openStudio('list')">我的原创菜谱</button>
          <button class="co-create-btn" @click="openStudio('manual')">自定义菜谱</button>
          <button class="co-create-btn" @click="openStudio('import')">外部菜谱导入</button>
        </view>
      </view>

      <view class="banquet-entry card" @click="goBanquet">
        <view class="banquet-title">多人聚餐？整桌一起配</view>
        <view class="meta">按人数、忌口和厨具配出凉菜、热菜、汤与主食，并把整桌食材合并成一份采购清单</view>
        <view class="banquet-more">去配一桌 ›</view>
      </view>

      <view class="section">美食专题</view>
      <view class="topics">
        <view v-for="topic in home?.topics || []" :key="topic.slug" class="topic card" @click="openTopic(topic)">
          <view class="topic-title">{{ topic.title }}</view>
          <view class="meta">{{ topic.intro }}</view>
          <view class="topic-count">{{ topic.count }} 道菜 　查看专题 ›</view>
        </view>
      </view>

      <view id="all-recipes" class="row section-row">
        <text class="section first">更多菜谱</text>
        <text class="meta">共 {{ home?.total || 0 }} 道</text>
      </view>
      <view class="grid">
        <PlazaRecipeCard compact v-for="card in latest" :key="'m-' + card.id" :card="card" :favorite="favoriteIds.has(card.id)"
          @open="openRecipe" @favorite="toggleFavorite" @add="offerPlan" />
      </view>
      <button v-if="latest.length < (home?.total || 0)" class="secondary" @click="loadLatest">
        {{ loadingLatest ? '加载中…' : '查看更多菜谱' }}
      </button>
    </template>

    </template>
    <RecipePlanPicker v-if="picking" :recipe="picking" @close="picking = null" @added="planAdded" />
  </view>
  <!-- #ifdef MP-WEIXIN -->
  <MpPrimaryNav active="plaza" />
  <!-- #endif -->
  <GlobalAiAssistant page="plaza" :search="keyword" :category="activeAiCategory" :disabled="!!picking" />
</template>

<script setup>
// #ifdef H5
import { useDesktopWorkspace } from '../desktop-context'
// #endif
// #ifdef MP-WEIXIN
import MpPrimaryNav from '../components/MpPrimaryNav.vue'
// #endif
import GlobalAiAssistant from '../components/GlobalAiAssistant.vue'
import { computed, nextTick, watch, onUnmounted, reactive, ref } from 'vue'
import { onHide, onShow, onPageScroll } from '@dcloudio/uni-app'
import PlazaRecipeCard from '../components/PlazaRecipeCard.vue'
import RecipePlanPicker from '../components/ai-workbench/RecipePlanPicker.vue'
import { recipePhoto } from '../recipe-photos'
import { readHousehold, stockSignals } from '../household'
import { atlasMatches, atlasRow } from '../atlas-recipes'
import { roleStorageKey } from '../roles'
import { api } from '../kitchen'
import { shiftPlanDate, todayDate } from '../meal-plan'
import { readActualMeals } from '../progress'
import { cookableRecipes, loadCookingIndex, readCookingStock } from '../cookable'
import { go, toast, selection } from '../kitchen'
import { cachedFavorites, loadFilters, loadHome, rememberView, searchRecipes, toggleFavorite as saveFavorite } from '../plaza'

const cookHints = {
  '省钱':'不用补买，优先用临期食材，再看用料种类少的菜。',
  '健身':'筛选含鸡蛋、肉、鱼虾或豆制品的菜，营养见详情。',
  '下饭':'挑出酸辣、咸香的炒菜和烧菜。',
  '换换口味':'近 7 天没有记吃的菜。'
}
const cookModes = ['食材齐全','只差一种','优先消耗','十分钟内','省钱','健身','下饭','收藏未吃','换换口味']
const cookMode = ref(cookModes[0])
let ingredientNames
const nowOnly = ref(false), portions = ref(2), nowBusy = ref(false)
const nowCards = ref([]), nowError = ref('')
let generation = 0
let cookingIndex, pendingIndex
function resetCookingIndex() {
  generation++
  cookingIndex = pendingIndex = null
}
function toggleNow() {
  suggestions.value = false
  nowOnly.value = !nowOnly.value
  resetCookingIndex()
  cookMode.value = cookModes[0]
  if (nowOnly.value) findNow(selection().servings || 2)
}
async function findNow(count) {
  const token = ++generation
  const current = () => generation === token
  portions.value = count
  nowError.value = ''
  try {
    const stock = readCookingStock()
    if (!stock.stock.size && cookMode.value !== "只差一种") {
      nowCards.value = []
      return
    }
    if (!cookingIndex) {
      nowBusy.value = true
      pendingIndex ||= loadCookingIndex()
      const index = await pendingIndex
      if (!current()) return
      cookingIndex = index
    }
    if (cookMode.value === '只差一种' && !ingredientNames) {
      nowBusy.value = true
      const data = await api('/catalog')
      if (!current()) return
      ingredientNames = new Map(data.ingredients.map(row => [row.id, row.name]))
    }
    const eaten = ['收藏未吃','换换口味'].includes(cookMode.value) ? readActualMeals() : []
    nowCards.value = cookableRecipes(cookingIndex, stock, count, cookMode.value, favoriteIds.value,
      new Set(eaten.filter(item => cookMode.value !== '换换口味' || item.date >= shiftPlanDate(todayDate(),-6)).map(item => item.dishId))).map(card => card.gap
        ? {...card, intro: '还缺' + ingredientNames.get(card.missingId) + ' ' + card.gap + ' 克'} : card)
  } catch {
    if (current()) nowError.value = '暂时无法核对库存，请重试。'
  } finally {
    if (current()) { nowBusy.value = false; pendingIndex = null }
  }
}
// Four dishes, four staples/soups, four afternoon treats and a collection.
const categoryCovers = [
  ['quick', 25, '凉拌豆腐'], ['stir_fry', 1, '番茄炒蛋'], ['steam', 31, '蒸水蛋'], ['protein', 8, '西兰花炒虾仁'],
  ['rice', 3, '南瓜焖饭'], ['noodle', 35, '青菜鸡蛋汤面'], ['porridge', 12, '红薯小米粥'], ['soup', 2, '香菇豆腐汤'],
  ['atlas-group-dessert', 926043], ['atlas-group-baking', 926012], ['atlas-group-drinks', 926019],
  ['atlas-group-snacks', 926025], ['atlas-group-replica', 926039]
]
const categoryTiles = computed(() => {
  const available = new Map((home.value?.quickGroups || []).map(group => [group.key, group]))
  const tiles = []
  for (const [key, id, title] of categoryCovers) {
    if (!available.has(key)) continue
    const cover = recipePhoto(id, title || atlasRow(id)?.title)?.src
    tiles.push({ ...available.get(key), cover })
    available.delete(key)
  }
  return tiles.concat([...available.values()])
})
const hotKeywords = ['番茄', '快手菜', '汤', '鸡胸肉', '豆腐']
const keyword = ref('')
const searchHistory = ref([])
const filters = reactive({ kinds: [], flavors: [], minutes: [], tools: [] })
const query = reactive({ q: '', kind: '', flavor: '', maxMinutes: 0, tool: 0, topic: '' })
const home = ref(null)
const activeAiCategory=computed(()=>home.value?.quickGroups?.find(g=>g.key===query.topic)?.label || query.kind)
const latest = ref([])
const results = ref([])
const resultTotal = ref(0)
const page = ref(1)
const allRecipes = ref(false)
const searching = computed(() => !!(allRecipes.value || query.q || query.kind || query.flavor || query.maxMinutes || query.tool || query.topic))
const loading = ref(false)
const loadingLatest = ref(false)
const homeError = ref(''), latestError = ref(''), searchError = ref('')
const searchBusy = ref(false)
const error = computed(() => searching.value ? searchError.value : homeError.value || latestError.value)
function retry() {
  if (searching.value) return results.value.length ? loadMore() : executeSearch()
  return homeError.value ? reload() : loadLatest()
}
const filterOpen = ref(false)
const loadingFilters = ref(false)
let filtersUntil = 0
const showNew = ref(false)
const additions = computed(() => atlasMatches().slice(-8).reverse())
const suggestions = ref(false)
const suggestedWords = computed(() => hotKeywords.filter(word => !searchHistory.value.includes(word)))
function openSuggestions() {
  suggestions.value = true
  filterOpen.value = false
}
const quickLinks = [
  {label:'全部', target: 'all-recipes'}, {label:'家常菜', key:'stir_fry'},
  {label:'甜品', key:'atlas-group-dessert'}, {label:'饮品', key:'atlas-group-drinks'},
  {label:'更多分类', target:'categories'}
]
function browse(item) {
  suggestions.value = filterOpen.value = false
  if (item.key) return applyGroup(item)
  if (item.target === 'all-recipes') {
    keyword.value = ''
    allRecipes.value = true
    return executeSearch()
  }
  nextTick(() => uni.pageScrollTo({selector:'#'+item.target,duration:0}))
}
async function toggleFilters() {
  suggestions.value = false
  filterOpen.value = !filterOpen.value
  if (!filterOpen.value || loadingFilters.value || Date.now() < filtersUntil) return
  loadingFilters.value = true
  try {
    Object.assign(filters, await loadFilters())
    filtersUntil = Date.now() + 60000
  } catch {
    filterOpen.value = false
    toast('筛选项加载失败，请重试')
  } finally { loadingFilters.value = false }
}
const favoriteIds = ref(new Set(cachedFavorites()))
const picking = ref(null)

const featured = computed(() => (home.value?.todayPicks || []).slice(0, 5))
const failedPhotos = ref(new Set())
const featuredIndex = ref(0), carouselPlaying = ref(true)
function nearSlide(index) {
  const count = featured.value.length
  const distance = Math.abs(index - featuredIndex.value)
  return distance <= 1 || distance === count - 1
}
let resumeTimer = null
function photoFailed(id) { failedPhotos.value = new Set([...failedPhotos.value, id]) }
function pauseCarousel() { carouselPlaying.value = false; if (resumeTimer) clearTimeout(resumeTimer); resumeTimer = setTimeout(() => { carouselPlaying.value = !reducedMotion() }, 10000) }
function reducedMotion() { return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches }
const pageTitle = computed(() => {
  if (!searching.value) return '美食广场'
  if (query.q) return '搜索结果'
  if (allRecipes.value && !query.kind && !query.maxMinutes && !query.flavor && !query.tool) return '全部菜谱'
  const group = home.value?.quickGroups?.find(x => x.key === query.topic)
  const topic = home.value?.topics?.find(x => x.slug === query.topic)
  const kind = filters.kinds.find(x => x.value === query.kind)
  return group?.label || topic?.title || kind?.label || ({STIR_FRY:'家常炒菜',SOUP:'汤品',STEAM:'蒸菜',RICE:'米饭',NOODLE:'面条',PORRIDGE:'粥'})[query.kind] || '搜索结果'
})
watch(pageTitle, title => uni.setNavigationBarTitle({title}))

// #ifdef H5
const desktop = useDesktopWorkspace()
const desktopFilters = computed(()=>{
  const labels = {
    q: query.q,
    kind: filters.kinds.find(item=>item.value===query.kind)?.label || ({STIR_FRY:'炒菜',SOUP:'汤品',STEAM:'蒸菜',RICE:'米饭',NOODLE:'面条',PORRIDGE:'粥'})[query.kind] || '烹饪方式',
    flavor: filters.flavors.find(item=>item.value===query.flavor)?.label || '口味偏好',
    maxMinutes: '≤ '+query.maxMinutes+' 分钟',
    tool: filters.tools.find(item=>item.id===query.tool)?.name || '指定厨具',
    topic: home.value?.quickGroups?.find(x=>x.key===query.topic)?.label || home.value?.topics?.find(x=>x.slug===query.topic)?.title || '美食专题'
  }
  return Object.keys(labels).filter(key=>query[key]).map(key=>({key,label:labels[key]}))
})
function clearOneFilter(key) {
  if (!(key in query)) return
  if (key==='q') keyword.value=''
  query[key]=key==='maxMinutes'||key==='tool'?0:''
  if (!searching.value) clearSearch()
  else executeSearch()
}
function moveFeatured(step) {
  if (featured.value.length < 2) return
  pauseCarousel()
  featuredIndex.value = (featuredIndex.value + step + featured.value.length) % featured.value.length
}
// #endif
function persistHistory(term) {
  const next = [term, ...searchHistory.value.filter((item) => item !== term)].slice(0, 6)
  searchHistory.value = next
  try { uni.setStorageSync(roleStorageKey('plazaSearchHistory'), next) } catch { /* 历史记不住不影响搜索 */ }
}

let reloadVersion = 0
async function reload() {
  const version = ++reloadVersion
  homeError.value = ''
  loading.value = true
  try {
    const loadedHome = await loadHome()
    if (version !== reloadVersion) return
    home.value = loadedHome
    if (!latest.value.length) latest.value = loadedHome?.latest || []
    const saved = cachedFavorites()
    favoriteIds.value = new Set(saved)
  } catch (e) {
    if (version !== reloadVersion) return
    homeError.value = e.message || '美食广场暂时加载失败。'
  } finally {
    if (version === reloadVersion) loading.value = false
  }
}

async function runSearch() {
  query.q = keyword.value.trim()
  if (query.q) allRecipes.value = false
  if (query.q) persistHistory(query.q)
  await executeSearch()
}

let searchVersion = 0
let pendingSearch = ''
const sortModes = ['综合推荐','耗时最短','库存优先']
const sortMode = ref(sortModes[0])
function changeSort(mode) {
  if (sortMode.value === mode && !searchError.value) return
  sortMode.value = mode
  suggestions.value = false
  fetchResults(1)
}
async function sortedResults(params,version) {
  const items = []
  for (let p=1; ; p++) {
    const batch = await searchRecipes({...params,page:p,size:24})
    if (version !== searchVersion) return
    items.push(...batch.items)
    if (!batch.items.length || items.length >= (batch.total ?? items.length)) break
  }
  if (params.sort === '耗时最短') {
    items.sort((a,b)=>(a.minutes || Infinity)-(b.minutes || Infinity))
  } else {
    const household = readHousehold()
    const {stock} = stockSignals(household)
    const catalog = await api('/catalog')
    const names = new Set([...catalog.ingredients,...household.custom].filter(row=>stock[row.id]>0).map(row=>row.name))
    const scores = new Map(items.map(card => [card.id,
      card.ingredients.filter(name => names.has(name)).length / Math.max(1,card.ingredients.length)
    ]))
    items.sort((a,b) => scores.get(b.id) - scores.get(a.id))
    if (version === searchVersion && !names.size) toast('冰箱还没有食材，暂按综合推荐排列')
  }
  return {items,total:items.length}
}
function executeSearch() {
  suggestions.value = false
  return fetchResults(1)
}
function loadMore() {
  if (!searchBusy.value) return fetchResults(page.value + 1)
}
async function fetchResults(next) {
  const params = { ...query, page: next, sort: sortMode.value }
  const key = JSON.stringify(params)
  if (pendingSearch === key) return
  const version = ++searchVersion
  searchError.value = ''
  if (next === 1) {
    page.value = 1
    results.value = []
    resultTotal.value = 0
  }
  if (!searching.value) {
    pendingSearch = ''
    searchBusy.value = false
    if (!home.value && !loading.value) return reload()
    return
  }
  pendingSearch = key
  searchBusy.value = true
  try {
    const result = sortMode.value === sortModes[0] ? await searchRecipes(params) : await sortedResults(params, version)
    if (version !== searchVersion) return
    results.value = next === 1 ? result.items || [] : results.value.concat(result.items || [])
    resultTotal.value = result.total ?? resultTotal.value
    page.value = next
  } catch (e) {
    if (version === searchVersion) searchError.value = e.message || '菜谱加载失败，请重试。'
  } finally {
    if (version === searchVersion) {
      searchBusy.value = false
      pendingSearch = ''
    }
  }
}

const latestPage = ref(1)

async function loadLatest() {
  if (loadingLatest.value) return
  const owner = lastHistoryKey
  loadingLatest.value = true
  latestError.value = ''
  try {
    const next = latestPage.value + 1
    const result = await searchRecipes({ page: next, size: 12 })
    if (owner !== lastHistoryKey) return
    const ids = new Set(latest.value.map(card => card.id))
    for (const card of result.items || []) {
      if (ids.has(card.id)) continue
      ids.add(card.id)
      latest.value.push(card)
    }
    latestPage.value = next
  } catch (e) {
    if (owner === lastHistoryKey) latestError.value = e.message || '加载更多菜谱失败。'
  } finally {
    if (owner === lastHistoryKey) loadingLatest.value = false
  }
}

function pickKeyword(term) {
  keyword.value = term
  runSearch()
}

function pickFilter(key, value) {
  query[key] = query[key] === value ? (key === 'maxMinutes' || key === 'tool' ? 0 : '') : value
  query.topic = ''
  executeSearch()
}

function resetFilters() {
  query.kind = ''
  query.flavor = ''
  query.maxMinutes = 0
  query.tool = 0
  query.topic = ''
  executeSearch()
}

function applyGroup(group) {
  query.kind = ''
  query.maxMinutes = 0
  query.topic = ''
  const kindMap = { stir_fry: 'STIR_FRY', soup: 'SOUP', steam: 'STEAM', rice: 'RICE', noodle: 'NOODLE', porridge: 'PORRIDGE' }
  if (kindMap[group.key]) query.kind = kindMap[group.key]
  if (group.key === 'quick') query.maxMinutes = 15
  if (group.key === 'protein') query.topic = 'high-protein'
  if (String(group.key).startsWith('atlas-group-')) query.topic = group.key
  executeSearch()
}

function openTopic(topic) {
  query.q = ''
  query.kind = ''
  query.flavor = ''
  query.maxMinutes = 0
  query.tool = 0
  query.topic = topic.slug
  executeSearch()
}

let plazaScroll = 0
onPageScroll(({ scrollTop }) => {
  if (!searching.value && !nowOnly.value) plazaScroll = scrollTop
})
watch(searching, active => {
  if (!active) sortMode.value = sortModes[0]
  if (active) nextTick(() => uni.pageScrollTo({ scrollTop: 0, duration: 0 }))
})
function returnToPlaza() {
  const scrollTop = plazaScroll
  filterOpen.value = false
  clearSearch()
  nextTick(() => uni.pageScrollTo({ scrollTop, duration: 0 }))
}

function clearSearch(refresh = true) {
  allRecipes.value = false
  sortMode.value = sortModes[0]
  suggestions.value = false
  keyword.value = ''
  Object.assign(query, { q: '', kind: '', flavor: '', maxMinutes: 0, tool: 0, topic: '' })
  searchVersion++
  pendingSearch = ''
  searchBusy.value = false
  searchError.value = ''
  results.value = []
  resultTotal.value = 0
  if (refresh && !home.value && !loading.value) reload()
}

function openRecipe(card) {
  rememberView(card.id)
  uni.navigateTo({ url: '/pages/detail?id=' + card.id + (nowOnly.value ? '&servings=' + portions.value : '') })
}

function goBanquet() {
  uni.navigateTo({ url: '/pages/banquet' })
}

function openStudio(mode) {
  uni.navigateTo({ url: '/pages/recipe-studio?mode=' + mode })
}

function aiCreate() {
  const term = (query.q || keyword.value || '').trim()
  if (!term) { openStudio('ai'); return }
  try {
    uni.setStorageSync('sg.aiHandoff', '我想做「' + term + '」，菜谱库里没有找到，请帮我设计一份菜谱。')
    uni.setStorageSync('sg.aiRecipeQuery', term)
  } catch { /* 存储失败时仍可跳转，在工作台里重新输入 */ }
  go('ai-workbench')
}

function createOwn() {
  const term = (query.q || keyword.value || '').trim()
  uni.navigateTo({ url: '/pages/recipe-studio?mode=manual' + (term ? '&q=' + encodeURIComponent(term) : '') })
}

function offerPlan(card) {
  picking.value = { id: card.id, title: card.title, servings: nowOnly.value ? portions.value : atlasRow(card.id)?.batch ? 1 : 2 }
}

function planAdded() {
  picking.value = null
  toast('已加入饮食计划')
}

const savingFavorites = new Set()
async function toggleFavorite(card) {
  const key = roleStorageKey('plazaFavorites') + ':' + card.id
  if (savingFavorites.has(key)) return
  savingFavorites.add(key)
  try {
    const saved = await saveFavorite(card.id)
    const next = new Set(favoriteIds.value)
    if (saved) next.add(card.id)
    else next.delete(card.id)
    favoriteIds.value = next
    toast(saved ? '已收藏' : '已取消收藏')
  } catch (e) {
    toast(e.message || '收藏没有保存成功')
  } finally { savingFavorites.delete(key) }
}

let lastHistoryKey = ''
onShow(() => {
  uni.setNavigationBarTitle({title:pageTitle.value})
  carouselPlaying.value = !reducedMotion()
  const historyKey = roleStorageKey('plazaSearchHistory')
  if (lastHistoryKey && lastHistoryKey !== historyKey) {
    reloadVersion++
    loading.value = false
    home.value = picking.value = null
    latest.value = []
    latestPage.value = 1
    loadingLatest.value = false
    latestError.value = ''
    favoriteIds.value = new Set(cachedFavorites())
    clearSearch(false)
  }
  lastHistoryKey = historyKey
  searchHistory.value = []
  try {
    const saved = uni.getStorageSync(historyKey)
    if (Array.isArray(saved)) searchHistory.value = saved.filter((item) => typeof item === 'string').slice(0, 6)
  } catch { /* 忽略历史读取失败 */ }
  if (nowOnly.value) { favoriteIds.value = new Set(cachedFavorites()); findNow(portions.value) }
  else reload()
})
onHide(() => { resetCookingIndex(); carouselPlaying.value = false; if (resumeTimer) clearTimeout(resumeTimer) })
onUnmounted(() => { resetCookingIndex(); if (resumeTimer) clearTimeout(resumeTimer) })
</script>

<style scoped>
.plaza-heading{display:flex;gap:12px;align-items:center}
.plaza-return{display:flex;align-items:center;justify-content:center;margin:0 0 12px;padding:0 12px;min-height:44px;color:#275a42;font-size:15px;background:#fffaf1}
.plaza-return::after{border:0}
.plaza-heading .plaza-return,.mobile-return{width:44px;height:44px;margin:0;padding:0;border-radius:50%;flex-shrink:0}
.mobile-return{position:fixed;top:0;left:4px;z-index:1001;background:transparent}
.return-arrow{width:11px;height:11px;margin-left:5px;transform:rotate(45deg);border-left:2px solid currentColor;border-bottom:2px solid currentColor}
.plaza-return:active{background:#e7eddf}

.cook-now { display:flex; align-items:center; justify-content:space-between; background:#285e42; color:white; font-size:32rpx; font-weight:650; border-radius:26rpx; line-height:1.45; padding:24rpx 28rpx; margin:4rpx 0 20rpx }
.cook-hint { font-size:25rpx; font-weight:400; color:#effbdc }
.creator-entry { display:flex; align-items:center; justify-content:space-between; margin:18rpx 0; padding:22rpx 26rpx; background:#fffaf1; color:#8d4124; border:1px solid #f0d4b4; border-radius:24rpx; font-size:30rpx; line-height:1.4; font-weight:650 }
.creator-hint { font-size:25rpx; font-weight:400; color:#855438 }
.empty-search{padding:34rpx 24rpx;border:1px dashed #cfdccb;border-radius:22rpx;background:#f7faf4;text-align:center}
.empty-title{color:#254c38;font-size:29rpx;font-weight:650;line-height:1.5}
.empty-sub{margin:10rpx 0 22rpx;color:#71806e;font-size:23rpx;line-height:1.5}
.empty-actions{display:flex;gap:12rpx;justify-content:center}
.empty-actions .small{min-width:0;flex:1;padding:16rpx 8rpx}
.co-create-card{margin-top:0}
.co-create-grid{display:grid;grid-template-columns:1fr 1fr;gap:12rpx;margin-top:18rpx}
.co-create-btn{margin:0;padding:18rpx 10rpx;border:1px solid #d9e2d4;border-radius:16rpx;background:#f3f7f0;color:#315c44;font-size:25rpx;line-height:1.4}
.plaza{background:linear-gradient(#ffe9cc, #fff7e9 660rpx,#fff9ef 1400rpx);padding:20rpx 28rpx 220rpx}
.searchbar{display:flex;align-items:center;padding:7rpx 8rpx 7rpx 30rpx;border-radius:60rpx;background:white;box-shadow:0 5rpx 22rpx #a8541e12}
.lens{width:22rpx;height:22rpx;border-radius:50%;border:3rpx solid #8b6651;position:relative;margin-right:20rpx}
.lens:after{content:'';position:absolute;right:-9rpx;bottom:-5rpx;width:12rpx;height:3rpx;background:#8b6651;transform:rotate(45deg)}
.search-input{flex:1;min-width:0;font-size:27rpx}
.search-btn{margin:0;padding:0 36rpx;line-height:64rpx;border-radius:40rpx;background:#e75324;color:white;font-size:27rpx;font-weight:bold}
.history{margin-top:12rpx}
.hot{display:flex;align-items:center;justify-content:space-between;gap:0;margin:16rpx 4rpx 20rpx}
.hot .chip,.hot .filter-toggle,.hot-label,.table-link{margin:0;padding:0;background:none;border:0;font-size:23rpx;line-height:40rpx;color:#744832}
.hot .filter-toggle{padding-left:16rpx;border-left:1px solid #e5c3a4;border-radius:0}
.hot-label,.table-link{color:#c64a20;font-weight:700}
.first{margin:0;font-size:32rpx}
.filter-card{margin-top:14rpx}
.field-label{margin-top:16rpx}
.reset{margin-top:18rpx}
.result-head{margin-top:26rpx;align-items:baseline}
.grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16rpx;margin-top:16rpx}
@media(min-width:760px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
.featured{position:relative}
.featured-swiper{height:356rpx;border-radius:34rpx;overflow:hidden}
.featured-card{height:100%;position:relative;overflow:hidden;background:#ffd481;border-radius:34rpx;color:#5b260e}
.tone-1{background:#cde7a4;color:#24492e}.tone-2{background:#ffc1a1;color:#762e19}
.featured-image{position:absolute;right:0;top:0;width:51.3%;height:100%;border-radius:50% 0 0 50%;box-shadow:-10rpx 0 #ffffff65}
.featured-fallback{display:grid;place-items:center;background:#fff2cd;font-size:55rpx}
.featured-copy{position:absolute;left:32rpx;top:70rpx;width:42%}
.ribbon{position:absolute;top:30rpx;left:32rpx;pointer-events:none;display:inline-flex;align-items:center;gap:8rpx;padding:4rpx 16rpx;border-radius:30rpx;background:#fff8dc;color:#b83c13;font-size:22rpx;font-weight:bold;transform:rotate(-3deg)}
.featured-name{font-size:45rpx;font-weight:900;letter-spacing:-1rpx;line-height:1.12;margin:23rpx 0 11rpx}
.featured-name.long{font-size:34rpx;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.cook-time{font-size:24rpx;font-weight:550}
.hero-link{display:inline-block;background:#542c1b;color:white;font-size:23rpx;font-weight:600;border-radius:40rpx;padding:12rpx 25rpx;margin-top:21rpx}
.pager{position:absolute;bottom:22rpx;left:38rpx;display:flex;gap:9rpx;pointer-events:none}
.pager view{width:10rpx;height:10rpx;border-radius:10rpx;background:#60331342;transition:width .25s}
.pager .current{background:#723619;width:32rpx}
.food-types{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:18rpx 12rpx;margin-top:18rpx}
.food-type{min-width:0;background:none;padding:0;margin:0;display:flex;align-items:center;flex-direction:column;gap:8rpx;font-size:24rpx;line-height:1.4;color:#4a2e20;font-weight:600;transition:transform .18s}
.food-type:active{transform:scale(.96)}
.dish{display:block;width:100%;height:112rpx;border-radius:20rpx;background:#f4e6cf}
.dish-count{display:grid;place-items:center;color:#815633}
.food-types .food-type.replica-tile{grid-column:1/-1;flex-direction:row;justify-content:flex-start;gap:18rpx;padding:0 22rpx 0 0;background:#f8e5d8;border-radius:20rpx;overflow:hidden}
.food-types .replica-tile .dish{width:110rpx;height:88rpx;border-radius:0}
.replica-hint{margin-left:auto;font-size:22rpx;font-weight:400;color:#864723}
@media(min-width:760px){.replica-hint{font-size:12px}.food-types .food-type.replica-tile{gap:10px;padding-right:12px}}
.section-row .section{font-weight:800;font-size:35rpx;color:#442718;background:linear-gradient(transparent 72%,#ffd78f 72%)}
.intro{margin-top:10rpx;color:#7d6b5c;font-size:25rpx;line-height:1.6}
.tags{margin-top:12rpx}
.actions{display:flex;gap:12rpx;margin-top:18rpx}
.actions .small{flex:1;margin:0;padding:14rpx 8rpx;border-radius:14rpx;font-size:24rpx}
.ghost{background:#fbf2e8;color:#785d4e}
.solid{background:#aa5835;color:#fff}
.section-row{align-items:baseline;margin-top:36rpx}
.section-row .first{margin:0}
.topics{display:grid;grid-template-columns:repeat(auto-fit,minmax(240rpx,1fr));gap:14rpx}
.topic{margin:0;padding:22rpx 24rpx}
.topic:nth-child(3n+1){background:#ffedce}.topic:nth-child(3n+2){background:#edf4d9}.topic:nth-child(3n){background:#ffe3d3}
.topic-title{font-size:31rpx;font-weight:650;color:#4b3a32}
.topic-count{margin-top:10rpx;color:#8a7c56;font-size:22rpx}
.back{margin-top:20rpx}
.retry{margin-left:12rpx}
.banquet-entry{margin-top:22rpx;padding:22rpx 24rpx}
.banquet-title{font-size:30rpx;font-weight:650;color:#4b3a32}
.banquet-more{margin-top:10rpx;color:#8a7c56;font-size:23rpx}

.browse-links,.result-head,.feed-tabs{display:flex;align-items:center;gap:24rpx}
.browse-links{justify-content:space-between;margin:14rpx 8rpx;gap:0}
.browse-links button,.result-head button,.feed-tabs button,.dismiss,.searchbar .filter-toggle{margin:0;background:none;padding:0;color:#704d38;line-height:64rpx;font-size:26rpx;border:0}
.result-head .selected,.feed-tabs .selected{color:#245b40;font-weight:700;position:relative}
.result-head .selected:after,.feed-tabs .selected:after{content:'';position:absolute;top:auto;bottom:1px;width:32rpx;height:5rpx;left:50%;transform:translateX(-50%);background:#407a53;border-radius:8rpx}
.discover-actions{display:grid;grid-template-columns:1fr 1fr;gap:16rpx;margin:0 0 24rpx}
.discover-actions button{width:100%;margin:0;box-sizing:border-box;font-size:28rpx;padding:18rpx 22rpx;border-radius:22rpx}
.discover-actions .creator-entry{background:#ffddbd;color:#803815;border:none}
.entry-arrow{font-size:34rpx;line-height:1}
.searchbar .search-btn{padding:0 23rpx}
.searchbar .filter-toggle{padding:0 14rpx 0 20rpx;font-size:24rpx}
.searchbar .enabled{color:#285e42;font-weight:bold}
.suggestions{background:#fffcf6;padding:8rpx 22rpx 12rpx;border-radius:24rpx;margin-top:12rpx}
.suggestions .hot{justify-content:flex-start;gap:22rpx;flex-wrap:wrap}
.result-head{margin-top:18rpx;gap:24rpx}
.result-head .meta,.feed-tabs button:last-child{margin-left:auto;font-size:23rpx}
.feed-tabs{margin-top:38rpx}
.feed-tabs button{font-size:30rpx}
.feed-caption{font-size:23rpx;margin-top:12rpx;color:#896b54}
@media(min-width:1024px){
  .browse-links{justify-content:flex-start;gap:24px;margin:10px 0}
  .discover-actions{margin:0 0 16px}
  .discover-actions button{font-size:15px;padding:10px 16px}
  .result-head button,.feed-tabs button,.browse-links button,.searchbar .filter-toggle{font-size:15px;line-height:38px}
  .result-head .meta,.feed-tabs button:last-child{font-size:14px}
}
</style>
