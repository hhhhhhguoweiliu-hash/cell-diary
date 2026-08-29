# BLOCKED — 需要用户或外部条件的问题

用途：夜班遇到不能安全自行决定的问题时写这里，然后继续其他 `READY` 任务。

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