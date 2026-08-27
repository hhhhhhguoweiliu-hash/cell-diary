# 显微日记 v1.2 Beta

一个面向真实细胞培养过程的微信小程序：**建立一批 Cell，然后从第一天一直记录到传代、处理、异常、恢复和归档。**

显微日记不是三个独立产品，而是一个实验数据与知识网络的三个入口：

| 入口 | 当前角色 |
|---|---|
| 微信小程序 | 低门槛记录、分享、求助、课题组记忆 |
| Web | 知识、Protocol、搜索、未来 AI |
| iOS App | 未来重度实验现场、相机、离线、AI |

长期核心网络：

> **Cell × Protocol × Execution × Outcome × People × Feedback × Lab Knowledge**

产品目标不是做“功能最多的科研工具箱”，而是：

> **让正常实验过程自动变成可以积累、比较、验证和复用的知识。**

---

## 当前发行状态 · 2026-08-27

`main` 已整合 PR #14，可作为下一版微信小程序发行基线。

当前主线包括：

- Cell 生命周期 / 连续培养时间线；
- Growth Diary / 前后对比 / 微信分享；
- Help Case / 结构化同行反馈 / Outcome；
- 课题组 Lab Knowledge V1；
- 有序多操作，例如 `传代 → 铺板`；
- 结构化孔板规格、孔位、共享孔板编号、接种密度、每孔体积；
- 显微图片原图 / 压缩图自主选择；
- 图片本地优先、手动云端上传；
- Mini Program CI。

用户已实际测试显微图片质量选择流程，并认为当前体验可以发行。

### 本次发行不包含

- 小程序 AI UI：继续隐藏，源码与云函数保留；
- Web 扫码登录：PR #13 保持 Open、未合并；
- iOS TestFlight / App Store；
- UnionID / 微信开放平台统一身份。

Web 扫码登录暂停原因与恢复点见：

`docs/WEB_SCAN_LOGIN_PAUSED.md`

发行操作见：

`docs/RELEASE_CHECKLIST_V1_2.md`

---

## 1. Growth Loop：把你的细胞养成一篇日记

```text
记录 Cell
→ 形成成长时间线
→ 分享成长 / 前后对比
→ 第二个人看到
→ “我也养这个”
→ 建立自己的 Cell
→ 继续记录
```

核心文案：

> **把你的细胞养成一篇日记。**

Cell 详情会持续形成：

- 培养时间轴；
- 最近显微图片；
- 汇合度趋势；
- 关键节点；
- 「这批细胞的一生」摘要；
- 成长 / 前后对比分享内容。

分享分为真实使用动机：

- `🌱 分享成长`
- `🆘 找人看看`
- `🔬 前后对比`

成长 / 对比分享的核心回流 CTA：

> **我也养这个**

点击后进入新建 Cell，只预填对应细胞名称，不复制他人的培养条件、代次或实验分组。

---

## 2. Help Loop：保存“后来怎么样了”

普通微信求助通常只留下：

> 一张图片 + 当时的一段回答

显微日记将一次求助保存为 Help Case，并携带必要实验上下文：

- Cell line；
- Passage；
- 培养 Day；
- 培养条件；
- 汇合度；
- morphology；
- 当天操作；
- 当前问题；
- 分享上下文。

回答者可以留下结构化判断，例如：

- 看起来正常；
- 建议继续观察；
- 我觉得有异常；
- 信息不足 / 无法判断。

也可以留下建议和自由经验。

提问者之后可以补充实际操作与 Outcome：

```text
What happened
→ What people thought
→ What people suggested
→ What the user actually did
→ What happened next
```

真正有价值的不只是“别人当时怎么说”，而是**最后发生了什么**。

---

## 3. Lab Knowledge：课题组实验记忆

课题组页面不是微信群，也不是泛科研 Feed。

核心价值主张：

> **回答一次，整个组以后都能用。**

当前支持：

- 创建课题组；
- 6 位加入码；
- 加入课题组；
- 成员显示；
- 将 Help Case 发布到课题组；
- 课题组待帮看；
- 多人结构化回答；
- Outcome；
- 组内已解决经验。

知识链：

> **Cell → 问题 → 回答 → 操作 → Outcome**

隐私原则：

> **加入课题组 ≠ 所有 Cell 自动公开。**

只有用户主动发布的 Help Case 才进入组内知识层。

---

## 4. 日常培养记录

一批 Cell 只建立一次，后续记录继续追加到同一时间线。

支持：

- Cell 名称 / 别名；
- Passage；
- 培养条件；
- 培养基；
- 实验分组；
- 汇合度；
- morphology；
- 总体状态；
- 疑似污染 / 脱落；
- 图片；
- 备注；
- 下一步安排。

今日记录会继承上一条基础信息，用户只修改当天发生变化的部分。

### 有序多操作

同一条 Record 可以按真实顺序记录多个操作，例如：

```text
换液
传代 → 铺板
加药 → 观察/成像
```

同时保留旧 `operation` 字段兼容历史数据。

### 铺板信息

选择“铺板”后可以记录：

- 6 / 12 / 24 / 48 / 96 孔板；
- 自定义规格；
- 具体孔位；
- 共享孔板编号；
- 接种密度；
- 每孔体积。

多个 Cell 使用相同共享孔板编号，可以表达：

> 同一块孔板，不同细胞 / 不同孔位。

---

## 5. 显微图片策略

当前唯一有效定义如下。

### 添加图片

