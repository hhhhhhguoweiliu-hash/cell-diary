# 需要用户亲自完成的事项

> 这里只记录自动化 CI / Codex 无法替代的账号、真实硬件、正式发布或生产环境步骤。普通 Build/Test 已尽量自动完成。

## 1. 在真实 iPhone 上完成媒体与发布前验证

- 已经完成：GitHub macOS runner 使用 **Xcode 16.4** 完成 XcodeGen、iOS Simulator Build 和 Unit Tests，均已通过。因此不再需要用户仅为了“确认能不能编译”去找 Mac。
- 为什么仍需要人工：Simulator / CI 不能替代真实 Camera、Photos 权限、Share Sheet、签名、真机性能和 App Store/TestFlight 配置。
- 你具体要做什么：在有 Apple 开发环境时，用真实 iPhone 检查拍照、相册选择、图片预览/移除、Share Sheet，以及拒绝相机/相册权限后的错误状态。
- 在哪里做：一台 Mac/Xcode + 已授权测试的 iPhone；如果未来使用云端 Mac/TestFlight，也可按届时方案执行。
- 完成后 Codex 下一步做什么：根据真机日志和截图修复；补齐品牌 App Icon、最终 Bundle ID、Signing Team、Privacy Manifest 与发布配置。
- 当前 fallback：iOS P0 已有可编译、可测试的 Mock-first 工程；不把 Simulator 通过等同于真机发布完成。

## 2. 配置正式微信统一登录

- 为什么需要人工：微信开放平台网站应用需要主体审核、AppID/AppSecret、回调域名验证和账号授权；Secret 必须由用户控制。
- 你具体要做什么：在微信开放平台创建或确认网站应用，完成主体/域名审核；在最终部署平台的 Secret 管理中录入 AppID/AppSecret（不要贴进聊天、代码或 Git）；记录获批回调 URL 与可用 UnionID 范围。
- 在哪里做：微信开放平台后台，以及最终服务端/托管平台 Secret 设置页。
- 完成后开发下一步：接通 OAuth 回调、AuthIdentity mapping 和内部稳定 `userId`，验证 Mini/Web/未来 iOS 归一账号。
- 当前 fallback：保留现有 6 位连接码作为 Beta/开发 fallback；Web/iOS 继续明确使用 mock / development session，不伪装正式微信登录。

## 3. 部署并验证 CloudBase `networkApi`

- 为什么需要人工：GitHub 代码和 CI 不会自动操作用户真实 CloudBase 环境；选择环境、部署函数和迁移真实数据都涉及账号与数据风险。
- 你具体要做什么：优先选择**非生产环境**，部署新增 `networkApi`（不要替换 `syncDiary` / `webDiary`），运行 `status` 与受保护 action 的只读探针。随后按 `scripts/migrations/README.md` 先执行默认 dry-run，核对计数与冲突。
- 真正 apply 的保护：只有在环境 ID 二次确认后才可运行 `--apply --confirm-env=<exact-env-id>`；生产环境迁移必须再次单独确认。
- 在哪里做：微信开发者工具 / 腾讯云 CloudBase 控制台或 CLI。
- 完成后开发下一步：把 Web/iOS live client 指向该非生产 endpoint，跑身份、权限、Help、Protocol、ShareGrant 与旧小程序兼容 E2E。
- 当前 fallback：Web/iOS 使用 mock 数据；现有小程序生产数据和旧云函数保持不动。

## 4. 决定并执行正式 Web 发布

- 为什么需要人工：正式生产发布、域名绑定、隐私声明和真实 Secret 会改变对外状态。
- 你具体要做什么：在真实 API/登录接通并验收后，确认发布平台、域名、隐私声明和环境变量，再授权 Preview / Production 部署。
- 在哪里做：Vercel / CloudBase Hosting 等最终平台与域名后台。
- 完成后开发下一步：检查 production build、路由、响应式、登录回调、ShareGrant、公开 Diary、API 错误与隐私范围。
- 当前 fallback：Next.js Web 已在 GitHub CI 完成 lint/typecheck/test/production build，可继续本地/Preview 开发。

## 5. 确认 Cell / Record 的跨端写入策略

- 为什么需要产品确认：现有小程序是本地优先并向云端同步/备份，但没有完整 pull、revision、tombstone 与冲突合并；现在直接开放 Web/iOS Cell/Record 写入会形成 split-brain。
- 需要决定：下一阶段是“小程序暂时保持主要写端”，还是正式投资三端双向同步。
- 如果选择双向同步，需要明确：revision/ETag、幂等写入、离线队列、pull checkpoint、并发编辑冲突、删除/归档语义、图片上传与数据恢复责任。
- 在哪里验证：只在非生产数据集和专门 E2E 中先验证，不直接拿首批用户生产数据试错。
- 完成后开发下一步：实现同步协议和冲突 UI，再开放目前明确 fail-closed 的 Cell/Record live write。
- 当前 fallback：`networkApi`、Web live 边界与 iOS live service 对 Cell/Record 保持只读或 `writeUnavailable`；Help / Protocol 知识层可以独立继续推进。

## 6. 正式发布 iOS / TestFlight

- 为什么需要人工：需要 Apple Developer 账号、Signing Team、证书/Provisioning、App Store Connect、隐私信息与用户确认的品牌资产。
- 你具体要做什么：完成 Apple 开发者身份与 App 配置，确认正式 Bundle ID、App Icon、隐私声明、数据使用披露和测试范围。
- 完成后开发下一步：Archive → TestFlight 内测 → 真机反馈 → 再决定 App Store 提审。
- 当前状态：**代码已通过 Xcode 16.4 Simulator Build + Unit Tests，但尚未进行正式签名/TestFlight。**
