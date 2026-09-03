# 微信“下一步”主动提醒 v1

## 产品边界

- 现有“下一步做什么 / 日期”继续默认仅本地保存。
- **不会因为设置下一步就自动创建云端提醒。** 只有用户主动打开“微信到点提醒”，并在微信订阅弹窗中同意后，才创建一条 Reminder。
- Reminder 只用于用户指定的这一次培养事项，不用于营销、推荐或其他推送。
- 每个 Cell 同时只保留一条待发送提醒；新的提醒会把旧提醒标记为 `superseded`。用户可在 Cell 页面点“下一步”查看并取消。

## 当前一次性订阅模板

微信公众平台于 2026-09-03 切换为更符合产品语义的模板：

- 标题：`待办事项提醒`
- 模板编号：`15788`
- 模板 ID：`ORW29UTQDRjKULCZu7d3zvVfQjNhkPhxi4SyBZV4tPM`
- 场景说明：`细胞培养操作提醒`
- `所属项目` → `thing21`（承载 Cell / 样本名称）
- `提醒时间` → `time11`
- `待办内容` → `thing1`（固定为“请按计划完成本次细胞培养操作”）
- `任务名称` → `thing20`（承载换液 / 传代 / 加药 / 观察拍照 / 其他）

配置版本为 `4`。客户端的新订阅只请求该模板。

### 旧模板兼容

此前已经跑通的模板：

- 标题：`责任人委派通知`
- 模板编号：`436`
- 模板 ID：`neGrOhtI2yPJLMVecO6Fsga1ktQdf9LvHn8Qj5vm-2Q`
- `提醒日期` → `time33`
- `项目名称` → `thing24`
- `任务名称` → `thing12`

云函数仍保留旧模板字段映射，只用于**切换模板之前已经获得用户订阅授权并创建的 pending Reminder**。新建 Reminder 不再使用旧模板。不要删除该兼容逻辑，直到确认不存在旧模板待发送记录。

`reminderService` 仍允许环境变量覆盖当前模板配置：

- `REMINDER_TEMPLATE_ID`
- `REMINDER_FIELD_PROJECT`（兼容旧名 `REMINDER_FIELD_CELL`）
- `REMINDER_FIELD_TIME`
- `REMINDER_FIELD_CONTENT`
- `REMINDER_FIELD_TASK`（兼容旧名 `REMINDER_FIELD_ACTION`）

## 发送版本

订阅消息的 `miniprogramState` 必须跟创建 Reminder 时用户正在运行的小程序版本一致：

- 开发/预览版 → `developer`
- 体验版 → `trial`
- 正式版 → `formal`

客户端会读取 `wx.getAccountInfoSync().miniProgram.envVersion`，创建 Reminder 时保存对应运行版本；云函数发送时使用该版本。不要把发送环境永久硬编码成 `formal`，否则预览/体验联调时页面路径可能与正式版不一致而发送失败。

## 部署要求

1. 拉取最新 `main`。
2. 在微信开发者工具中重新部署 `cloudfunctions/reminderService`，选择“上传并部署：云端安装依赖”。
3. **另外确认定时触发器仍然存在。** 云端必须真实存在 `reminder-every-5-min`，cron 为 `0 */5 * * * * *`。
4. 真机打开新增记录页，选择下一步事项与日期，先设置具体提醒时间，再点击“开启提醒”，确认订阅弹窗标题为“待办事项提醒”。
5. 保存后退出小程序，等待微信“服务通知”。由于扫描周期是 5 分钟，消息可能在到点后的下一次扫描送达。
6. 如果授权正常但仍未收到，优先检查 `cell_diary_reminders_v1` 中对应记录的 `status / attempts / lastError / lastErrorCode / templateId / miniprogramState`。

## Reminder 数据

集合：`cell_diary_reminders_v1`。主要字段：`owner`、`cellId`、`recordId`、`actionType`、`scheduledAt`、`status`、`templateId`、`configVersion`、`miniprogramState`、`attempts`、`lastError`、`lastErrorCode`、`createdAt`、`updatedAt`。

状态：`pending → sending → sent`；取消为 `cancelled`；新提醒替换旧提醒为 `superseded`；连续失败 3 次为 `failed`。

发送成功后会进入微信“服务通知”，点击消息返回对应 Cell。
