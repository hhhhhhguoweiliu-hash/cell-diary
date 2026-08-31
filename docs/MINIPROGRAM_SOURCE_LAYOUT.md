# 微信小程序源码目录长期约束

> 状态：ACTIVE / Canonical
> 目的：防止未来新会话、新 Agent、Codex 或人工维护再次把微信小程序源码根误设为仓库根目录，导致 Web / iOS / marketing / docs / tools 等非运行时代码被打入微信上传包。

## 1. 已确认的最终工程结构

微信小程序运行源码固定放在：

```text
miniprogram/
├─ app.js
├─ app.json
├─ app.wxss
├─ sitemap.json
├─ pages/
└─ utils/
```

仓库根目录继续保留跨端与工程资源：

```text
cell-diary/
├─ miniprogram/       # 微信小程序唯一运行源码根
├─ cloudfunctions/    # 微信云函数，仍在仓库根目录
├─ web/               # Web
├─ ios/               # iOS
├─ marketing/         # 推广素材
├─ docs/              # 文档
├─ scripts/           # 仓库级检查/测试脚本
├─ tools/             # 工具
├─ shared/            # 跨端共享资源
└─ project.config.json
```

`project.config.json` 必须保持：

```json
"miniprogramRoot": "miniprogram/"
```

**不要把小程序运行源码重新迁回仓库根目录。不要删除 `miniprogramRoot`。**

## 2. 为什么必须这样

2026-08-29 至 2026-08-31 曾出现微信开发者工具预览/上传失败：

```text
source size 13148KB exceed max limit 2MB
```

根因不是业务代码本身过大，而是当时微信开发者工具把仓库根目录中的 `marketing/`、Web、iOS、docs 等一起计入小程序源码包。

曾尝试用 `packOptions.ignore` 排除目录，但开发者工具实际行为仍不稳定。最终修复不是继续堆 ignore，而是从目录边界上隔离：

- 小程序运行源码迁入 `miniprogram/`
- `project.config.json` 用 `miniprogramRoot` 明确指定源码根
- Web / iOS / marketing / docs / tools 从结构上不再属于小程序上传源码

关键修复 commit：

```text
c524a01d719213a336f89ff554f27d750f4bd118
fix: isolate mini-program upload source
```

Codex 当时测得隔离后小程序源码约：

```text
369743 bytes ≈ 361.1 KiB
```

2026-08-31 用户已在微信开发者工具中完成真实预览，并继续走过核心功能冒烟测试，确认该结构可用。

## 3. 对用户数据没有迁移语义

这次只是**源码目录结构调整**，不是产品身份或数据模型迁移。

以下内容不因 `miniprogram/` 迁移而改变：

- 微信小程序 AppID
- 小程序内部页面路由
- 本地 Storage Key
- Cell / Record 数据结构
- CloudBase 环境和数据库
- 云函数业务语义
- Help / Lab / Outcome 数据
- 隐私和授权边界

因此普通版本更新不应因为源码目录变化而清空或迁移用户数据。

## 4. 小程序内部路由仍然写 `pages/...`

仓库物理路径现在是：

```text
miniprogram/pages/index/index.js
```

但小程序运行时路由仍然是：

```text
/pages/index/index
```

**严禁**在 `wx.navigateTo`、`wx.redirectTo`、`wx.switchTab`、`app.json` pages 等运行时路由中写：

```text
/miniprogram/pages/...
```

`miniprogram/` 是仓库/构建层源码根，不是小程序运行时路由前缀。

## 5. 微信开发者工具应该打开哪里

本地项目仍然应该以仓库根目录打开，例如：

```text
C:\00000\mnt\data\CELL-DIARY-V02
```

不要把 `miniprogram/` 子目录单独当成一个新的微信项目导入。

原因：

- `project.config.json` 在仓库根目录
- `cloudfunctions/` 在仓库根目录
- 完整的项目配置和云函数开发体验依赖仓库根

微信开发者工具会根据 `project.config.json` 中的 `miniprogramRoot` 自动只编译 `miniprogram/`。

## 6. 云函数路径不跟着迁移

云函数继续位于：

```text
cloudfunctions/
```

不是：

```text
miniprogram/cloudfunctions/
```

`cloudfunctionRoot` 与 `miniprogramRoot` 是两个独立配置。

未来修改 `syncDiary`、`contentCheck`、`accountProfile` 等云函数时，不要因为小程序源码根迁移而搬动云函数目录。

## 7. 新 Agent / Codex 开发时的路径规则

以后所有小程序前端任务，默认从以下路径找代码：

```text
miniprogram/pages/**
miniprogram/utils/**
miniprogram/app.js
miniprogram/app.json
miniprogram/app.wxss
miniprogram/sitemap.json
```

不要再假设以下旧路径存在或是主线源码：

```text
pages/**
utils/**
app.js
app.json
```

仓库级测试脚本和 GitHub Actions 已适配 `miniprogram/` 路径；新增脚本时也必须使用新的源码根。

## 8. 发行守卫

对微信小程序工程结构做修改时，至少检查：

1. `project.config.json` 仍有 `"miniprogramRoot": "miniprogram/"`
2. CI 中小程序源码路径仍指向 `miniprogram/**`
3. 小程序源码原始体积保持低于微信 2 MiB 上传硬限制
4. 微信开发者工具能真实“编译/预览”
5. 页面内部路由仍为 `/pages/...`
6. 云函数仍由根目录 `cloudfunctions/` 管理
7. 不因为目录调整改变 Storage Key、AppID、数据 schema 或隐私授权语义

如果未来包体积再次突然从几百 KiB 增长到数 MB，**优先检查 `miniprogramRoot` 是否丢失或开发者工具是否导入了错误目录**，不要先怀疑用户数据或删除业务功能。

## 9. 不要回退到 `packOptions.ignore` 作为主要隔离方案

`packOptions.ignore` 可以用于零碎文件优化，但它不再承担“隔离整个多端仓库”的核心职责。

长期原则是：

> **目录边界负责隔离，ignore 只做补充。**

只要 `miniprogramRoot` 保持正确，未来 `marketing/`、Web、iOS、docs 即使继续增长，也不应影响小程序上传包体积。
