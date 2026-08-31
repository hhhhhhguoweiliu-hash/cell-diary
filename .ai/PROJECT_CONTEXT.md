# Project Context — 显微日记

本文件是 AI 协作控制层的入口，不重复维护完整产品背景。

## Canonical sources

Codex 开始工作时应优先阅读：

- `docs/CODEX_PROJECT_CONTEXT.md`：完整产品背景、三端定位、Growth / Help / Lab Knowledge 等长期方向。
- `docs/AUTONOMOUS_BUILD_STATUS.md`：当前 `main` 的发行与恢复基线。
- `docs/MINIPROGRAM_SOURCE_LAYOUT.md`：微信小程序源码根、目录边界、路由和发行包体积的长期工程约束。
- `CHANGELOG.md`：已落地改动。
- 与当前任务直接相关的 `docs/` 文档和测试。

## 当前项目身份

- 项目：显微日记 / Cell Diary
- 仓库：`hhhhhhguoweiliu-hash/cell-diary`
- 默认主线：`main`
- 协作模式：用户负责想法与最终拍板；ChatGPT 负责 PM、去重、拆解、排序和跨会话汇总；Codex 负责代码执行、测试、commit 与把对话中的重要信息写回仓库；GitHub 是共享长期记忆。

## 当前优先级原则

1. 微信小程序发行与真实用户验证优先。
2. 不因为 Web / iOS 的长期工作阻塞小程序发行。
3. 不重新实现已经在 `main` 存在并验证过的能力。
4. 新想法先进入 `IDEA_INBOX.md`，未经确认不要自动变成产品功能。
5. 执行只来自用户明确指令或 `AUTO_QUEUE.md` 的 Ready/Running 项。

## 当前关键工程约束

- 微信小程序前端源码已经固定隔离在 `miniprogram/`。
- `project.config.json` 必须保持 `"miniprogramRoot": "miniprogram/"`。
- 开发小程序前端时使用 `miniprogram/pages/**`、`miniprogram/utils/**`、`miniprogram/app.*`；不要恢复根目录 `pages/**` / `utils/**` 作为主线源码。
- 小程序内部路由仍是 `/pages/...`，`miniprogram/` 只是仓库/构建层源码根，不是运行时路由前缀。
- 云函数仍在根目录 `cloudfunctions/`。
- 微信开发者工具打开仓库根目录，由 `miniprogramRoot` 决定编译范围。
- 该结构修复了曾经的 `source size 13148KB exceed max limit 2MB`；2026-08-31 用户已完成真实微信预览与核心功能冒烟验证。
- 详细规则见 `docs/MINIPROGRAM_SOURCE_LAYOUT.md`。未来若包体积异常，先检查源码根/项目导入路径，不要删业务功能或触碰用户数据。

## AI control files

- `.ai/IDEA_INBOX.md`：未经确认的新想法。
- `.ai/DECISIONS.md`：已确认长期决定。
- `.ai/AUTO_QUEUE.md`：允许 Codex 执行的任务队列。
- `.ai/STATE.md`：当前可恢复状态。
- `.ai/BLOCKED.md`：需要用户/外部条件的问题。
- `.ai/NIGHT_SHIFT.md`：无人值守执行协议。
- `.ai/CODEX_BOOTSTRAP_PROMPT.md`：给 Codex 的启动/自动化提示词。