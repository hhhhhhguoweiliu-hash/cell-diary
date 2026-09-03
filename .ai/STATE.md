# STATE — 可恢复项目状态

> 最后更新：2026-09-03
> 本文件只保存“下一轮 AI 恢复工作所需的当前状态”。长期产品背景见 `docs/CODEX_PROJECT_CONTEXT.md`，本阶段详细交接见 `docs/HANDOFF_2026-09-03.md`。

## 当前基线

- 仓库：`hhhhhhguoweiliu-hash/cell-diary`
- 主线：`main`
- 2026-09-03 功能基线：`0025344ec65b0dbb7d23a6ea91e8a3a3a0ef8015`；其后仅新增/更新交接文档，直到本次提醒修复分支。
- 当前发行优先级：微信小程序真实用户稳定 + 电脑网页 TIFF 实验工作流验证。
- 当前用户协作偏好：需要改代码时优先直接操作 GitHub、开 PR、CI 绿后合并；不要默认切 Work，除非用户明确要求。

## 已确认主线状态

- Growth Loop、Help Case / Outcome、Lab Knowledge、多操作/铺板、翻车日记均已进入 `main`。
- 历史观察支持修改真实记录日期和时间。
- 微信上传包 `13148KB > 2MB` 问题已关闭：小程序源码固定在 `miniprogram/`，`project.config.json` 使用 `miniprogramRoot`。不要回退。
- Web 扫码登录 PR #13 继续冻结，不合并，除非用户明确恢复。

## 微信“下一步到点提醒”

已实现用户主动订阅的一次性到点提醒：

- 模板 ID：`neGrOhtI2yPJLMVecO6Fsga1ktQdf9LvHn8Qj5vm-2Q`
- 注意：`OhtI2y` 中是**大写 I**，不是小写 `l`。
- `time33` = 提醒日期
- `thing24` = 项目名称
- `thing12` = 任务名称
- 云函数：`cloudfunctions/reminderService`
- 定时触发设计：`reminder-every-5-min`

首次真机测试曾报 `requestSubscribeMessage:fail can only be invoked by user TAP gesture`。PR #35 已修复：用户点“开启提醒”后第一时间调用 `wx.requestSubscribeMessage`，之前不允许出现 await 云调用；CI 有防回归检查。

2026-09-03 真机继续验收时又发现两项问题：

1. 仓库模板 ID 把后台真实的大写 `I` 误写成了小写 `l`，导致 `requestSubscribeMessage:fail:No template data return`；当前修复要求前端和 `reminderService` 使用上面的真实模板 ID。
2. “提醒时间”原先只有授权成功后才显示，流程写反；应当是先选事项 + 日期 + 具体时间，再点“开启提醒”发起订阅授权。

**尚待最终验收：** 修复合并并重新部署后，先确认真机能弹出订阅授权，再跑一次约 10 分钟的真实到点提醒闭环；如果授权成功但未收到，再查 `reminderService` 最新部署和定时触发器。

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

**尚待最终验收：** 用户还没有在当前会话用真实实验室 TIFF 完整验证独立网页的新版本。下一轮优先测试。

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
2. **微信到点提醒真机闭环验收**：先选事项/日期/具体时间 → 订阅授权 → 保存 → 退出 → 实际收到通知 → 点击返回对应 Cell。

两项通过后再讨论网页与小程序统一账号、Cell/Record 同步；不要在验收前重新引入复杂登录。

## 当前 AI 协作与恢复顺序

项目已有 GitHub 持久状态层：`AGENTS.md`、`.ai/` 控制文件、docs 与 CHANGELOG。

下一轮建议读取：

1. `docs/HANDOFF_2026-09-03.md`
2. `.ai/STATE.md`
3. `AGENTS.md`
4. `docs/WEB_MICROSCOPY_IMPORT.md`
5. `docs/WECHAT_PRIVACY_DECLARATIONS.md`
6. `docs/MINIPROGRAM_SOURCE_LAYOUT.md`
7. `docs/CODEX_PROJECT_CONTEXT.md`
8. `CHANGELOG.md`

然后确认 `git status` 和 `main` 最新提交再开始工作。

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
