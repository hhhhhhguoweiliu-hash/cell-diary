# 显微日记 iOS

这是显微日记的原生 iOS V1 骨架，定位是“重度实验现场端”，不是微信小程序的逐页复制。当前代码可在没有后端凭据时用 Mock 数据完整走通核心交互；真实 API 写入需要等待统一后端接口落地。

## 当前已实现

- SwiftUI + async/await + `ObservableObject`，最低 iOS 17；
- XcodeGen 工程描述，避免提交易冲突的 `.xcodeproj`；
- 首页：今天待处理、我的 Cell、最近记录、最近 Help；
- 我的 Cell、创建 Cell、Cell 详情与完整 Record 时间线；
- 新建 Record 自动继承上一条的 Passage、条件、分组、培养基、汇合度、形态和状态；
- 选择“传代”时，纯数字 Passage 自动加一；
- PhotosPicker、原生相机入口、图片预览/移除；
- 原生 Share Sheet（当前只分享用户可复核的文字摘要，不自动改变云端权限）；
- Domain / DTO / Legacy Adapter 分层；
- `User / Lab / LabMember / Cell / Record / HelpCase / HelpResponse / HelpOutcome / Protocol / ProtocolVersion / ProtocolExecution / Outcome` 模型草案；
- HTTP API client 和 `{success,result,error}` envelope；
- Mock service、单元测试、macOS CI 配置。

## 运行方式（需要 macOS）

```bash
cd ios
brew install xcodegen
xcodegen generate
open CellDiary.xcodeproj
```

在 Xcode 中选择 `CellDiary` scheme 和 iOS 17+ 模拟器运行。默认是 Mock 模式，不需要账号或 Secret。Mock 中新建的数据只保留在本次 App 运行内，杀掉进程后会恢复种子数据。

命令行验证：

```bash
cd ios
xcodegen generate
xcodebuild \
  -project CellDiary.xcodeproj \
  -scheme CellDiary \
  -sdk iphonesimulator \
  -destination 'generic/platform=iOS Simulator' \
  CODE_SIGNING_ALLOWED=NO \
  build

xcodebuild \
  -project CellDiary.xcodeproj \
  -scheme CellDiary \
  -destination 'platform=iOS Simulator,name=iPhone 16,OS=latest' \
  test
```

若本机没有 `iPhone 16` 模拟器，请在 `xcrun simctl list devices available` 中选一个可用设备。

## Mock 与真实 API 的边界

`AppEnvironment` 只有在 Info.plist 同时提供：

- `USE_LIVE_API = true`
- `API_BASE_URL = https://.../`

时才启用 `HTTPDiaryService`，否则保持 Mock。当前仓库尚无稳定的 iOS 登录、写 Record 和媒体上传 HTTP API，因此：

- 默认 Mock 是有意的安全降级，不是“已连接生产”；
- 旧 6 位连接码和 `webDiary` 只属于开发 fallback，不作为 iOS 正式身份；
- `HTTPDiaryService` 对齐当前 `networkApi` 单端点 action POST：`dashboard`、`cells.list`、`diary.get`；
- 当前安全范围尚未开放 Cell / Record 写 action；live API 创建会明确返回 `writeUnavailable`，不会请求不存在的路由或静默丢数据；
- 相机/照片在 Mock 模式可完整交互，但尚未持久化原图。

Debug 联调可以在本机 Xcode Scheme 的环境变量中临时设置 `CELL_DIARY_DEV_SESSION_TOKEN`。它只用于 development fallback：不要写入 Info.plist、源码、Git、截图或日志。未设置 token 时 live 模式仍能启动，但受保护 action 会明确显示后端的 `WEB_SESSION_REQUIRED`。正式身份后续应接 OAuth/微信归一身份并将 token 存入 Keychain。

## 隐私原则

- Cell 默认 `visibility = private`；
- 加入 Lab 不会自动公开 Cell / Record；
- Help Case 仍使用统一 visibility；单链接访问由独立 `ShareGrant` 表达，不把 `link` 混进内容权限；
- Share Sheet 当前只分享文字摘要，不会上传图片、不生成公开链接、不修改权限；
- 未发表分组、处理浓度、Protocol 和显微图在分享前必须由用户确认。

## 目录

```text
CellDiaryApp/
  App/          App 入口、环境与根导航
  Models/       纯 Domain 模型与 Record 继承规则
  Networking/   DTO、Legacy adapter、API client、service protocol
  Data/         AppStore 与可交互 Mock service
  Features/     首页、Cell、时间线、Record 编辑
  Components/   视觉组件、Camera、Share Sheet
CellDiaryTests/  继承、DTO 兼容与 Mock 写入测试
docs/           架构、契约和 Mac 验证边界
scripts/        Windows/macOS 静态检查
```

进一步说明见 [ARCHITECTURE.md](docs/ARCHITECTURE.md)、[API_CONTRACT_DRAFT.md](docs/API_CONTRACT_DRAFT.md) 和 [MAC_VALIDATION.md](docs/MAC_VALIDATION.md)。
