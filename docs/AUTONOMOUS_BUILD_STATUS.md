# 显微日记自主开发状态

> 最后更新：2026-08-26（本轮多 Agent 开发与主 Agent 集成完成）

## 当前目标

在不破坏已供首批用户验证的微信小程序链路前提下，建立三端共享的业务模型与 API 方向，并把 Web 和 iOS 推进到可运行、可继续测试的基础版本。

## 当前分支与基线

- 开发分支：`codex/autonomous-web-ios-foundation`
- 开始时 `main`：`9bbf5e0 docs: align README with Growth Help and Lab Knowledge V1`
- 开始时工作树已有未跟踪 `.tools/`；它是既有本地工具目录，不纳入本轮产品提交。
- 阶段提交：
  - `0924eaf chore: establish autonomous build contracts`
  - `173ba94 feat: add unified network API foundation`
  - `51aa7ee test: lock canonical network payloads`
  - `6ee3156 feat: add native iOS diary foundation`
  - `5c5b926 feat: add web knowledge workspace`

## Agent 状态

| 角色 | 状态 | 交付结果 |
|---|---|---|
| 主 Agent / PM / 集成 | 已完成 | 冻结契约、整合三条工作线、修复跨端 DTO/权限问题、执行最终 QA 与提交 |
| 后端与领域架构 | 已完成交付 | 共享 schema、兼容映射、增量 `networkApi`、安全迁移脚本与测试 |
| Web 产品 | 已完成交付 | Next.js Web P0、知识闭环、ShareGrant 门禁、响应式与测试 |
| iOS 原生 | 已完成源码交付 | SwiftUI Mock-first 基础、原生媒体入口、API 边界、测试与 macOS CI |

## 已确认现状

- 微信小程序是可用 Beta 基础，发行版 AI 页面未注册，不能因 Web/iOS 开发做破坏性重构。
- `syncDiary` 当前以微信 `OPENID` 作为过渡 owner/member 标识，已支持 Cell/Record 同步、Lab、Help Case、结构化回复和 Outcome。
- `webDiary` 当前仅支持连接码 Session 的 `status`、`snapshot`、`unlink` 与兑换；这是开发 fallback，不是正式统一身份。
- 旧 `site/demo/index.html` 仍保留为连接码只读 fallback；新增 `web/` 是独立 Next.js 知识端，不替换旧入口。
- 当前机器是 Windows，有 Node.js，但没有 Xcode；iOS 可完成源码、工程结构和静态检查，最终编译/模拟器验证需要 Mac。

## 已完成

- 建立 14 个实体的 `shared/contracts/v1/domain.schema.json`，统一 Epoch milliseconds、稳定 `userId`、权限范围、Help Outcome、Protocol 执行和独立 ShareGrant。
- 新增 CloudBase `networkApi`：复用旧 Pair Session 完成身份映射；Cell/Record 暂时只读；Help、ShareGrant、Protocol/Version/Execution/Outcome 提供受控写入；迁移脚本默认 dry-run、只做增量补齐。
- 新增 `web/`：Dashboard、Cell Diary、Help 闭环、Lab 经验、Protocol 入口和 `/diary/[id]` 授权只读页；Mock 数据明确标识，未伪装正式登录或生产 API。
- 新增 `ios/`：SwiftUI iOS 17 工程描述、首页/Cell/记录核心流程、Photos/Camera/Preview/Share Sheet、Mock service、统一 API 读取层和 macOS CI。
- 修复集成审查发现的问题：iOS 不再把旧 `visibility=link` 伪造为永久授权；DTO 同时兼容 canonical/legacy ID 与 context；Record 承接权限和 `observedAt`；Passage 自动加一可回退；图片保留原 MIME 并显示导入错误；未配置 App Icon 不再被强制编译。
- 保留小程序、`syncDiary`、`webDiary` 与 `site/demo` 原行为；未部署、未迁移生产数据、未写入 Secret。

## 验证证据

| 范围 | 结果 |
|---|---|
| 共享契约 | `CONTRACT_VALID version=1.0.0 entities=14` |
| `networkApi` | 13/13 Node tests；`node --check` 通过；canonical ID/context/observedAt/access scope 有独立断言 |
| Web 静态质量 | ESLint 通过；TypeScript 通过；Vitest 5 files / 8 tests 通过 |
| Web 生产构建 | Next.js 16.3.3 build 通过；`/`、`/cells`、`/help`、`/labs`、`/protocols` 及动态 Diary 路由生成成功 |
| Web 浏览器验收 | 1440px 与 390px 截图正常；Cell、Help、Lab、Protocol、公开 Diary 无页面错误；Outcome 可写入本地 repository；错误 grant 拒绝、有效 read grant 放行 |
| iOS Windows 静态检查 | `iOS structure verified`，26 个 Swift 文件；Info.plist/Assets/敏感字串检查通过 |
| 旧小程序回归 | 36 个 JS 文件 `node --check` 通过，23 个 JSON 文件解析通过 |

说明：Windows 静态检查不等于 iOS 已编译；真实 Xcode 结果必须按 `ios/docs/MAC_VALIDATION.md` 补齐。

## 下一步

1. 在 Mac/Xcode 执行 iOS Build/Test、Simulator 和 Camera/Photos 真机验证，回传完整日志。
2. 在非生产 CloudBase 环境部署 `networkApi`，先做只读探针与迁移 dry-run，再回归现有小程序。
3. 决定统一登录提供方与内部 `userId` 合并流程；Secret 只进入部署平台或 Keychain。
4. 把 Web/iOS 的 Mock repository 替换为真实 session + API，同时继续保持 Cell/Record 写入 fail-closed，直到双向同步契约完成。
5. 用户确认 Preview/Production 范围后，再做 Web 发布与 TestFlight 准备。

## Blockers

- 微信网站应用扫码登录所需账号审核、AppID/AppSecret、域名确认和人工授权当前不可由 Codex 代办；开发继续使用明确标记的 fallback/mock。
- Windows 无法完成 Xcode 编译、签名、Simulator 和相机真机验证；不阻塞源码与工程实现。
- `networkApi` 与迁移脚本尚未部署或运行；代码通过本地测试不代表线上兼容已验证。
- 未经用户回来确认，不进行正式 Web 生产发布、App Store/TestFlight 发布或生产数据迁移。

## 如何恢复工作

1. 进入仓库并确认分支：`git status --short --branch`。
2. 阅读本文件与 `docs/MANUAL_ACTIONS_REQUIRED.md`。
3. 查看最近阶段提交：`git log --oneline -10`。
4. 依次运行 `cloudfunctions/networkApi`、`web` 与 `ios` README 中的验证命令。
5. 从“下一步”和 `docs/MANUAL_ACTIONS_REQUIRED.md` 继续；不要回滚已通过验证的阶段提交，也不要把 `.tools/` 或真实 Secret 纳入 Git。
