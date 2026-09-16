# STATE — 可恢复项目状态

> 最后更新：2026-09-07
> 本文件只保存“下一轮 AI 恢复工作所需的当前状态”。长期产品背景见 `docs/CODEX_PROJECT_CONTEXT.md`，阶段交接见 `docs/HANDOFF_2026-09-03.md`；若旧交接中的提醒模板信息与本文件冲突，以本文件和 `docs/WECHAT_NEXT_ACTION_REMINDERS.md` 为准。

## 当前基线

### 2026-09-07 Web 工作流整合（预览交付中）

- 当前分支 codex/web-local-data-foundation；已有 checkpoint d82d6b5。整合远端 main ed05960，保留 PR #48–#50 与 Android 新增功能，未合并到生产主线。
- 真实本机首页、样本名称归组、记录编辑/搜索/筛选、图片放大与双记录对比已实现；编辑保留记录 ID 和图片，过期标签页拒绝覆盖。兼容两种已存在的备份格式，重复跳过，冲突原子停止。
- 验证：11 文件 / 33 tests、lint、typecheck、生产 build 通过；云契约检查及 networkApi 16 tests、小程序发行守卫通过（490.1 KiB）。真实 TIFF 浏览器验证导入、编辑、筛选、对比、放大、首页跳转、跨标签页冲突、备份恢复及 390px 布局通过；截图重试中。
- 纠正下方旧快照：主线已有文字 AI/社区/Protocol UI，本轮保留；图片 AI、云同步和付费权益尚未交付。现有 AI API 的身份/配额保护，以及 syncDiary 图片额度检查仍需后续审计，不应据本轮本地测试宣称生产安全。
- GitHub PR #52 已创建并推送（实现提交 bad57f9）；该提交全部 CI 通过，Vercel Preview Ready。最终首页样式修正随本状态更新提交。
- 浏览器完整流程最终 PASS（含无外部请求断言）；截图超时通过激活被截图标签解决，并非产品下载/存储失败。
- 远端预览实际跳转 Vercel 登录。连接器无法创建临时访问链接，部署查询返回 404；未关闭保护、未调用线上 AI。需要用户使用项目所属 Vercel 账号打开 PR 中 Preview 完成远端验收；本地通过不等于远端业务验收。
- 不购买服务，不上传私人 TIFF，不自动合并生产。预览和正式域名各自隔离浏览器数据：换域名前须导出备份并恢复；未来付费尽量保持正式域名不变。

### 2026-09-07 本地完成：Web 免费基础与隐私清理

- 用户新确认的免费/付费/同步授权和开发者隐私边界见 DECISIONS.md 2026-09-07 条目。
- Web 生产初始化改为空工作台；不再预置开发者身份、Cell、课题组和案例。历史演示身份数据不展示但原文保留，可下载导出；未知版本拒绝覆盖。合成测试数据独立于生产初始化。
- 小程序演示改成明确虚构的样本，移除开发者研究语境的输入提示；不修改用户已有存储数据。
- TIFF 工作台新增免费完整备份/恢复（文字+预览+元信息，不含原文件）、单条备份、全部历史图片展开与下载。恢复在一个事务中写入：相同 ID/内容跳过，不同内容冲突整批停止；不覆盖旧记录。超过 20 张选择明确拒绝，不再静默截断。
- 用户指定 TIFF 已本地验收：3,150,620 bytes，1024×1024，单页，8-bit RGB。样本及截图/备份均未加入发布产物；仅在 Git 忽略的 .tools/web-qa 中保存本机验收证据。
- 验证：lint、typecheck、8 个测试文件/17 tests、生产 build 通过；小程序发行守卫通过，源码约 490.1 KiB。浏览器验证 TIFF 预览、PNG 下载、保存刷新、完整备份落盘、新上下文恢复、内容/ID/预览精确往返、重复导入跳过均通过；无外部网络请求。生产 JS/HTML/RSC 的已知私人标识扫描无命中。
- agent-browser 默认会话下载取消；独立 Playwright context acceptDownloads:true 已通过真实文件落盘验证，这是验证会话配置差异。
- 当前成果为本地 checkpoint，尚未 push/上线；线上旧版本不能视作已清理。
- 下一步 TASK-WEB-002：记录编辑/搜索/样本归组与真实首页整合；TASK-WEB-003：免费资源核验、独立同步授权、服务端空间权益和 AI 配额。
- 尚未实现：Web 云同步、支付/空间解锁、Web AI、旧演示数据中用户编辑的自动迁移。已有原始数据保留且可导出；不承诺绝对零丢失。
- 重要云端风险：syncDiary 图片 quotaCheck 仍无条件 allowed:true，registerImage 无容量/权益约束；本轮未部署/更改云函数，后续上线收费路径前必须封闭。服务端访问控制/线上历史数据未作生产审计。


