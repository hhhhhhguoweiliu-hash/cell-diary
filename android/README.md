# 显微日记 Android 完整版

这一目录是 **原生 Android 完整实验端**，不是微信小程序 WebView 套壳。

## 产品定位

Android App 的使命是：**实验现场**。

它把小程序为了审核、轻量化或微信平台边界而没有完全展开的重度能力重新放回移动端，同时坚持本地优先和用户数据可迁移。

## 当前已实现

- Cell 生命周期与连续培养时间线；
- 今日记录 + 任意过去时间补录；
- Passage / 培养基 / 实验分组 / 培养条件；
- 汇合度、morphology、状态、备注、下一步；
- 有序多操作；
- 孔板规格、孔位、共享孔板编号、接种密度、每孔体积；
- 相机拍摄和相册选择显微图片；
- 图片默认本地关联，不自动上传；
- Growth 分享 / Record 分享；
- Help Case → 结构化同行判断 → 建议 → 自由经验 → Outcome；
- 课题组 Lab Knowledge 本地版；
- Protocol 创建 / Fork / 执行 Outcome；
- AI 实验助手：兼容 OpenAI-style `chat/completions`；
- AI Endpoint / Model / Key 用户自行配置，Key 仅存本机；
- AI 上下文由用户主动发送；显微图片需要单独勾选授权；
- 全局搜索；
- 两记录前后 / 组间比较；
- CSV 导出；
- JSON 全量备份 / 恢复；
- 常用记录模板；
- Cell 归档 / 恢复；
- 隐私与数据边界提示。

## 为什么没有把商家 AI Key 写进 APK

APK 可以被反编译。把平台自己的 TokenHub / OpenAI-compatible Key 直接写进客户端，相当于把付费密钥公开给所有买家。

当前完整版采用 **用户自带 Key**，用于先验证 Android AI 工作流。

正式商业版若希望“用户开箱即用 AI”，正确架构是：

```text
Android App
    ↓ 登录 / 授权
显微日记服务端
    ↓ 配额 / 计费 / 审计
AI Provider
```

服务端持有模型密钥，客户端永远不拿到商家主 Key。

## 当前联网边界

以下属于共享网络能力，不应伪装成本地已经完成：

- 微信 / Web / Android 统一 `userId`；
- UnionID / 微信扫码统一身份；
- 跨设备云同步；
- 真实多人课题组实时同步；
- 公开 Help / Cell / Protocol 社区；
- 账号授权、订阅、设备解绑；
- 云端 AI 配额与付费。

这些需要独立服务端。Android 本地核心实验工作流不依赖它们即可使用。

## 构建

GitHub Actions：`.github/workflows/android-apk.yml`

工作流已放在主分支，因此 Android 功能 PR 可以直接触发真实 APK 构建检查。

当前 CI 产出：

```text
cell-diary-android-full-debug
└── app-debug.apk
```

Debug APK 是可安装的真机验收包，但不应作为长期商业更新签名。

## 正式售卖前的签名原则

必须生成并长期保存一套 **release signing key**。

签名私钥：

- 不提交 Git；
- 不写进源码；
- 不上传公开网盘；
- 最少保存两份离线备份；
- 后续所有升级 APK 必须继续使用同一签名，否则已购买用户无法覆盖更新。

下一阶段建议把 keystore 以 GitHub Actions Secret 的 Base64 形式配置，再让 CI 同时产出 `app-release.apk`。

## 数据设计方向

Android 当前 JSON 字段延续显微日记核心概念：

> Cell × Record × Help × Outcome × Lab × Protocol

未来接统一后端时，应迁移到仓库 `web/src/domain/models.ts` 所定义的长期内部 ID / Repository 方向，而不是把 Android 本机 ID 或微信 OPENID 直接当永久业务主键。

## 免责声明

显微日记用于科研实验记录、经验交流与辅助回顾，不提供医学诊断，不替代实验室 SOP、污染检测、正式科研定量、统计分析或专业实验数据处理。AI 与同行建议都应结合实际实验条件，由用户自行判断和验证。
