# DECISIONS — 已确认决定

## 2026-11-18 · 微信小程序个人记录版
- 按用户要求和本次微信通知，个人主体小程序移除用户内容分享、互动求助、课题组与翻车日记。备份保留复制功能，旧服务数据保留以供按权限管理。

## 2026-09-07 — 免费使用、空间权益与数据连续性（用户明确确认）

- 当前不购买或升级平台套餐；先允许用户免费使用本地工作流，盈利后再扩容。
- 文字云同步对用户免费，但必须明确同意；免费不代表服务端无限容量，具体免费资源上限需上线前核验。
- 图片云同步需要有效空间额度并明确同意；文字授权不包含图片授权，购买空间不等于授权同步。
- Web 承载后续 AI 识图，小程序发行版仍不启用 AI 识图。按用户决定，Web AI 作为空间套餐权益；电脑本地选图/预览免费且不占云空间，实际上传才占空间。AI 推理授权和用量限制独立于空间额度，具体定价/额度未定。
- 原图、预览、文字、AI 结果分别建模；不得把本地导入自动转换为云上传或 AI 请求。同步授权不等于模型训练授权。
- 免费到付费升级只改变权益，不更换用户身份、记录 ID、已有存储键；迁移必须可回滚、可验证，保留原数据；停止续费/额度不足不自动删除既有记录或图片。
- 免费备份导出与恢复是基础能力，不得付费后才允许取回自己的数据。不得承诺浏览器数据绝对不会因清理/设备损坏丢失。
- 小程序/Web 不向用户预置或展示开发者姓名、私人细胞、实验组、私人图片及相关资料。测试样本只能本地验收，不打包发布。
- 先推进隐私隔离、免费备份恢复、真实 TIFF 验证；随后完善记录列表/详情/编辑、真实工作台整合，再实现双端授权同步和服务端空间权益。


用途：保存已经明确拍板、后续 AI 不应反复追问或擅自推翻的决定。

## 产品决定

### DEC-001 — 一个网络，三个入口
- 决定：显微日记不是三个独立产品，而是同一用户身份和知识网络的三个入口。
- Mini：轻量记录、分享、求助、增长。
- Web：知识、Protocol、搜索、未来 AI。
- iOS：未来重度实验现场能力。
- 状态：ACTIVE
- 依据：`docs/CODEX_PROJECT_CONTEXT.md`、`docs/AUTONOMOUS_BUILD_STATUS.md`

### DEC-002 — 当前优先小程序发行与真实验证
- 决定：当前开发主线优先保证微信小程序发行和首批真实用户验证，不继续用 Web/iOS 长期工作阻塞发行。
- 状态：ACTIVE

### DEC-003 — 小程序发行版 AI UI 暂时下线
- 决定：既有 AI 代码可保留，但当前小程序发行版 UI 暂时不展示 AI。
- 状态：ACTIVE

### DEC-004 — Web 扫码登录 PR #13 冻结
- 决定：PR #13 保持冻结，不合并、不重新折腾，除非用户明确恢复该线。
- 原因：当前 CloudBase 套餐/HTTP Gateway 跨域条件受限，不是源码构建故障。
- 状态：PARKED

## 工程决定

### DEC-ENG-001 — 微信小程序源码根固定为 `miniprogram/`
- 决定：微信小程序前端运行源码永久以 `miniprogram/` 为唯一源码根，`project.config.json` 保持 `"miniprogramRoot": "miniprogram/"`。
- 不允许：把 `pages/`、`utils/`、`app.*` 重新迁回仓库根目录作为小程序主线源码；删除 `miniprogramRoot`；把 `/miniprogram` 写入小程序运行时页面路由。
- 路由规则：仓库物理路径是 `miniprogram/pages/...`，运行时路由仍是 `/pages/...`。
- 云函数规则：`cloudfunctions/` 继续位于仓库根目录，不迁入 `miniprogram/`。
- DevTools 规则：微信开发者工具打开仓库根目录，让 `project.config.json` 决定源码根，不单独导入 `miniprogram/`。
- 原因：曾发生仓库根内容被整体计入微信上传包，导致 `source size 13148KB exceed max limit 2MB`；单纯依赖 `packOptions.ignore` 不足够稳定。
- 验证：隔离后源码约 `369743 bytes / 361.1 KiB`；2026-08-31 用户已实际完成微信预览和核心功能冒烟测试。
- 数据影响：这是工程目录调整，不改变 AppID、Storage Key、Cell/Record schema、CloudBase、Help/Lab/Outcome 或隐私授权边界。
- 依据：`docs/MINIPROGRAM_SOURCE_LAYOUT.md`，修复 commit `c524a01d719213a336f89ff554f27d750f4bd118`。
- 状态：ACTIVE

## AI 协作决定

### DEC-AI-001 — GitHub 是共享长期记忆
- 决定：ChatGPT PM 与 Codex 不依赖彼此的私有聊天历史同步；重要项目状态必须写回 GitHub。
- 状态：ACTIVE

### DEC-AI-002 — IDEA 与 TASK 分离
- 决定：用户随口提出的新想法先进入 `.ai/IDEA_INBOX.md`，不得自动实施；只有用户明确要求或队列 Ready/Running 项可以执行。
- 状态：ACTIVE

### DEC-AI-003 — Codex 必须可断点续跑
- 决定：大任务拆成可验证的小里程碑；稳定里程碑立即测试、commit、更新状态，不能等整轮结束才保存。
- 状态：ACTIVE

### DEC-AI-004 — 无人值守时遇阻塞必须跳过
- 决定：安全可逆问题允许采用保守默认值并记录；需要用户、付款、凭证、生产权限或不可逆决策时写入 `BLOCKED.md` 并继续下一个 Ready 任务。
- 状态：ACTIVE

### DEC-AI-005 — 用户负责方向，ChatGPT 负责 PM，Codex 负责执行
- 用户：自由提出想法、改变方向、最终拍板。
- ChatGPT：汇总、去重、拆任务、排优先级、维护跨项目/跨会话状态。
- Codex：编码、测试、修复、commit、把对话中的重要信息落库。
- 状态：ACTIVE

## 2026-09-18 — existing-user value and community
- User reports 87 free users; paid entry not publicly launched. Minimize cash/time input and fund growth through service revenue.
- Web community is a strongly requested experience. Prioritize bounded real interaction and useful sharing over ornamental gamification.
- Users must be able to correct completed observations without deleting/recreating records.

### 2026-09-18 — community scope and sharing
- First shared Web release is text discussion with explicit consent, anonymous read links, authenticated writes, author withdrawal and reports. Existing local drafts never publish automatically.
- Low-budget retention experiment: accurate correction, last operations, contextual help and follow-up outcomes. Do not infer health from confluence or invent experimental conclusions.
- Free records/community; existing paid AI/storage unchanged. Old model entry points stay open as user requested.

## 2026-09-20
- 用户明确批准恢复已订阅提醒定时发送。
- 以最新拒审截图的官方全终端虚拟支付要求为准；不使用旧 iOS 禁支付假设，不通过改名权益或仅提审隐藏入口规避审核。现有旧模型入口继续保留。