- 仓库：`hhhhhhguoweiliu-hash/cell-diary`
- 主线：`main`
- 当前发行优先级：微信小程序真实用户稳定 + 电脑网页 TIFF 实验工作流验证。
- 用户协作偏好：需要改代码时优先直接操作 GitHub、开 PR、CI 绿后合并；不要默认切 Work，除非用户明确要求。

## 已确认主线状态

- Growth Loop、Help Case / Outcome、Lab Knowledge、多操作/铺板、翻车日记均已进入 `main`。
- 历史观察支持修改真实记录日期和时间。
- 微信上传包 `13148KB > 2MB` 问题已关闭：小程序源码固定在 `miniprogram/`，`project.config.json` 使用 `miniprogramRoot`。不要回退。
- Web 扫码登录 PR #13 继续冻结，不合并，除非用户明确恢复。

## 微信“下一步到点提醒”

### 已完成并真实验证

微信到点提醒链路已经在真机上真实跑通：

用户设置下一步 + 具体时间 → 点击开启提醒 → 微信一次性订阅授权 → 云端 Reminder → `reminder-every-5-min` 定时扫描 → 微信“服务通知”。

已确认：

- TAP gesture 问题已由 PR #35 修复；`wx.requestSubscribeMessage` 前不能有异步云调用。
- 模板 ID 大小写误写问题已修复。
- 提醒时间可在授权前选择。
- Reminder 创建会等待云端确认，不再 fire-and-forget。
- `developer / trial / formal` 会按当前小程序运行版本保存并用于发送。
- 云端定时触发器必须真实存在；仅有 `config.json` 不代表已经上传触发器。
- 用户已经实际收到微信“服务通知”，所以“是否能从微信主动提醒”这一核心闭环已验收通过。

### 当前模板（2026-09-03 切换）

为避免“责任人委派通知”的办公语义，当前新订阅模板改为：

- 标题：`待办事项提醒`
- 模板编号：`15788`
- 模板 ID：`ORW29UTQDRjKULCZu7d3zvVfQjNhkPhxi4SyBZV4tPM`
- `thing21` = 所属项目（Cell / 样本名称）
- `time11` = 提醒时间
- `thing1` = 待办内容（“请按计划完成本次细胞培养操作”）
- `thing20` = 任务名称（换液 / 传代 / 加药 / 观察拍照 / 其他）
- 配置版本：`4`

旧模板 `责任人委派通知`（ID `neGrOhtI2yPJLMVecO6Fsga1ktQdf9LvHn8Qj5vm-2Q`）只保留云端发送兼容，用于切换前已授权并创建的 pending Reminder；新订阅不再请求旧模板。

**当前只需做一次新模板烟雾测试：** 重新部署 `reminderService` 后，新建一条提醒，确认授权弹窗标题变成“待办事项提醒”，并确认服务通知内容字段正常。核心发送链路本身已经通过验收，不要重新设计。

详见 `docs/WECHAT_NEXT_ACTION_REMINDERS.md`。

## TIFF / 电脑显微图片最终方案

