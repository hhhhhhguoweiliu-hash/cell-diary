# AI Credits、云空间、虚拟支付与数据贡献

> 状态：2026-09。AI/空间额度模型已上线；小程序虚拟支付代码链路已实现为“CloudBase 服务端签名下单 + 微信服务端发货回调 + 幂等到账”。在 OfferID/AppKey、正式道具和消息推送 Token 尚未配置前，购买按钮仍保持不可用，不得模拟支付成功。

## 1. 两套额度彼此独立

### 云图片空间

- 单位：bytes。
- 只影响需要保存在云端的显微图片和 AI 临时云图。
- Cell / Record 文字同步不消耗图片空间。
- 开通空间 **不等于** 同意图片同步。
- 图片同步仍必须由用户单独开启，并且实际上传仍由用户主动选择图片。
- 空间商品采用月/年等有限期限，不出售“永久 1 GB”这类会形成长期成本敞口的商品。

空间状态分为：`active / grace / expired / free`。当前 MVP 不会自动删除用户实验图片；真正启用到期清理前，必须先补齐提醒、下载/导出、续费、删除规则和服务条款。

### AI Credits

AI credits 不等同于“请求次数”，而是显微日记内部的 AI 成本单位，按模型实际 token 用量结算。

当前默认换算：输入 600 credits / 1,000,000 tokens；输出 1800 credits / 1,000,000 tokens；单次最低 1 credit；单次最多预留 120 credits。

请求流程：

`估算上限 → 事务预留 credits → 调模型 → 读取 usage → 按实际 token 结算 → 退回多预留额度`

上游失败则整笔预留退回。

### 购买额度与赠送额度分开

- `aiCreditsPaidBalance`：小程序虚拟支付购买；
- `aiCreditsBonusBalance`：注册送、活动、贡献奖励；
- `aiCreditsBalance`：两者之和，兼容现有界面。

消耗顺序：**赠送额度优先，购买额度后用**。

## 2. 并发与账本

AI 扣费使用 CloudBase 服务端数据库事务，并维护：

- `cell_diary_storage_usage`：余额快照；
- `cell_diary_ai_charges`：每次 AI 请求的预留/结算/退款；
- `cell_diary_ai_ledger`：AI 余额变化账本。

支付另外维护：

- `cell_diary_virtual_pay_orders`：虚拟支付业务订单；
- `cell_diary_payment_ledger`：支付到账/退款事件账本。

支付到账同样通过数据库事务执行，重复的微信发货回调不会重复发放权益。

## 3. AI 识图授权

AI 识图授权与图片同步授权分开。用户在「跨端同步」明确开启一次 AI 识图授权后，主动选择具体图片并点击「发送给 AI」即构成本次发送动作，不再每次重复勾选同意框。

这不等于模型训练授权。

## 4. 多图分析与临时图片

Web 支持本地图片/TIFF 与小程序云图混合多选：最多 8 张；单张本地 AI 预览最大 5 MB；本地预览总量最大 20 MB。

电脑本地图片用于 AI 时会建立临时云副本，分析结束后删除并释放对应 `usedBytes`；小程序已明确上传的云图不会因一次 AI 分析复制成第二份长期文件。

## 5. 训练/产品改进贡献

训练贡献默认关闭。只有用户主动选择自己云空间中的图片并在独立弹窗再次明确同意，才创建贡献候选。

流程：

`明确授权 → 图片内容 SHA-256 → 内容去重 → pending 质量审核 → 审核通过 → 服务端发赠送 credits`

提交本身不会立即到账。同一内容即使换 fileID 重新上传，也不会重复获得奖励。用户可撤回训练/产品改进授权，撤回不会删除原始 Cell / Record 或用户自己的云图。

## 6. “有效科研信息”奖励

高质量 Outcome、实验条件、人工标注、Help Case 闭环等不能由客户端自行声明“有效”后直接加 credits。

正式机制采用：

`提交 → 服务端记录 → 质量审核/规则校验 → 服务端奖励`

当前先落地图片贡献候选 + 内容去重 + pending 审核；Outcome/标注等奖励继续进入后续质量审核队列。

