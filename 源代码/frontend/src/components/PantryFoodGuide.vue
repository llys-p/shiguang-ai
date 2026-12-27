<template>
  <view class="fg">
    <template v-if="!current">
      <view class="fg-heading"><view><text class="fg-kicker">冰箱手册</text><view class="fg-title">食材百科</view></view><text class="fg-total">{{ foodRows.length }} 种食材</text></view>
      <view class="fg-search"><input v-model="q" placeholder="查食材，例如番茄、土豆或芒果" aria-label="搜索食材百科" maxlength="40" /><button v-if="q" class="fg-clear" @click="q=''">清空</button></view>
      <view class="fg-filters" aria-label="食材百科分类"><button class="fg-filter" :class="{selected:group==='all'}" :aria-pressed="group==='all'" @click="group='all'">全部</button><button v-for="g in guideGroups" :key="g.id" class="fg-filter" :class="{selected:group===g.id}" :aria-pressed="group===g.id" @click="group=g.id">{{ g.label }}</button></view>
      <view class="fg-index-head"><text>{{ q.trim() ? '搜索结果' : group==='all'?'全部食材':groupLabel }}</text><text class="fg-small" aria-live="polite">{{ matches.length }} 种</text></view>
      <view v-if="matches.length" class="fg-list">
        <button v-for="f in shown" :key="f.key" class="fg-food" :aria-label="'查看'+f.name+'的食材百科'" @click="open(f.key)">
          <image v-if="f.img && !bad[f.img]" class="fg-thumb" :src="f.img" :alt="f.name+'实拍'" mode="aspectFill" lazy-load @error="markBad(f.img)" />
          <view class="fg-tile-text"><text class="fg-name">{{ f.name }}</text><text class="fg-small">{{ f.groupLabel }}</text></view><text class="fg-chevron" aria-hidden="true">›</text>
        </button>
      </view>
      <view v-else class="fg-empty">没有找到对应食材。<button class="fg-back" @click="reset">查看全部</button></view>
      <button v-if="shown.length<matches.length" class="fg-more" @click="limit+=24">再看 {{ Math.min(matches.length-shown.length,24) }} 种 · 已显示 {{ shown.length }} 种</button>
    </template>
    <template v-else>
      <view class="fg-actions"><button class="fg-back" @click="open('')">‹ 百科目录</button><button v-if="fromStock" class="fg-back stock-return" @click="$emit('return-stock')">返回我的库存</button></view>
      <view class="fg-summary" :class="{pictured:displayPhoto}">
        <image v-if="displayPhoto" class="fg-hero" :src="hero.src" :alt="current.name+'实物照片'" mode="aspectFit" @error="markBad(hero.src)" />
        <view class="fg-summary-text"><text class="fg-kicker">{{ info.groupLabel }} · 食材百科</text><view class="fg-title">{{ current.name }}</view><text class="fg-label">食材介绍</text><view class="fg-copy">{{ info.intro }}</view><view v-if="displayPhoto" class="fg-small fg-credit">{{ photoCredit }}</view>
          <template v-if="displayPhoto">
            <!-- #ifdef H5 -->
            <a v-if="sourcePhoto" class="fg-link" :href="sourcePhoto" target="_blank" rel="noopener noreferrer">照片出处 ↗</a><a v-if="licensePhoto" class="fg-link" :href="licensePhoto" target="_blank" rel="noopener noreferrer">{{ hero.license || '照片许可' }} ↗</a>
            <!-- #endif -->
            <!-- #ifndef H5 -->
            <button v-if="sourcePhoto" class="fg-link" @click="copy(sourcePhoto)">复制图片出处</button><button v-if="licensePhoto" class="fg-link" @click="copy(licensePhoto)">复制图片许可</button>
            <!-- #endif -->
          </template>
        </view>
      </view>
      <view class="fg-detail-grid">
        <view class="fg-section"><view class="fg-section-title">营养价值</view><view class="fg-copy">{{ current.nutrition }}</view>
          <template v-if="current.per100g && metrics.length"><view class="fg-small fg-sub">{{ current.per100g.state }} · 可食部分每 100 克</view>
            <view class="fg-metrics"><view v-for="m in metrics" :key="m.key" class="fg-metric"><text>{{ m.label }}</text><text class="fg-quantity">{{ m.value }}</text></view></view>
            <!-- #ifdef H5 -->
            <a v-if="nutritionUrl" class="fg-link" :href="nutritionUrl" target="_blank" rel="noopener noreferrer">数据出处：USDA FDC {{ current.per100g.fdc }} ↗</a>
            <!-- #endif -->
            <!-- #ifndef H5 -->
            <button v-if="nutritionUrl" class="fg-link" @click="copy(nutritionUrl)">复制 USDA FDC {{ current.per100g.fdc }} 数据链接</button>
            <!-- #endif -->
          </template>
          <text class="fg-label">营养作用</text><view class="fg-copy">{{ info.role }}</view>
        </view>
        <view class="fg-section"><view class="fg-section-title">买回来，怎么放</view>
          <text class="fg-label">挑选技巧</text><view class="fg-copy">{{ current.select }}</view>
          <text class="fg-label">储存与保鲜</text><view class="fg-copy">{{ current.store }}</view>
        </view>
        <view class="fg-section"><view class="fg-section-title">上桌前</view>
          <text class="fg-label">处理方法</text><view class="fg-copy">{{ current.prep }}</view>
          <text class="fg-label">食用注意事项</text><view class="fg-copy">{{ info.caution }}</view>
        </view>
        <view class="fg-section"><view class="fg-section-title">关联菜谱 <text class="fg-small">{{ info.recipes.length }} 道</text></view>
          <view v-if="info.recipes.length" class="fg-related-list"><button v-for="r in info.recipes" :key="r.id" class="fg-recipe" :aria-label="'查看做法：'+r.title" @click="viewRecipe(r.id)"><text>{{ r.title }}</text><text aria-hidden="true">›</text></button></view>
          <view v-else class="fg-small">暂未收录直接使用这项食材的菜谱。</view>
        </view>
      </view>
      <view class="fg-sources"><text class="fg-small">参考资料</text>
        <!-- #ifdef H5 -->
        <a v-for="ref in references" :key="ref.url" class="fg-link" :href="ref.url" target="_blank" rel="noopener noreferrer">{{ ref.title }} ↗</a>
        <!-- #endif -->
        <!-- #ifndef H5 -->
        <button v-for="ref in references" :key="ref.url" class="fg-link" @click="copy(ref.url)">复制{{ ref.title }}链接</button>
        <!-- #endif -->
      </view>
    </template>
  </view>
