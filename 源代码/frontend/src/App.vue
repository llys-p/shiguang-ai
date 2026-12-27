<script>
export default {}
</script>
<style>
:root { --sg-cream:#fff6e9;--sg-card:#fffcf6;--sg-green:#5e8967;--sg-green-soft:#eaf1e5;--sg-text:#4b3a32;--sg-muted:#7d6b5c;--sg-radius:20rpx;--sg-fast:180ms;--sg-normal:260ms }
page {
  background: #fff6e9;
  color: #4b3a32;
  font-family: 'PingFang SC', 'Microsoft YaHei', sans-serif;
  font-size: 30rpx;
}
view,
text,
button {
  box-sizing: border-box;
}
.page {
  max-width: 760px;
  margin: 0 auto;
  padding: 38rpx 36rpx 72rpx;
}
.heading {
  font-family: Georgia, 'Songti SC', 'SimSun', serif;
  font-size: 60rpx;
  line-height: 1.2;
  font-weight: 700;
  letter-spacing: -2rpx;
  margin: 12rpx 0 24rpx;
}
.section {
  font-size: 36rpx;
  font-weight: 650;
  margin: 38rpx 0 16rpx;
}
.copy,
.meta,
.message {
  color: #7d6b5c;
  line-height: 1.65;
}
.meta {
  font-size: 25rpx;
}
.message {
  background: #f7e9d8;
  padding: 20rpx 24rpx;
  border-radius: 14rpx;
  margin: 22rpx 0;
}
.primary,
.secondary,
.chip,
.small {
  margin: 0;
  font: inherit;
  line-height: 1.45;
  border: 0;
}
button::after {
  border: 0;
}
.primary,
.secondary {
  padding: 24rpx 28rpx;
  border-radius: 16rpx;
  font-weight: 650;
  margin: 18rpx 0;
}
.primary {
  background: #aa5835;
  color: #fff;
}
.secondary {
  background: #f5e6d5;
  color: #4b3a32;
}
.small,
.chip {
  display: inline-block;
  background: #fffcf6;
  color: #4b3a32;
  padding: 13rpx 22rpx;
  border-radius: 40rpx;
  border: 1px solid #ead8c2;
  font-size: 27rpx;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
}
.picked {
  background: #aa5835;
  color: white;
  border-color: #aa5835;
}
.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 18rpx;
}
.card {
  display: block;
  background: #fffcf6;
  border: 1px solid #ead8c2;
  border-radius: 20rpx;
  padding: 26rpx;
  margin: 18rpx 0;
}
.title {
  font-size: 36rpx;
  font-weight: 650;
  margin: 0 0 8rpx;
}
.subline {
  border-bottom: 1px solid #ead8c2;
  padding: 18rpx 0;
  line-height: 1.55;
}
.accent {
  color: #a74b28;
  font-weight: 650;
}
.step {
  display: flex;
  gap: 20rpx;
  margin: 20rpx 0;
  line-height: 1.7;
}
.num {
  color: #a74b28;
  flex: none;
  font-weight: 700;
}

/* Keep navigation feedback brief so content stays responsive while switching tabs. */
.page,
.workbench {
  animation: screen-arrive 240ms cubic-bezier(.2, .72, .25, 1);
}
@keyframes screen-arrive {
  from { opacity: .84; transform: translateY(9px); }
  to { opacity: 1; transform: translateY(0); }
}

/* #ifdef H5 */
uni-tabbar .uni-tabbar__icon img {
  transform-origin: center bottom;
  transition: transform 200ms ease, filter 200ms ease;
}
uni-tabbar .uni-tabbar__icon img[src*="-selected.png"] {
  animation: tab-icon-settle 280ms cubic-bezier(.18, .78, .28, 1);
}
uni-tabbar .uni-tabbar__item:active .uni-tabbar__icon img {
  transform: scale(.9);
}
uni-tabbar .uni-tabbar__item:has(img[src*="-selected.png"]) .uni-tabbar__label {
  animation: tab-label-arrive 240ms ease-out;
}
@keyframes tab-icon-settle {
  0% { opacity: .65; transform: translateY(5px) scale(.88); }
  65% { opacity: 1; transform: translateY(-2px) scale(1.06); }
  100% { opacity: 1; transform: translateY(0) scale(1); }
}
@keyframes tab-label-arrive {
  from { opacity: .68; transform: translateY(3px); }
  to { opacity: 1; transform: translateY(0); }
}
@media (prefers-reduced-motion: reduce) {
  uni-tabbar .uni-tabbar__icon img,
  uni-tabbar .uni-tabbar__label {
    animation: none !important;
    transition: none !important;
  }
}
/* #endif */

@media (prefers-reduced-motion: reduce) {
  .page,
  .workbench {
    animation: none !important;
    transition: none !important;
  }
}


/* Daily journal surfaces */
.page.journal {
  padding: 24rpx 28rpx calc(235rpx + env(safe-area-inset-bottom));
  background: linear-gradient(160deg,#f6f2e3,transparent 760rpx),#faf7ef;
  --pine: #245741;
  --mint: #eaf2e4;
}
.journal .card, .journal .rows {
  background: #fffefa;
  border: 1px solid #eee9dc;
  border-radius: 32rpx;
  box-shadow: 0 9rpx 26rpx rgba(69,59,27,.045);
}
.journal .heading { font-size: 43rpx; color: #263f31; margin: 4rpx 0 24rpx; font-weight: 700 }
.journal .section { color: #273f31; font-size: 32rpx; line-height: 1.45 }
.journal .primary, .journal .small.picked { background: var(--pine); color: white }
.journal .primary,.journal .secondary { border-radius: 24rpx }
.journal .metric { font-variant-numeric: tabular-nums; color: var(--pine) }
.journal .small:not(.picked) { border-color: #e3e6da }
.journal .week-nav,.journal .nav { display:flex; justify-content: space-between; align-items:center; margin:0; gap:10rpx }
.journal .week-nav .small,.journal .nav .small { margin:0; padding:12rpx 23rpx; font-size:25rpx }
.journal .week-range,.journal .range { text-align:center; font-size:25rpx; font-weight:500; color:#62725e; margin:16rpx 0 }
.journal .cover { position:relative; overflow:hidden; border-radius:34rpx; color:white; background:radial-gradient(ellipse at top right,#507e55,#214f3e 75%); border:none }
.journal .cover .section,.journal .cover .metric { color:#fffef2 }
.journal .cover .meta { color:#e2efdc }

/* #ifdef H5 */
uni-page:has(input:focus, textarea:focus, [role="dialog"]) .dock-area { visibility:hidden }
/* #endif */
</style>