## 7. 支付只在小程序发生

显微日记 **不在 Web 端收费**。Web 只显示和消费同一微信身份下的 AI / 空间额度；额度不足时引导用户回微信小程序。

小程序路径：

`数据与设置 → AI / 空间额度中心`

### 7.1 正式支付链路

1. 用户点击购买；
2. 小程序先调用 `wx.login` 得到一次性 code；
3. `aiAccount` 用 code 在服务端换取 `session_key`（优先 Cloud OpenAPI，必要时可用 AppSecret 走 code2Session REST 兜底）；
4. `aiAccount` 创建 `pending` 业务订单；
5. 服务端按固定算法生成 `signData / paySig / signature`；
6. 小程序调用 `wx.requestVirtualPayment`；
7. **客户端 success 不发权益**；
8. 微信向 `/virtualPayNotify` 推送 `xpay_goods_deliver_notify`；
9. `virtualPayNotify` 校验消息推送签名、OpenID、商品 ID、环境、金额和数量；
10. 数据库事务将订单改为 `fulfilled`，并发放购买的 AI credits / 空间权益；
11. 小程序轮询订单状态，只有看到 `fulfilled` 才显示“额度已到账”。

因此客户端无法通过伪造 `success` 回调给自己加额度。

### 7.2 签名算法

`signData` 使用稳定 key 顺序序列化，并包含：`offerId / buyQuantity / env / currencyType / productId / goodsPrice / outTradeNo / attach`。

- `paySig = HMAC-SHA256(appKey, "requestVirtualPayment&" + signData)`
- `signature = HMAC-SHA256(session_key, signData)`

AppKey、session_key、AppSecret 都只存在服务端，绝不返回或写入客户端日志。session_key 不持久化，单次下单完成后即丢弃。

### 7.3 `aiAccount` 环境变量

必需：

- `VIRTUAL_PAY_ENABLED=1`
- `VIRTUAL_PAY_OFFER_ID=<微信虚拟支付 OfferID>`
- `VIRTUAL_PAY_APP_KEY=<当前环境 AppKey>`
- `VIRTUAL_PAY_ENV=0`（正式；沙箱填 1）
- `VIRTUAL_PAY_PRODUCTS_B64=<商品配置 JSON 的 UTF-8 Base64>`（由 Checkout 自动生成；不再写云端旧 JSON 字段）

可选兜底：

- `WECHAT_MINIPROGRAM_APP_SECRET=<小程序 AppSecret>`：只有 Cloud OpenAPI 无法取得 session_key 时才使用；
- `WECHAT_MINIPROGRAM_APP_ID=<appid>`：通常从云函数上下文自动取得，不必设置。

支付回调函数 `virtualPayNotify` 必需：

- `VIRTUAL_PAY_MESSAGE_TOKEN=<消息推送 Token>`

### 7.4 商品配置格式

本地 `CD_VPAY_PRODUCTS_JSON` 示例（Checkout 校验后转为云端 `VIRTUAL_PAY_PRODUCTS_B64`；`aiAccount` 优先解码 B64，仅在 B64 缺失时兼容旧 `VIRTUAL_PAY_PRODUCTS_JSON`）：

```json
[
  {
    "productId":"AI_200",
    "label":"AI 200 credits",
    "description":"适合轻度问答和显微图片分析",
    "priceCents":390,
    "priceText":"¥3.90",
    "kind":"ai",
    "benefitText":"到账后增加 200 个购买额度",
    "grant":{"aiPaidCredits":200}
  },
  {
    "productId":"space_1gb_year",
    "label":"云图片空间 1 GB / 1 年",
    "description":"用于小程序与 Web 跨端图片同步",
    "priceCents":990,
    "priceText":"¥9.90",
    "kind":"space",
    "benefitText":"1 GB 图片空间，有效期 365 天",
    "grant":{"spaceBytes":1073741824,"spaceDays":365,"spacePlan":"space-1gb-year"}
  },
  {
    "productId":"starter_bundle",
    "label":"显微日记入门组合包",
    "description":"AI + 云图片空间",
    "priceCents":1490,
    "priceText":"¥14.90",
    "kind":"bundle",
    "benefitText":"500 AI credits + 1 GB / 1 年",
    "grant":{"aiPaidCredits":500,"spaceBytes":1073741824,"spaceDays":365,"spacePlan":"bundle-1gb-year"}
  }
]
```

