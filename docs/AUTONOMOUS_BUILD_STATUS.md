# 显微日记自主开发状态

> 最后更新：2026-08-26（Codex 多 Agent 开发进行中）

## 当前目标

在不破坏已供首批用户验证的微信小程序链路前提下，建立三端共享的业务模型与 API 方向，并把 Web 和 iOS 推进到可运行、可继续测试的基础版本。

## 当前分支与基线

- 开发分支：`codex/autonomous-web-ios-foundation`
- 开始时 `main`：`9bbf5e0 docs: align README with Growth Help and Lab Knowledge V1`
- 开始时工作树已有未跟踪 `.tools/`；它是既有本地工具目录，不纳入本轮产品提交。
- 最近有效阶段提交：尚未创建（本轮第一阶段正在进行）

## Agent 状态

| 角色 | 状态 | 当前任务 |
|---|---|---|
| 主 Agent / PM / 集成 | 进行中 | 阅读战略与代码、划分修改边界、维护状态、集成与审查 |
| 后端与领域架构 | 进行中 | 审计 CloudBase、数据模型、权限、兼容与统一 API |
| Web 产品 | 进行中 | 审计 Web/Vercel 原型、路由、构建和产品缺口 |
| iOS 原生 | 进行中 | 在独立 `ios/` 目录建立 SwiftUI 基础与核心实验流程 |

## 已确认现状

- 微信小程序是可用 Beta 基础，发行版 AI 页面未注册，不能因 Web/iOS 开发做破坏性重构。
- `syncDiary` 当前以微信 `OPENID` 作为过渡 owner/member 标识，已支持 Cell/Record 同步、Lab、Help Case、结构化回复和 Outcome。
- `webDiary` 当前仅支持连接码 Session 的 `status`、`snapshot`、`unlink` 与兑换；这是开发 fallback，不是正式统一身份。
- 现有 Web 是 `site/demo/index.html` 单文件电脑镜像，缺少 Cell Diary、Help、Lab、Protocol、公开页面和现代构建/测试基础。
- 当前机器是 Windows，有 Node.js，但没有 Xcode；iOS 可完成源码、工程结构和静态检查，最终编译/模拟器验证需要 Mac。

## 已完成

- 完整任务说明已读取。
- 已建立隔离开发分支。
- 已启动后端、Web、iOS 三条并行工作线。
- 已盘点仓库目录、Git 基线、现有 CloudBase/Web fallback 和小程序发行配置。

## 正在进行

- 统一领域模型、权限枚举、API contract 与旧字段映射。
- Web 技术基线和 P0 页面/API 实施边界确认。
- iOS SwiftUI 项目基础与 mock-first 核心流程。

## 下一步

1. 汇总三个 Agent 审计，冻结共享契约与目录所有权。
2. 先提交文档/契约阶段，再分别实施 Web、后端兼容适配和 iOS。
3. 每条线执行 Build/Test/Review，主 Agent 做跨端 schema 与隐私复核。
4. 更新人工事项和恢复说明，再分阶段提交。

## Blockers

- 微信网站应用扫码登录所需账号审核、AppID/AppSecret、域名确认和人工授权当前不可由 Codex代办；开发继续使用明确标记的 fallback/mock。
- Windows 无法完成 Xcode 编译、签名、Simulator 和相机真机验证；不阻塞源码与工程实现。
- 未经用户回来确认，不进行正式 Vercel 生产发布、App Store 发布或生产数据迁移。

## 如何恢复工作

1. 进入仓库并确认分支：`git status --short --branch`。
2. 阅读本文件与 `docs/MANUAL_ACTIONS_REQUIRED.md`。
3. 查看最近阶段提交：`git log --oneline -10`。
4. 依次运行各新增目录 README 中的本地验证命令。
5. 若某条线未完成，从“正在进行 / 下一步”继续；不要回滚已通过验证的阶段提交。
