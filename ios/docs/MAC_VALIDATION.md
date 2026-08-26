# 必须在 macOS / Xcode 完成的验证

当前开发环境是 Windows，没有 Swift、Xcode、XcodeGen 或 iOS Simulator。因此本轮只能完成源代码、工程描述、静态检查和 CI 结构，不能声称已经编译。

## 必做验证

1. 安装 Xcode 16+ 与 XcodeGen，运行 `xcodegen generate`；
2. 用 Xcode 打开 `CellDiary.xcodeproj`，确认无 project generation warning；
3. iOS 17+ 模拟器执行 Build + Unit Tests；
4. 检查 Swift concurrency warning、弃用 warning、Dark Mode、Dynamic Type；
5. 模拟器验证首页、创建 Cell、自动继承、传代 +1、照片选择、时间线和 Share Sheet；
6. 真机验证 Camera 权限文案、拒绝权限、再次进入、拍摄/旋转/大图内存；
7. 验证 Photos Limited Access、HEIC/JPEG、大尺寸图片和 4 张上限；
8. 用空数据、断网、401、500、超时、畸形 JSON 验证错误状态；
9. 在正式 API 存在后，验证稳定 `userId`、私有默认值、Lab 不自动公开、跨端同一 Cell/Record；
10. 配置合法 App Icon、签名、Bundle ID 与隐私清单后才能考虑 TestFlight；本轮未发布。

## 成功标准

- `xcodebuild build` exit 0；
- `xcodebuild test` exit 0；
- 相机和照片权限拒绝不会崩溃；
- 创建 Record 后继承字段正确且日事件不误继承；
- 分享前不上传图片、不扩大可见范围；
- live API 无媒体端点时明确失败，不静默丢图。
