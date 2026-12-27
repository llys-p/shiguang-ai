<template>
  <view v-if="model.title" class="recipe-visual" :class="{ 'rv-compact': compact }" :data-visual-kind="visible.kind">
    <view v-if="visible.kind === 'dish'" class="rv-dish">
      <image v-for="p in visible.photos" :key="p.src" class="rv-cover" :src="p.src" mode="aspectFit" :lazy-load="true" :alt="model.title + '同款成品参考实拍'" :aria-label="model.title + '同款成品参考实拍'" @error="fail(p.src)" />
      <view class="rv-caption"><text class="rv-eyebrow">成品实拍参考</text><text class="rv-help">同款菜品，不是本次制作的照片</text></view>
    </view>
    <view v-else-if="visible.kind === 'ingredients'" class="rv-section">
      <view class="rv-caption"><text class="rv-eyebrow">这道菜的食材</text><text class="rv-help">食材实拍 · 非成品图</text></view>
      <view class="rv-grid"><view v-for="p in visible.photos" :key="p.src" class="rv-tile">
        <image class="rv-thumb" :src="p.src" mode="aspectFit" :lazy-load="true" :alt="p.name+'食材实拍'" :aria-label="p.name+'食材实拍'" @error="fail(p.src)" />
        <text class="rv-name">{{ p.name }}</text>
      </view></view>
    </view>
    <view v-else-if="visible.kind === 'steps'" class="rv-section">
      <view class="rv-caption"><text class="rv-eyebrow">做法速览</text><text class="rv-help">按本菜谱绘制的工序卡 · 非成品图</text></view>
      <view class="rv-grid"><view v-for="s in visible.steps" :key="s.number" class="rv-tile rv-process">
        <image v-if="s.src" class="rv-glyph" :src="s.src" mode="aspectFit" :alt="s.label" :aria-label="s.label" @error="fail(s.src)" />
        <text class="rv-number">第 {{ s.number }} 步</text><text class="rv-step">{{ s.text }}</text>
      </view></view>
    </view>
    <view v-else class="rv-empty">暂无匹配的实拍</view>
    <view v-if="visible.kind!=='dish' && lookupMessage" class="rv-search-note" :data-photo-search="online.status" role="status">{{lookupMessage}}</view>
    <view class="rv-foot">
      <button v-if="visible.kind!=='dish' && (['not_found','unavailable','busy'].includes(online.status) || (online.photo && failed.includes(online.photo.src)))" class="rv-link" @click.stop="retryOnline">重新搜索成品图</button>
      <button v-if="visible.photos.length" class="rv-link" :aria-expanded="credits" @click.stop="credits=!credits">{{ credits ? '收起照片来源' : '照片来源与许可' }}</button>
      <button v-if="visible.kind!=='dish' && searchUrl" class="rv-link" @click.stop="openLink(searchUrl)">按菜名找成品照片 ↗</button>
    </view>
    <view v-if="credits && visible.photos.length" class="rv-credits">
      <view v-for="p in visible.photos" :key="p.src" class="rv-credit">
        <text class="rv-attribution">{{ p.name }} · {{ p.author }} · {{ p.license }}</text>
        <text class="rv-change">{{ p.originalTitle }} · {{ p.changes }}</text>
        <view class="rv-credit-links"><button class="rv-link" @click.stop="openLink(p.source)">原图出处 ↗</button><button v-if="p.licenseUrl" class="rv-link" @click.stop="openLink(p.licenseUrl)">许可说明 ↗</button></view>
      </view>
    </view>
    <view v-if="visible.kind!=='dish' && searchUrl" class="rv-search-note">只用菜名在 Wikimedia Commons 搜索；搜索结果未经核对。</view>
  </view>
