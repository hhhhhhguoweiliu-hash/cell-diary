# 需要用户亲自完成的事项

> 这里只记录自动化 CI / Codex 无法替代的账号、真实硬件、正式发布或生产环境步骤。普通 Build/Test 已尽量自动完成。

## 1. 部署并验证 Web 微信扫码登录 `webAuth`

- 当前正式方向：**不再把 6 位连接码作为普通用户登录方式**。个人主体阶段采用：Web 生成显微日记小程序码 → 微信扫码 → 小程序内显式确认 → Web 获得该小程序 OPENID 对应的短期会话 → 读取同一用户云端 Cell / Record。
- 为什么不用当前 Open Platform / UnionID：当前小程序主体为个人，微信开放平台开发者资质认证不可由个人主体申请，因此现阶段不把“开放平台网站应用 + UnionID”作为发布阻塞。未来主体升级后仍可迁移到 UnionID / 多 Provider Identity Mapping。
- 已完成代码：PR #13 新增独立 `cloudfunctions/webAuth`、`pages/web-login/web-login`、Web 扫码登录 Gate、真实 Cell/Record/云端图片读取；未修改现有 `syncDiary` 生产记录逻辑。
- 你需要做什么：在微信开发者工具或 CloudBase 控制台部署 `cloudfunctions/webAuth`，并为它配置 HTTP 访问路径 `/webAuth`，沿用当前 CloudBase 网关域名。测试体验版时给云函数环境变量设置 `WEB_LOGIN_MINI_ENV=trial`；下一版小程序正式发布并包含 `pages/web-login/web-login` 后可改为 `release` 或使用默认值。
- 还需要：下一版小程序发布登录确认页后，用真实微信扫码验证“电脑生成码 → 小程序确认 → Web 自动登录 → 看到自己的 Cell/Record”。
- 安全边界：二维码不包含 Web session secret；challenge 5 分钟过期；手机端必须显式确认；Web session 30 天且可以退出撤销；不需要把 AppSecret 提交到 Git/Vercel。
- 当前 fallback：旧连接码代码保留为隐藏开发/灾备 fallback；正式 Web UI 不再依赖连接码。

## 2. 在真实 iPhone 上完成媒体与发布前验证

- 已经完成：GitHub macOS runner 使用 **Xcode 16.4** 完成 XcodeGen、iOS Simulator Build 和 Unit Tests，均已通过。因此不再需要用户仅为了“确认能不能编译”去找 Mac。
- 为什么仍需要人工：Simulator / CI 不能替代真实 Camera、Photos 权限、Share Sheet、签名、真机性能和 App Store/TestFlight 配置。
- 你具体要做什么：在有 Apple 开发环境时，用真实 iPhone 检查拍照、相册选择、图片预览/移除、Share Sheet，以及拒绝相机/相册权限后的错误状态。
- 在哪里做：一台 Mac/Xcode + 已授权测试的 iPhone；如果未来使用云端 Mac/TestFlight，也可按届时方案执行。
- 完成后开发下一步：根据真机日志和截图修复；补齐品牌 App Icon、最终 Bundle ID、Signing Team、Privacy Manifest 与发布配置。

## 3. 部署并验证 CloudBase `networkApi`

- 为什么需要人工：GitHub 代码和 CI 不会自动操作用户真实 CloudBase 环境；选择环境、部署函数和迁移真实数据都涉及账号与数据风险。
- 你具体要做什么：优先选择**非生产环境**部署 `networkApi`（不要替换 `syncDiary` / `webDiary`），运行只读探针；迁移脚本先执行默认 dry-run，核对计数与冲突。
- 真正 apply 的保护：只有在环境 ID 二次确认后才可运行 `--apply --confirm-env=<exact-env-id>`；生产环境迁移必须再次单独确认。
- 目的：`webAuth` 先解决“同一个微信用户 + Cell/Record 读取”；`networkApi` 再承接 Help / Lab / Protocol / ShareGrant 等统一业务 API 和未来稳定 `userId`。

## 4. Cell / Record 跨端写入策略

- 当前建议：**小程序继续作为 Cell / Record 主要写入端，Web 第一阶段读取同一 CloudBase 数据。**
- 原因：现有小程序是本地优先并向云端同步/备份，还没有完整 pull、revision、tombstone 与冲突合并；现在直接开放 Web/iOS Cell/Record 写入容易形成 split-brain。
- 真正双向同步前需要明确：revision/ETag、幂等写入、离线队列、pull checkpoint、并发冲突、删除/归档语义、图片同步与恢复责任。
- Help / Lab / Protocol 知识层可以先通过统一 API 独立推进。

## 5. 正式 Web 域名与隐私发布

- `web/` 已部署到 Vercel，当前域名为 `https://cell-diary.vercel.app`，GitHub `main` 已和 Vercel 自动部署打通。
- 在真实扫码登录和数据权限验收后，再决定自定义域名、隐私声明、数据使用说明、Analytics/Speed Insights 等正式发布配置。

## 6. 正式发布 iOS / TestFlight

- 为什么需要人工：需要 Apple Developer 账号、Signing Team、证书/Provisioning、App Store Connect、隐私信息与用户确认的品牌资产。
- 你具体要做什么：完成 Apple 开发者身份与 App 配置，确认正式 Bundle ID、App Icon、隐私声明、数据使用披露和测试范围。
- 完成后开发下一步：Archive → TestFlight 内测 → 真机反馈 → 再决定 App Store 提审。
- 当前状态：**代码已通过 Xcode 16.4 Simulator Build + Unit Tests，但尚未进行正式签名/TestFlight。**

## 未来身份升级

当前个人主体阶段：

```text
微信扫码 Web
   ↓
显微日记小程序确认
   ↓
Mini OPENID
   ↓
显微日记 Web Session
   ↓
同一份 CloudBase 数据
```

未来如果主体升级并具备微信开放平台资质，再迁移为：

```text
WeChat UnionID / Apple / Google / Email
                ↓
         internal userId
                ↓
        Mini / Web / iOS
```

因此当前方案不是把产品永久锁死在 OPENID，而是一个符合个人主体限制、同时保持未来可迁移性的正式桥接方案。
