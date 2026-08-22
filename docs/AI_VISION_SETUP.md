# 显微图片 AI 辅助观察部署说明

当前代码已经打通：

`本地显微图 → 临时上传 CloudBase 云存储 → analyzeMicroscope 云函数 → 腾讯 TokenHub HY-Vision-2.0 → JSON 观察结果 → 用户确认/修改 → 保存进细胞记录`

## 设计原则

- TokenHub API Key 只放在云函数环境变量，不进入小程序客户端。
- 用户只有主动点击“AI看图”才会上传对应图片。
- 上传到 CloudBase 的 AI 临时图片会在云函数结束时删除。
- 手机本地保存的原始显微图片不受影响。
- AI 汇合度只标记为“视觉估计”，不是自动图像定量。
- 不做污染诊断、细胞系鉴定、医学诊断或确定性实验成败判断。
- Beta 阶段暂不限次数；`utils/vision-ai.js#getAccessStatus()` 已预留次数、广告、邀请、积分、会员等权益入口。正式商业化时必须把最终额度校验放到服务端，不能只依赖客户端。

## 一次性开通步骤

### 1. 开通 CloudBase

在微信开发者工具顶部进入“云开发”，创建并选择当前小程序的云开发环境。

项目 `project.config.json` 已配置：

```json
"cloudfunctionRoot": "cloudfunctions/"
```

重新载入项目后，应能看到 `cloudfunctions/analyzeMicroscope` 云函数目录。

### 2. 创建 TokenHub API Key

腾讯云控制台进入：大模型服务平台 TokenHub → API Key 管理。

创建一个专门用于“细胞日记本-显微AI”的 Key。建议：

- 仅授权视觉模型/对应推理服务。
- 开启日或月 Token 额度上限，避免测试期异常消耗。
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
- 公网访问：开启（云函数需要请求 TokenHub）

### 4. 配置云函数环境变量

为 `analyzeMicroscope` 设置：

```text
TOKENHUB_API_KEY=你的 TokenHub API Key
VISION_MODEL=hy-vision-2.0-instruct
```

`VISION_MODEL` 可以不填，代码默认就是 `hy-vision-2.0-instruct`。

### 5. 真机验证

1. 打开一批细胞 → “今日记录”。
2. 拍摄或选择一张显微图片。
3. 点击图片左下角“✨ AI看图”。
4. 检查是否返回：总体观察、汇合度视觉估计、形态、分布、图像质量、人工复核点和局限。
5. 点击“填入这条记录”。
6. 人工修改任何不准确内容。
7. 点击“👍基本准确”或“👎不太准”，必要时用微信原生反馈补充描述。
8. 保存记录。

保存后的 Record 会多一个可选 `ai` 对象，包含：

- provider / model
- AI 原始 prediction
- imageIndex
- 是否点击过“填入”
- 用户准确/不准确反馈
- userFinal
- correctedFields

这套数据结构用于后续判断模型在哪些细胞/场景下经常出错。

## 隐私说明

点击“AI看图”时，该张图片会暂时上传到当前 CloudBase 环境并转换为临时 HTTPS URL供视觉模型读取。云函数在成功或失败结束后都会尝试删除该临时云文件。

如果未来进入公开运营，建议进一步增加：隐私政策明确告知、云函数服务端额度控制、调用日志脱敏、滥用防护、异常费用告警。
