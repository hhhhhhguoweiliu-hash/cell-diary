# STATE — 可恢复项目状态

## 2026-12-07 微信违规记录 30025606019 整改

- 微信通知显示涉嫌欺诈及两项客服能力永久受限。当前前端与云函数源码未发现相关客服接入。加入发布检查，保留微信原生意见反馈。
- 商品展示价统一由签名使用的整数分金额生成，拒绝无效金额，并补充订单与退款反馈指引。记录和复核说明见 `docs/WECHAT_VIOLATION_30025606019.md`。
- 「查看指引」详情、后台客服与第三方配置、云函数部署、微信发版及复核待核实。

## 2026-11-18 微信小程序个人记录版整改
- 根据微信通知移除小程序求助、课题组、翻车日记和用户内容分享。保留个人日记、统计、同账号授权同步、备份及官方反馈。Web / App 使用分开的服务路径；本分支集中整改微信小程序。
- `syncDiary` 拒绝旧客户端的 13 种互动动作。备份改为复制 CSV/JSON，个人图片仍可按本机记录查看。具体复核、证据和申诉说明见 `docs/WECHAT_PERSONAL_DIARY_REVIEW_2026-11-18.md`。
- 续跑复核：`7388140` 已提交。独立小程序源码为 423.8 KiB，发布结构、隐私和旧互动拦截、记录操作、历史数据迁移及权益规则复测通过。
- 已发现原处罚详情及申诉标签页，浏览器读取详情超时。微信开发者工具 CLI 仍无法写入其本机配置。线上部署、旧分享存储权限、开发版上传、真机和复核仍待完成。
- 微信开发者工具已导入整改项目。基础库 3.18.0 下载中断后，使用本机已有的 3.17.3 运行。首次切页超时，随后确认欢迎页和日记首页可显示，底部为「日记」「我的」。已保存日记首页的模拟器截图。「我的」和个人观察记录页仍待完成截图取证。
- 2026-12-07 增加小程序本身的微信转发。好友卡片固定打开欢迎页。朋友圈只在静态欢迎页开放，卡片使用内置封面及空查询参数。真机菜单及微信处罚范围仍待核对。

## 2026-09-21 订单中心补齐
- 用户要求补齐提审填写的订单中心，仍使用 pages/quota/quota。增加本人订单列表、稳定游标分页、历史商品/金额/权益/时间明细、状态刷新、订单号复制与官方反馈入口；不添加独立账号登录。
- 新增 aiAccount listOrders，从可信 OPENID 过滤；返回白名单字段，每页10条；客户端加载失败保留旧记录并提示，不冒充空列表；退款通知不冒充实际退款到账。
- 本地订单分页/隔离/异常/竞态、支付/session/幂等、JS运行时/结构回归通过。aiAccount已部署Active且全部环境保持，订单集合ADMINONLY，新增 owner_order_history 索引；无身份读取被拒绝。
- 微信模拟器真实读取本人历史订单成功，待确认与已到账列表、展开详情布局通过；未付款、未写测试订单、未修改权益。
- 实现7b562a2，PR60合并457f77d；合并前后全部CI通过。开发版 **3.2.348** 上传成功（run35527860653），预览成功（run35527860667）。后台订单中心填 pages/quota/quota，无参数；本地原仓库已同步。正式提审/发布仍未执行。

## 2026-09-21 设置页空白修复
- 用户报告3.2.346“数据与设置”整页空白。微信开发者工具日志复现 app.js 的 `module 'version.json.js' is not defined`；此前 Node 测试未覆盖微信 JS-only 模块解析。
- JSON 仅保留为构建版本清单；运行时统一使用生成的 version.js，覆盖 App、设置、额度、备份。CI 上传/预览同时生成 JSON/JS，版本保持一致。
- 新回归执行真实 App/Page 模块并使用 JS-only loader，验证启动、页面注册、设置 onShow、备份及已有记录保留。存储兼容、结构/隐私、支付 session 回归通过。
- 微信模拟器实际打开 pages/settings/settings，账户/同步/统计区域正常显示，版本模块错误不再出现；原本地项目也已同步并确认当前页为“数据与设置”，无数据清理。
- 修复提交74f451d，PR #59合并8645628。修正版开发版 **3.2.347** 上传成功（run35525595271），预览成功（run35525595260），PR及合并后全部CI通过。用户应使用此新版而非3.2.346；正式提审/发布未执行。

