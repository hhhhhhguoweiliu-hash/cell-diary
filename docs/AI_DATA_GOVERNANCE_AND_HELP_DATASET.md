# 显微日记：AI 数据治理与 Help Dataset

> 长期产品/工程约束 · 2026-08-27
>
> 本文定义未来 AI 接入时，Help Case、同行反馈、用户实际操作与 Outcome 应如何形成可用数据，以及哪些授权不能被混为一谈。

## 1. 核心目标

显微日记未来真正有价值的 AI 数据，不是“图片 + 一句别人怎么说”，而是完整实验链：

```text
What happened
→ What people thought
→ What people suggested
→ What the user actually did
→ What happened next
```

对应结构：

```text
Image / Time Series
+ Cell metadata
+ Experiment context
+ Human assessments
+ Human suggestions
+ Action actually taken
+ Follow-up records
+ Outcome
```

Help Loop 的长期目标之一，就是自然积累这种带真实后续结果的数据。

## 2. Peer Judgment 不是 Ground Truth

同行判断只能视为人工意见，不能直接作为训练真值。

必须区分至少四层：

1. **Observation**：图片、时间点、培养条件、操作、汇合度、形态等原始上下文；
2. **Peer Judgment**：正常 / 观察 / 异常 / 信息不足，以及自由判断；
3. **Action**：提问者之后实际采取了什么操作；
4. **Outcome**：24 h / 48 h / 后续 Record 中真实发生了什么。

例如：

```text
同行判断：疑似污染
→ 用户仅换液并继续观察
→ 48 h 后恢复正常
```

不能把“疑似污染”直接标成真值。

更高质量的数据单位应是：

```text
Judgment + Action + Outcome
```

未来可以根据 Outcome、多人一致性、后续检测结果、回答者可信度等生成置信度，而不是把任意一条评论当标签。

## 3. 授权必须分层

以下授权必须彼此独立，任何一层都不能自动推导下一层：

### A. 本地记录授权

用户在自己设备上保存 Cell / Record。

**不代表任何云端授权。**

### B. 云同步授权

用户允许自己的文字/数值数据同步 CloudBase。

**不代表公开分享，也不代表 AI 训练授权。**

### C. Help Case 分享授权

用户主动创建“帮我看看”，允许把这一条 Case 的必要上下文分享给指定接收者 / 课题组。

**不代表平台可以把该 Case 用于模型训练。**

### D. 课题组知识复用授权

用户主动把 Case 发布到 Lab，允许组内成员长期查看和复用。

**不代表平台外共享，也不代表训练授权。**

### E. AI 推理授权

未来用户主动要求 AI 分析某张图 / 某条 Case 时，允许为完成当次推理向指定模型服务提供必要输入。

**当次推理授权 ≠ 训练授权。**

### F. AI 训练 / 模型改进授权

如果未来确实要把用户数据用于训练、微调、模型改进或长期评估数据集，应提供单独、清晰、可撤回的授权机制，并说明：

- 使用哪些数据；
- 用于什么目的；
- 是否包含图片；
- 是否去标识 / 匿名化；
- 是否跨课题组 / 跨用户聚合；
- 保存多久；
- 如何撤回；
- 撤回后对已训练模型与未来数据集的处理边界。

**默认必须是未授权。**

## 4. AI 使用顺序

不要一开始就追求“拿所有数据训练模型”。更合理的路线：

### 阶段 1：相似案例检索 / RAG

优先使用明确可访问的数据范围：

- 用户自己的历史；
- 用户所在课题组可访问案例；
- 明确授权的平台案例；
- 公开 Protocol / 文献。

例如：

> 找到 12 个 ARPE-19 传代后 24–48 h 的相似案例，其中 8 个后续恢复。

### 阶段 2：AI 评估

构建经过授权、带 Outcome 的评估集，比较：

- AI 当时判断；
- 人类判断；
- 实际 Action；
- 最终 Outcome。

评估集和训练集必须有数据治理与版本记录。

### 阶段 3：训练 / 微调

只有在数据量、授权、匿名化、质量控制和治理机制成熟后再做。

## 5. 数据质量与来源

未来每个可用于 AI 的案例建议保留：

- `caseId`
- 来源范围：personal / lab / platform-consented / public
- Cell line
- passage
- culture condition
- experiment group
- timeline / images
- operation chain
- question
- peer judgments
- suggestions
- user action
- follow-up records
- outcome
- outcome confidence
- provenance / source
- consent scope
- consent version
- consent timestamp
- withdrawal status

不要把“能技术上访问”误认为“有权用于训练”。

## 6. 去标识与最小化

用于跨用户检索、评估或未来训练的数据，应优先去除与任务无关的身份信息，例如：

- 微信 OPENID；
- 显示名；
- 联系方式；
- Lab 加入码；
- 私密 share token；
- 与实验判断无关的自由文本身份线索。

只保留完成目标所必要的数据。

## 7. 撤回与删除

Help Case 撤回首先影响共享访问：旧分享链接失效、共享对象删除。

未来如果用户曾单独授权 AI 数据用途，还需要独立记录该授权的撤回状态。

工程上不要只存一个 `consent: true/false`。至少应区分用途，例如：

```text
cloud_sync
help_share
lab_share
ai_inference
ai_evaluation
ai_training
```

不同用途分别授权、分别撤回。

## 8. 产品原则

显微日记未来 AI 的优势，不应来自“偷偷收集更多数据”，而应来自：

> **真实实验上下文 + 多人判断 + 实际操作 + 后续 Outcome + 明确授权的数据治理。**

最终希望形成的是：

```text
Human-in-the-loop
→ Outcome-validated cases
→ RAG / Evaluation
→ Consented Training
→ Better AI assistance
→ More useful Help Loop
```

这个飞轮成立的前提是用户信任，因此数据边界优先级高于短期训练数据规模。

## 9. 当前版本结论

当前微信小程序：

- 可以把 Help Case、同行判断、建议、Outcome 作为产品数据保存和复用；
- 这些数据用于完成用户主动请求的 Help / Lab 功能；
- **不得因为这些数据已在云端，就默认视为 AI 训练数据；**
- 当前没有面向用户的 AI 训练授权流程，因此当前数据默认不进入训练用途。

未来接入 AI 前，必须同时复核：

- `PRIVACY_AND_DATA_BOUNDARIES.md`
- `LAB_KNOWLEDGE_AND_HELP_LOOP.md`
- 本文档
