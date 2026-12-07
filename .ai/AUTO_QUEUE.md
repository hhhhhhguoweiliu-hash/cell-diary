# AUTO QUEUE — Codex 可执行任务队列

## TASK-20261207-WECHAT-30025606019 · BLOCKED

- 已完成源码审查与整改。待核对「查看指引」、后台配置和投诉线索，随后完成线上验收并按平台入口申请复核。见 `docs/WECHAT_VIOLATION_30025606019.md`。

## TASK-20261118-WECHAT-PERSONAL-DIARY · BLOCKED
- 代码整改已提交，发布结构和 13 个旧接口拦截测试通过。微信开发者工具已确认日记首页并保存截图。「我的」和个人观察记录页截图、关闭线上旧接口、核对旧分享文件访问、上传整改版和申请复核仍待完成。见 `docs/WECHAT_PERSONAL_DIARY_REVIEW_2026-11-18.md`。
- 用户要求恢复微信菜单分享。欢迎页配置好友转发和朋友圈，日记首页配置好友转发。真机核对两个页面的转发以及欢迎页的复制链接。

## TASK-20260921-ORDER-CENTER — DONE
- 用户要求补齐 pages/quota/quota 订单中心；代码/回归、服务端部署与微信真实订单读取/详情显示通过。PR60合并457f77d，全部CI通过，开发版3.2.348上传及预览成功。正式提审仍由用户操作，不作过审保证。

## TASK-20260921-SETTINGS-BLANK — DONE
- 修复开发版设置页空白：微信不支持将 version.json 作为运行模块，替换为构建生成 JS 模块；本地回归及微信模拟器显示通过。PR #59已合并8645628；全部CI通过，开发版3.2.347上传及手机预览成功。

> **2026-09-19 当前状态校正**：PR #55 已合并，默认 Web/小程序云函数 AI 路由已有服务端计费；旧模型组依用户要求仍启用。PR #56 已合并，社区已上线。旧章节的“PR55 冻结/计费尚未部署/等待关闭旧模型才能合并”是历史记录，不是当前执行指令。详见 `docs/RELEASE_AUDIT_2026-09-19.md`（在 docs 内引用时使用同目录文件）。


用途：这是 Codex 自动执行的**唯一正式任务池**之一。未经用户明确要求的 IDEA 不得直接放进这里。

## 状态定义

- `READY`：允许开始。
- `RUNNING`：上轮未完成，优先恢复。
- `BLOCKED`：需要用户/外部条件，先跳过。
- `DONE`：完成且已验证/提交。
- `CANCELLED`：用户取消。

## 选择规则

1. 先恢复最高优先级 `RUNNING`；
2. 没有 Running 时选择最高优先级 `READY`；
3. 同优先级按编号从小到大；
4. 遇到阻塞写入 `BLOCKED.md` 并继续下一项；
5. 队列为空时不要发明产品功能，改做“状态整理/发现问题但不擅自实现”，并把候选项写入 `IDEA_INBOX.md`。

---

## P0 — 当前小程序发行主线

### TASK-WEB-001 — 去开发者预置数据与免费备份恢复
- 状态：DONE
- 完成：2026-09-07 本地实现与验收完成；checkpoint 随本条提交，尚未 push/部署。
- 授权：2026-09-07 用户明确要求免费可用、数据连续、两端无开发者私人信息。
- 范围：清除生产默认开发身份，旧本地数据保留可导出；显微记录完整备份和非覆盖恢复；指定真实 TIFF 本地验证；不上传样本。
- 验证：Web lint/typecheck/tests/build，浏览器导入、保存刷新、备份恢复，生产隐私扫描。
- 结果：8 文件/17 tests 通过；真实 TIFF PNG 下载、独立上下文恢复、记录/图片/ID 精确往返和重复导入跳过通过；小程序发行守卫通过。

### TASK-WEB-002 — 真实记录管理与工作台整合
- 状态：BLOCKED
- 结果：代码/本地全流程完成，PR #52 已推送，bad57f9 全部 CI 通过、Preview Ready；远端业务验收受 Vercel 登录保护阻塞（BLOCK-WEB-PREVIEW）。不自动合并生产。
- 本轮授权：用户确认完成 GitHub 预览版和导入/查看/编辑/搜索/备份恢复闭环。已发现远端 main 更新到 ed05960，整合 PR #48–#50 的 Web 和 Android 成果，保留双方备份兼容。
- 范围：全部记录、详情/编辑、样本筛选与时间线；衔接既有 IndexedDB 数据，保留 ID 与可恢复性。

### TASK-WEB-003 — 免费文字/付费图片授权同步与 Web AI 权益
- 状态：READY
- 范围：先审计免费部署资源和身份路线；分别建模文字、图片、AI 授权，服务端权益校验及用量限制；用户不购买平台套餐。
- 不得：恢复冻结 PR #13、伪造支付成功、将前端开关当付费校验、自动上传测试样本、把已有云图片删掉来匹配套餐。
- 已发现：syncDiary quotaCheck 当前 allowed:true，registerImage 无权益/容量约束；尚未修复或部署，必须在收费/开放新图片云上传前处理。