</template>
<script setup>
import {computed,ref,watch} from 'vue'
import {describeFood,filterFoods,foodRows,getFood,guideGroups,localPhoto,safeUrl,sourceRefs} from '../pantry-food-guide'
const props=defineProps({selected:{type:String,default:''},fromStock:{type:Boolean,default:false}})
const emit=defineEmits(['choose','return-stock','view-recipe'])
const q=ref(''),group=ref('all'),limit=ref(24),bad=ref({})
const matches=computed(()=>filterFoods(q.value,group.value))
const shown=computed(()=>matches.value.slice(0,limit.value).map(f=>({...f,img:localPhoto(f)?.src||''})))
const groupLabel=computed(()=>guideGroups.find(g=>g.id===group.value)?.label||'全部食材')
const current=computed(()=>getFood(props.selected))
const info=computed(()=>describeFood(current.value)),hero=computed(()=>localPhoto(current.value))
const displayPhoto=computed(()=>!!hero.value&&!bad.value[hero.value.src])
const photoCredit=computed(()=>[hero.value?.credit||hero.value?.author,hero.value?.license].filter(Boolean).join(' · '))
const sourcePhoto=computed(()=>safeUrl(hero.value?.sourceUrl||hero.value?.source))
const licensePhoto=computed(()=>safeUrl(hero.value?.licenseUrl))
const nutritionUrl=computed(()=>safeUrl(current.value?.per100g?.url))
const metricFields=[['kcal','能量','千卡'],['protein','蛋白质','克'],['carbs','碳水化合物','克'],['fat','脂肪','克'],['fiber','纤维','克']]
const metrics=computed(()=>{const n=current.value?.per100g; return !n?[]:metricFields.filter(([k])=>typeof n[k]==='number'&&Number.isFinite(n[k])).map(([key,label,unit])=>({key,label,value:n[key]+' '+unit}))})
const references=computed(()=>{const a=[{title:'保鲜查询',url:sourceRefs.cold},{title:'食材安全处理',url:sourceRefs.handling}];if(info.value?.caution.includes('过敏'))a.push({title:'过敏原说明',url:sourceRefs.allergens});if(info.value?.caution.includes('生粉'))a.push({title:'面粉安全',url:sourceRefs.flour});a.push({title:'营养素说明',url:sourceRefs.nutrition});for(const [i,url] of (current.value?.referenceUrls||[]).entries()){if(safeUrl(url))a.push({title:'原配方 '+(i+1),url})}return a})
watch([q,group],()=>{limit.value=24})
function reset(){q.value='';group.value='all';limit.value=24}
function open(key){emit('choose',key)}
function viewRecipe(id){emit('view-recipe',id)}
function markBad(src){if(src)bad.value={...bad.value,[src]:true}}
function copy(url){if(url)uni.setClipboardData({data:url})}
</script>
<style scoped>
.fg{--fg-ink:#294b36;--fg-muted:#616c5b;color:var(--fg-ink);padding:12px 0 16px;line-height:1.55;box-sizing:border-box;min-width:0}
.fg button::after{border:0}
.fg button{box-sizing:border-box;margin:0;white-space:normal;line-height:1.45}
.fg-heading,.fg-index-head,.fg-actions,.fg-section-title,.fg-food,.fg-recipe{display:flex;align-items:center;justify-content:space-between;gap:8px}
.fg-title{font-size:24px;font-weight:740;line-height:1.3;margin:3px 0 5px;color:#23482f}
.fg-kicker{font-size:12px;letter-spacing:.06em;line-height:1.5;color:#647553;font-weight:650}
.fg-small,.fg-total{font-size:12px;line-height:1.55;color:var(--fg-muted)}
.fg-total{padding:3px 9px;border-radius:16px;background:#edf2e2;white-space:nowrap}
.fg-search{display:flex;align-items:center;margin:10px 0 9px;background:#fffdf8;border:1px solid #dcdacb;border-radius:12px;padding:0 10px;min-height:42px}
.fg-search input{flex:1;min-width:0;height:40px;font-size:14px}.fg-clear,.fg-link{color:#326447;background:transparent;font-size:12px;text-decoration:underline}
.fg-clear{padding:6px}.fg-filters,.fg-actions,.fg-sources{display:flex;align-items:center;flex-wrap:wrap;gap:6px}
.fg-filter,.fg-back,.fg-more{font-size:13px;font-weight:560;border:1px solid #dfdacb;border-radius:999px;padding:6px 11px;color:#5e5143;background:#fffcf6}
.fg-filter.selected,.fg-back{background:#e4efdb;border-color:#9db596;color:#29593c}
.fg-index-head{margin:13px 0 7px;font-size:15px;font-weight:680}
.fg-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
.fg .fg-food,.fg .fg-recipe{min-width:0;width:100%;min-height:52px;padding:8px;border:1px solid #e5dfcf;border-radius:12px;background:#fffdf7;text-align:left;font-size:14px}
.fg-food:active,.fg-recipe:active{background:#ecf3e4}.fg-tile-text{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
.fg-name{font-weight:660;color:#2c5139;overflow-wrap:anywhere}.fg-chevron{color:#758769}
.fg-thumb{width:42px;height:42px;flex:none;border-radius:7px;background:#f3f0e8}.fg-more{width:100%;margin-top:10px!important;border-radius:12px}.fg-empty{margin:14px 0;font-size:14px;display:flex;align-items:center;gap:8px}
.fg-actions{justify-content:space-between;margin-bottom:9px}.fg-back{border-radius:14px}.fg-summary,.fg-section{padding:14px;border-radius:16px;background:#fffdf7;border:1px solid #e4dfcd;min-width:0}
.fg-summary{margin-bottom:10px}.fg-summary.pictured{display:flex;flex-wrap:wrap;align-items:center;gap:14px}.fg-hero{display:block;width:100%;height:180px;border-radius:10px;background:#f4f1e7}.fg-summary-text{flex:1;min-width:135px}
.fg-label{display:block;margin:10px 0 2px;font-size:13px;font-weight:680;color:#3d6044}
.fg-copy{font-size:14px;line-height:1.62;color:#34463a;overflow-wrap:anywhere}.fg-sub,.fg-credit{margin-top:6px}.fg-section-title{font-size:16px;line-height:1.4;font-weight:700;margin-bottom:5px}
.fg-detail-grid{display:grid;gap:9px;grid-template-columns:1fr}.fg-metrics{display:flex;flex-wrap:wrap;gap:6px;margin:7px 0}.fg-metric{border-radius:8px;background:#eef3e7;padding:5px 7px;font-size:11px;display:flex;flex-direction:column;color:#567050}
.fg-quantity{color:#254c33;font-size:13px;font-weight:650}.fg-related-list{display:flex;flex-direction:column;gap:4px}
.fg .fg-recipe{min-height:37px;font-size:14px;background:#f3f6eb;border:0;padding:6px 10px;border-radius:9px;color:#315c41}
.fg-link{display:inline-block;padding:4px 0;margin-right:9px!important;border:0;text-align:left}
.fg-sources{margin-top:9px;line-height:1.4}.fg-sources>.fg-small{margin-right:3px}
@media(min-width:500px){.fg-list{grid-template-columns:repeat(3,minmax(0,1fr))}.fg-hero{width:156px;height:125px}.fg-detail-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.fg-section{padding:16px}}
@media(min-width:1024px){.fg-heading{max-width:100%}.fg-search{max-width:560px}.fg-list{grid-template-columns:repeat(auto-fill,minmax(170px,1fr))}.fg-heading .fg-title{font-size:28px}.fg-food,.fg-recipe{cursor:pointer}.fg-filter:hover,.fg-food:hover,.fg-recipe:hover{border-color:#97b18b}.fg-more{width:auto;min-width:210px}.fg-summary{padding:18px}.fg-hero{width:200px;height:155px}.fg-detail-grid{align-items:start;gap:13px}.fg .fg-recipe{min-height:39px}}
</style>