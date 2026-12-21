<template>
  <view class="page plaza">
    <view class="searchbar">
      <view class="lens" /><input v-model="keyword" class="search-input" placeholder="搜菜名、食材或做法" confirm-type="search"
        @confirm="runSearch" />
      <button class="search-btn" @click="runSearch">搜索</button>
    </view>

    <button class="creator-entry" @click="go('creator-cookbook')">
      <text>博主菜谱</text><text class="creator-hint">实拍图文 · 视频跟做　›</text>
    </button>
    <view v-if="searchHistory.length" class="chips history">
      <text class="meta">搜索历史</text>
      <button v-for="item in searchHistory" :key="item" class="chip" @click="pickKeyword(item)">{{ item }}</button>
    </view>
    <view class="chips hot">
      <text class="hot-label">想吃</text>
      <button v-for="item in hotKeywords" :key="item" class="chip" @click="pickKeyword(item)">{{ item }}</button>
      <button class="filter-toggle" @click="filterOpen = !filterOpen">筛选 {{ filterOpen ? "⌃" : "⌄" }}</button>
    </view>

    <view v-if="filterOpen" class="card filter-card">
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

    <view v-if="error" class="message">{{ error }}<button class="small retry" @click="reload">重试</button></view>

    <template v-if="searching">
      <view class="row result-head">
        <text class="section first">搜索结果</text>
        <text class="meta">{{ filterSummary }} · 共 {{ resultTotal }} 道</text>
      </view>
      <view v-if="loading" class="message">正在找菜谱…</view>
      <view v-else-if="!results.length" class="message empty-search">
        <view class="empty-title">还没有找到这道菜，试试让 AI 为你设计一份。</view>
        <view class="empty-sub">也可以自己写一份，或把别处的菜谱导入进来。</view>
        <view class="empty-actions">
          <button class="small solid" @click="aiCreate">AI 为我创造菜谱</button>
          <button class="small ghost" @click="createOwn">创建自己的菜谱</button>
        </view>
      </view>
      <view class="grid">
        <PlazaRecipeCard v-for="card in results" :key="card.id" :card="card" :favorite="favoriteIds.has(card.id)"
          @open="openRecipe" @favorite="toggleFavorite" @add="offerPlan" />
      </view>
      <button v-if="results.length < resultTotal" class="secondary" :disabled="loading" @click="loadMore">
        {{ loading ? '加载中…' : '加载更多' }}
      </button>
      <button class="small back" @click="clearSearch">返回广场首页</button>
    </template>

    <template v-else>
      <view v-if="loading && !home" class="message">正在准备今天的美食广场…</view>

      <view v-if="featured.length" class="featured">
        <swiper class="featured-swiper" circular :autoplay="carouselPlaying && featured.length > 1" :interval="5000" :duration="260"  @touchstart="pauseCarousel" @change="featuredIndex = $event.detail.current">
          <swiper-item v-for="(card, i) in featured" :key="card.id">
            <view class="featured-card" :aria-label="card.title + '，' + card.intro" :class="'tone-' + i % 3" @click="openRecipe(card)">
              <image v-if="recipePhoto(card.id, card.title) && !failedPhotos.has(card.id)" class="featured-image" :src="recipePhoto(card.id, card.title).src" mode="aspectFit" @error="photoFailed(card.id)" />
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
      </view>

      <view class="row section-row"><text class="section first">快捷分类</text><button class="table-link" @click="goBanquet">多人聚餐 ›</button></view>
      <view class="food-types">
        <button v-for="group in home?.quickGroups || []" :key="group.key" class="food-type" @click="applyGroup(group)">
          <image v-if="covers[group.key] && !failedPhotos.has(covers[group.key])" class="dish" :src="'/static/recipe-images/' + covers[group.key] + '.jpg'" mode="aspectFill" @error="photoFailed(covers[group.key])" />
          <view v-else class="dish">{{ group.count }} 道</view>
          <text>{{ group.key === 'protein' ? '蛋白主菜' : group.label }}</text>
        </button>
      </view>

      <view class="row section-row">
        <text class="section first">猜你喜欢</text>
        <text class="meta">{{ favoriteIds.size ? '按你的收藏和最近浏览' : '从好上手的家常菜开始' }}</text>
      </view>
      <view class="grid">
        <PlazaRecipeCard v-for="card in home?.guesses || []" :key="'g-' + card.id" :card="card"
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

      <view class="row section-row">
        <text class="section first">更多菜谱</text>
        <text class="meta">共 {{ home?.total || 0 }} 道</text>
      </view>
      <view class="grid">
        <PlazaRecipeCard v-for="card in latest" :key="'m-' + card.id" :card="card" :favorite="favoriteIds.has(card.id)"
          @open="openRecipe" @favorite="toggleFavorite" @add="offerPlan" />
      </view>
      <button v-if="latest.length < (home?.total || 0)" class="secondary" @click="loadLatest">
        {{ loadingLatest ? '加载中…' : '查看更多菜谱' }}
      </button>
    </template>

    <RecipePlanPicker v-if="picking" :recipe="picking" @close="picking = null" @added="planAdded" />
  </view>
  <!-- #ifdef MP-WEIXIN -->
  <MpPrimaryNav active="plaza" />
  <!-- #endif -->
  <GlobalAiAssistant page="plaza" :search="keyword" :category="query.kind" :disabled="!!picking" />
