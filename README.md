# 食光 AI · 小组共享版

本仓库包含可直接在 Windows x64 电脑上运行的本地预览、当前前后端源码，以及答辩和实验报告材料。

## 快速启动

1. 在 Windows 上准备 **Git 和 Git LFS**，打开 PowerShell 执行：

   ```powershell
   git lfs install
   git clone --branch codex/full-audit-sprint https://github.com/llys-p/shiguang-ai.git
   cd shiguang-ai
   git lfs pull
   ```

2. 双击 [`启动食光AI.cmd`](启动食光AI.cmd)。浏览器会自动打开本机地址。
3. 结束时双击 [`停止食光AI.cmd`](停止食光AI.cmd)。

GitHub 的 **Code → Download ZIP** 默认只包含大文件指针，缺少运行所需的 Java 和后端程序；请按上面的克隆步骤获取完整文件。

不需要预装 Java、Maven、Node.js 或 MySQL。详细说明见 [`使用说明.md`](使用说明.md)。

AI 工作台可以不填 Key 使用规则建议。要启用 DeepSeek，在页面底部 **我的 → API 设置** 输入自己的 Key。密钥只保存在当前设备，不在仓库中。当前网页是本地预览，微信真机需要 AppID 与可访问的后端地址。

当前版本的六个底部入口为「今日、计划、美食广场、AI智能推荐、冰箱、我的」。美食广场可搜索菜谱并加入计划，多人聚餐可生成整桌菜单与合并采购清单。冰箱和饮食记录页都可拍照生成可修改的草案；核对后可选择放入冰箱或记入饮食记录。

当前代码、数据库关系、接口、真实数据边界和回归结果见 [全项目冲刺审计与交付](docs/冲刺审计与交付.md)。本地 35 道内置菜谱均有配图；营养仅在资料完整时显示估算值。

源码在 [`源代码`](源代码)，课程材料在 [`项目材料`](项目材料)。