### TASK-P0-004 — 隔离微信小程序上传源码根
- 状态：DONE
- 完成时间：2026-08-31
- 目标：修复微信开发者工具仍将仓库根目录素材计入上传包、导致源码体积 `13148KB > 2MB` 的问题。
- commit：`c524a01d719213a336f89ff554f27d750f4bd118`
- 结果：小程序运行时代码迁入 `miniprogram/`，并通过 `project.config.json` 的 `miniprogramRoot` 固定源码根；`marketing/`、文档、Web/iOS 和云函数依赖不再依赖易失效的 ignore 状态排除。
- 验证：发行守卫通过；隔离源码共 `369743` bytes（`361.1 KiB`）；41 个小程序 JS 与 3 个云函数入口语法检查通过；记录操作、存储升级、Help 分享守卫、Failure Diary 语义和云契约测试通过。
- 残留风险：未在本轮触发真实微信预览/上传，因为该动作会向微信发送源码；需要发布时再由用户明确确认。

### TASK-P0-001 — 发行基线一致性审计
- 状态：READY
- 目标：以 `main`、`docs/AUTONOMOUS_BUILD_STATUS.md`、`CHANGELOG.md` 和现有测试为准，检查当前小程序发行基线是否存在明显文档/代码/测试不一致。
- 允许：读代码、跑现有测试、补充/修正文档、修复明确且低风险的测试或配置错误。
- 禁止：生产部署、CloudBase 人工发布、恢复 PR #13、擅自新增产品功能。
- 完成条件：
  - 运行现有 Mini Program 相关检查；
  - 明确记录结果；
  - 将发现的真正阻塞写入 `BLOCKED.md`；
  - 稳定修改已 commit。

### TASK-P0-002 — syncDiary 契约静态检查
- 状态：READY
- 目标：检查 `cloudfunctions/syncDiary` 当前代码与 Growth / Help / Outcome / Lab Knowledge 现有数据语义是否存在明显不一致。
- 允许：静态检查、已有测试、补充非破坏性测试/文档、修复明确 bug。
- 禁止：部署云函数、迁移生产数据、改变长期身份模型。
- 完成条件：结论写入 `STATE.md`，发现需要人工部署/验证的项写入 `BLOCKED.md`。

### TASK-P0-003 — 发行前 TODO/FIXME 风险盘点
- 状态：READY
- 目标：扫描与小程序发行主流程相关的 TODO/FIXME/临时 fallback/明显 debug 痕迹，区分“必须发行前处理”和“可发行后处理”。
- 允许：删除确认无用且低风险的 debug 痕迹、补测试、修明显错误。
- 禁止：因为发现 TODO 就擅自重构大模块。
- 完成条件：高风险项进入队列或 `BLOCKED.md`；低优先候选进入 `IDEA_INBOX.md`。

## P1 — 稳定性与可恢复性

### TASK-P1-001 — AI 协作层自检
- 状态：READY
- 目标：检查 `AGENTS.md` 与 `.ai/` 文件是否自洽、链接存在、状态格式能支持下一轮 Codex 无上下文恢复。
- 允许：只修改 AI 协作文档。
- 完成条件：下一轮 Codex 可以仅通过仓库恢复当前工作。

### TASK-P1-002 — 测试覆盖缺口盘点
- 状态：READY
- 目标：针对当前发行范围（Cell Diary、Growth/Compare 分享、Help、Outcome、Lab、多操作/铺板、图片质量流程）盘点最明显的自动化测试缺口。
- 允许：补充明确、稳定、无需外部密钥的测试。
- 禁止：为了测试方便改变产品行为。
- 完成条件：补充的测试通过；无法自动化的人工验证项进入 `BLOCKED.md` 或 `STATE.md`。

---

## 夜班队列维护规则

- ChatGPT PM 可以在用户确认后继续补充本文件，目标是长期保持足够的 `READY` 工作库存。
- Codex 可以把一个大任务拆成子任务，但不得借拆分扩大原始任务范围。
- Codex 可以新增“明确 bug 修复/测试修复”任务，但若涉及产品方向变化，应先进入 `IDEA_INBOX.md`。
- 每个任务完成后写：完成时间、commit SHA、测试、残留风险，并改成 `DONE`。

## 历史执行记录（下列 09-14 至 09-18 checkpoint 已由最新交付状态覆盖）

