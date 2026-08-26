# 显微日记自主开发状态

> 最后更新：2026-08-26（多 Agent 开发已完成 review、CI 与主线合并）

## 当前目标

在不破坏已供首批用户验证的微信小程序链路前提下，建立三端共享的业务模型与 API 方向，并把 Web 和 iOS 推进到可运行、可继续测试的基础版本。

## 当前主线状态

- Codex 开发分支：`codex/autonomous-web-ios-foundation`
- 起始 `main`：`9bbf5e0 docs: align README with Growth Help and Lab Knowledge V1`
- Review PR：`#12 feat: establish unified Web and iOS foundation`
- 已合并到 `main`：`4bea035 feat: establish unified Web and iOS foundation`
- Review 期间额外修复：
  - Web `{ action, input }` 与 `networkApi` flat action body 的跨端兼容；
  - nested identity injection 拒绝；
  - Web Vitest 在 GitHub Node 20 runner 的配置兼容；
  - iOS DTO 多行 JSON 测试源码编译；
  - iOS async XCTest autoclosure 编译问题；
  - 新增 Web + Network CI。

## Agent / 集成状态

| 角色 | 状态 | 交付结果 |
|---|---|---|
| 主 Agent / PM / 集成 | 已完成 | 冻结契约、整合工作线、review 跨端契约与 CI、合并主线 |
| 后端与领域架构 | 已完成交付 | 共享 schema、兼容映射、增量 `networkApi`、安全迁移脚本与测试 |
| Web 产品 | 已完成 P0 | Next.js Web P0、知识闭环、ShareGrant 门禁、响应式与测试 |
| iOS 原生 | 已完成 P0 | SwiftUI Mock-first 基础、原生媒体入口、API 边界、macOS Build/Test |

## 已确认现状

- 微信小程序仍是当前真实用户使用的 Beta 基础，发行版 AI 页面未注册；本轮 Web/iOS 合并没有对既有小程序做破坏性重构。
- `syncDiary` 仍以微信 `OPENID` 作为过渡 owner/member 标识，支持 Cell/Record 同步、Lab、Help Case、结构化回复和 Outcome。
- `webDiary` 仍保留连接码 Session 的旧 fallback；它不是正式统一身份。
- 旧 `site/demo/index.html` 保留为连接码只读 fallback；新增 `web/` 是独立 Next.js 知识端。
- `networkApi` 已进入代码主线但**尚未部署到真实 CloudBase 环境**。
- Web 当前仍是 mock-first；真实统一登录/API 尚未接通。
- iOS 已经在 GitHub macOS runner 的 Xcode 16.4 上完成 Simulator Build 和 Unit Tests；但 Camera/Photos 权限、真机拍摄、签名与 TestFlight 仍需真实 Apple 环境验证。
- Cell/Record 跨端 live 写入继续 fail-closed，避免在没有 revision/pull/conflict 规则时形成 split-brain。

## 已完成

- 建立 14 个实体的 `shared/contracts/v1/domain.schema.json`，统一 Epoch milliseconds、稳定 `userId`、权限范围、Help Outcome、Protocol 执行和独立 ShareGrant。
- 新增 CloudBase `networkApi`：复用旧 Pair Session 完成临时身份映射；Cell/Record 暂时只读；Help、ShareGrant、Protocol/Version/Execution/Outcome 提供受控写入；迁移脚本默认 dry-run、只做增量补齐。
- `networkApi` 同时兼容：
  - Web：`{ action, input: {...} }`
  - iOS / legacy CloudBase：`{ action, ...fields }`
  并对 top-level 与 nested input 的身份注入都 fail closed。
- 新增 `web/`：Dashboard、Cell Diary、Help 闭环、Lab 经验、Protocol 入口和 `/diary/[id]` 授权只读页；Mock 数据明确标识，不伪装正式登录或生产 API。
- 新增 `ios/`：SwiftUI iOS 17 工程、首页/Cell/记录核心流程、Photos/Camera/Preview/Share Sheet、Mock service、统一 API 读取层和 macOS CI。
- 保留小程序、`syncDiary`、`webDiary` 与 `site/demo` 原行为；未部署、未迁移生产数据、未写入 Secret。

## 验证证据

| 范围 | 结果 |
|---|---|
| 共享契约 | `CONTRACT_VALID version=1.0.0 entities=14` |
| `networkApi` | GitHub CI 通过；Node tests + syntax check 通过；nested Web envelope / flat iOS envelope / identity injection 均有回归测试 |
| Web 静态质量 | GitHub CI：ESLint ✅ TypeScript ✅ Vitest ✅ |
| Web 生产构建 | GitHub CI：Next.js production build ✅ |
| Web P0 浏览器验收 | Codex 已完成 1440px / 390px 页面验收；当前仍为开发 Mock repository |
| iOS 工程结构 | XcodeGen ✅，静态结构检查 ✅ |
| iOS Simulator Build | **GitHub macOS 15 / Xcode 16.4：BUILD SUCCEEDED ✅** |
| iOS Unit Tests | **GitHub macOS 15 / Xcode 16.4：全部通过 ✅** |
| 旧小程序静态回归 | Codex 阶段 36 个 JS `node --check`、23 个 JSON 解析通过；本轮未修改小程序业务代码 |

## 下一步

1. 在非生产 CloudBase 环境部署 `networkApi`，先做只读探针与迁移 dry-run，再回归现有小程序。
2. 配置正式微信统一登录 / identity mapping，使 Mini、Web、未来 iOS 归一到内部稳定 `userId`。
3. 把 Web/iOS 的 Mock repository 逐步替换为真实 session + API；Cell/Record 写入继续保持 fail-closed，直到双向同步规则完成。
4. 在真实 iPhone 上验证 Camera / Photos / Share Sheet / 权限拒绝路径；随后确定 Bundle ID、Signing、Privacy Manifest 与 TestFlight 范围。
5. 用户确认 Preview/Production 范围后，再做 Web 正式发布和 TestFlight。

## 仍存在的 Blockers

- 微信网站应用扫码登录所需主体审核、AppID/AppSecret、回调域名与账号授权仍需要用户控制。
- `networkApi` 与迁移脚本尚未部署或运行；CI 通过不等于线上数据链路已经验证。
- iOS 已通过模拟器 Build/Test，但真机 Camera/Photos、签名和 App Store/TestFlight 仍未验证。
- Web 尚未连接正式账号与真实生产 API。
- Cell/Record 多端双向同步需要明确 revision、幂等写入、pull checkpoint、删除语义和冲突策略。
- 未经明确授权，不进行生产数据迁移、正式 Web 发布或 App Store/TestFlight 发布。

## 如何恢复工作

1. 从 `main` 开始，确认最新主线包含 `4bea035` 及之后的状态文档更新。
2. 阅读本文件与 `docs/MANUAL_ACTIONS_REQUIRED.md`。
3. 优先处理非生产 `networkApi` 部署和统一身份，而不是重写现有 Mini。
4. 继续保持共享 contract 为 Web / iOS / backend 的唯一业务语义基线。
5. 不把真实 Secret、Apple signing material 或微信 AppSecret 提交到 Git。
