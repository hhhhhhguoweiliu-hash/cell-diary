# 电脑内嵌显微图片导入（已停用）

> 状态：**Deprecated / 不作为当前生产路径。**

PR #37 曾尝试让电脑微信小程序通过 `web-view` 打开 `https://cell-diary.vercel.app/microscopy-import`，再把 TIFF 预览回传小程序。实际验证后，个人主体小程序无法稳定获得所需的“业务域名 / web-view”能力，因此这条链路不再继续作为现阶段方案。

当前正式方案改为独立电脑网页：

`https://cell-diary.vercel.app/microscopy-import`

网页直接从 Windows/macOS 文件夹读取显微图片/TIFF，本地生成预览并保存浏览器本地记录，不依赖微信聊天、PC 微信文件 API 或小程序业务域名。

完整说明见 `docs/WEB_MICROSCOPY_IMPORT.md`。

原实现仍保留在 Git 历史中，未来如果小程序主体资质或平台能力发生变化，可按需复用，但不得在未验证业务域名能力前重新作为生产入口。
