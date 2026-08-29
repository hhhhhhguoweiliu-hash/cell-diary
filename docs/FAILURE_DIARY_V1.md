# 显微日记 v1.3 · 翻车日记 V1

## 1. 为什么做

实验里的“翻车”往往只留下两种东西：一张异常显微图，和微信群里几句很快沉掉的讨论。

显微日记希望把它变成一条可复用的真实案例链：

`Observation → Peer Judgment → Suggested Action → Actual Action → Outcome`

翻车日记不是新的独立数据源，而是已经补完 Outcome 的 Help Case 的“案例视图 / 分享视图”。

## 2. 进入翻车日记的硬条件

只有同时满足以下条件的案例可以进入翻车日记：

- `Help Case.status === resolved`
- 已补“后来怎么样了”的 Outcome
- Help Case 不是 `cell_resource_lead`（细胞资源线索属于联系/来源信息，不属于实验翻车案例）

未补 Outcome 的求助不能生成翻车日记，也不能因为同行意见很多就被当成已验证案例。

## 3. 四段式故事结构

1. **发生了什么**：原始问题 + 当时实验上下文快照。
2. **大家当时怎么判断**：结构化展示 Peer Judgment 和建议。
3. **我后来怎么处理**：提问者实际采取的 Action，不拿“别人建议做什么”替代。
4. **后来怎么样了**：提问者回填的 Outcome，是案例闭环里最重要的一层。

## 4. 真值规则

**Peer Judgment ≠ Ground Truth。**

同行回复只表示“当时这个人根据这些信息怎么判断”。多人意见一致也不能自动升级为真值。

Outcome 也应准确理解为**用户回填的真实后续实验结果**，不是第三方独立验证。因此产品 UI 使用 `OUTCOME RECORDED`，不使用 `OUTCOME VERIFIED`。

翻车日记必须把 Peer Judgment 与 Outcome 分开展示，Action + Outcome 比单纯评论具有更高的案例价值，但后续用于科研结论或 AI 数据集时仍需继续考虑证据质量、授权和去标识。

## 5. 产品入口

- 首页：`💥 翻车日记`
- 我的：翻车日记历史
- Help Case：符合条件的案例在作者补完 Outcome 后出现“打开翻车日记”入口
- 翻车日记详情：四段式案例 + 原求助入口 + 微信分享 + 图片分享

## 6. 分享权限

翻车日记复用原 Help Case 的单案例分享凭证。

- 分享一篇翻车日记不开放其他 Cell / Record。
- 原 Help Case 被作者撤回后，翻车日记也应随之失效。
- 当前设备如果没有保存原 share token，可以本人查看，但不能伪装成“可对外分享”；右上角分享入口也应隐藏，只允许保存图片卡片。
- 不新增全局公开社区权限。

## 7. 本地历史

`cell_diary_help_history_v1` 在案例 resolved 时额外记录：

- `resolved`
- `resolvedAt`
- `outcome`
- `actualAction`
- `outcomeNote`

这些字段只用于本机快速展示“我的翻车日记”。完整案例仍以云端 Help Case 为事实来源。

## 8. 与未来 AI 的关系

翻车日记天然比单纯评论更适合未来 RAG / evaluation / training，因为它包含 Action + Outcome。

但：

- Help 分享授权 ≠ AI 推理授权
- Help 分享授权 ≠ AI 评估授权
- Help 分享授权 ≠ AI 训练授权
- 技术上可以访问 ≠ 有权用于模型训练

未来 AI 接入仍必须遵守 `docs/AI_DATA_GOVERNANCE_AND_HELP_DATASET.md` 的独立 Consent Ledger、去标识和用途限定原则。

## 9. 推广价值

翻车日记同时是产品内内容生产器。最适合传播的不是“推荐一个科研工具”，而是真实故事：

- 《这批 ARPE-19 是怎么被我养死的》
- 《大家都说像污染，24 h 后结果反转了》
- 《传代后全圆了，我最后做了什么》

产品传播的是用户自己的实验故事，显微日记只负责把故事结构化。
