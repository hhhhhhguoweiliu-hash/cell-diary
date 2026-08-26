# 显微日记 Web P0

这是显微日记知识端的独立 Next.js App Router 基础。旧 `site/demo` 仍作为连接码只读桌面 fallback，本目录不修改小程序、CloudBase 或 iOS。

## 当前可运行范围

- 响应式 Dashboard；
- Cell 列表与单批 Cell Diary 时间线；
- Help Case 的 Response → 实际行动 → Outcome 闭环；
- Lab 列表、待帮看与已解决经验；
- Protocol / Version / Execution 的最小入口；
- `/diary/[id]` 的公开或 Share Grant 权限门；
- 版本化 localStorage mock repository；
- 旧 pair-code / Web Session 的隔离 fallback adapter。

页面顶部会持续显示“开发数据身份（Mock）”。Mock 身份不是正式登录，也不会被转换成微信 OPENID。正式数据接入时，Web 应消费共享 contract，并由服务端基于内部稳定 `userId` 做授权。

## 命令

```bash
npm install
npm run dev
npm run lint
npm run typecheck
npm run test
npm run build
npm run check
```

这些命令均可由 CI 直接调用。Node.js 要求 `>=20.9.0`。

## 本地数据

数据保存在 `microdiary.web.repository.v1`。Envelope 带 `schemaVersion`、`revision` 与 `savedAt`；未知版本会 fail closed 到可恢复的 P0 seed，而不会把未知结构静默解释成用户数据。界面中的“重置开发数据”只清理这一枚 Web mock key。

## 旧连接码 fallback

`src/lib/api/legacy-pair-adapter.ts` 只负责兼容旧 `webDiary` action RPC：

- `redeemPairCode`
- `status`
- `unlink`
- `snapshot`

它必须由调用方注入网关 URL，默认不启用，也没有正式登录 UI。Legacy Cell / Record 通过 adapter 保留原 ID、把时间统一为 Epoch milliseconds，并默认 `private`。不要把 ownerOpenId 当作 `userId`。

## 后端接入边界

当前 P0 是 mock-first。Live target 是 `cloudfunctions/networkApi` 的单端点 action-envelope API；`src/lib/api/action-client.ts` 不假设 REST 路由。读取方向是 `dashboard`、`cells.list/get`、`diary.get`、`help.*`、`labs.*`、`protocol.*`、`execution.*` 与 `outcome.*`；写入只面向 Help response/outcome 与 Protocol/Version/Execution/Outcome。Cell / Record 当前按只读实现，创建 Cell 与追加 Record 的按钮明确禁用，不假装后端已经支持写入。Web 中单独保存“实际行动”是提交 HelpOutcome 前的本机草稿阶段，不虚构 live action。

正式接入仍需要统一 User 会话、Share Grant 服务端校验与媒体签名 URL。所有鉴权必须发生在服务端；localStorage 仅用于本机开发数据和旧 fallback session，不是安全边界。
