# iOS API 契约草案与兼容映射

权威共享契约应位于仓库 `shared/contracts/`。本文件只说明 Swift 侧边界，不取代共享契约。

## Envelope

```json
{ "success": true, "result": {} }
```

```json
{ "success": false, "error": "STABLE_ERROR_CODE" }
```

## 身份和权限

- 业务所有权使用稳定 `userId` / `ownerUserId`；
- Mini OPENID 只存在于服务端 identity mapping / legacy adapter；
- Cell / Record：`private | members | lab | public`，默认 `private`；
- Help Case 同样使用统一 visibility；链接访问是独立 `ShareGrant`，不属于内容 visibility；
- `ShareGrant.permissions` 仅允许 `read|respond`，默认只有 `read`；Help 链接必须显式包含 `respond` 才能提交回答；
- 加入 Lab 绝不隐式改变已有 Cell / Record 权限。

## 当前 legacy 映射

| Mini / CloudBase | iOS Domain | 规则 |
|---|---|---|
| `id` | `id` | 保留稳定 legacy ID，迁移时不重建 |
| OPENID owner | `ownerUserID` | 当前 payload 缺失时为 `nil`，不在客户端猜测 |
| `createdAt` epoch ms | `Date` | DTO adapter 转换 |
| `startedAt` `yyyy-MM-dd` | `Date?` | 固定 POSIX/Gregorian 解析 |
| `lastScore` | `lastStatus` | `good/watch/bad` |
| `nextActionType/date` | `PlannedAction?` | 类型为空时视为无计划 |
| `imageMeta.cloudFileID` | `MediaAsset` | 只有服务端返回临时 URL 映射时才展示 |
| `images` | 不跨端映射 | 小程序本地路径对 iOS 无效 |
| legacy Help `visibility=link` | `visibility=private` + `ShareGrant` | 兼容旧单链接访问，不映射成 Lab 或公开 |

关键枚举与共享契约一致：`ProtocolExecution.status = planned|running|completed|abandoned`；`Outcome.result = successful|partial|failed|unknown`。HelpOutcome 使用 `adoptedResponseIds`、`actionsActuallyTaken`、`followUpRecordIds` 数组，不与 Protocol Outcome 混为一个实体。

## 待后端确认

当前 `HTTPDiaryService` 已对齐 `cloudfunctions/networkApi` 的单端点 POST：

- `{ "action": "dashboard" }`
- `{ "action": "cells.list" }`
- `{ "action": "diary.get", "cellId": "..." }`

当前后端未开放 Cell / Record 写 action，live service 会明确抛 `writeUnavailable`。接入写入前必须在共享契约中确认鉴权、分页、错误码、幂等键、媒体上传和 sync cursor。旧 pair-code / `webDiary` action endpoint 不应被直接固化成 iOS 正式身份模型。
