# 微信“下一步”主动提醒 v1

## 产品边界

- 现有“下一步做什么 / 日期”继续默认仅本地保存。
- **不会因为设置下一步就自动创建云端提醒。** 只有用户主动打开“微信到点提醒”，并在微信订阅弹窗中同意后，才创建一条 Reminder。
- Reminder 只用于用户指定的这一次培养事项，不用于营销、推荐或其他推送。
- 每个 Cell 同时只保留一条待发送提醒；新的提醒会把旧提醒标记为 `superseded`。用户可在 Cell 页面点“下一步”查看并取消。

## 已批准的一次性订阅模板

微信公众平台已于 2026-09-02 配置：

- 标题：`责任人委派通知`
- 模板编号：`436`
- 模板 ID：`neGrOhtI2yPJLMVecO6Fsga1ktQdf9LvHn8Qj5vm-2Q`
- 场景说明：`细胞培养操作提醒`
- `提醒日期` → `time33`
- `项目名称` → `thing24`（承载 Cell 名称）
- `任务名称` → `thing12`（承载换液 / 传代 / 加药 / 观察拍照 / 其他）

> 2026-09-03 真机复核：模板 ID 中 `OhtI2y` 的字符是**大写 I**，不是小写 `l`。错误的小写 `l` 会导致 `requestSubscribeMessage:fail:No template data return`。

`reminderService` 已把上述已批准模板作为默认配置写入代码；环境变量仍可覆盖，便于未来更换模板：

- `REMINDER_TEMPLATE_ID`
- `REMINDER_FIELD_ACTION`
- `REMINDER_FIELD_TIME`
- `REMINDER_FIELD_CELL`

## 部署要求

1. 拉取最新 `main`。
2. 在微信开发者工具中重新部署 `cloudfunctions/reminderService`，选择“云端安装依赖”。
3. `cloudfunctions/reminderService/config.json` 已声明 `subscribeMessage.send`，并配置每 5 分钟触发一次的 timer；部署后需确认 CloudBase/云开发控制台中 `reminder-every-5-min` 触发器已成功创建。
4. 真机打开新增记录页，选择下一步事项与日期，先设置具体提醒时间，再点击“开启提醒”，确认出现微信一次性订阅授权弹窗。
5. 建议第一次测试把时间设为当前时间后 10 分钟左右，确认 Reminder 创建、定时触发和消息回跳完整链路。

## Reminder 数据

集合：`cell_diary_reminders_v1`。主要字段：`owner`、`cellId`、`recordId`、`actionType`、`scheduledAt`、`status`、`templateId`、`configVersion`、`attempts`、`createdAt`、`updatedAt`。

状态：`pending → sending → sent`；取消为 `cancelled`；新提醒替换旧提醒为 `superseded`；连续失败 3 次为 `failed`。

发送成功后消息点击进入对应 Cell 页面。