**微信后台“道具管理”中的 productId 与价格必须和这里完全一致。** 服务端会再次验证回调中的商品 ID 和实际支付金额。

### 7.5 回调部署

CloudBase 回调地址：

`https://cloud1-d7gshvnkrf026e713-1473379473.ap-shanghai.app.tcloudbase.com/virtualPayNotify`

项目提供：

- `cloudfunctions/virtualPayNotify/`：支付/退款消息回调；
- `cloudbaserc.virtual-pay.json`：`aiAccount + virtualPayNotify + HTTP route` 部署配置；
- `scripts/setup-virtual-pay.ps1`：分阶段配置回调、验证与支付；默认复用已部署函数，生成并保护新 Token。Windows / CLI 3.8.1 操作见 [VIRTUAL_PAY_WINDOWS_SETUP.md](VIRTUAL_PAY_WINDOWS_SETUP.md)。

微信小程序后台消息推送建议配置为 **JSON + 明文模式**，Token 与 `VIRTUAL_PAY_MESSAGE_TOKEN` 相同，并开启道具发货推送。

### 7.6 退款

`xpay_refund_notify` 会写入订单与 `cell_diary_payment_ledger`，状态标记为 `refund_pending_review`。

当前版本 **不会因为退款回调自动删除实验图片或强行把用户余额扣成负数**。退款权益回收需要后续审核/策略处理；这是有意的安全边界，避免自动删除科研数据。

## 8. 建议首批正式商品

为降低早期定价风险，建议先只上 3 个道具：

- `AI_200`：200 AI credits，¥3.90；
- `space_1gb_year`：1 GB / 1 年，¥9.90；
- `starter_bundle`：500 AI credits + 1 GB / 1 年，¥14.90。

价格全部由服务端配置和微信道具后台共同锁定，后续可以新增档位，不需要修改客户端支付逻辑。

## 9. 上线前人工配置清单

代码无法替你完成的账号侧步骤只有这些：

1. 微信公众平台 → 虚拟支付：确认正式能力已开通；
2. 获取正式 `OfferID / AppKey`；
3. 在“道具管理”创建并发布与本地 `CD_VPAY_PRODUCTS_JSON` 完全相同的 productId 和价格；
4. 消息推送配置 `/virtualPayNotify`，选择 JSON + 明文，并填写同一个 Token；
5. 通过 `scripts/setup-virtual-pay.ps1` 从本地环境变量读取凭证；Checkout 校验 `CD_VPAY_PRODUCTS_JSON` 后以 UTF-8 Base64 写入云端 `VIRTUAL_PAY_PRODUCTS_B64`，不再写入 `VIRTUAL_PAY_PRODUCTS_JSON`。消息 Token 只配置在回调函数；不要手工粘贴完整商品环境值或密钥到聊天/日志；
6. 部署 `aiAccount` 与 `virtualPayNotify`；
7. 用一个低价正式道具完成一次真实付款，确认订单从 `pending → fulfilled`，AI/空间额度只增加一次。

不要把 OfferID 的 AppKey、AppSecret、消息 Token 提交到 GitHub，也不要截图完整密钥发到聊天里。

## 10. 自动验证

CI 必须通过：

- `scripts/test-sync-entitlement-policy.js`；
- `scripts/test-virtual-pay.js`；
- `cloudfunctions/aiAccount/index.js` 与 `virtual-pay-core.js` 语法检查；
- `cloudfunctions/virtualPayNotify/index.js` 语法检查；
- Mini Program CI；
- Web lint / typecheck / test / build（若 Web 文件有变化）。

`test-virtual-pay.js` 固定校验支付签名向量、商品 grant 校验和消息回调 SHA-1 challenge，避免以后重构时把 `&`、signData 序列化或回调验签改坏。
