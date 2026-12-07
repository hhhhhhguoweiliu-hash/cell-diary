# BLOCKED — 需要用户或外部条件的问题

## BLOCK-20261207-WECHAT-30025606019 · OPEN

- 微信后台页面访问被站点安全策略拦截。需由管理员打开原记录「查看指引」，核实平台要求、涉及页面或消息、客服配置和第三方授权。生产部署、真机验收和复核待办理。

## BLOCK-20261118-WECHAT-REVIEW · OPEN
- 微信后台已有原处罚详情和申诉页，浏览器读取超时。需要后台管理员核对处罚范围、时限和材料字段。CloudBase CLI 未能取得有效登录，微信开发者工具 CLI 初始化因本机权限受限。生产旧接口、分享图片权限、开发版上传及复核状态尚待确认。

> **2026-09-19 当前状态校正**：PR #55 已合并，默认 Web/小程序云函数 AI 路由已有服务端计费；旧模型组依用户要求仍启用。PR #56 已合并，社区已上线。旧章节的“PR55 冻结/计费尚未部署/等待关闭旧模型才能合并”是历史记录，不是当前执行指令。详见 `docs/RELEASE_AUDIT_2026-09-19.md`（在 docs 内引用时使用同目录文件）。


用途：夜班遇到不能安全自行决定的问题时写这里，然后继续其他 `READY` 任务。

## BLOCK-WEB-PREVIEW — PR #52 远端预览验收
- 状态：NEEDS_HUMAN_WHEN_RELEASING
- 关联任务：TASK-WEB-002
- 本地真实 TIFF 全流程和 CI 已通过，Vercel Preview 部署成功；实际浏览器访问跳转 Vercel 登录，不能视为远端业务已验证。
- 已尝试：隔离浏览器访问、Vercel 连接器临时访问链接（失败）、部署查询（404）。未关闭保护，未上传私人样本。
- 需要用户：使用项目所属 Vercel 账号打开 PR #52 的 Preview；或授权当前连接访问正确项目。此步骤不要求付费。
- 生产合并仍待确认；预览与正式域名的本地数据隔离，切换前导出备份，不能承诺跨域自动迁移。

## BLOCK-001 — Web 扫码登录 / CloudBase 套餐限制
- 范围：Web / Identity
- 状态：PARKED
- 现象：Web 扫码登录 PR #13 已完成一部分代码与联调准备，但当前 CloudBase 套餐不支持所需 HTTP Gateway 跨域域名配置。
- 当前决定：冻结 PR #13，不合并、不继续消耗开发时间。
- 解除条件：用户明确决定恢复，并具备相应套餐/配置条件。
- Night Shift 行为：跳过。

## BLOCK-002 — syncDiary 正式云端部署确认
- 范围：Mini / CloudBase
- 状态：NEEDS_HUMAN_WHEN_RELEASING
- 事项：GitHub 合并不会自动等价于微信云函数已在目标 CloudBase 环境部署。正式发行前需要确认目标环境的 `cloudfunctions/syncDiary` 与 `main` 对应。
- Night Shift 可做：静态审计、测试、形成部署前检查清单。
- Night Shift 禁止：未经用户明确授权执行生产部署、修改付费配置或处理凭证。

---

## 新阻塞写入格式

```md
### BLOCK-XXX — 标题
- 范围：
- 关联任务：TASK-ID
- 状态：OPEN | PARKED | RESOLVED | NEEDS_HUMAN_WHEN_RELEASING
- 问题：
- 已尝试：
- 为什么不能安全自行决定：
- 用户只需决定/执行：
- Night Shift 后续行为：跳过 / 可继续的安全子任务
```

规则：不要把普通技术困难轻易标记为“需要用户”。只有真正需要方向选择、外部账户、付款、凭证、生产权限、不可逆动作或物理设备验证时才进入这里。

### BLOCK-VPAY-055 — Local payment values and real payment acceptance
- Status: OPEN.
- Scope: PR #55 / feat/virtual-pay-live-fulfillment.
- Callback token injection and public challenge verified on 2026-09-14. Both functions previously had empty environment maps.
- Codex cannot inherit variables set only in another already-running PowerShell. Current process and user environment have no CD_VPAY_OFFER_ID / CD_VPAY_APP_KEY / CD_VPAY_PRODUCTS_JSON.
- User needs to run the Checkout stage in the shell containing these variables, or set them locally first. Never send their values to chat; never commit them.
- WeChat settings need the new locally protected token, JSON/plaintext, and xpay_goods_deliver_notify. The account owner must perform the real payment.
- Continue code/tests autonomously; do not claim real fulfillment or merge based on challenge alone.
#### BLOCK-VPAY-055 B64 retry
- RESOLVED for Checkout configuration: user ran repaired Checkout in original shell and reported PASS; independent cloud readback confirms B64 catalog, legacy JSON removal, enablement prerequisites and Active function.
- Remaining: actual WeChat paid order pending -> fulfilled, expected entitlement once, single ledger entry. Configuration success does not fulfill that acceptance; keep PR unmerged.
#### BLOCK-VPAY-055 invalid AppSecret (2026-09-15)
- Current cloud secret fails independent official WeChat credential validation with 40125. AppID/project and cloud environment match. Secret must be corrected for that mini-program; no code change can generate a valid secret.
- Local action: scripts/setup-virtual-pay.ps1 -Stage Session -ReadAppSecret. Hidden input, validate before write, no callback/product changes. Reply with PASS/error code only.
- aiAccount repair deployed; new quota frontend must be recompiled. Real payment and exactly-once acceptance remain pending; PR #55 unmerged.
### 2026-09-16 — AI credit enforcement release boundary
- Payment/AppSecret blocker RESOLVED by user-reported successful payment and live single-fulfillment ledger/wallet readback.
- Direct model group disable remains pending approval: cloudbase/hunyuan-exp/hunyuan-v3/hunyuan-image are still enabled. Automatic review rejected disabling the four environment-wide groups without explicit authorization. User approved only the separate one-time short TokenHub probe; it passed. Do not treat that as permission to disable groups.
- Recompile mini-program and verify one authenticated metered request, reported cost, and refreshed balance. Web Preview only; no production promotion or PR merge.

