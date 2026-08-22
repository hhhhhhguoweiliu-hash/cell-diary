# 显微图片 AI 辅助观察部署说明

当前代码已经打通：

`本地显微图 → 临时上传 CloudBase 云存储 → analyzeMicroscope 云函数 → 腾讯 TokenHub HY-Vision-2.0 → JSON 观察结果 → 用户确认/修改 → 保存进细胞记录`

## 设计原则

- TokenHub API Key 只放在云函数环境变量，不进入小程序客户端。
- 用户只有主动点击“AI看图”才会上传对应图片。
- 单图超过 10MB 会在上传前拦截；HY-Vision 当前一次只分析一张图。
- 云函数换取的图片临时 URL 仅保留约 10 分钟，并在调用结束后尝试删除 AI 临时云文件。
- 手机本地保存的原始显微图片不受影响。
- AI 汇合度只标记为“视觉估计”，不是自动图像定量。
- 不做污染诊断、细胞系鉴定、医学诊断或确定性实验成败判断。
- 一条培养记录最多可保存 4 张图，每张被分析过的图片都会保留独立 AI 观察快照。
- Beta 阶段暂不限次数；`utils/vision-ai.js#getAccessStatus()` 已预留次数、广告、邀请、积分、会员等权益入口。正式商业化时必须把最终额度校验放到服务端，不能只依赖客户端。

## 一次性开通步骤

### 1. 开通 CloudBase

在微信开发者工具顶部进入“云开发”，创建并选择当前小程序的云开发环境，并确认当前小程序 AppID 已关联该环境。

项目已配置：

```json
"cloudfunctionRoot": "cloudfunctions/"
```

同时调试基础库已提高到 `3.15.1`，满足当前 CloudBase AI 统一模型调用要求。重新载入项目后，应能看到 `cloudfunctions/analyzeMicroscope` 云函数目录。

### 2. 创建 TokenHub API Key

腾讯云控制台进入：大模型服务平台 TokenHub → API Key 管理。

创建一个专门用于“细胞日记本-显微AI”的 Key。建议：

- 仅授权 `hy-vision-2.0-instruct` 对应默认推理服务。
- 开启日/月/总 Token 额度上限，避免测试期异常消耗。
- 如云函数出口 IP 稳定，可进一步配置 IP 白名单。
- 不要把 Key 写入 GitHub、README、小程序代码或聊天记录。

视觉模型默认使用：

```text
hy-vision-2.0-instruct
```

接口 Base URL：

```text
https://tokenhub.tencentmaas.com/v1
```

### 3. 部署云函数

在微信开发者工具中右键：

`cloudfunctions/analyzeMicroscope`

选择“上传并部署：云端安装依赖（不上传 node_modules）”。

建议配置：

- Node.js 20
- 超时：90 秒
- 内存：256 MB 或以上
- 允许云函数访问公网（需要请求 TokenHub）

### 4. 配置云函数环境变量

为 `analyzeMicroscope` 设置：

```text
TOKENHUB_API_KEY=你的 TokenHub API Key
VISION_MODEL=hy-vision-2.0-instruct
```

`VISION_MODEL` 可以不填，代码默认就是 `hy-vision-2.0-instruct`。

### 5. 真机验证

1. 打开一批细胞 → “今日记录”。
2. 拍摄或选择显微图片。
3. 点击任意图片左下角“✨ AI看图”。
4. 检查是否返回：总体观察、汇合度视觉估计、形态、分布、图像质量、人工复核点和局限。
5. 点击“填入这条记录”。
6. 人工修改任何不准确内容。
7. 点击“👍基本准确”或“👎不太准”，必要时用微信原生反馈补充描述。
8. 如有多张图，可逐张分析；每张 AI 结果会分别保留。
9. 保存记录，再进入记录详情检查 AI 观察历史。

保存后的 Record 会多一个可选 `ai` 对象，核心结构为：

```text
ai.visionObservations[]
  ├─ imageIndex
  ├─ provider / model
  ├─ prediction
  ├─ feedback
  ├─ applied
  └─ correctedFields
ai.userFinal
ai.savedAt
```

这套数据结构用于后续判断模型在哪些细胞、图片质量和培养场景下经常出错。

## 隐私说明

点击“AI看图”时，对应单张图片会暂时上传到当前 CloudBase 环境，并转换为临时 HTTPS URL 供视觉模型读取。云函数在成功或失败结束后都会尝试删除该临时云文件；客户端在云函数调用失败时也会再次尝试清理。

如果未来进入公开运营，还应增加：正式隐私政策与用户告知、云函数服务端额度控制、调用日志脱敏、滥用防护、异常费用告警。
