# iOS 架构说明

## 边界

```text
SwiftUI View
    ↓ user intent
AppStore (@MainActor)
    ↓ DiaryService protocol
MockDiaryService | HTTPDiaryService
    ↓
Domain model ← DTO adapter ← JSON contract / legacy Mini payload
```

View 不直接读取 JSON，也不依赖 CloudBase SDK。`DiaryService` 是数据来源边界：现在默认由 actor 实现的 Mock service 支撑测试；后续正式 API 可替换为 HTTP service，而不重写页面。

## 为什么 Domain 与 DTO 分开

当前小程序数据仍有：

- OPENID 所有权；
- epoch milliseconds；
- `startedAt` / `nextActionDate` 的 `YYYY-MM-DD` 字符串；
- `lastScore`；
- `imageMeta[].cloudFileID`；
- 小程序本地 `images` 路径（不会作为跨端图片 URL）。

iOS Domain 使用稳定 `ownerUserID`、`Date`、`MediaAsset` 和明确权限。兼容规则集中在 `Networking/DTOs.swift`，避免旧字段渗入 UI 或变成新的长期 Schema。

## Record 继承规则

`RecordDraft.inheriting(from:latest:)` 继承稳定上下文：

- Passage；
- 培养条件；
- 实验分组；
- 汇合度；
- morphology；
- 培养基；
- 状态；
- 下一步计划。

每天发生的事件会重置：操作、污染/脱落标记、标签、关键节点、备注和图片。这样既能做到“只改变化”，又不会把昨天的异常误写进今天。

## 图片

V1 用 `PhotosPicker` 与 `UIImagePickerController` 暴露系统照片和相机能力。Mock service 把压缩 JPEG 数据保留在内存供时间线预览。正式版需要后端提供媒体上传握手、对象存储、缩略图、删除和离线重试契约；在此之前 live API 不会假装已上传。

## 后续演进

1. 正式统一身份 token provider；
2. 在统一 action contract 中增加带幂等键的安全写入；
3. 媒体上传与离线 outbox；
4. Help 回答/Outcome 和 Lab 工作台；
5. 本地持久化（SwiftData 或 SQLite）及同步冲突策略；
6. AI context builder，使用 Cell history / Help / Outcome，保持不确定性与来源提示。