## 2026-09-18 — current release boundary supersedes old payment blockers
- PR #55 has merged; payment acceptance and alpha tag were completed in the prior stage. Do not reopen old AppSecret/Checkout blockers. User explicitly requests keeping old model entry points open.
- This iteration: code, cloud deployment, callback and community read checks complete. Human work remaining: accept the mini-program developer build on a real device, submit/release through WeChat if desired; recruit initial willing community participants and exercise judgment on reports. No credential paste requested.
- Vercel connector currently lists zero projects despite GitHub having successful deployments for cell-diary; use GitHub deployment evidence rather than claiming connector access.

## 当前外部确认项 — 2026-09-19
- 微信跨端 AI 权益售卖是否符合当前规则：等待官方答复，问题文本见发行核查报告。
- Web 社区主体/域名/接入所在地相关资质：需运营主体核实；未声称已经完成。
- 提醒定时器恢复：代码/模拟发送测试已完成，启用会实际向用户发送已订阅通知，等待本次明确授权。
- PR #13 仍 PARKED；旧模型保持开放是用户决定，不再列为 PR #55 的合并 blocker。

## 2026-09-20 当前审核边界
- 提醒恢复授权已收到，定时器已启用并独立回读 PASS，关闭此前等待授权项；实际收件仍需真机验收。
- 官方规则页与用户给的微信支付后台均被站点安全策略阻止，禁止换工具绕过。需要规则正文/PDF、iOS 开通状态和被拒版本截图（遮盖敏感信息）。没有证据证明 iOS 已开通或未开通。
- 任何后台协议签署、正式提审/发布均尚未执行。跨端 AI 权益与社区主体资质仍需官方/主体确认。

- PR #58 合并被自动审批明确拒绝：需用户确认合入 main 及触发微信开发版上传。代码、部署、CI 已完成，正式微信提审/发布不在请求中。不得通过替代 API 或间接执行绕过拒绝。

## 个人主体虚拟支付原文 — 2026-09-20
- 指定 person 指引访问被自动审批拒绝：该域名已受站点安全阻止，不能改浏览器/工具绕过。需要用户上传全文 PDF 或粘贴正文（含部署前检查清单）。登录授权不能解除此限制。
- 未读到官方清单，不能确定个人主体特定接入差异或完成官方验收；现有本地支付回归已通过，详见 docs/PERSON_VIRTUAL_PAYMENT_ACCEPTANCE.md。

## 2026-09-20 本地技能已可用
- 指引来源阻塞部分解除：用户安装并要求使用 personal-virtual-payment v1.0.2，本地全文已读，13项检查已落实。没有访问被阻止网页。
- 仍需新构建真机/丢回调恢复测试和后台账单核对；iOS 开通状态未知，未签协议。PR58 合并明确授权仍待收到。

## 2026-09-20 支付部署授权已解除
- 自动审批曾要求明确确认自动补发可能增加权益并通知平台；用户已回复“允许部署并启用自动补发”。两函数部署、callback 验证及 Timer/开关启用均已完成。
- 线上同一 Timer 入口检查1单、补发0单、失败0单；仍未观察真实已付丢回调订单的恢复及后台账单核对，不冒称整套真机验收完成。
- PR #58 合并及开发版上传的独立授权仍未收到；没有合并或上传，也没有正式提审发布。

## 2026-09-21 合并/上传授权已解除
- 用户回复“现在授权，你弄吧”，明确承接 PR #58 合并和微信开发版上传的待授权项。已合并为 1b040b2；原自动审批授权阻塞关闭。
- 开发版3.2.346上传、预览生成及主线 CI 均成功，合并/上传任务关闭。正式提审/发布及新构建的真机业务验收仍独立处理。

## 2026-09-21 后续状态
- 用户明确报告已在后台开通 Apple IAP，替代上文“开通状态未知”；尚无专门的 iPhone 成交/到账验收证据。
- 设置空白问题已由 PR59 / 3.2.347 修复。订单中心由 PR60 补齐，沿用 pages/quota/quota；不再把原“只显示最近一笔订单”作为未实施项。
- 跨端 AI 商品适用范围、后台隐私与服务类目实际填写仍未由官方核实；订单中心功能完成不表示这些事项已经通过平台审核。
