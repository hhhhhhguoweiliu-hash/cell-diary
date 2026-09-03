# STATE — 可恢复项目状态

> 最后更新：2026-09-03
> 本文件只保存“下一轮 AI 恢复工作所需的当前状态”。长期产品背景见 `docs/CODEX_PROJECT_CONTEXT.md`，阶段交接见 `docs/HANDOFF_2026-09-03.md`；若旧交接中的提醒模板信息与本文件冲突，以本文件和 `docs/WECHAT_NEXT_ACTION_REMINDERS.md` 为准。

## 当前基线

- 仓库：`hhhhhhguoweiliu-hash/cell-diary`
- 主线：`main`
- 当前发行优先级：微信小程序真实用户稳定 + 电脑网页 TIFF 实验工作流验证。
- 用户协作偏好：需要改代码时优先直接操作 GitHub、开 PR、CI 绿后合并；不要默认切 Work，除非用户明确要求。

## 已确认主线状态

- Growth Loop、Help Case / Outcome、Lab Knowledge、多操作/铺板、翻车日记均已进入 `main`。
- 历史观察支持修改真实记录日期和时间。
- 微信上传包 `13148KB > 2MB` 问题已关闭：小程序源码固定在 `miniprogram/`，`project.config.json` 使用 `miniprogramRoot`。不要回退。
- Web 扫码登录 PR #13 继续冻结，不合并，除非用户明确恢复。

## 微信“下一步到点提醒”

### 已完成并真实验证

微信到点提醒链路已经在真机上真实跑通：

用户设置下一步 + 具体时间 → 点击开启提醒 → 微信一次性订阅授权 → 云端 Reminder → `reminder-every-5-min` 定时扫描 → 微信“服务通知”。

已确认：

- TAP gesture 问题已由 PR #35 修复；`wx.requestSubscribeMessage` 前不能有异步云调用。
- 模板 ID 大小写误写问题已修复。
- 提醒时间可在授权前选择。
- Reminder 创建会等待云端确认，不再 fire-and-forget。
- `developer / trial / formal` 会按当前小程序运行版本保存并用于发送。
- 云端定时触发器必须真实存在；仅有 `config.json` 不代表已经上传触发器。
- 用户已经实际收到微信“服务通知”，所以“是否能从微信主动提醒”这一核心闭环已验收通过。

### 当前模板（2026-09-03 切换）

为避免“责任人委派通知”的办公语义，当前新订阅模板改为：

- 标题：`待办事项提醒`
- 模板编号：`15788`
- 模板 ID：`ORW29UTQDRjKULCZu7d3zvVfQjNhkPhxi4SyBZV4tPM`
- `thing21` = 所属项目（Cell / 样本名称）
- `time11` = 提醒时间
- `thing1` = 待办内容（“请按计划完成本次细胞培养操作”）
- `thing20` = 任务名称（换液 / 传代 / 加药 / 观察拍照 / 其他）
- 配置版本：`4`

旧模板 `责任人委派通知`（ID `neGrOhtI2yPJLMVecO6Fsga1ktQdf9LvHn8Qj5vm-2Q`）只保留云端发送兼容，用于切换前已授权并创建的 pending Reminder；新订阅不再请求旧模板。

**当前只需做一次新模板烟雾测试：** 重新部署 `reminderService` 后，新建一条提醒，确认授权弹窗标题变成“待办事项提醒”，并确认服务通知内容字段正常。核心发送链路本身已经通过验收，不要重新设计。

详见 `docs/WECHAT_NEXT_ACTION_REMINDERS.md`。

## TIFF / 电脑显微图片最终方案

当前不要再尝试让个人主体微信小程序直接承担电脑 TIFF 导入。

真实验证结论：

- PC `wx.chooseMedia` 原生文件过滤器不包含 TIF/TIFF，JS 无法扩展。
- 当前 PC 微信不提供可用的 `wx.chooseExternalFile`。
- 禁止使用 `wx.chooseMessageFile` 作为图片入口，因为它会把工作流变成微信聊天/文件传输助手。
- PR #37 的小程序 `web-view` 内嵌导入被个人主体缺少业务域名能力卡住，已退出生产路径。

现阶段正式电脑入口：

`https://cell-diary.vercel.app/microscopy-import`

PR #38 将其改成独立网页工作流；PR #40 清理小程序中的 blocked web-view 路径。

网页当前：

- 从 Windows/macOS 文件夹直接选择 JPG/JPEG/PNG/GIF/WEBP/BMP/SVG/ICO/TIF/TIFF；
- TIFF 使用 UTIF 浏览器本地解码；
- 最多 20 张，单文件 80 MB，约 2500 万像素保护；
- 可填写细胞/样本名称、观察时间、操作、备注；
- 可下载 PNG 预览、导出 JSON；
- 记录与预览存在当前浏览器 IndexedDB；
- 原始科研文件不自动上传云端；
- 当前尚未和微信小程序 Cell / Record 自动同步，也不要求微信登录。

**尚待最终验收：** 用户还没有用真实实验室 TIFF 完整验证独立网页的新版本。当前真正剩余的 P0 是这项。

详见 `docs/WEB_MICROSCOPY_IMPORT.md`。

## 小程序图片与隐私当前边界

- 手机“添加图片”：`wx.chooseMedia` 系统相册。
- PC 微信小程序：只用客户端原生支持的普通图片选择。
- TIFF / 显微原图：走独立电脑网页。
- 小程序不再注册 microscopy web-view 导入页。
- 不使用 `wx.chooseMessageFile`。
- 当前仓库小程序隐私清单收敛为 4 项：摄像头、微信昵称/头像、相册（仅写入）、选中的照片或视频信息。
- “选中的文件”曾被用户提交微信后台审核，但主线现在已不需要；后续可清理旧声明，不得为了匹配声明重新引入聊天文件 API。
- 剪贴板只写入 (`wx.setClipboardData`)，不读取 (`wx.getClipboardData`)。

## 当前 P0

1. **独立网页 TIFF 真文件验收**：打开 `https://cell-diary.vercel.app/microscopy-import`，真实 TIFF 选择 → 预览 → 保存 → 刷新后记录仍在 → PNG 下载。
2. **提醒仅剩新模板烟雾测试**：确认“待办事项提醒”授权和服务通知显示正常；微信主动服务通知核心闭环已经验收通过。

TIFF 验收通过后再讨论网页与小程序统一账号、Cell/Record 同步；不要在验收前重新引入复杂登录。

## 当前 AI 协作与恢复顺序

下一轮建议读取：

1. `docs/HANDOFF_2026-09-03.md`
2. `.ai/STATE.md`
3. `AGENTS.md`
4. `docs/WECHAT_NEXT_ACTION_REMINDERS.md`
5. `docs/WEB_MICROSCOPY_IMPORT.md`
6. `docs/WECHAT_PRIVACY_DECLARATIONS.md`
7. `docs/MINIPROGRAM_SOURCE_LAYOUT.md`
8. `docs/CODEX_PROJECT_CONTEXT.md`
9. `CHANGELOG.md`

然后确认 `main` 最新提交再开始工作。

## 不可回归

- 不破坏现有 Cell / Record 本地数据。
- 不随意 `reset --hard` / `stash pop`。
- 不恢复 PR #13，除非用户明确要求。
- 不让 TIFF 依赖微信聊天文件。
- 不把个人主体小程序 `web-view` 当当前生产路径。
- 不自动上传原始 TIFF；未来云归档必须显式授权。
- 不把网页 IndexedDB 宣传为云备份。
- 不把同行判断当 Ground Truth。
- 小程序源码根保持 `miniprogram/`。
