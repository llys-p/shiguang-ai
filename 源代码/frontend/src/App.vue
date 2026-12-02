<script>
export default {}
</script>
<style>
page {
  background: #f7f4eb;
  color: #243d32;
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
  color: #58695d;
  line-height: 1.65;
}
.meta {
  font-size: 25rpx;
}
.message {
  background: #efeadd;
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
  background: #285840;
  color: #fff;
}
.secondary {
  background: #e4e9dd;
  color: #254c38;
}
.small,
.chip {
  display: inline-block;
  background: #fffdf6;
  color: #354d3e;
  padding: 13rpx 22rpx;
  border-radius: 40rpx;
  border: 1px solid #d8dece;
  font-size: 27rpx;
}
.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 12rpx;
}
.picked {
  background: #315c44;
  color: white;
  border-color: #315c44;
}
.row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 18rpx;
}
.card {
  display: block;
  background: #fffdf6;
  border: 1px solid #dedfcf;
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
  border-bottom: 1px solid #dde0d1;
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
</style>