> **2026-09-21 当前状态**：用户明确授权合并 PR #58 和上传微信开发版。PR #58 已合并为 `1b040b21e77923aa3eedb16d988351ca5f0492b9`；合并前后全部检查通过，微信开发版 **3.2.346** 上传成功（run 35524510481），手机预览生成成功（run 35524510475）。下文“等待合并授权”仅为历史记录。正式微信提审/发布未执行，新构建真机业务验收仍待用户。

> **2026-09-19 当前状态校正**：PR #55 已合并，默认 Web/小程序云函数 AI 路由已有服务端计费；旧模型组依用户要求仍启用。PR #56 已合并，社区已上线。旧章节的“PR55 冻结/计费尚未部署/等待关闭旧模型才能合并”是历史记录，不是当前执行指令。详见 `docs/RELEASE_AUDIT_2026-09-19.md`（在 docs 内引用时使用同目录文件）。


> 最后更新：2026-09-19
> 本文件只保存“下一轮 AI 恢复工作所需的当前状态”。  
> 最新阶段交接：`docs/HANDOFF_2026-09-18.md`。若旧 handoff / 旧 STATE 与本文件冲突，以最新 handoff、当前 `main` 和线上验收结果为准。

## 当前基线

- 仓库：`hhhhhhguoweiliu-hash/cell-diary`
- 主线：`main`
- PR #55：已合并
- merge commit：`44dd81f5f5b555a945d014f4e8a0cbf4af5ba61a`
- PR #55 head：`8bf0605f268b5a37f12388789e31f5fa1b4826cf`
- tag：`v0.2.0-alpha-payment` → `44dd81f`
- 最新交接文档提交：`7b2c51434e40f02fa037faaecf297ae0bf11c74e`
- 小程序源码根固定：`miniprogram/`
- 用户协作偏好：低风险/可逆工程修改尽量直接推进；不要反复让用户重测已通过项目；付款、密钥、生产迁移、正式发布等高风险节点再要求人工介入。

## 现在已经跑通的核心商业闭环

### 1. 微信虚拟支付

正式商品：

- `AI_200`：¥3.90 → 200 paid AI credits
- `space_1gb_year`：¥9.90 → 1GB / 365 天
- `starter_bundle`：¥14.90 → 500 paid AI credits + 1GB / 365 天

支付应用 OfferID：`1450643571`

CloudBase：

- 环境：`cloud1-d7gshvnkrf026e713`
- `aiAccount`
- `virtualPayNotify`
- callback：`https://cloud1-d7gshvnkrf026e713-1473379473.ap-shanghai.app.tcloudbase.com/virtualPayNotify`
- 微信消息推送：JSON / 明文 / `xpay_goods_deliver_notify`

真实支付已经有成功审计：订单 fulfilled、匹配单条 fulfillment ledger、真实购买 credits 到钱包，未重复发放。

支付客户端 success 不能直接铸造权益；只有服务端受信回调把 pending → fulfilled 后才到账。

### 2. 服务端 AI credits

PR #55 最终版本已经完成：

- bonus / paid credits 分账；
- server-side reserve → model → settle；
- 失败 refund；
- bonus 优先消费；
- 余额为 0 后下一次请求拒绝；
- 并发不会超扣；
- duplicate settle/refund 幂等；
- capability 阻止客户端伪造服务端结算；
- 小程序显示“本次消耗 / 剩余额度”。

在线隔离测试不修改真实钱包；真实购买/赠送余额保持不受测试污染。

### 3. Windows / CloudBase 支付部署经验

不可回归：

