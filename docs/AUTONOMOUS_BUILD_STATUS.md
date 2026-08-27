# 显微日记自主开发状态

> 最后更新：2026-08-27（Web 已上线 Vercel；个人主体扫码登录 PR #13 已通过 CI，等待 CloudBase 部署/小程序版本验证后合并）

## 当前产品工程状态

显微日记目前已形成三个客户端方向：

- 微信小程序：当前第一版已上线；GitHub 后续版本包含 Growth / Help / Lab 等增强功能，但尚未全部发布。
- Web：Next.js P0 已上线 Vercel，生产域名 `https://cell-diary.vercel.app`，GitHub `main` 与 Vercel 自动部署已打通。
- iOS：SwiftUI P0 已在 GitHub macOS / Xcode 16.4 完成 Simulator Build 与 Unit Tests。

## 当前主线

- Web/iOS foundation 已通过 PR #12 合并到 `main`：`4bea035 feat: establish unified Web and iOS foundation`。
- 当前最新已合并状态文档 commit：`01f55617eb59de21e6105e7432a058265a6105a3`。
- 当前待合并：PR **#13 `feat: add WeChat mini-program scan login for Web`**，分支 `feat/web-mini-scan-login`。
- PR #13 已通过 Web / Network CI；在真实 `webAuth` CloudBase 部署和小程序扫码链路验证前暂不合并，以免 Vercel production 先调用尚未部署的登录后端。

## 身份架构最新决策

### 已确认现实约束

- 当前显微日记小程序主体为**个人**。
- 微信开放平台开发者资质认证不可由个人主体申请，因此当前不把“网站应用 + UnionID”作为发布阻塞或正式近期方案。
- 小程序当前 CloudBase 数据仍以微信 Mini Program `OPENID` 作为过渡 owner/member 标识。
- 6 位连接码不再作为普通用户正式登录产品体验，只保留为隐藏开发/灾备 fallback。

### 当前正式桥接方案

```text
cell-diary.vercel.app
        ↓
生成动态显微日记小程序码
        ↓
用户微信扫码
        ↓
打开显微日记小程序 web-login 页面
        ↓
用户显式确认“登录这台电脑”
        ↓
CloudBase 从小程序上下文取得 OPENID
        ↓
建立短期 Web Session
        ↓
Web 读取该 OPENID 在 CloudBase 中的 Cell / Record / 云端图片
```

这使个人主体阶段也能获得“微信扫一扫登录”的正常产品体验，不要求用户输入连接码，也不要求开放平台 UnionID。

长期仍保留 provider-agnostic 内部 `userId` 方向；未来主体升级并可使用开放平台时，可把 Mini OPENID / UnionID / Apple / Google / Email 等身份映射到同一个内部用户，无需推翻业务数据模型。

## PR #13 已实现

### 独立 `webAuth` 云函数

新增 `cloudfunctions/webAuth`，**不修改当前 `syncDiary` 生产记录链路**。

能力：

- `wxacode.getUnlimited` 生成带 challenge 的动态小程序码；
- challenge 5 分钟过期；
- 浏览器持有独立 session secret，二维码中不携带 Web session token；
- 小程序 `inspect / confirm / cancel`；
- 浏览器 `create / poll / sessionStatus / snapshot / unlink`；
- 扫码确认后写入兼容的 `cell_diary_web_sessions`；
- session 30 天，可退出撤销；
- `snapshot` 按 Mini OPENID 读取真实 `cell_diary_cells` / `cell_diary_records`；
- 为已手动上传 CloudBase 的显微图片生成临时 URL；
- 不需要提交微信 AppSecret。

### 小程序确认页

新增：

- `pages/web-login/web-login.js`
- `pages/web-login/web-login.wxml`
- `pages/web-login/web-login.wxss`
- `pages/web-login/web-login.json`

并注册进 `app.json`。

页面展示电脑/浏览器信息，明确告知将读取哪些显微日记数据，要求用户显式点击“确认登录”或“取消”。

### Web

新增扫码登录 Gate：

- 默认不展示连接码；
- 显示显微日记小程序码；
- 手机确认后自动登录；
- 登录后 Cell / Record / 已上传云端图片来自真实小程序 CloudBase 数据；
- 演示数据仍保留为明确标识的“先看看演示版”；
- 退出网页版会撤销 Web Session；
- 当前 Live 模式**不混入假的 Help/Lab/Protocol 数据**，这些统一业务对象等 `networkApi` 部署后再接入。

### 当前同步边界

第一阶段：

```text
小程序 = Cell / Record 主要写入端
CloudBase = 共享数据源
Web = 同一微信身份下的 Cell / Record 读取端
```

暂时不开放 Web/iOS 任意修改 Cell / Record，避免本地优先小程序与 Web 同时写造成 split-brain。完整双向同步仍需 revision / checkpoint / tombstone / conflict 规则。

## 验证证据

| 范围 | 结果 |
|---|---|
| Web foundation | ESLint ✅ TypeScript ✅ Vitest ✅ Next.js production build ✅ |
| iOS | Xcode 16.4 Simulator Build ✅ Unit Tests ✅ |
| PR #13 Network/scan auth | Shared contract ✅ networkApi tests ✅ `webAuth` syntax ✅ mini web-login JS syntax ✅ app.json parse ✅ |
| PR #13 Web | 修复 React effect lint 后 Web / Network CI **全绿 ✅** |
| Vercel | `cell-diary.vercel.app` Production Ready；GitHub main 自动部署已连接 ✅ |
| 当前 production scan login | **尚未启用**：PR #13 未合并，`webAuth` 尚未部署，下一版小程序尚未发布 |

## 下一步（严格顺序）

1. 在 CloudBase 环境部署 `cloudfunctions/webAuth`；不要替换 `syncDiary`。
2. 给 `webAuth` 配置 HTTP 网关路径 `/webAuth`。
3. 若先用小程序体验版联调，将 `WEB_LOGIN_MINI_ENV` 设置为 `trial`，并确保体验版包含 `pages/web-login/web-login`。
4. 真机跑通：Web 生成小程序码 → 微信扫码 → 小程序确认 → Web 登录 → 看到该用户真实 Cell/Record/云端图片。
5. 链路验证通过后合并 PR #13 到 `main`，由 Vercel 自动部署正式 Web 登录界面。
6. 下一版小程序审核发布后将扫码码环境切回 `release`/默认。
7. 后续部署 `networkApi`，接 Help / Lab / Protocol / ShareGrant 和稳定内部 userId。

## 仍存在的人工/环境阻塞

- `webAuth` CloudBase 真实部署和 HTTP 网关配置需要用户账号环境操作。
- 当前已上线的第一版小程序没有 `pages/web-login/web-login`，正式扫码登录必须依赖下一版小程序；体验版可先联调。
- `networkApi` 尚未部署，因而 Web Live 模式当前首先解决 Cell/Record/云端图片，不宣称 Help/Lab/Protocol 已全量跨端同步。
- iOS 真机 Camera/Photos、签名、TestFlight 仍未验证。
- 多端 Cell/Record 双向写入仍需同步协议。

## 恢复工作指南

1. 查看 PR #13 是否仍开放及 CI 是否保持全绿。
2. 阅读 `docs/MANUAL_ACTIONS_REQUIRED.md`。
3. 先部署/联调 `webAuth`，不要先重写 `syncDiary`。
4. 不把真实 AppSecret、OPENID、Apple signing material 提交到 Git。
5. 真实扫码链路验证通过后再合并 PR #13，从而避免生产 Web 先出现失效的登录入口。
