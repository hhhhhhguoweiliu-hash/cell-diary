# 显微日记 Web Beta

这是显微日记知识端的 Next.js App Router 应用。网页围绕同一条实验知识链工作：Cell / Record → Help → Action → Outcome → Protocol / Execution / Outcome；AI 与社区都是辅助入口，不复制成第二套实验事实。

## 当前可运行范围

- 响应式 Dashboard；
- Cell 列表与单批 Cell Diary 时间线；
- Help Case 的 Response → 实际行动 → Outcome 闭环；
- Lab 列表、待帮看与已解决经验；
- Protocol 创建、版本、Fork、Execution / Run 与 Outcome；
- 实验交流社区产品流程：发帖、标签、评论并关联 Cell / Help / Protocol；
- AI 科研助手：用户显式选择 Cell / Help / Protocol 文字上下文后提问；默认不发送图片；
- `/diary/[id]` 的公开或 Share Grant 权限门；
- `/microscopy-import` 的本地 TIFF 解析、记录、备份与恢复；
- 版本化 localStorage Beta repository；
- 旧 pair-code / Web Session 的隔离 fallback adapter。

页面顶部会显示“Beta 本地工作区”。当前浏览器工作区不是正式跨端登录。社区帖子/评论目前也先保存在当前浏览器：这让产品流程和引用关系可以真实操作，但不同用户之间尚不会实时互相看到内容。真正跨用户社区必须接入统一用户会话、共享后端、服务端可见性与内容安全。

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

主知识工作区保存在 `microdiary.web.repository.v1`。Envelope 带 `schemaVersion`、`revision` 与 `savedAt`；AI/社区新增字段保持向后兼容，不更换这枚 key。社区帖子和评论作为可迁移实体保存，未来迁云时要保留其 ID 以及对 Cell / Help / Protocol 的引用。

TIFF 显微图片工作区使用独立 IndexedDB `cell-diary-web` / `microscopyRecords`，其数据保护、完整备份与跨版本规则见 `../docs/WEB_MICROSCOPY_IMPORT.md`。

## AI 配置

AI 页面和服务端路由已经接好，但默认处于未配置状态。复制 `.env.example` 的变量到本地或部署平台的 server-side environment variables：

```bash
CELL_DIARY_AI_API_KEY=
CELL_DIARY_AI_MODEL=
CELL_DIARY_AI_ENDPOINT=https://api.openai.com/v1/responses
```

也兼容 `OPENAI_API_KEY` / `OPENAI_MODEL` fallback。不要使用 `NEXT_PUBLIC_*` 暴露 API Key。

`/api/ai` 默认只接收用户在 `/ai` 页面明确选择的结构化文字上下文；显微图片、TIFF、图片 URL 不会自动进入模型请求。前端可展开查看将发送的上下文。AI 输出不会自动写回原始 Cell / Record / Help / Protocol。

更完整边界见 `../docs/WEB_AI_COMMUNITY_PROTOCOLS.md`。

## 旧连接码 fallback

`src/lib/api/legacy-pair-adapter.ts` 只负责兼容旧 `webDiary` action RPC：

- `redeemPairCode`
- `status`
- `unlink`
- `snapshot`

它必须由调用方注入网关 URL，默认不启用，也没有正式登录 UI。Legacy Cell / Record 通过 adapter 保留原 ID、把时间统一为 Epoch milliseconds，并默认 `private`。不要把 ownerOpenId 当作 `userId`。

## 后端接入边界

当前 Beta 仍是 local-first。Live target 是 `cloudfunctions/networkApi` 的单端点 action-envelope API；`src/lib/api/action-client.ts` 不假设 REST 路由。已有共享契约覆盖 `dashboard`、`cells.*`、`diary.get`、`help.*`、`labs.*`、`protocol.*`、`execution.*` 与 `outcome.*`。

Protocol 网页的实体结构与这套 live contract 对齐，所以以后打开后端不会重新设计 Protocol 数据。社区共享 action 暂未虚构：真正上线跨用户社区时，应先扩展共享 contract、权限与内容安全，再把现在的本地 CommunityPost / CommunityComment 迁移过去。

正式接入仍需要统一 User 会话、Share Grant 服务端校验与媒体签名 URL。所有鉴权必须发生在服务端；localStorage 仅用于当前浏览器 Beta 数据和旧 fallback session，不是安全边界。
