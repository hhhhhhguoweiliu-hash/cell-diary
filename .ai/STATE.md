# STATE — 可恢复项目状态

> 最后初始化：2026-08-30
> 本文件只保存“下一轮 AI 恢复工作所需的当前状态”。长期产品背景见 `docs/CODEX_PROJECT_CONTEXT.md`。

## 当前基线

- 仓库：`hhhhhhguoweiliu-hash/cell-diary`
- 主线：`main`
- 当前发行优先级：微信小程序
- 当前总体状态：小程序已接近首轮发行验证；Web 与 iOS 已有基础但不作为当前发行阻塞项。

## 已确认主线状态

- Growth Loop 0.1：已进入 `main`。
- Help Case / Outcome：已进入 `main`。
- Lab Knowledge V1：已进入 `main`。
- 多操作/铺板记录：已进入 `main`。
- 显微图片原图/压缩图自主选择：已进入 `main`，用户已实际体验通过。
- 微信上传包源码根：已固定为 `miniprogram/`；本地测得 `369743` bytes（`361.1 KiB`），仓库根的 `marketing/` 不再进入小程序源码包。
- Mini Program CI：既有基线记录为通过。
- Web：Next.js P0 已进入主线，正式站点已有基础；真实统一登录/生产数据链路未完全接通。
- iOS：SwiftUI 基础工程、Simulator Build、Unit Tests 已有成功记录；不是当前优先线。
- Web 扫码登录 PR #13：冻结，不合并，除非用户明确恢复。

详见 `docs/AUTONOMOUS_BUILD_STATUS.md`。

## 当前 AI 协作状态

2026-08-30 已新增 Night Shift 控制层：

- `AGENTS.md`
- `.ai/PROJECT_CONTEXT.md`
- `.ai/IDEA_INBOX.md`
- `.ai/DECISIONS.md`
- `.ai/AUTO_QUEUE.md`
- `.ai/STATE.md`
- `.ai/BLOCKED.md`
- `.ai/NIGHT_SHIFT.md`
- `.ai/CODEX_BOOTSTRAP_PROMPT.md`

目标：用户在 ChatGPT 或 Codex 任一侧产生的重要信息都落到 GitHub；Codex 在额度/会话中断后可以从仓库继续。

## 当前 Night Shift 下一步

优先从 `.ai/AUTO_QUEUE.md` 的 `TASK-P0-001` 开始。

每轮规则：

1. 优先恢复 `RUNNING`；
2. 再执行最高优先级 `READY`；
3. 每个稳定里程碑测试 + commit + 更新本文件；
4. 需要人的问题写 `BLOCKED.md` 后跳过；
5. 不恢复 PR #13；
6. 不生产部署；
7. 不自行发明产品功能。

## 最近 checkpoint

- 2026-08-31：完成微信小程序上传源码根隔离，代码 commit `c524a01d719213a336f89ff554f27d750f4bd118`；发行守卫、相关兼容性测试、云契约与语法检查全部通过。
- 真实微信预览/上传尚未触发，因为会向微信发送源码；发布前需要用户明确确认后执行。
- AI 协作层由 ChatGPT PM 初始化并直接写入 `main`。各文件由独立文档 commit 创建；具体 SHA 可从 git log 查看。

## 下一轮 Codex 启动动作

读取根目录 `AGENTS.md`，然后读取 `.ai/` 全部控制文件与 `docs/AUTONOMOUS_BUILD_STATUS.md`，确认 git status 后执行 Night Shift。