</template>
<script setup>
import { computed, ref, watch } from 'vue'
import { photoLookup } from '../recipe-online'
import { allowedPhotoLink, publicDishSearchUrl, resolveRecipeVisual, visibleRecipeVisual } from '../recipe-visual'
const props=defineProps({recipe:{type:Object,required:true},compact:{type:Boolean,default:false}})
const model=computed(()=>resolveRecipeVisual(props.recipe))
const failed=ref([]),credits=ref(false)
watch(model,()=>{failed.value=[];credits.value=false})
const searchVersion=ref(0)
const online=computed(()=>{void searchVersion.value;return model.value.dish&&!failed.value.includes(model.value.dish.src)?{status:'local',photo:null}:photoLookup(model.value.title,props.recipe.ingredients||props.recipe.items||[],{priority:true})})
const visible=computed(()=>visibleRecipeVisual({...model.value,dish:online.value.photo||model.value.dish},failed.value))
function retryOnline(){failed.value=[];photoLookup(model.value.title,props.recipe.ingredients||props.recipe.items||[],{retry:true,priority:true});searchVersion.value++}
const lookupMessage=computed(()=>online.value.photo&&failed.value.includes(online.value.photo.src)?'已找到相符的成品照片，但图片没有加载成功。可重新搜索。':({searching:'正在网上查找真实成品照片，并核对菜名、描述和许可…',not_found:'这次没有找到符合菜名且有可用许可的成品实拍。',unavailable:'图片搜索暂未连通，已有图与做法仍可正常使用。',busy:'成品图搜索较忙，可稍后再试。',unsupported:'暂不能自动核对这道菜的实拍照片。'}[online.value.status]||''))

const searchUrl=computed(()=>publicDishSearchUrl(model.value.title))
function fail(src){if(src&&!failed.value.includes(src))failed.value=[...failed.value,src]}
function openLink(url){
  if(!allowedPhotoLink(url))return
  // #ifdef H5
  if(typeof window!=='undefined')window.open(url,'_blank','noopener,noreferrer')
  // #endif
  // #ifdef MP-WEIXIN
  uni.setClipboardData({data:url,success:()=>uni.showToast({title:'已复制链接，请在浏览器打开',icon:'none'})})
  // #endif
}
</script>
<style scoped>
.recipe-visual{margin:16rpx 0;padding:14rpx 16rpx;border:1px solid #dbe4d5;border-radius:17rpx;background:#fafcf7;color:#294735;overflow:hidden}
.rv-cover{display:block;width:100%;height:230rpx;background:#edf1e8;border-radius:12rpx}
.rv-caption{display:flex;flex-wrap:wrap;align-items:baseline;gap:4rpx 12rpx;margin-bottom:9rpx;line-height:1.4}
.rv-dish .rv-caption{margin-top:8rpx;margin-bottom:2rpx}.rv-eyebrow{font-size:24rpx;font-weight:700;color:#31553e}.rv-help,.rv-search-note,.rv-change{font-size:20rpx;color:#5b6c5e;line-height:1.45}
.rv-grid{display:flex;gap:10rpx}.rv-tile{flex:1;min-width:0;max-width:33.3333%;border-radius:10rpx;overflow:hidden;background:#edf2e8}.rv-thumb{display:block;width:100%;height:98rpx;background:#e9eee4}.rv-name{display:block;padding:5rpx 7rpx;color:#36523c;line-height:1.35;text-align:center;font-size:21rpx}
.rv-process{padding:8rpx;box-sizing:border-box;background:#eff3ea}.rv-glyph{display:block;width:60rpx;height:40rpx}.rv-number,.rv-step,.rv-attribution,.rv-change{display:block}.rv-number{font-size:19rpx;font-weight:700;color:#426344;margin:5rpx 0}.rv-step{font-size:20rpx;line-height:1.45;word-break:break-word}
.rv-foot,.rv-credit-links{display:flex;flex-wrap:wrap;align-items:center;gap:4rpx 18rpx}.rv-foot{margin-top:5rpx}
.rv-link{margin:0;padding:5rpx 0;border:0;background:transparent;color:#365b43;font-size:21rpx;line-height:1.3;text-align:left}.rv-link::after{border:0}.rv-credits{margin:8rpx 0 2rpx;border-top:1px solid #d6dfd2}.rv-credit{padding-top:8rpx}.rv-attribution{font-size:21rpx;color:#385641}.rv-search-note{margin-top:3rpx}.rv-empty{font-size:22rpx;color:#69776a}.rv-compact .rv-cover{height:170rpx}
@media(min-width:768px){.rv-cover{height:170px}.rv-thumb{height:65px}.rv-glyph{width:44px;height:30px}.recipe-visual{max-width:640px}.rv-compact .rv-cover{height:125px}}
</style>