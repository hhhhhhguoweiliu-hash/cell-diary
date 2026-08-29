# DECISIONS — 已确认决定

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
