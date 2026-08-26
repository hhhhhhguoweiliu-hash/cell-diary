# 需要用户亲自完成的事项

> 这里只记录 Codex 无法替代的账号、硬件、正式发布或生产环境步骤。遇到这些事项不会停止其他本地开发。

## 1. 在 Mac/Xcode 上完成 iOS 最终验证

- 为什么需要人工：当前开发机是 Windows，无法运行 Xcode、iOS Simulator、签名和真实 Camera/Photos 权限流程。
- 你具体要做什么：在装有当前稳定版 Xcode 的 Mac 上拉取本分支，按 `ios/README.md` 打开工程，选择模拟器执行 Build/Test；再在真机检查拍照、相册选择、图片预览、Share Sheet 和权限拒绝后的错误状态。
- 在哪里做：Mac 的 Xcode、iOS Simulator 和一台已授权测试的 iPhone。
- 完成后 Codex 下一步做什么：根据编译错误、Swift warnings、测试日志和真机截图修复，并补记通过的 Xcode/iOS 版本。
- 当前 fallback：Windows 端继续完成 Swift 源码、共享模型、mock 数据、网络抽象和可读性/结构检查，但不把它宣称为已在 iOS 编译通过。
- 额外发布门槛：确认品牌 App Icon、Bundle ID、签名团队、Privacy Manifest 和相册/相机用途文案；当前工程故意不把空白 AppIcon 伪装为已完成资产。

## 2. 配置正式微信统一登录

- 为什么需要人工：微信开放平台网站应用需要主体审核、AppID/AppSecret、回调域名验证和账号授权；Secret 也必须由你控制。
- 你具体要做什么：在微信开放平台创建或确认网站应用，完成主体/域名审核；在部署平台的 Secret 管理中录入 AppID/AppSecret（不要贴进聊天、代码或 Git）；记录获批的回调 URL 与可用 UnionID 范围。
- 在哪里做：微信开放平台后台，以及最终选定的服务端/托管平台 Secret 设置页。
- 完成后 Codex 下一步做什么：接通 OAuth 回调、identity mapping 和内部 `userId`，验证 Mini/Web/iOS 合并账号与迁移 fallback。
- 当前 fallback：保留现有 6 位连接码作为 Beta/开发 fallback；新 Web/iOS 使用开发身份或 mock session，并明确标记非正式登录。

## 3. 部署并验证 CloudBase 兼容后端

- 为什么需要人工：代码提交不会自动部署云函数；登录 CloudBase 账号和选择生产环境涉及你的账户与真实用户数据。
- 你具体要做什么：先选择非生产环境，备份相关集合，部署新增 `networkApi`（不要替换 `syncDiary` / `webDiary`），运行 `status` 和受保护 action 的只读探针。随后按 `scripts/migrations/README.md` 先执行默认 dry-run，核对计数与冲突；只有在环境 ID 二次确认后才可使用 `--apply --confirm-env=<exact-env-id>`。生产环境仍需再次单独授权。
- 在哪里做：微信开发者工具 / 腾讯云 CloudBase 控制台或 CLI。
- 完成后 Codex 下一步做什么：读取你提供的脱敏部署日志和探针结果，完成线上 API、旧数据兼容和小程序回归验收。
- 当前 fallback：Web/iOS 本地使用 mock 数据；现有小程序生产数据与已部署云函数保持不动。

## 4. 决定并执行正式 Web 发布

- 为什么需要人工：正式生产发布和域名绑定会改变对外可访问状态，用户明确要求不得擅自进行。
- 你具体要做什么：本地验收 Web 后，确认发布平台、项目、域名、隐私声明和环境变量；再授权一次 Preview 或 Production 部署。不要把任何 Secret 提交到仓库。
- 在哪里做：Vercel/CloudBase 控制台及域名服务商。
- 完成后 Codex 下一步做什么：执行部署、检查构建日志、页面路由、响应式、分享链接权限、API 错误和公开页访问范围。
- 当前 fallback：本地开发服务器和 mock API 可继续完整测试，不影响代码推进。

## 5. 确认 Cell / Record 的跨端写入策略

- 为什么需要人工：现有小程序是本地优先、向云端备份，但没有可靠 pull/冲突合并；此时直接让 Web/iOS 写 Cell/Record 会形成 split-brain。
- 你具体要做什么：根据首批用户场景决定下一阶段是“小程序继续唯一写端”，还是投资双向同步；若选择双向同步，需要确认冲突规则、离线队列、删除/归档语义、媒体上传成本和数据恢复责任。
- 在哪里做：产品决策会议和一个非生产数据集；不要先在生产库试错。
- 完成后 Codex 下一步做什么：实现版本/修订号、幂等写入、pull checkpoint、冲突可视化和跨端 E2E 测试，再开放当前明确禁用的 Cell/Record 写入口。
- 当前 fallback：`networkApi`、Web live client 与 iOS live service 对 Cell/Record 保持只读或明确 `writeUnavailable`；Help/Protocol 知识层可独立推进。
