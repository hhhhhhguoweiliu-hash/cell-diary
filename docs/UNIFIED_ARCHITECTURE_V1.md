# 显微日记统一架构 V1

> 目标：一个显微日记网络，微信小程序、Web、iOS 三个入口。本文定义新增系统的方向，不宣称现有生产数据已经完成迁移。

## 1. 现状与目标必须分开

当前真实链路：

```text
Mini wxStorage
  └─ pending mutation queue
       └─ syncDiary (OPENID)
            ├─ Cell / Record 云端副本
            ├─ Lab / Help
            └─ 6 位连接码
                 └─ webDiary → 只读 snapshot
```

这条链路是“小程序本地优先 + 单向云备份 + Web 只读镜像”，尚不是多端同步。`downloadSnapshot()` 没有调用方，也没有 revision、cursor、tombstone 或冲突处理。

目标链路：

```text
WeChat / Apple / Development identity
                 ↓
          AuthIdentity mapping
                 ↓
           stable Micro Diary User
                 ↓
      Network API + access policy layer
          ↙          ↓          ↘
       Mini         Web          iOS
                 shared domain
```

## 2. 分层

### 认证层

- 微信 OPENID、UnionID、网站扫码 subject、Apple subject 只用于确认身份。
- 业务代码拿到的是 `principal.userId`，不能把 OPENID 当永久业务主键。
- 旧 pair-code Session 只作为 Beta/开发 fallback；adapter 可同时携带 `userId + legacyOwnerOpenId`。
- 任意 development identity 必须显式启用且生产默认关闭。

### 领域层

规范实体由 `shared/contracts/v1/domain.schema.json` 定义：

```text
User / AuthIdentity
Lab / LabMember
Cell / Record / MediaAsset
HelpCase / HelpResponse / HelpOutcome
Protocol / ProtocolVersion / ProtocolExecution / Outcome
ShareGrant
```

### API 层

- 统一 envelope：`{ success: true, result }` 或 `{ success: false, error }`。
- 统一时间：Epoch milliseconds；日期型培养字段继续使用 `YYYY-MM-DD`。
- Web/iOS 只消费规范 DTO；旧字段由 adapter 转换。
- 新 API 在隔离函数/路由中建立，不直接把旧 `syncDiary` 改成多端 API。

### 客户端层

- Mini：低门槛记录、微信分享、求助与裂变；发行版 AI UI 保持关闭。
- Web：知识工作台、完整 Diary、Help/Outcome、Lab、Protocol、公开分享与未来搜索/AI。
- iOS：现场记录、继承上一条、相机/相册、图片预览、Share Sheet 与未来离线/AI。

## 3. 权限模型

实体可见性只有：

```text
private → 仅 owner
members → owner 明确列出的用户
lab     → 明确列出的 Lab 成员
public  → 公开读取
```

硬约束：

- 新 Cell/Record 默认 `private`。
- 加入 Lab 不会改变任何既有 Cell/Record 权限。
- Help Case 可以单独选 Lab 可见，但上下文快照只包含本次求助必要字段。
- 链接访问使用独立 `ShareGrant`：token 只存 hash，支持过期、撤销和字段白名单。
- `visibility=link` 只可能出现在 legacy 输入，adapter 必须转成 `private + ShareGrant`。
- 服务端对每个读写动作重新鉴权；不能因为客户端隐藏按钮就认为安全。

## 4. Cell、Record 与媒体

- 保留真实用户现有 `Cell.id`、`Record.id`，不因统一身份重新生成。
- `ownerUserId` 与旧 `ownerOpenId` 在兼容期双写；查询使用 userId 优先、OPENID fallback。
- `revision` 为将来增量同步和冲突检测保留。
- Record 保留小程序当前培养字段，使“上一条自动继承，只改变化”三端一致。
- 图片使用稳定 `MediaAsset.id`；旧 `images[index] + imageMeta[index]` 只在 legacy adapter 内转换。
- 本地图片不会因建立 Lab、Help 或 Share Sheet 自动公开/上传。

## 5. Help 知识闭环

```text
HelpCase（问题 + 当时快照）
  → HelpResponse（判断 + 建议 + 不确定性）
  → 用户实际行动
  → 后续 Record
  → HelpOutcome（后来怎么样）
  → Lab 已解决经验 / 相似案例上下文
```

- `HelpOutcome` 是独立实体；兼容期同时维护旧 HelpCase 内嵌 outcome 字段。
- 同行意见不是医学/污染确定诊断，也不自动成为训练真值。
- 可检索/AI 上下文必须保留来源、可见范围、时间和最终 Outcome。

## 6. Protocol 闭环

```text
Protocol
  → immutable ProtocolVersion
  → ProtocolExecution（关联真实 Cell/Record）
  → Outcome（成功 / 部分成功 / 失败 / 未知 + 证据）
```

- 编辑已发布 Protocol 产生新版本，不原地改写历史执行依据。
- Fork 记录 `forkedFromVersionId`。
- V1 先保证模型、基础 CRUD 和 UI 成立，不做 PDF 市场、积分或虚假复现率。

## 7. AI 服务边界

AI 输入上下文按权限过滤后分层构造：

1. 当前图片与 Cell 元数据；
2. 最近 Record 时间序列；
3. 当前 Help Case、Response 与 Outcome；
4. 当前 Lab 内授权的相似案例；
5. 未来平台公开/授权案例与公开 Protocol。

输出必须区分可见现象、历史相似性、假设和需人工验证事项。RAG/案例检索优先于宣称模型已学习用户数据。训练、微调或跨 Lab 使用数据需要单独授权和治理。

## 8. 兼容迁移顺序

1. 新增 User/AuthIdentity 与新集合，不改旧 ID。
2. Mini 调用时幂等创建身份映射。
3. 双写 `ownerUserId/memberUserId`，保留 OPENID。
4. 所有旧 Cell/Record lazy backfill 为 private。
5. HelpOutcome shadow write，旧返回 shape 不变。
6. 后台脚本默认 dry-run、按 cursor 分批并核对数量。
7. 旧小程序回归通过后再让 Web/iOS 使用 V1。
8. 只有在真实迁移和回滚验证完成后，才讨论退役 OPENID/pair fallback。

## 9. 当前已知风险清单

- pair code 创建可能覆盖碰撞码，兑换也不是原子消费；
- Help legacy token 永不过期且不可撤销；
- Lab join code 缺少限流、轮换和成员移除；
- 删除/清空 Cell 可能遗留 Help、Lab、云图片和用量；
- `analyzeMicroscope` 缺少调用配额和文件 owner 校验；
- 查询固定上限且无 cursor，`seed` 串行写入可能部分失败；
- 仓库没有可审计的 CloudBase 数据库/存储规则，线上规则仍需人工核验。

这些问题应在新适配层、迁移和独立安全回归中修复；不能为了赶进度直接破坏旧小程序链路。
