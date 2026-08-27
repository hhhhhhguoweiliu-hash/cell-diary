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
- 小程序已新增 `pages/web-login/web-login` 登录确认页，并已上传为体验版用于联调。
- Web 已新增微信扫码登录 Gate，Vercel Preview 构建成功，可显示“用微信扫一扫，继续你的 Cell Diary”页面。
- PR #13 代码与 CI 已通过；当前保持未合并，避免未完成的扫码链路进入 `main` / Production。

## 当前阻塞点

Vercel Preview 访问 CloudBase `/webAuth` 时，需要在 CloudBase HTTP 网关跨域设置中加入 Vercel 域名。

在当前 CloudBase 免费/个人版套餐中，控制台提示该跨域域名配置能力当前版本不支持，需要升级套餐；页面显示个人版升级价格为约 19.90 元/月（2026-08-27 当时页面价格，未来以控制台实际价格为准）。

因此本轮联调暂停，不付费升级。

当前可观察到的现象：

- Vercel Preview 登录页正常加载；
- 页面提示“网页登录服务暂时不可用”；
- 点击重新生成二维码没有成功请求到 `webAuth`；
- `webAuth` 云函数日志没有对应调用记录；
- 这与 HTTP 网关跨域请求未放行的现状一致。

## 恢复时从这里继续

预算允许后：

1. 在 CloudBase 升级到支持 HTTP 网关跨域域名配置的套餐。
2. HTTP 网关 → 跨域设置，至少加入：
   - `https://cell-diary.vercel.app`
   - 当前 PR #13 对应的 Vercel Preview 域名（联调期间可变化，以当时 Preview URL 为准）。
3. 保持 `/webAuth` → `webAuth` 路由启用。
4. 联调阶段保持 `WEB_LOGIN_MINI_ENV=trial`。
5. 打开 PR #13 的 Vercel Preview，确认二维码能够生成。
6. 微信扫码后确认进入“显微日记”体验版的 `pages/web-login/web-login`。
7. 手机点击“确认登录”。
8. 验证 Web 自动建立 Session，并读取该 OPENID 对应的真实 Cell / Record / 已上传云端图片。
9. 验证退出登录与 Session 撤销。
10. 真机联调全部通过后，再决定是否合并 PR #13。
11. 正式发布下一版小程序后，将 `WEB_LOGIN_MINI_ENV` 从 `trial` 改为 `release`。

## 不要做的事

- 暂时不要合并 PR #13 到 `main`。
- 不要删除或重写当前线上 `syncDiary`。
- 不要为了这个功能继续折腾个人主体微信开放平台认证。
- 不要提交 AppSecret、微信私密凭证或其他 Secret 到 GitHub。
- 暂时不要把扫码登录失败误判为 Web 前端构建失败；当前 Vercel Preview 页面已正常构建。

## 相关线上/开发状态

- Web Production：`https://cell-diary.vercel.app`，仍保持当前已上线版本。
- 扫码登录开发分支：`feat/web-mini-scan-login`。
- PR：#13，保持 Open / 未合并。
- CloudBase 环境：`cloud1-d7gshvnkrf026e713`。
- HTTP 路由：`/webAuth`。

本文件用于以后恢复工作时直接从阻塞点继续，避免重复排查微信开放平台个人主体限制、体验版环境、CloudBase 路由和 Vercel Preview 等问题。