- CloudBase CLI 3.8.1 不接受此前假设的 `--env` / `--env-mode`。
- `scripts/setup-virtual-pay.ps1` 使用安全的 environment merge/readback。
- 复杂商品 JSON 写 env 会失败；使用 `VIRTUAL_PAY_PRODUCTS_B64`。
- callback token 本机 Windows DPAPI 保存；不要打印。
- `wx-server-sdk` 的文档写入用 `.set({data: ...})`。
- AppSecret / AppKey / Token 永远不进 Git。

## 跨端 / Web AI 当前稳定状态

- 小程序 ↔ Web 已关联。
- 文字同步、图片同步、AI 分析、训练贡献分别授权。
- 图片空间是付费权益，但付费不自动等于同意上传。
- 小程序图片上传支持单图 / Record / 实验组 / 全选未上传。
- 云图进入原始 Cell / Record 展示；图库只做辅助索引。
- Web AI 支持本地图片 + 用户明确同步的云图 + 多图。
- Production Web AI 统一使用腾讯 TokenHub/DeepSeek Vision 路线；用户已明确“这块先不要动”，没有新 bug 不主动重构。
- TIFF 正式电脑入口：`https://cell-diary.vercel.app/microscopy-import`；原始 TIFF 不自动上传。

## 本会话 UI / 产品决策

- Web 左侧栏可收起。
- 大段说明改成弹窗/一次性提示，支持“不再提示”。
- 不要求用户每次分析单图都重复 checkbox 授权；保留明确选择图片并发送的动作。
- Web 不直接收费；数字商品由小程序虚拟支付承接。
- 训练/产品改进贡献需独立明确授权；质量审核通过后才能发 bonus credits；重复内容不能重复领奖；授权可撤回。

## 旧模型入口

不要把它重新当作 blocker。

Codex 曾询问是否关闭四个旧直连模型分组。用户决定：

- 保持开启；
- 不再重复 grep / 审计；
- 只有出现真实生产绕过计费 bug 才重新打开。

tag 说明已经明确记录这一决定。

## 本地 WeChat DevTools 已解决问题

合并后曾出现：

`WXML file not found: ./pages/quota/quota.wxml`

仓库实际四个 quota 页面文件完整、`app.json` 也正确。属于本地开发者工具缓存/项目状态问题，用户随后确认已解决。

不要再次把它当成源码缺失修。

## 稳定线不要乱动

- 微信下一步提醒核心闭环早已真机收到服务通知；除非新 bug，不重做。
- AI 保存回原 Record / Help Case 的自动化仍未开启；用户之前明确“先不要动”。
- 不破坏现有 Cell / Record 本地数据。
- 不自动上传原始 TIFF。
- 不恢复聊天文件式 TIFF 入口。
- Failure Diary 继续以 Outcome 为核心，不写 verified。
- 小程序源码根保持 `miniprogram/`。

## 安全收尾

本会话调试截图曾短暂显示过部分敏感支付/微信凭据。

下一阶段需要做一次安全轮换：

- 微信 AppSecret；
- 虚拟支付 AppKey（如平台允许安全轮换）；
- callback Token 如轮换，需同步微信后台并重新 challenge 验收。

任何 Secret / AppKey / Token 不写入 Git / Drive handoff。

## 当前优先级

没有必要继续“大改支付架构”。

下一轮优先：

1. `git pull origin main`，读取 `docs/HANDOFF_2026-09-18.md`。
2. 真机做一次普通 AI 请求，确认“本次消耗 / 剩余额度”显示与服务端一致。
3. 除非出现回归，不重复付费做支付验收。
4. 完成密钥轮换安全收尾。
5. 回到产品/运营：真实用户 AI 使用、云空间需求、付费转化、训练贡献质量。
6. 再根据真实数据决定下一版本，不先堆新功能。

## 下一轮读取顺序

1. `docs/HANDOFF_2026-09-18.md`
2. `.ai/STATE.md`
3. `AGENTS.md`
4. `docs/AI_CREDITS_PAYMENTS_CONTRIBUTIONS.md`
5. `docs/VIRTUAL_PAY_WINDOWS_SETUP.md`
6. `docs/CODEX_PROJECT_CONTEXT.md`
7. `docs/WEB_MICROSCOPY_IMPORT.md`
8. `CHANGELOG.md`