拍照或从相册选择显微图片时，微信选择器允许用户自行决定：

- 原图：保留更多细节，占更多本机空间；
- 压缩图：节省本机空间。

代码使用：

```text
sizeType: ['original', 'compressed']
```

系统保存用户当时选择的版本。

### 本地优先

图片添加到 Record 后：

> **默认只保存在本机，不自动永久上传 CloudBase。**

### 手动上云

Record 详情页可以逐张选择：

- `直接上传当前图片`：不再二次压缩；
- `压缩后上传`：临时生成约 80% quality 的云端副本。

二次压缩只影响云端副本，**不会替换本机图片**。

可随时移除云端副本而不删除本机图片。

详细行为：

`docs/IMAGE_QUALITY_UPLOAD_FLOW.md`

---

## 6. 搜索、比较与数据

支持：

- 全局搜索；
- Cell / Record 时间线；
- 单批成长曲线；
- 两个时间点显微图片对比；
- 双实验组并排比较；
- 实验汇总与筛选；
- 图片收藏和图片备注；
- 关键记录；
- CSV 导出；
- JSON 结构化备份与恢复；
- 常用模板；
- 培养批次归档 / 恢复。

搜索与导出已覆盖多操作、孔板编号、规格、孔位、接种密度等字段。

---

## 7. AI 当前状态

微信小程序发行版暂时下线 AI UI：

- 首页 AI 入口隐藏；
- 今日记录 AI 看图隐藏；
- Cell 本地助手隐藏；
- 详情 AI 历史隐藏；
- `pages/ai-assistant` 不注册到发行版 `app.json`。

但以下代码继续保留：

- 文字 AI 工具；
- 显微图片视觉 AI 工具；
- `cloudfunctions/analyzeMicroscope`；
- 历史 AI 数据结构。

长期希望 AI 使用的不只是“图片 → 标签”，而是：

> **图片 + 时间序列 + 实验上下文 + 多人判断 + 人类建议 + 实际操作 + 后续 Outcome。**

同行回答不能直接视为训练真值。

---

## 8. Web 与 iOS

### Web

正式地址：

`https://cell-diary.vercel.app`

Next.js Web P0 已进入主线，既有 ESLint / TypeScript / Vitest / production build 已通过。

当前正式 Web 仍主要是 Mock / 基础知识端，真实统一登录和完整生产数据同步尚未接通。

PR #13 已实现“小程序扫码确认 Web 登录”的代码线，但因 CloudBase 套餐跨域能力主动暂停，**不要合并到本次发行**。

### iOS

SwiftUI iOS 17 基础工程已进入主线。

已验证：

- GitHub macOS 15；
- Xcode 16.4 Simulator Build；
- Unit Tests。

尚未验证：

- 真机 Camera / Photos；
- Apple Signing；
- TestFlight；
- App Store。

当前不优先继续扩展 iOS。

---

## 9. CloudBase 部署边界

GitHub 更新 **不会自动部署微信云函数**。

当前小程序 Lab / Help / Outcome / 云同步依赖最新版：

```text
cloudfunctions/syncDiary
```

正式发行前，应确认当前 CloudBase 环境已部署与 `main` 对应的最新版 `syncDiary`。

PR #13 使用的 `webAuth` 是独立扫码登录实验线，不是本次小程序发行依赖。

---

## 10. CI

当前包括：

- Web + Network CI；
- iOS Build / Tests；
- Mini Program CI；
- 微信预览二维码工作流。

Mini Program CI 会检查：

- JSON / WXML 基础结构；
- 图片质量选择策略；
- Record 多操作兼容；
- `pages/`、`utils/`、`syncDiary` JavaScript 语法。

微信预览 CI 只生成开发预览，不等于正式发布；也不会自动部署 CloudBase 云函数。

---

## 11. 当前最重要的真实用户指标

### Growth

- 是否建立第一个 Cell；
- D2 / D7 是否继续记录；
- 是否生成成长 / 对比分享；
- 是否真的发出去；
- 分享是否带来新 Cell。

### Help

- Help Case 是否有人回复；
- 是否减少“先补背景”的沟通；
- 提问者是否回来补 Outcome；
- 哪些判断最终被真实结果支持。

### Lab Knowledge

- 师兄师姐是否更不容易说串；
- 是否减少重复答疑；
- 后来的组员是否主动查旧案例；
- 一个带教者是否带动多位组员使用。

长期重要指标：

> **多少次旧回答避免了一次新的重复答疑？**

---

## 12. 关键文档

建议优先阅读：

1. `docs/RELEASE_CHECKLIST_V1_2.md`
2. `docs/AUTONOMOUS_BUILD_STATUS.md`
3. `docs/PRODUCT_STRATEGY_AND_GROWTH.md`
4. `docs/GROWTH_LOOP_0_1_VALIDATION.md`
5. `docs/LAB_KNOWLEDGE_AND_HELP_LOOP.md`
6. `docs/IMAGE_QUALITY_UPLOAD_FLOW.md`
7. `docs/WEB_SCAN_LOGIN_PAUSED.md`
8. `docs/CODEX_PROJECT_CONTEXT.md`

---

## 免责声明

「显微日记」用于细胞培养过程记录、同行经验交流与辅助回顾，不提供医学诊断，不替代实验室 SOP、污染检测、正式科研定量、统计分析或专业实验数据处理。同行建议和未来 AI 输出都应结合实际实验条件，由用户自行判断和验证。
