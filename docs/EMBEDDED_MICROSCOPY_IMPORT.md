# 电脑内嵌显微图片导入 v1

## 用户路径

电脑微信打开显微日记 → 新增记录 → 添加图片 → 内嵌 `web-view` 打开 `https://cell-diary.vercel.app/microscopy-import` → 直接从 Windows/macOS 文件夹选择图片/TIFF → 网页本地解码并生成 PNG 预览 → `wx.miniProgram.postMessage` 返回小程序 → 小程序写入本机 `USER_DATA_PATH` 并加入当前记录。

手机端保持 `wx.chooseMedia(sourceType:['album'])`，直接使用系统相册。

## 数据边界

- 网页第一版**不上传原始文件到服务器或对象存储**。
- TIFF 原文件继续留在电脑用户原文件夹；小程序保存 PNG 预览和描述性元数据。
- TIFF 预览为显示/记录用途，不替代科研原始数据。
- 普通图片同样在网页本地生成预览并返回小程序。
- 单文件 80 MB、2500 万像素保护；预览最长边 1600 px，消息过大时进一步缩到约 1024 px。

## 支持范围

当前网页预览：JPG/JPEG/PNG/GIF/WEBP/BMP/SVG/ICO/TIF/TIFF。CZI/LIF/ND2 等显微镜私有容器暂不解析，页面会明确提示。

## 微信后台必须配置一次

小程序 `web-view` 正式使用前，需要在微信公众平台把 `https://cell-diary.vercel.app` 配置为**业务域名**。这是微信平台级配置，GitHub 代码无法代替人工后台操作。

Vercel 正式站点必须保持 HTTPS 可访问；`/microscopy-import` 是公开的本地处理页，不承载登录或用户云端数据。

## 以后扩展

如果未来要做原始 TIFF/CZI/LIF/ND2 云归档，应在同一个导入桥上增加“用户明确确认后上传原文件”的独立流程；不能把当前本地处理自动升级成隐式云上传。
