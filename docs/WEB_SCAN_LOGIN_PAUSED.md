# Web 微信扫码登录：暂停记录

> 状态：暂停，等待预算允许 CloudBase 升级后继续。
> 日期：2026-08-27
> 对应 PR：#13 `feat: add WeChat mini-program scan login for Web`

## 当前决策

当前用户主体为个人主体，微信开放平台开发者资质认证不可用，因此不继续依赖“网站应用 + UnionID”作为当前正式登录路径。

当前采用的替代方向是：

`Web 显示小程序码 → 微信扫码打开显微日记体验版 → 小程序确认登录 → CloudBase 建立 Web Session → Web 读取同一 OPENID 下的真实 Cell / Record 数据`

旧 6 位连接码只保留为开发/故障 fallback，不作为正式用户登录方案。

## 已完成

- 新增独立 CloudBase 云函数 `cloudfunctions/webAuth`，未修改现有 `syncDiary` 生产记录链路。
- `webAuth` 已在 CloudBase 环境 `cloud1-d7gshvnkrf026e713` 上传并部署（云端安装依赖）。
- `webAuth` 环境变量已设置：`WEB_LOGIN_MINI_ENV=trial`，用于体验版扫码联调。
- CloudBase HTTP 网关路由已创建并启用：`/webAuth` → 云函数 `webAuth`。
- HTTP 路由跨域开关已开启、身份认证关闭、路径透传关闭。
- 小程序扫码确认页和 Web 扫码登录 Gate 已在 PR #13 实现并通过 CI / Vercel Preview。

## 当前阻塞点

Vercel Preview / Production 访问 CloudBase `/webAuth` 时，需要在 CloudBase HTTP 网关跨域设置中加入 Vercel 域名。

当前 CloudBase 套餐不支持所需跨域域名配置，因此本轮联调主动暂停，不付费升级。

这不是 Web 构建失败、`webAuth` 代码失败或小程序码逻辑失败。

## 恢复时从这里继续

1. 升级 CloudBase 到支持 HTTP 网关跨域域名配置的套餐。
2. 跨域白名单加入 `https://cell-diary.vercel.app` 与当时使用的 Vercel Preview 域名。
3. 联调阶段保持 `WEB_LOGIN_MINI_ENV=trial`。
4. 验证 Web create challenge → 小程序码 → 微信扫码 → 小程序确认 → Web poll confirmed → snapshot。
5. 真机联调完整通过后，再决定是否合并 PR #13。
6. 正式发布扫码登录对应小程序版本后，将 `WEB_LOGIN_MINI_ENV` 改为 `release`。

## 不要做的事

- 暂时不要合并 PR #13 到 `main`。
- 不要删除或重写当前线上 `syncDiary`。
- 不要继续折腾个人主体微信开放平台认证。
- 不要提交 AppSecret、微信私密凭证或其他 Secret 到 GitHub。

## 当前发行关系

- PR #14 / v1.2 小程序功能：已整合进 `main`，可作为本次小程序发行基线。
- PR #13 / Web 扫码登录：继续 Open、未合并、与本次小程序发行隔离。
- Web Production：`https://cell-diary.vercel.app`，扫码登录正式链路仍未接通。
