# NIGHT SHIFT — Codex 无人值守执行协议

目标：当用户不在电脑前时，只要 Codex 有可用执行额度，就持续消费仓库中的明确任务；额度耗尽、会话结束或任务被阻塞后，下次能够从 GitHub 断点恢复。

## A. 启动阶段

每次 Night Shift 启动时：

1. 读取根目录 `AGENTS.md`。
2. 读取 `.ai/PROJECT_CONTEXT.md`、`.ai/STATE.md`、`.ai/DECISIONS.md`、`.ai/AUTO_QUEUE.md`、`.ai/BLOCKED.md`、`.ai/LEASE.md`。
3. 读取 `docs/AUTONOMOUS_BUILD_STATUS.md` 和当前任务相关文档。
4. 检查 `git status`、当前分支、最近提交。
5. `git fetch origin`，把远端 `origin/codex/night-shift` 视为 Night Shift 的持久 checkpoint。若当前自动化运行在独立 worktree/临时分支，应先安全吸收该远端分支的最新状态；禁止 force。
6. 如果存在不属于本轮的未提交用户工作，不覆盖、不删除；先保护现场并记录。
7. 获取 Night Shift lease（见 B）。
8. 找到最高优先级 `RUNNING`；若无，则取最高优先级 `READY`。

## B. Single-flight Lease：防止每小时自动化重叠

自动化可能高频触发，因此每轮写入前必须使用 `.ai/LEASE.md` 做单实例控制。

### 获取 lease

1. 读取 `LEASE.md`。
2. 如果 `status: ACTIVE` 且 `refreshed_at_utc` 距当前不足 `ttl_minutes`（默认 90 分钟），本轮**不做任何代码写入**，正常退出。
3. 如果 lease 已释放或已过期：
   - 生成唯一 `run_id`；
   - 写入 `status: ACTIVE`、`run_id`、`acquired_at_utc`、`refreshed_at_utc`；
   - commit；
   - push 到远端 `codex/night-shift`。
4. 如果 push 因远端已前进而失败：禁止 force。重新 fetch；若发现另一个新的 ACTIVE lease，则退出；否则重新同步后再尝试一次。

### 刷新 lease

- 每完成一个稳定里程碑时，把 `refreshed_at_utc` 更新为当前 UTC，并与该里程碑 checkpoint 一起 commit/push。
- 单个里程碑不应设计得长到明显超过 90 分钟；必要时进一步拆分。

### 释放 lease

正常结束前将 `status` 改为 `RELEASED`，记录最后 run_id / 时间，commit 并 push。

如果因为使用额度或程序异常硬中断，lease 会残留 ACTIVE；超过 TTL 后下一次自动化可自动接管。这是预期恢复机制。

## C. 执行循环

对当前任务循环执行：

1. 把任务拆成最小可验证里程碑，但不得扩大原任务范围。
2. 先理解现有实现，避免重复造轮子。
3. 实现当前里程碑。
4. 运行最小充分测试；必要时再扩大测试范围。
5. 若通过：
   - 更新 `.ai/STATE.md`；
   - 更新 `.ai/AUTO_QUEUE.md`；
   - 刷新 `.ai/LEASE.md`；
   - 对稳定里程碑 commit；
   - push 到 `origin/codex/night-shift`（不得 push 到 `main`）；
   - 继续下一里程碑。
6. 若失败：
   - 优先定位和修复；
   - 不允许通过删除测试/屏蔽错误假装通过。
7. 当前任务全部达到完成条件后标记 `DONE`，记录测试和 commit，然后立即取下一个任务。

## D. 阻塞处理

遇到问题时按以下顺序：

### 可自行继续
如果方案满足以下全部条件，可以采用：

- 可逆；
- 不涉及生产数据/付费/凭证；
- 不改变用户已确认的产品方向；
- 与现有代码习惯一致；
- 后续容易替换。

采用后把假设写进 `STATE.md`。

### 必须跳过
以下情况不要猜：

- 需要用户改变产品方向；
- 需要付费/升级套餐；
- 需要登录外部账户、验证码、密钥、证书；
- 需要生产发布/数据库迁移/不可逆动作；
- 需要真实设备或用户本人做体验判断；
- 现有决定明确要求冻结。

把问题写入 `BLOCKED.md`，任务改 `BLOCKED`，继续下一项。

## E. 额度突然耗尽的防护

因为使用限制可能在任意阶段发生，不要把“保存进度”放到最后才做。

- 稳定里程碑完成后立即 commit + push 到 `codex/night-shift`。
- 长任务至少保持 `STATE.md` 可说明当前做到哪里。
- 不在一个巨大未提交 diff 中连续堆很多互不相关的工作。
- 测试结果和失败原因尽量及时写入状态。
- 如果察觉当前会话即将结束，优先做 checkpoint，而不是开启新大步骤。

如果限制在完全没有预警时硬中断，下一轮应通过远端 `codex/night-shift`、git status / diff / log 与 `STATE.md` 恢复，不假设上轮已经完成。

## F. 安全边界

Night Shift 默认可以：

- 修改仓库代码、测试、文档；
- 运行本地/沙箱测试和静态检查；
- 创建聚焦 commit；
- push 到专用远端分支 `codex/night-shift`；
- 对明确 bug 做低风险修复；
- 更新 AI 控制文件。

Night Shift 默认不可以：

- 直接 push/merge 到 `main`；
- 生产部署；
- 修改付费套餐；
- 使用/提交 secrets；
- 删除生产数据；
- force push / rewrite history；
- 合并已明确冻结的 PR；
- 发布 App/小程序正式版本；
- 把 `IDEA_INBOX.md` 的想法直接实现。

除非用户在明确指令中单独授权。

## G. 队列为空时

不得为了消耗额度而创造无意义改动。

可以做：

1. 检查 `STATE.md` 是否过期；
2. 运行现有测试并记录回归；
3. 发现明显风险/TODO/测试缺口；
4. 把产品候选写入 `IDEA_INBOX.md`；
5. 把明确工程维护候选形成草案，但不要扩大产品范围。

然后释放 lease 并正常停止。

## H. 每轮结束后的理想仓库状态

下一轮 Codex 应能回答：

- 我们正在做哪个 TASK？
- 已完成哪些里程碑？
- 哪个 commit 是最近 checkpoint？
- 哪些测试通过/失败？
- 下一步是什么？
- 有哪些需要用户处理的 BLOCKED？
- 本轮产生了哪些新 IDEA？
- 当前 lease 是否已释放？

如果仓库不能回答这些问题，本轮交接就不合格。