</template>

<script setup>
// #ifdef MP-WEIXIN
import MpPrimaryNav from '../components/MpPrimaryNav.vue'
// #endif
import GlobalAiAssistant from '../components/GlobalAiAssistant.vue'
import { computed, onUnmounted, reactive, ref } from 'vue'
import { onHide, onShow } from '@dcloudio/uni-app'
import PlazaRecipeCard from '../components/PlazaRecipeCard.vue'
import RecipePlanPicker from '../components/ai-workbench/RecipePlanPicker.vue'
import { recipePhoto } from '../recipe-photos'
import { roleStorageKey } from '../roles'
import { go, toast } from '../kitchen'
import { cachedFavorites, loadFavorites, loadFilters, loadHome, rememberView, searchRecipes, toggleFavorite as saveFavorite } from '../plaza'

const covers = { quick: 1, stir_fry: 18, soup: 28, steam: 27, rice: 19, noodle: 34, porridge: 12, protein: 8 }
const hotKeywords = ['番茄', '快手菜', '汤', '鸡胸肉', '豆腐']
const keyword = ref('')
const searchHistory = ref([])
const filters = reactive({ kinds: [], flavors: [], minutes: [], tools: [] })
const query = reactive({ q: '', kind: '', flavor: '', maxMinutes: 0, tool: 0, topic: '' })
const home = ref(null)
const latest = ref([])
const results = ref([])
const resultTotal = ref(0)
const page = ref(1)
const searching = computed(() => !!(query.q || query.kind || query.flavor || query.maxMinutes || query.tool || query.topic))
const loading = ref(false)
const loadingLatest = ref(false)
const error = ref('')
const filterOpen = ref(false)
const favoriteIds = ref(new Set(cachedFavorites()))
const picking = ref(null)

const featured = computed(() => (home.value?.todayPicks || []).slice(0, 5))
const failedPhotos = ref(new Set())
const featuredIndex = ref(0), carouselPlaying = ref(true)
let resumeTimer = null
function photoFailed(id) { failedPhotos.value = new Set([...failedPhotos.value, id]) }
function pauseCarousel() { carouselPlaying.value = false; if (resumeTimer) clearTimeout(resumeTimer); resumeTimer = setTimeout(() => { carouselPlaying.value = !reducedMotion() }, 10000) }
function reducedMotion() { return typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches }
const filterSummary = computed(() => {
  const parts = []
  if (query.kind) parts.push('做法')
  if (query.flavor) parts.push('口味')
  if (query.maxMinutes) parts.push('≤' + query.maxMinutes + '分钟')
  if (query.tool) parts.push('厨具')
  if (query.topic) parts.push('专题')
  return parts.length ? parts.join(' · ') : '全部'
})

function persistHistory(term) {
  const next = [term, ...searchHistory.value.filter((item) => item !== term)].slice(0, 6)
  searchHistory.value = next
  try { uni.setStorageSync(roleStorageKey('plazaSearchHistory'), next) } catch { /* 历史记不住不影响搜索 */ }
}