一句话：显微日记已经进入“可商业化 alpha”状态：跨端记录/云图 + 服务端 AI credits + 微信虚拟支付 + exactly-once 到账均已形成；下一步是轻回归、安全轮换和真实用户/付费验证，而不是继续重复修旧链路。

## 2026-09-18 — record editing, payment safety and community delivery
- Base refreshed to origin/main 5929f44; isolated branch feat/record-edit-community-growth. User authorizes implementing audit findings and reported record-editing friction; old model entry points remain enabled.
- Payment refund/delivery replay fixed locally using durable fulfillment evidence; new regression checks pass.
- Mini record editing reuses the existing form; original ID, entry time, media, cloud links and AI history preserved; stale/deleted edits fail safely. Tests and release guard pass.
- Web community and meaningful sharing implementation in progress; do not describe local-only posts as a live community. No new paid service purchased.

## 2026-09-18 — implementation acceptance checkpoint
- Record editing, last-operation lookup, local help/handoff recap and shared text community implemented on feat/record-edit-community-growth. Payment safety checkpoint: 62b006f.
- Full mini CI-equivalent regressions PASS. Community concurrency/ownership/moderation/withdrawal tests PASS. Browser synthetic two-account publish/reply, anonymous read, author withdrawal and 390px layout PASS; no synthetic production posts.
- virtualPayNotify and webDiary deployed; callback valid/invalid signature PASS; environments preserved except explicitly added community flag and protected WeChat moderation credentials. Four community collection ACLs ADMINONLY; live anonymous filters + denied anonymous publish PASS.
- Generic contentCheck invoke lacks WeChat OpenAPI context (-501001); official WeChat HTTP function bridge tested PASS and deployed. Existing mini contentCheck untouched. Old model access untouched.
- Next: GitHub PR checks and deployment readiness. Device acceptance and WeChat review/release require account owner. See docs/RECORD_EDIT_COMMUNITY_RELEASE.md.

## 2026-09-18 — delivered
- PR #56 merged as 3c45a9b (implementation commits 62b006f, 096b233), pushed. All PR and main CI checks green.
- Production Web deployment 6523197143 succeeded. https://cell-diary.vercel.app/community verified in browser and via its API: anonymous read succeeds, genuine empty community, no browser errors. Protected Preview is not used as public delivery.
- WeChat developer upload 35339129710 succeeded: version 3.2.344. Preview workflow 35339129662 succeeded; QR artifact generated. WeChat formal review/release not performed.
- Original C:/00000/mnt/data/CELL-DIARY-V02 main fast-forwarded to release; pre-existing untracked marketing files left intact.
- User-only next steps: real-device editing/recap acceptance, decide WeChat submission/release, initial willing community participation and judgment on reports. No unresolved credential request.

## 2026-09-19 发行核查修复

- 旧截图“PR55冻结/线上计费未部署”已由 GitHub、线上函数及无会话 HTTP 401 回读证伪；旧模型组依用户要求保留，历史直连面不能宣称全部已封闭。
- 统一版本来源与 CI 注入；无入口 AI 源文件保留但从微信包排除。
- 社区 AI 来源声明/公开标识/分享标识、AI 助手输出标识已实现并测试；webDiary 更新部署成功且保留全部环境变量。
- 模板已绑定、提醒函数已部署；真正缺少定时器。已部署定时入口校验和原子抢单修复，尚未启用发送，等待本次明确授权。
- 根目录误生成文件隔离可恢复，本地支付配置只允许当前 Windows 用户访问；不打印敏感值、不轮换正在工作的消息 Token。
- 详细证据、剩余主体/微信官方确认项见 `docs/RELEASE_AUDIT_2026-09-19.md`。