### TASK-VPAY-055 — DONE · Windows CLI setup and live fulfillment
- Status: BLOCKED (remaining local payment credentials / WeChat settings / real payment).
- Authorized: user 2026-09-14 request to continue PR #55 without merging.
- Completed: CLI-compatible scripts/docs, fresh token injection, live challenge and invalid signature rejection, local callback replay tests.
- Remaining: configure local OfferID/AppKey/products after challenge; save WeChat push page; authorize and verify one real payment and duplicate-notification behavior.
- Do not merge until the user's requested real-payment acceptance passes.
#### TASK-VPAY-055 B64 follow-up
- B64 code/tests/docs done and aiAccount deployed. User original-shell Checkout PASS; independent cloud validation and callback verification PASS. Configuration milestone DONE; real paid-order acceptance remains outstanding, do not merge.
#### TASK-VPAY-055 session repair (2026-09-15)
- Code/tests and aiAccount deployment done; callback unchanged and verified. BLOCKED for real purchase by externally invalid AppSecret (WeChat 40125), until user supplies valid credential locally via Session stage. Then real-device payment acceptance; no merge before acceptance.
### TASK-AI-CREDIT-ENFORCEMENT — DONE (2026-09-16; 09-19 verified)
- Authorized by user: complete server billing and exhausted-credit denial. Implementation and isolated tests complete; deploy/readback, legacy permission audit and device acceptance remain.

#### TASK-AI-CREDIT-ENFORCEMENT checkpoint
- Backend/source/tests/deployment/live isolated billing DONE. Remaining BLOCKED on explicit legacy-model disable approval and real-device recompile/acceptance. Do not merge PR #55 or promote Web production.

## TASK-20260918-RETENTION — DONE
User authorized: fix completed-record editing and refund replay; deliver bounded cross-user Web community and useful sharing; verify, commit and report genuine release blockers. Preserve privacy, free data access, current mini source root and old model access.

### TASK-20260918-RETENTION implementation checkpoint
- DONE locally and cloud: editing, recap, shared community, moderation bridge, refund replay safety; tests and synthetic browser workflow passed.
- Delivery in progress: PR/CI/deployment check; no real payment repeated and no production demo data seeded.

### TASK-20260918-RETENTION — DELIVERED
- PR #56 merged, all CI green; live community Web and backend verified; developer build 3.2.344 uploaded and QR generated. Real-device acceptance and WeChat formal publication remain owner actions.

## TASK-20260919-RELEASE-AUDIT — DONE (PR #57 merged ad2e56a)
- Scope: verify screenshot, version/package cleanup, community AI labels, reminder trigger audit and safe delivery guard, current-state documentation.
- Local regressions passed; cloud webDiary/reminderService deployed with unchanged environment. Timer activation requires pending explicit authorization for user notifications.
- No model group shutdown, no new payment, no production demo posts.

- Final delivery: production Web checked; developer build 3.2.345 uploaded; all main CI successful. Timer activation remains pending the explicit notification answer.

## TASK-20260920-WECHAT-REVIEW — BLOCKED (merge approval / owner verification)
- 用户授权修复拒审及其他审核问题、启用提醒。代码及本地测试完成；提醒定时器启用并回读 PASS。
- 代码提交并推送、syncDiary 部署和全部 PR CI 已完成。自动审批拒绝合并 #58，要求本次明确授权；当前未合并、未上传新开发版。规则全文、后台 iOS/版本/主体信息仍需用户提供证据。

## TASK-20260920-PERSON-VIRTUAL-PAYMENT — BLOCKED (guide required)
- 用户要求按指定个人主体指引完成接入并逐项验收文末清单。指引域名访问受明确安全阻止，需用户提供全文/PDF。
- 完成独立工作：四组现有支付回归 PASS、修正 Base64 配置文档、建立验收准备记录。未伪造官方清单或声称接入完成。

## TASK-20260920-PERSON-VIRTUAL-PAYMENT — RUNNING
- 用户安装技能并要求继续；已取得本地完整指引。资格用户确认、开发差异修复、本地回归和旧真单只读核对完成。下一步部署回读、逐项更新验收；#58 合并、IAP 开通/协议与真实新支付仍未执行。

## TASK-20260920-PERSON-VIRTUAL-PAYMENT — DEPLOYED / OWNER ACCEPTANCE PENDING
- 部署及自动补发获明确授权并完成；Active、回调 challenge/签名/XML、Timer 关闭保护/启用回读均 PASS；首次指定 Timer 入口检查1单/补发0单/失败0单。
- 代码16018fd + GET空body修复c62190a；13项部署前清单逐项记录完成，完整业务验收未完成。
- 后续：取得 #58 合并/开发版上传授权后，真机新支付、重复通知仅到账一次、丢回调补发及账单核对。iOS可选开通及协议由主体确认；正式发布独立处理。

## TASK-20260921-MERGE-UPLOAD-58 — DONE
- 用户明确授权合并/上传开发版；#58 已合并 1b040b2。上传 run 35524510481 成功，版本3.2.346；预览 run 35524510475 成功；合并后全部 CI 成功。
- 仅交付开发版；真实新支付/到账一次/补发与账单验收、iOS后台确认、正式发布仍由主体完成。
