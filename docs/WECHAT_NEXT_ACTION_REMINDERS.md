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

## 公共模板库只读筛选

为替换当前语义不自然的“责任人委派通知”，`reminderService` 提供临时只读动作 `queryPublicTemplates`。它不会添加、删除或修改模板，只调用微信官方公共模板查询接口：

- `subscribeMessage.getCategory`
- `subscribeMessage.getPubTemplateTitleList`
- `subscribeMessage.getPubTemplateKeyWordsById`

在微信开发者工具中部署最新版 `reminderService` 后，可以在云函数测试里执行：

```json
{"action":"queryPublicTemplates"}
```

默认会扫描当前小程序类目下的公共模板，优先筛选一次性订阅模板，并按“提醒 / 任务 / 日程 / 待办 / 操作 / 实验 / 到期 / 通知”等关键词排序，同时为排名靠前的候选拉取可选字段。

也可以自定义搜索词和返回数量，例如：

```json
{"action":"queryPublicTemplates","query":"提醒 任务 操作 实验","limit":20}
```

返回重点字段：

- `categories`：当前小程序订阅消息类目；
- `totalCount`：实际扫描到的公共模板标题数；
- `matchedCount`：符合搜索词的一次性订阅模板数量；
- `candidates[].tid`：公共模板标题 ID；
- `candidates[].title`：服务通知标题；
- `candidates[].type`：`2` 为一次性订阅；
- `candidates[].keywords`：该模板可选择的字段及字段规则。

选定新模板后再去微信公众平台将它添加到“我的模板”，拿到新的私有模板 ID；不要把公共模板 `tid` 直接当作发送用的模板 ID。

## 发送版本

订阅消息的 `miniprogramState` 必须跟创建 Reminder 时用户正在运行的小程序版本一致：

- 开发/预览版 → `developer`
- 体验版 → `trial`
- 正式版 → `formal`

客户端会读取 `wx.getAccountInfoSync().miniProgram.envVersion`，创建 Reminder 时保存对应运行版本；云函数发送时使用该版本。不要把发送环境永久硬编码成 `formal`，否则预览/体验联调时页面路径可能与正式版不一致而发送失败。

## 部署要求

1. 拉取最新 `main`。
2. 在微信开发者工具中重新部署 `cloudfunctions/reminderService`，选择“上传并部署：云端安装依赖”。
3. **另外上传定时触发器。** `config.json` 里的 `triggers` 不等于云端已经存在触发器；在微信开发者工具中对 `reminderService` 执行“上传触发器”（或在云开发/CloudBase 控制台手工确认/创建）。
4. 云端必须真实存在 `reminder-every-5-min`，cron 为 `0 */5 * * * * *`。这是 7 字段 cron，表示每 5 分钟一次。
5. 真机打开新增记录页，选择下一步事项与日期，先设置具体提醒时间，再点击“开启提醒”，确认出现微信一次性订阅授权弹窗。
6. 建议测试把时间设为当前时间后 10 分钟左右；由于扫描周期是 5 分钟，消息可能在到点后的下一次扫描才送达。
7. 如果授权正常但仍未收到，优先检查 `cell_diary_reminders_v1` 中对应记录的 `status / attempts / lastError / lastErrorCode / miniprogramState`，再判断模板参数、页面路径或用户订阅额度问题。

## Reminder 数据

集合：`cell_diary_reminders_v1`。主要字段：`owner`、`cellId`、`recordId`、`actionType`、`scheduledAt`、`status`、`templateId`、`configVersion`、`miniprogramState`、`attempts`、`lastError`、`lastErrorCode`、`createdAt`、`updatedAt`。

状态：`pending → sending → sent`；取消为 `cancelled`；新提醒替换旧提醒为 `superseded`；连续失败 3 次为 `failed`。

发送成功后会进入微信“服务通知”，点击消息返回对应 Cell。
