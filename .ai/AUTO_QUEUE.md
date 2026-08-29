# AUTO QUEUE — Codex 可执行任务队列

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