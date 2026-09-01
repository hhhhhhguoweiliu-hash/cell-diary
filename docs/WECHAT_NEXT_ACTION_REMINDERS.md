# 微信“下一步”主动提醒 v1

## 产品边界

- 现有“下一步做什么 / 日期”继续默认仅本地保存。
- **不会因为设置下一步就自动创建云端提醒。** 只有用户主动打开“微信到点提醒”，并在微信订阅弹窗中同意后，才创建一条 Reminder。
- Reminder 只用于用户指定的这一次培养事项，不用于营销、推荐或其他推送。
- 每个 Cell 同时只保留一条待发送提醒；新的提醒会把旧提醒标记为 `superseded`。用户可在 Cell 页面点“下一步”查看并取消。

## 微信后台必须配置

1. 在微信公众平台 → 订阅消息中申请一个**一次性订阅消息**模板。
2. 模板至少需要三个字段：事项、提醒时间、细胞/对象名称。
3. 部署 `reminderService` 云函数后设置环境变量：
   - `REMINDER_TEMPLATE_ID`：模板 ID（必填）
   - `REMINDER_FIELD_ACTION`：事项字段 key，默认 `thing1`
   - `REMINDER_FIELD_TIME`：时间字段 key，默认 `time2`
   - `REMINDER_FIELD_CELL`：细胞名称字段 key，默认 `thing3`
4. `cloudfunctions/reminderService/config.json` 已声明 `subscribeMessage.send`，并配置每 5 分钟触发一次的 timer；部署时需确认 CloudBase 控制台已成功创建该触发器。

> 没有配置 `REMINDER_TEMPLATE_ID` 时，小程序会友好提示“提醒模板尚未配置”，不会影响本地记录保存。

## Reminder 数据

集合：`cell_diary_reminders_v1`。主要字段：`owner`、`cellId`、`recordId`、`actionType`、`scheduledAt`、`status`、`templateId`、`configVersion`、`attempts`、`createdAt`、`updatedAt`。

状态：`pending → sending → sent`；取消为 `cancelled`；新提醒替换旧提醒为 `superseded`；连续失败 3 次为 `failed`。

发送成功后消息点击进入对应 Cell 页面。
