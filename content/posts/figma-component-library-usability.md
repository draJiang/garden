---
id: "4fe942a5-93d7-4427-acbb-50f0c4550ea3"
title: "Figma 组件库搭建与易用性优化"
date: "2022-07-19"
createdTime: "2022-07-19T06:42:20.029Z"
updatedTime: "2023-02-22T18:07:05.518Z"
category: "Figma"
maturity: "evergreen"
---

---

面向对象：组件编辑者

主要内容：针对组件库中 UX、UI 通用部分，不讨论各职能的细节；组件库分为前期筹备、中期搭建、后期维护 3 个阶段，本文介绍**中期搭建**相关的内容。

总结自查清单

1. 输出组件使用的具体案例

2. 案例中需要补充逻辑/规则描述

3. 组件添加别名

4. 不同变体中，共用图层拥有相同的名称

5. 原子组件的名称前缀需要增加 \_ 符号（精简掉不会单独调用的组件）

# ✏️ 规范撰写方式

每个组件/规范包含以下几个部分

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210922161617.jpg#center){width=70%}

## 文档信息

帮助使用者了解组件的更新情况，遇到问题时方便向负责人反馈。

- 创建时间

- 最近更新时间

- 创建人

- 最近更新人

## 使用规范

使用规范将显示在设计系统网站中，可对外展示，内容包括：

- 简介

- 何时使用

- 如何使用

对外展示示例：

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210922200441.png#center){width=80%}

## 交互逻辑

软件工程师将根据此部分内容进行组件开发、撰写 API 文档。

除了和日常的交互稿一样写清楚交互逻辑外，还需要使组件拥有可配置的能力，例如按钮组件，需要支持「有图标」、「无图标」等可选项

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210922165316.png#center){width=80%}