当前不要再尝试让个人主体微信小程序直接承担电脑 TIFF 导入。

真实验证结论：

- PC `wx.chooseMedia` 原生文件过滤器不包含 TIF/TIFF，JS 无法扩展。
- 当前 PC 微信不提供可用的 `wx.chooseExternalFile`。
- 禁止使用 `wx.chooseMessageFile` 作为图片入口，因为它会把工作流变成微信聊天/文件传输助手。
- PR #37 的小程序 `web-view` 内嵌导入被个人主体缺少业务域名能力卡住，已退出生产路径。

现阶段正式电脑入口：

`https://cell-diary.vercel.app/microscopy-import`

PR #38 将其改成独立网页工作流；PR #40 清理小程序中的 blocked web-view 路径。

网页当前：

- 从 Windows/macOS 文件夹直接选择 JPG/JPEG/PNG/GIF/WEBP/BMP/SVG/ICO/TIF/TIFF；
- TIFF 使用 UTIF 浏览器本地解码；
- 最多 20 张，单文件 80 MB，约 2500 万像素保护；
- 可填写细胞/样本名称、观察时间、操作、备注；
- 可下载 PNG 预览、导出 JSON；
- 记录与预览存在当前浏览器 IndexedDB；
- 原始科研文件不自动上传云端；
- 当前尚未和微信小程序 Cell / Record 自动同步，也不要求微信登录。

**尚待最终验收：** 用户还没有用真实实验室 TIFF 完整验证独立网页的新版本。当前真正剩余的 P0 是这项。

详见 `docs/WEB_MICROSCOPY_IMPORT.md`。

## 小程序图片与隐私当前边界

- 手机“添加图片”：`wx.chooseMedia` 系统相册。
- PC 微信小程序：只用客户端原生支持的普通图片选择。
- TIFF / 显微原图：走独立电脑网页。
- 小程序不再注册 microscopy web-view 导入页。
- 不使用 `wx.chooseMessageFile`。
- 当前仓库小程序隐私清单收敛为 4 项：摄像头、微信昵称/头像、相册（仅写入）、选中的照片或视频信息。
- “选中的文件”曾被用户提交微信后台审核，但主线现在已不需要；后续可清理旧声明，不得为了匹配声明重新引入聊天文件 API。
- 剪贴板只写入 (`wx.setClipboardData`)，不读取 (`wx.getClipboardData`)。

## 当前 P0

1. **独立网页 TIFF 真文件验收**：打开 `https://cell-diary.vercel.app/microscopy-import`，真实 TIFF 选择 → 预览 → 保存 → 刷新后记录仍在 → PNG 下载。
2. **提醒仅剩新模板烟雾测试**：确认“待办事项提醒”授权和服务通知显示正常；微信主动服务通知核心闭环已经验收通过。

TIFF 验收通过后再讨论网页与小程序统一账号、Cell/Record 同步；不要在验收前重新引入复杂登录。

## 当前 AI 协作与恢复顺序

下一轮建议读取：

1. `docs/HANDOFF_2026-09-03.md`
2. `.ai/STATE.md`
3. `AGENTS.md`
4. `docs/WECHAT_NEXT_ACTION_REMINDERS.md`
5. `docs/WEB_MICROSCOPY_IMPORT.md`
6. `docs/WECHAT_PRIVACY_DECLARATIONS.md`
7. `docs/MINIPROGRAM_SOURCE_LAYOUT.md`
8. `docs/CODEX_PROJECT_CONTEXT.md`
9. `CHANGELOG.md`

然后确认 `main` 最新提交再开始工作。

## 不可回归

- 不破坏现有 Cell / Record 本地数据。
- 不随意 `reset --hard` / `stash pop`。
- 不恢复 PR #13，除非用户明确要求。
- 不让 TIFF 依赖微信聊天文件。
- 不把个人主体小程序 `web-view` 当当前生产路径。
- 不自动上传原始 TIFF；未来云归档必须显式授权。
- 不把网页 IndexedDB 宣传为云备份。
- 不把同行判断当 Ground Truth。
- 小程序源码根保持 `miniprogram/`。