async function reload() {
  error.value = ''
  loading.value = true
  try {
    const [loadedHome, loadedFilters] = await Promise.all([loadHome(), loadFilters().catch(() => filters)])
    home.value = loadedHome
    if (loadedFilters?.kinds) Object.assign(filters, loadedFilters)
    if (!latest.value.length) latest.value = loadedHome?.latest || []
    const saved = cachedFavorites()
    favoriteIds.value = new Set(saved)
  } catch (e) {
    error.value = e.message || '美食广场暂时加载失败。'
  } finally {
    loading.value = false
  }
}

async function runSearch() {
  query.q = keyword.value.trim()
  if (query.q) persistHistory(query.q)
  await executeSearch()
}

async function executeSearch() {
  page.value = 1
  loading.value = true
  error.value = ''
  try {
    const result = await searchRecipes({ ...query, page: 1 })
    results.value = result.items || []
    resultTotal.value = result.total || 0
  } catch (e) {
    results.value = []
    error.value = e.message || '搜索失败，请稍后重试。'
  } finally {
    loading.value = false
  }
}

async function loadMore() {
  if (loading.value) return
  loading.value = true
  try {
    const next = page.value + 1
    const result = await searchRecipes({ ...query, page: next })
    results.value = [...results.value, ...(result.items || [])]
    page.value = next
  } catch (e) {
    error.value = e.message || '加载更多失败。'
  } finally {
    loading.value = false
  }
}

const latestPage = ref(1)

async function loadLatest() {
  if (loadingLatest.value) return
  loadingLatest.value = true
  try {
    const next = latestPage.value + 1
    const result = await searchRecipes({ page: next, size: 12 })
    const merged = [...latest.value, ...(result.items || [])]
    latest.value = merged.filter((card, index) => merged.findIndex((item) => item.id === card.id) === index)
    latestPage.value = next
  } catch (e) {
    error.value = e.message || '加载更多菜谱失败。'
  } finally {
    loadingLatest.value = false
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
  if (query.q) executeSearch()
}

function applyGroup(group) {
  query.kind = ''
  query.maxMinutes = 0
  query.topic = ''
  const kindMap = { stir_fry: 'STIR_FRY', soup: 'SOUP', steam: 'STEAM', rice: 'RICE', noodle: 'NOODLE', porridge: 'PORRIDGE' }
  if (kindMap[group.key]) query.kind = kindMap[group.key]
  if (group.key === 'quick') query.maxMinutes = 15
  if (group.key === 'protein') query.topic = 'high-protein'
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

function clearSearch() {
  keyword.value = ''
  Object.assign(query, { q: '', kind: '', flavor: '', maxMinutes: 0, tool: 0, topic: '' })
  error.value = ''
}

function openRecipe(card) {
  rememberView(card.id)
  uni.navigateTo({ url: '/pages/detail?id=' + card.id })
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
  picking.value = { id: card.id, title: card.title, servings: 2 }
}

function planAdded() {
  picking.value = null
  toast('已加入饮食计划')
}

async function toggleFavorite(card) {
  try {
    const saved = await saveFavorite(card.id)
    const next = new Set(favoriteIds.value)
    if (saved) next.add(card.id)
    else next.delete(card.id)
    favoriteIds.value = next
    toast(saved ? '已收藏' : '已取消收藏')
  } catch (e) {
    toast(e.message || '收藏没有保存成功')
  }
}

onShow(() => {
  carouselPlaying.value = !reducedMotion()
  try {
    const saved = uni.getStorageSync(roleStorageKey('plazaSearchHistory'))
    if (Array.isArray(saved)) searchHistory.value = saved.filter((item) => typeof item === 'string').slice(0, 6)
  } catch { /* 忽略历史读取失败 */ }
  reload()
})
onHide(() => { carouselPlaying.value = false; if (resumeTimer) clearTimeout(resumeTimer) })
onUnmounted(() => { if (resumeTimer) clearTimeout(resumeTimer) })
</script>

<style scoped>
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
.food-types{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:20rpx 0;margin-top:18rpx}
.food-type{background:none;padding:0;margin:0;display:flex;align-items:center;flex-direction:column;gap:8rpx;font-size:25rpx;line-height:1.4;color:#4a2e20;font-weight:600;transition:transform .18s}
.food-type:active{transform:scale(.94)}
.dish{display:block;width:110rpx;height:110rpx;line-height:110rpx;border-radius:50%;border:5rpx solid #fff;box-shadow:0 5rpx 14rpx #9c501825;background:#ffe4ae}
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
</style>