截图来源 Ant Design Vue [https://www.antdv.com/components/button-cn/](https://www.antdv.com/components/button-cn/)

[CC 弹窗组件](https://www.figma.com/file/yroPTx87Q8R2NAVHCZDC24/%E4%BA%A4%E4%BA%92-CC-%E6%B4%BB%E5%8A%A8%E7%BB%84%E4%BB%B6UI-Kit?node-id=6787%3A66870&t=bDfT7R8veDa5sqoy-0)的案例：

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/CleanShot2022-12-0821.31.5620221208213233.png#center){width=80%}

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/a3a81fad-54d6-4b57-9f2c-1c6ebebd8e14/image.png#center){width=80%}

## 案例⭐️

帮助阅读者快速了解组件的内容、测试组件的可用性，案例的制作需要满足以下原则：

- 需要将组件放置在实际界面上展示

  例如「榜单」组件，则需要放置在包含页面头部、页脚信息等完整页面内进行展示。

- 尽量填上真实的数据（例如填上真实/模拟的用户昵称、奖励名称），而非使用「用户昵称」这类固定文案

  数据填充方法可参考 [Figma 设计稿填充外网数据](https://www.notion.so/Figma-f945f18dba0649b798776e83649a29de)

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210922174933.png#center){width=80%}

[[notes/d416131f-390e-47d5-ada1-c35194ad2ce6|建立组件描述模板]]，帮助组件用户在使用组件后快速调用规则描述完成输出。描述模板需要按照真实需求的形式输出，最终达到复制粘贴直接使用或者稍作修改使用的目的。以下是手机日历事件写入规则的模板。

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/1fd8c56c-b534-44db-bdc8-bc796525815a/CleanShot%202022-07-20%20at%2014.19.57.png#center){width=50%}

## 组件⭐️

设计师可在设计稿中调用

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210922165055.png#center){width=80%}

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210923102850.png#center){width=80%}

# 💎 组件编辑原则

## 原子化

基于「原子」原则，新组件的组成元素需要优先使用已有的原子组件进行组合；例如「表单」模板需要使用「按钮」+「文本框」原子进行组合。

在 CC 直播项目中，活动模板优先使用 CC 直播基础 UI Kit 的文字、颜色、组件等元素进行搭建。

具体可参考 [《原子设计》](https://www.zhihu.com/column/atomicdesign)

## 变量

同一个组件的不同变体，应使用「变量」功能进行打包组合，这样可以精简组件数量，组件更容易被搜索、发现。

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210922170946.png#center){width=60%}

若条件允许，应与软件工程师同步，使用相同的变量名称

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210922170447.png#center){width=60%}

[🎬 教学视频](https://www.bilibili.com/video/BV1Qf4y1B7LZ?t=1449)

[📖 官方文档](https://www.figma.com/community/file/906004463907915536)

## 框架化

为了更好地实现[[notes/b0c15a99-4e0c-46c0-80f9-816f50baa0f8|组件迭代旧版本兼容]]

## 自动布局

使用自动布局组织组件中的图层。

自动布局是 Figma 的重要功能，可以提升图层的编辑、管理效率；编辑逻辑与技术的实现逻辑接近便于设计师与软件工程师沟通布局逻辑。

[🎬 教学视频](https://www.bilibili.com/video/BV1UD4y1d7r5)

[📖 官方文档](https://www.figma.com/community/file/911187952265027575)

# 🚀 易用性优化

## 查找

### 精简组件列表

使用变量将组件的不同变体进行打包组合，减少组件面板中的组件数量。

参考[本文变量部分](https://www.notion.so/Figma-107ea8f8359f415c98924c41bc954863)的说明。

组件命名方面，原子组件使用 `/原子/` 前缀进行收纳，让组件列表保持清爽，让模板、有机体更容易查找。例如：

```
✅ 数据显示/榜单/原子/表头
❌ 数据显示/榜单/表头
```

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210922174227.png#center){width=90%}

精简后的组件面板默认只外露主组件，其他原子组件则被折叠

原子组件通常不会直接被调用，可以在推送组件库时忽略原子组件。通过在**组件名称前增加 \_ 或 . 符号即可忽略对应的组件**。这样可以简化组件列表、搜索结果。


![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20220720163830.png)

### 添加别名

组件名、别名均支持搜索，增加别名可以提高搜索的命中率。

添加别名的方法：选中目标组件后，在右侧编辑面板中添加别名。

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210922172459.jpg#center){width=60%}

别名添加规则：组件名使用英文，别名使用对应的中文以及其他别称；例如 rank 组件的别名可设置为：榜单 排行榜。

## 编辑

### 创建案例⭐️

不止搭建组件，还要产出案例以测试组件的可用性。**根据测试结果优化组件的易用性**（主要从变量、自动布局、布局约束几个维度进行优化）

参考[本文案例](https://www.notion.so/Figma-107ea8f8359f415c98924c41bc954863)部分的说明。

### 变体文本继承

组件存在不同的变体，变体之间虽有差异但仍然存在部分相同的元素。

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210922193553.png#center){width=50%}

对于共用的文本图层，不同变体需要**使用相同的图层名称、图层结构**；可以使得切换变体后不重置文本信息，避免重新输入文本。

共用元素的图层名称相同，文本值可以继承：

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210922193506.png#center){width=90%}

共用元素的图层名称不同，文本值无法继承：

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210923103207.png#center){width=90%}

### 数据渲染

通过 [Google Sheets Sync](https://www.figma.com/community/plugin/735770583268406934/Google-Sheets-Sync) 插件支持将 Google 表格中的数据渲染到设计稿中。使用插件需要预先设置图层的名称为 # + 表头名称，例如将图层命名为 `#nickName` 标记图层渲染 `nickName` 列的数据。

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210922194753.png#center){width=70%}

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20210922194830.png#center){width=70%}

针对需要渲染数据的图层，使用上述方法预先命名，方便组件具体使用时快速渲染数据。

[🧩 Google Sheets Sync 插件安装及使用方法](https://www.figma.com/community/plugin/735770583268406934/Google-Sheets-Sync)

数据可让技术同学帮忙整理。

更多笔记

- [[notes/e3dc7184-422b-47f8-bbef-515e9ffe5861|组件上线效果跟进与优化]]

- [[notes/b0c15a99-4e0c-46c0-80f9-816f50baa0f8|组件迭代旧版本兼容]]


# 参考资料

[《原子设计》](https://www.zhihu.com/column/atomicdesign)

[Ant Design Open Source](https://www.figma.com/community/file/831698976089873405)

[Ant Design Vue](https://www.antdv.com/docs/vue/getting-started-cn/)
