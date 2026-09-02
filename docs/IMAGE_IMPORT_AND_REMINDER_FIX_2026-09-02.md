# 2026-09-02 真机修复说明

## 微信到点提醒

真机报错：`requestSubscribeMessage:fail can only be invoked by user TAP gesture`。

根因：旧实现先异步读取云端模板配置，再调用 `wx.requestSubscribeMessage`，微信判定已经离开用户直接点击手势。

修复：
- 已批准模板 ID 直接放在小程序提醒客户端配置中；
- 页面改为明确的“开启提醒”按钮；
- 用户点击按钮后第一条异步能力就是 `wx.requestSubscribeMessage`，之前不再发起任何云函数请求；
- 授权完成后才继续保存/同步 Reminder。

## 图片导入

产品规则：
- 手机：`添加图片` 直接打开系统相册，不经过微信聊天文件；
- 电脑：`添加图片` 使用 `wx.chooseExternalFile` 打开电脑本地文件选择器，不要求先发送到文件传输助手；
- 支持常见图片：JPG/JPEG/PNG/GIF/WEBP/BMP/SVG/ICO/TIF/TIFF；
- TIFF 继续保留原始文件并生成 PNG 预览；
- 当前客户端不能实际渲染的罕见格式必须明确报错，不假装支持。

CI 会阻止 `wx.chooseMessageFile` 再次成为图片导入链路。