## 2026-09-14 — PR #55 Windows virtual-payment callback

- Actual checkout: C:\00000\mnt\data\CELL-DIARY-V02; branch feat/virtual-pay-live-fulfillment. Base observed: 2dbf691; PR #55 OPEN, not merged. Older Web state above is not the current branch.
- Installed CLI help confirmed 3.8.1 lacks --env/--env-mode. Source confirms --yes selects overwrite. Legacy local JSON had UTF-8 BOM; decoded JSON parses.
- setup now uses fn detail --json -> complete environment merge -> owner-only temporary BOM-free JSON -> config update fn --config-file --yes -> full readback. Failed reads abort. Raw CLI output suppressed. CLI pinned to 3.8.1, deployment/login opt-in.
- LIVE VERIFIED: a freshly generated token replaced the old exposed token; virtualPayNotify readback matched; public GET challenge returned exact echo; invalid signature returned HTTP 401. Token stored only under ignored .tools/virtual-pay/message-token.dpapi using Windows DPAPI. No payment/database mutation by challenge probes.
- Before injection, both virtualPayNotify and aiAccount environment maps were empty. Current Codex process/user environment lacks CD_VPAY_OFFER_ID / APP_KEY / PRODUCTS_JSON / WECHAT_APP_SECRET. No AppKey guessed or recovered from screenshots. Checkout was NOT enabled.
- Catalog validation requires exact AI_200, space_1gb_year, starter_bundle; bundle grants 500 credits + 1073741824 bytes / 365 days. Existing documentation price examples still require comparison with published WeChat prices.
- Tests: setup merge/fail-closed/catalog checks; actual callback handler against isolated transaction adapter proves sequential replay does not double grant bundle; existing signing test, entitlement policy guard, mini release guard and PowerShell parser PASS. This does not prove live paid-order/concurrent callback acceptance.
- Next: in user's existing PowerShell with local payment variables, run scripts/setup-virtual-pay.ps1 -Stage Checkout. Use -Stage Verify -CopyToken to paste token directly into WeChat JSON/plaintext message push. URL and instructions: docs/VIRTUAL_PAY_WINDOWS_SETUP.md.
- Keep PR unmerged until real pending -> fulfilled -> expected entitlement once + one ledger entry acceptance. No real payment performed this turn.
### 2026-09-14 — PR #55 Base64 catalog follow-up
- User isolated config updates: disable / offer / env PASS; products FAIL. Checkout now validates local CD_VPAY_PRODUCTS_JSON, writes only VIRTUAL_PAY_PRODUCTS_B64 (UTF-8 Base64), and removes the legacy cloud JSON key from the merged environment map.
- aiAccount prefers B64, decodes UTF-8 and parses JSON. Absent/empty B64 permits legacy JSON fallback; malformed B64 or decoded JSON fails closed. No secret or product environment values logged.
- Tests PASS: Chinese catalog roundtrip, B64 precedence, legacy fallback, malformed payload rejection, legacy key removal with unrelated fields preserved, existing signing and callback replay, entitlement policy.
- Updated aiAccount deployed successfully. The first Codex-process retry lacked local inputs; the user then ran Checkout in the original PowerShell and explicitly reported PASS. Independent live readback confirmed valid UTF-8 B64 catalog, no legacy JSON key, enabled checkout with required signing fields present, and aiAccount Active. No values were printed.
- Callback challenge and invalid-signature rejection reverified PASS. Code commit ac67784 pushed; all PR checks for that commit passed. Checkout configuration acceptance is complete. PR remains unmerged; real pending -> fulfilled -> exactly-once payment acceptance still outstanding.
### 2026-09-15 — PR #55 session exchange repair
- Starting checkout 7b4b83c already contains wx-server-sdk {data:order} and safe quota UI fixes; preserved both.
- Root cause confirmed independently: official WeChat stable_token call with existing cloud AppID/AppSecret returned 40125 (no login code used). AppID matches project, namespace matches cloud.init; secret has no outer whitespace and is not the payment AppKey. Actual valid AppSecret remains required.
- Removed dual-provider exchange. Each fresh wx.login code is exchanged once via REST; trusted cloud APPID/configured/client AppID and returned OPENID are checked. Expected errors are returned as fixed business codes rather than uncaught -504002; logs contain only safe lengths/hashes and numeric codes.
- Added Session stage with hidden local AppSecret input, official credential validation before writing, and complete environment readback. No callback/product values changed. User was asked to run -Stage Session -ReadAppSecret locally; no secret requested in chat.
- aiAccount deployment PASS; existing callback challenge and invalid-signature rejection PASS. virtualPayNotify code and exactly-once logic unchanged.
- Tests PASS: session success/errors, one provider/request, identity mismatch/missing identity, no raw secret/code/session in logs, pending order write, fresh front-end login, concurrent tap guard, no payment after failed login, existing signing/B64/callback replay/policy tests and mini release guard. PowerShell syntax PASS.
- Remaining: valid AppSecret verification and one real device payment pending -> fulfilled -> exactly one grant/ledger. New quota page requires recompile/device preview. PR stays unmerged.
### 2026-09-15 — payment credit enforcement audit
- User reported a real payment succeeded. Read-only cloud audit confirmed fulfilled order, one matching fulfillment ledger entry, and real paid wallet credit. Private balances/order identifiers remain in local audit report, not Git.
- Enforcement NOT accepted: deployed webDiary code lacks reserveAiCredits/AI_CREDIT_EXHAUSTED; deployed analyzeMicroscope reaches model without a wallet read (reproduced with isolated synthetic model/file mocks); mini text AI calls CloudBase model directly without wallet service.
- Local webDiary has reserveCost/reservedCost identifier mismatch: zero wallet blocks as intended, positive-wallet reservation throws ReferenceError and rolls back. Reproduced with isolated transactions. Do not blindly deploy current webDiary as a fix.
- Audit only: no real AI call, no live balance mutation, no business deployment. Next implementation must unify server-side billing and verify exhaustion/concurrency/refund/settlement on isolated data. PR #55 remains unmerged.
### 2026-09-16 — AI credit enforcement implementation
- User authorized completing enforcement after confirming a successful payment. Shared transaction billing now gates mini text/image and Web requests; settlement capabilities prevent client settlement of server-owned charges. Sync writes no longer overwrite concurrently changed wallets. Payment callback unchanged.
- Synthetic billing/model-gate tests and payment/session/policy regressions PASS. Live deployment and legacy direct-AI permission closure remain in progress; do not claim production acceptance or merge PR #55.

### 2026-09-16 — deployed billing acceptance
- Implementation checkpoints 2cbebdb and 8459450 pushed to PR #55; PR remains OPEN/unmerged.
- Three functions deployed/read back; existing credentials preserved, live runtime Nodejs16.13 retained by CLI, timeout 120/30/30. No callback code modified.
- Online isolated database test PASS: spend to zero -> reject next reservation; concurrent last balance, duplicate settlement/refund, capability rejection and exact ledger counts. Test-only rows cleaned and absence verified. Real purchased/bonus wallet and single fulfillment ledger unchanged.
- Seven wallet/payment/session collections set ADMINONLY and read back. New mini handler rejects missing trusted identity. Authorized 16-token maximum synthetic provider probe PASS.
- Local payment/config/session/callback/policy/mini checks PASS; Web typecheck/lint, 40 tests and build PASS. Initial PR CI/Preview PASS; final checkpoint checked separately.
- Still gated: explicit approval to disable four legacy direct model groups (automatic approval rejected global change); user has authorized ONLY short TokenHub test so far. Device recompile/new AI request remains required; Web production not promoted. Do not report legacy bypass fully closed.
