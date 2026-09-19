# 显微日记自主开发状态

> **2026-09-19 当前状态校正**：PR #55 已合并，默认 Web/小程序云函数 AI 路由已有服务端计费；旧模型组依用户要求仍启用。PR #56 已合并，社区已上线。旧章节的“PR55 冻结/计费尚未部署/等待关闭旧模型才能合并”是历史记录，不是当前执行指令。详见 `docs/RELEASE_AUDIT_2026-09-19.md`（在 docs 内引用时使用同目录文件）。


> 最后更新：2026-08-27
> 当前用途：`main` 的发行/恢复工作基线。

## 当前主线结论

显微日记当前不是三个独立产品，而是一个网络、三个入口：

- 微信小程序：低门槛记录、分享、求助、课题组记忆；
- Web：知识、Protocol、搜索、未来 AI；
- iOS：未来重度实验现场能力。

当前应优先发行并验证微信小程序，不继续扩 iOS，也不因 Web 统一登录暂停而阻塞小程序发行。

## 2026-08-27 主线整合

PR #14 `feat: finish selectable microscope image quality flow` 已合并到 `main`。

因此 `main` 现在同时包含：

- Growth Loop 0.1；
- Help Loop / Help Case / Outcome；
- Lab Knowledge V1；
- 有序多操作记录，例如 `传代 → 铺板`；
- 6 / 12 / 24 / 48 / 96 孔板、自定义规格、孔位、共享孔板编号、接种密度、每孔体积；
- 培养条件与实验分组语义分离；
- Help Case 分类扩展；
- 显微图片选择时由用户决定原图 / 压缩图；
- 图片本地优先；
- 手动云端上传时可直接上传当前图片或再次压缩后上传；
- Mini Program CI。

用户已实际测试图片质量选择流程，并认为当前体验可以发行。

## 图片策略（当前唯一有效定义）

1. 添加显微图片时，微信选择器允许 `original` / `compressed`。
2. 系统保存用户当时选择的版本，不自动上传云端。
3. Record 详情页手动上云时可：
   - 直接上传当前图片；
   - 临时生成约 80% quality 压缩副本后上传。
4. 云端二次压缩不会替换本机图片。
5. 旧记录不要求迁移图片质量字段。

详见 `docs/IMAGE_QUALITY_UPLOAD_FLOW.md`。

## Web / iOS 状态

### Web

- `web/` Next.js P0 已进入 `main`；
- ESLint / TypeScript / Vitest / production build 既有 CI 已通过；
- 正式站点：`https://cell-diary.vercel.app`；
- 当前正式 Web 仍主要是 Mock / 基础知识端，真实统一登录和完整生产数据同步未接通。

### iOS

- SwiftUI iOS 17 基础工程已进入 `main`；
- GitHub macOS 15 / Xcode 16.4 Simulator Build 已成功；
- Unit Tests 已通过；
- 真机 Camera / Photos、Signing、TestFlight、App Store 仍未验证；
- 当前不作为发行优先事项。

## Web 扫码登录：独立冻结线

PR #13 `feat: add WeChat mini-program scan login for Web` **保持 Open，不合并**。

已完成的扫码登录代码、CloudBase `webAuth` 部署和体验版联调准备仍保留在该分支。

当前暂停原因是 CloudBase 套餐不支持所需 HTTP Gateway 跨域域名配置，不是源码构建故障。

恢复说明已复制到主线：`docs/WEB_SCAN_LOGIN_PAUSED.md`。

本次微信小程序发行**不依赖 PR #13**。

## CloudBase 发行注意

GitHub 代码合并不会自动部署微信云函数。

当前小程序的 Lab / Help / Outcome 与相关结构化云同步依赖最新版：

`cloudfunctions/syncDiary`

正式发行前应确认当前 CloudBase 环境已部署与 `main` 对应的最新版 `syncDiary`。

不要为了本次发行部署或合并 PR #13 的扫码登录前端；`webAuth` 已部署也不影响本次小程序主流程。

## 当前验证证据

| 范围 | 状态 |
|---|---|
| Mini Program 图片质量选择 | 用户实际体验通过 |
| Mini Program CI | ✅ WXML/JSON、图片策略、多操作测试、JS syntax |
| Mini Program 上传源码根 | ✅ `miniprogram/` 独立隔离，并由 CI 检查原始源码小于 2 MiB |
| PR #14 | ✅ 已合并 `main` |
| Web Vercel | ✅ 已有 Production / Preview 构建基础 |
| Web / Network CI | ✅ 既有检查通过 |
| iOS Simulator Build | ✅ Xcode 16.4 |
| iOS Unit Tests | ✅ |
| PR #13 扫码登录 | ⏸ 主动暂停、未合并 |

## 当前发行目标

本轮微信小程序发行重点是：

- Cell Diary 连续记录；
- Growth / Compare 分享；
- Help Case、结构化回复、Outcome；
- Lab Knowledge；
- 多操作与铺板记录；
- 显微图片原图/压缩图自主选择；
- 本地优先、手动云端图片上传。

小程序发行版继续保持 AI UI 下线，既有 AI 代码保留。

## 发行后优先观察

### Growth

- 第一个 Cell 建立率；
- D2 / D7 连续记录；
- 成长 / 对比分享率；
- 分享 → `我也养这个` → 新 Cell 转化。

### Help

- Help Case 回复率；
- 回答是否减少补充实验背景的沟通；
- Outcome 回填率；
- 相似问题是否开始复用历史案例。

### Lab Knowledge

- 是否减少师兄师姐重复答疑；
- 是否出现后来成员主动查旧案例；
- 一个带教者是否会带动多名组员使用。

长期重点指标之一：

> 多少次旧回答避免了一次新的重复答疑？

## 恢复开发时的顺序

1. 以 `main` 为唯一小程序发行基线。
2. 阅读 `CHANGELOG.md`、本文件、`docs/IMAGE_QUALITY_UPLOAD_FLOW.md`、`docs/WEB_SCAN_LOGIN_PAUSED.md`。
3. 不重新实现已经进入主线的多操作、孔板或图片质量功能。
4. 不重新折腾 UnionID / 连接码 / Web 扫码登录，除非明确恢复 PR #13。
5. 优先基于真实用户反馈继续迭代 Growth / Help / Lab Knowledge。
