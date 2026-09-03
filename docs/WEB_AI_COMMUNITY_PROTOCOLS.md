# Web AI / Community / Protocol Beta

## 目标

网页端继续围绕同一条知识链工作：

`Cell → Observation / Record → Help → Judgment → Action → Outcome → Protocol → Execution → Outcome`

社区和 AI 都是这个网络的入口/辅助层，不创建第二套互相割裂的实验事实。

## AI 科研助手

入口：`/ai`

当前实现：

- 用户主动选择 Cell、Help Case、Protocol 后，前端构建结构化文字上下文；
- 默认不把显微图片、TIFF、图片 URL 或二进制内容发送给模型；
- 用户可以在发送前展开查看即将发送的文字上下文；
- 服务端 `/api/ai` 持有模型凭据，浏览器不会看到 API Key；
- Web 默认复用小程序 `analyzeMicroscope` 使用的腾讯 TokenHub OpenAI-compatible `chat/completions` 接口；
- 默认模型与当前小程序代码一致：`deepseek/deepseek-v4-flash-vision-exp`，可通过环境变量覆盖；
- AI 输出只展示在会话中，不自动覆盖 Cell / Record / Help / Protocol；
- AI 必须区分记录事实、推测和建议验证，不把同行回复当成 ground truth。

推荐服务器环境变量：

- `TOKENHUB_API_KEY`：复用小程序已有 TokenHub Key；该 Secret 需要分别配置在 Vercel，因为 CloudBase 与 Vercel 不共享环境变量；
- 可选 `VISION_API_BASE`，默认 `https://tokenhub.tencentmaas.com/v1`；
- 可选 `VISION_MODEL`，默认 `deepseek/deepseek-v4-flash-vision-exp`；
- Web 专用覆盖项仍支持 `CELL_DIARY_AI_API_KEY / CELL_DIARY_AI_API_BASE / CELL_DIARY_AI_MODEL / CELL_DIARY_AI_ENDPOINT`。

未配置 API Key 时 AI 功能保持关闭，页面会明确显示“AI 待配置”，不会把实验内容发送到第三方。API Key 永远不能放入 `NEXT_PUBLIC_*` 或仓库。

如果以后增加 AI 看图，必须增加独立的图片选择/授权动作，不能因为用户进入 AI 页面就自动上传现有显微图片。现有小程序 AI 看图仍保持“用户主动点击 → 临时上传 → 分析 → 尝试删除临时文件”的边界。

## 实验交流社区

入口：`/community`

产品结构已经支持：

- 求助讨论 / 经验分享 / Protocol / 结果复盘；
- 标题、正文、标签和课题组/公开可见范围；
- 可关联现有 Cell、Help Case、Protocol；
- 评论/追问；
- 社区内容通过关联关系回到原 Help / Protocol / Cell，不复制实验事实。

### 当前 Beta 边界

现阶段帖子和评论保存在 `microdiary.web.repository.v1` 浏览器本地仓库。因此它能完整验证社区交互和数据结构，但**不同用户之间尚不能实时互相看到内容**。

真正跨用户社区需要：

1. 正式统一用户身份；
2. 共享后端存储；
3. 服务端权限与内容安全；
4. public / lab 可见性在后端执行，而不是只依赖前端显示。

此前 Web 登录 / CloudBase 线上链路因费用和环境配置暂停，因此本次不偷偷恢复付费依赖，也不把 localStorage 描述成真正社区后端。社区实体 ID 与 Cell / Help / Protocol 关联字段已稳定设计，未来迁移时应原样保留。

## Protocol

入口：`/protocols`

当前网页可以：

- 创建 Protocol 草稿；
- 新增 Version，不覆盖旧版本；
- Fork 一套已有 Protocol，并保留 `forkedFromProtocolId`；
- 在指定 Cell 上开始一次 Run / Execution；
- Execution 永久绑定启动时的 `protocolVersionId`；
- 为一次 Run 记录独立 Protocol Outcome；
- 查看版本历史、真实执行和结果。

这与现有 `cloudfunctions/networkApi` 的 Protocol / Execution / Outcome 契约方向一致，未来启用共享后端时应复用现有实体，而不是重新设计。

## 数据升级原则

- 不更换 Web 主站 origin；
- 不清空早期 TIFF IndexedDB；
- 不为了社区/AI 改掉现有 `microdiary.web.repository.v1` localStorage key；
- 新字段优先使用向后兼容的 optional 字段；
- 真正迁云时保留已有 Cell / Record / Help / Protocol / Community ID 和引用关系；
- AI 生成内容除非用户明确确认，不自动成为实验事实或 Outcome。
