# AGENTS.md — 显微日记 AI 协作协议

本仓库采用“用户 + ChatGPT PM + Codex 执行 + GitHub 共享记忆”的协作模式。

## 1. 每次 Codex 会话开始前

先阅读以下文件，再开始任何非微小工作：

1. `.ai/PROJECT_CONTEXT.md`
2. `.ai/STATE.md`
3. `.ai/DECISIONS.md`
4. `.ai/AUTO_QUEUE.md`
5. `.ai/BLOCKED.md`
6. `.ai/NIGHT_SHIFT.md`
7. `docs/CODEX_PROJECT_CONTEXT.md`
8. `docs/AUTONOMOUS_BUILD_STATUS.md`
9. `docs/MINIPROGRAM_SOURCE_LAYOUT.md`

如果这些文件与代码现实冲突，以“当前代码 + 最近 commit + 用户最新明确指令”为最高优先级，并在 `.ai/STATE.md` 记录冲突。

## 2. 聊天内容必须落库

不要让重要信息只存在于 Codex 对话上下文。

- 用户提出尚未确认实施的新想法、功能设想、改进方向 → 追加到 `.ai/IDEA_INBOX.md`。
- 用户明确拍板的长期产品/架构/协作决定 → 追加到 `.ai/DECISIONS.md`。
- 用户明确要求执行的工作 → 加入或更新 `.ai/AUTO_QUEUE.md`。
- 必须由用户决定、付款、授权、提供凭证或人工操作的问题 → 写入 `.ai/BLOCKED.md`。
- 已完成、进行中、测试结果、分支、commit、下一步 → 更新 `.ai/STATE.md`。

## 3. IDEA 不是任务

记录到 `IDEA_INBOX.md` 的内容不得因为“看起来不错”而自动实现。

只有以下两类内容可以进入实施：

1. 用户在当前会话中明确要求实施；
2. `.ai/AUTO_QUEUE.md` 中状态为 `READY` 或需要恢复的 `RUNNING` 任务。

## 4. 不允许整条流水线被一个问题卡死

遇到阻塞时：

1. 能采用安全、可逆、与既有方向一致的默认方案 → 继续并记录假设；
2. 不能安全决定 → 写入 `.ai/BLOCKED.md`；
3. 将当前任务标记为 `BLOCKED`；
4. 转去下一个 `READY` 任务。

不要停在那里等待用户，除非当前会话的唯一目标就是取得该决定。

## 5. 断点续跑优先

大任务必须拆成可独立验证、可独立提交的小里程碑。

每完成一个稳定里程碑：

- 运行与该里程碑相关的最小充分测试；
- 提交一个聚焦 commit；
- 更新 `.ai/STATE.md` 和队列状态；
- 再继续下一个里程碑。

不要等整个大任务全部结束后才第一次保存进度。

## 6. Git 安全规则

- 不 force push。
- 不重写历史。
- 不删除用户未明确要求删除的数据、分支或环境。
- 不提交 secrets、token、密钥或个人凭证。
- 不为了“让测试变绿”而静默删除测试、降低关键校验或掩盖错误。
- 不把“本地通过”描述为“生产已验证”。
- 每次说明是否真正 commit、commit SHA（若可得）、是否 push，以及还缺什么人工验证。

## 7. 产品当前硬约束

以 `docs/CODEX_PROJECT_CONTEXT.md` 与 `docs/AUTONOMOUS_BUILD_STATUS.md` 为准。尤其注意：

- 当前优先发行和验证微信小程序；
- 小程序发行版 AI UI 暂时下线；
- Web/iOS 不得阻塞当前小程序发行；
- Web 扫码登录 PR #13 当前是冻结线，除非用户明确恢复，不要重新折腾或合并；
- 已进入 `main` 的功能不要重复实现。

### 微信小程序源码根是长期架构约束

- 小程序前端源码固定在 `miniprogram/`。
- `project.config.json` 必须保持 `"miniprogramRoot": "miniprogram/"`。
- 小程序代码从 `miniprogram/pages/**`、`miniprogram/utils/**` 等路径修改，不要把源码搬回仓库根目录。
- 小程序运行时路由仍写 `/pages/...`，绝不能加 `/miniprogram` 前缀。
- 云函数仍在根目录 `cloudfunctions/`，不要跟随小程序源码迁移。
- 微信开发者工具应打开仓库根目录，而不是单独导入 `miniprogram/`。
- 该结构用于避免曾发生的 `13148KB > 2MB` 上传包回归；完整原因与发行检查见 `docs/MINIPROGRAM_SOURCE_LAYOUT.md`。

## 8. 会话结束/额度耗尽前检查

如果还能执行写入，务必：

1. 更新 `.ai/STATE.md`；
2. 更新 `.ai/AUTO_QUEUE.md`；
3. 将新想法写入 `.ai/IDEA_INBOX.md`；
4. 将需要人的问题写入 `.ai/BLOCKED.md`；
5. 对稳定工作做 checkpoint commit。

目标：即使会话消失、模型更换或使用额度突然耗尽，下一轮 Codex 也能只靠仓库恢复工作。