# 显微日记共享契约

`v1/domain.schema.json` 是 Mini、Web、iOS 与后端共同使用的规范业务模型。客户端可以有不同界面和本地存储实现，但不得重新定义业务含义。

## 不可变边界

- 业务归属使用内部稳定 `userId`；微信 OPENID、UnionID、Apple subject 和开发身份仅存在于 `AuthIdentity`/认证适配层。
- 所有时间字段使用 Epoch milliseconds (`integer`)；现有小程序数据无需改写时间格式。
- 旧 `Cell.id`、`Record.id` 永远保留；迁移只增加映射，不重新生成真实用户对象 ID。
- `visibility` 只有 `private | members | lab | public`。持有链接访问是独立 `ShareGrant`，不是把实体改成公开；grant 默认只有 `read`，Help 回复还需要显式 `respond` 权限。
- 加入 Lab 不会改变 Cell/Record 的默认 `private`。
- `HelpOutcome` 与 Protocol `Outcome` 是不同实体；旧 Help Case 内嵌 outcome 在兼容期双写。
- 图片跨端使用稳定 `MediaAsset.id`；小程序 `record.images[] + imageMeta[index]` 由 adapter 映射，旧数据继续可读。

## 版本策略

- 当前契约版本：`1.0.0`。
- 兼容新增字段可升级 minor；删除/改义/收紧枚举需要新 major。
- 生产迁移采用 additive fields、双写、lazy backfill、dry-run 统计和旧小程序回归，不原地破坏旧集合。

运行 `node scripts/validate-contracts.mjs` 可做零依赖结构检查。
