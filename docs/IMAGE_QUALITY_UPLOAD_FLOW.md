# 显微图片质量选择与云端上传

> 状态：v1.2 开发分支已实现，等待 PR 验证与真机体验。
> 日期：2026-08-27

## 用户流程

### 1. 添加显微图片

在「今日记录」选择相册/相机图片时，微信图片选择器允许用户选择：

- 原图：保留更多显微细节，占用更多本机空间；
- 压缩图：节省本机空间。

代码使用 `wx.chooseMedia` 的 `sizeType: ['original', 'compressed']`，不再强制只选原图或只选压缩图。

### 2. 本地优先

添加到 Record 后，图片默认只保存在本机，不自动上传 CloudBase。

### 3. 手动上传云端

在 Record 详情页点击「上传云端」后，用户再次选择：

- `直接上传当前图片`：不做二次压缩；如果最初选的是原图，就是原图上传；如果最初选的是压缩图，则保持该版本；
- `压缩后上传（省云空间）`：从当前图片临时生成约 80% quality 的压缩副本后上传。

二次压缩只用于云端副本，不替换本机图片。

### 4. 云端副本

上传完成后会记录：

- CloudBase file ID；
- 云端文件大小；
- 上传时间；
- 本地侧 `cloudVariant`（`direct` / `compressed`），用于界面区分。

用户可以随时移除云端副本；移除不会删除本机图片。

## 兼容原则

- 不修改线上 Cell / Record 的主体数据结构；
- `cloudVariant` 是本地辅助元数据，旧记录没有该字段时按未知版本兼容；
- 云函数 `syncDiary` 的 `registerImage` API 保持兼容，不需要为了本功能重新设计后端协议；
- 现有 Web 只需要 cloud file ID 即可显示图片，不依赖 `cloudVariant`。

## 自动检查

新增 `.github/workflows/mini-program-ci.yml`，在 Mini Program 相关 PR 中运行：

- WXML / JSON 结构检查；
- 图片质量选择策略检查；
- Record 多操作兼容测试；
- `pages/`、`utils/` 与 `syncDiary` JavaScript 语法检查。