### 本次最终交付
- PR #57 merged `ad2e56a`，修复提交 `fd637c5`。
- 正式 Web 已更新且浏览器核验通过；微信开发版 3.2.345 上传成功，全部主线 CI 成功。
- 提醒定时器尚未启用，等待当前会话的明确发送授权；不要自行发送测试消息或对用户宣称已完成提醒送达验收。

## 2026-09-20 微信审核修复 checkpoint
- 当前分支 fix/wechat-review-20260920：支付失效状态与退款提示修复、服务端公开内容门禁、投诉/隐私入口完成，所有 scripts/test-*.js 与结构/隐私审计 PASS。
- 用户已明确同意恢复提醒；定时器启用且回读 PASS，替代上文等待授权状态。未声称真机送达。
- 官方规则全文与微信后台被站点安全策略阻止，未绕过。被拒版本和 iOS 开通状态未知，需要脱敏截图/规则 PDF。
- 详细范围、未核实项与真机步骤见 docs/WECHAT_REVIEW_2026-09-20.md。下一步提交、部署 syncDiary、PR/CI 验收。

### 2026-09-20 部署验收
- 提交 614e924 已推送，PR #58。syncDiary 部署/Active/环境变量保持/无身份写入拒绝均 PASS。
- 新公开内容门禁有身份真机验收仍待完成；普通管理调用缺少微信身份，不能伪造身份替代。

### 2026-09-20 合并边界
- PR #58 的代码/部署证据头 90e606c：validate、web、network-contract 与 Vercel 检查全部通过。
- 自动审批明确拒绝 gh pr merge 58（主线变更与可能触发开发版上传），要求本次合并明确授权。没有换工具绕过；已向用户询问，尚未合并或上传新开发版。
- 原始仓库仍在原 main，仅既有 untracked 营销素材；本次修复保存在独立工作树/远端分支。

## 2026-09-20 个人主体支付指引请求
- 用户指定个人主体 person 指引及文末部署前检查清单；原文未取得，浏览器访问被自动审批以域名站点安全限制明确拒绝。等待用户提供全文/PDF，不尝试其他抓取通道。
- 支付签名、B64/回调重放、session、额度扣费四组现有本地测试重新 PASS；仅为现有实现基线，不是官方逐项验收。修正文档的云端 Products JSON 旧表述。
- 未修改生产支付配置或重做付款，未合并 #58。见 docs/PERSON_VIRTUAL_PAYMENT_ACCEPTANCE.md。

## 2026-09-20 personal-virtual-payment 技能实施 checkpoint
- 已完整阅读用户安装技能 v1.0.2，13项清单写入 docs/PERSON_VIRTUAL_PAYMENT_ACCEPTANCE.md；不再以缺少本地指引为阻塞。用户确认个人/身份证/工具类目/认证备案满足。
- 实现正式 env=0、iOS >=8.0.68、XML/JSON 兼容、平台订单号事务去重、主动查单与发货确认重试、指定 Timer。原 callback 与 query 共用事务模块且 CI 验证相同。
- 全部本地脚本/结构/隐私审计 PASS；真实旧订单签名查单和金额/环境/商品B64校验 PASS（只读）。本轮尚待部署和真机/账单验收。

## 2026-09-20 个人支付生产部署验收
- 用户明确授权部署修复及每五分钟最多五笔自动补发，解除该项自动审批阻塞；不包含 PR 合并/开发版上传/正式发布。
- 16018fd 全部 PR CI 通过。两支付函数已部署/Active/环境保持；线上发现 GET 空 body 兼容问题，追加 c62190a 修复并回归通过，已重新部署回调。
- 线上 challenge、无效签名拒绝、XML 无业务事件响应 PASS；补发关闭 guard PASS；开关及五分钟 Timer 已启用并回读 PASS。
- 同一 Timer 入口线上执行 checked=1/fulfilled=0/failed=0，无额度增加；没有新付款/退款/提现。数据库三集合 ADMINONLY。
- 13项清单已更新。新构建真机完整支付、真实补发/账单、iOS 后台状态仍需验收；#58 合并/上传仍待明确授权。
