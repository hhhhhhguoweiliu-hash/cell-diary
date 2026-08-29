# NIGHT SHIFT LEASE

用于避免高频 Codex Automation 在上一轮仍运行时启动第二个写入任务。

- status: RELEASED
- run_id: none
- acquired_at_utc: none
- refreshed_at_utc: none
- ttl_minutes: 90
- note: 初始化。Automation 每轮开始时按 `.ai/NIGHT_SHIFT.md` 获取租约；活跃租约未过期则本轮退出。