---
id: "29fbc0f9-653a-4a74-84b5-428992d4d1ab"
title: "我对 PARA 的理解与实践"
date: "2023-02-05"
createdTime: "2023-02-05T03:21:29.583Z"
updatedTime: "2024-01-28T18:44:25.328Z"
category: "工具效率与思考"
maturity: "evergreen"
---

## 背景 

使用了两三年的 Notion，期间因为信息组织上的问题更换过几次组织结构，这是最近一次的结构：

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/87d43004-5fa7-4b0a-9d46-62bc99ca4a64/image.png)

这样的分类方式很容易产生矛盾，例如网页剪贴的文章可以放入「剪贴」有时也可以放在「信息」或「问题与方案」目录，**这种模糊性使得信息输入的成本增加，更重要的是让信息搜寻的效率降低**，于是便有了这一次的迭代。

## 什么是 PARA

[[notes/08d9a517-f7eb-4bdf-8ee2-ec23d60471d3|PARA]] 的作者 Tiago Forte 是世界上最著名的生产力专家之一。其名称是由 4 个单词的首字母组合而成：

- P（Projects）：项目

- A（Areas）：领域

- R（Resources）：资源

- A（Archives）：归档

**Areas **是你长期关注的事情，它没有具体的结束时间。例如「服务设计」、「语言学习」对我来说就是长期关注的领域，可能我的一生都会持续在这上面投入精力，也不存在一个明确的完结时间。

**Projects **则是拥有具体的开始和结束时间，并且另一个和 Areas 的不同之处是 Project 有明确的目标，通过这些指标可以判断 Project 的完成状态。例如「使用 Anki 背诵 1000 个单词」就是「语言学习」Area 下的一个 Project，我设定的目标是 2 个月后完成。

**Resources **则是你感兴趣的内容、笔记或者剪贴的文章，它们可以帮助你发展个人的兴趣或者促进 Area 的发展和 Project 的完成。例如我收集了一些关于「Anki 使用方法」的文章以及阅读了《100LS》这本语言学习相关的书籍，这些都都是作为「语言学习」Area 下的 Resources。

**Archives **是在上述类别的信息失去活力、不再关注后用来归档的类目，归档以减少对其他重要信息的干扰。例如在离职后前公司的某个 Project 我就不会关注，此时就可以归档。

![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Bmli7m20230216112322.jpg)

## PARA 的优势

### PARA 提高信息的流动性

PARA 很重要的思想是强调信息的流动性，既一个信息不一定要自始至终属于上述类别中的一个，而是可以自由得流动。例如我的个人网站的开发起初就是一个小 Project ，有明确的目标和截止时间（1 到 2 个月内可以实现编辑和显示图文信息），但满足这些目标后很快就有了继续优化的想法，包括自己学习 SEO 并落地到网站的代码中去。于是这个 Project 就失去了「有明确截止时间」这一特点，并且个人网站也可以作为陪伴自己终身的工具，于是将其从「Project」更新为「Area」，这样我在后续就可以拆分各个 Project 进行版本管理了。

这种流动性不但**降低了分类的焦虑，还促进了信息之间的连接，使得信息的使用率会大大提高**。例如我在执行「使用 Anki 背诵 1000 个单词」Project 时，通过 Notion 的关系数据库功能可以看到相关的** Resources **信息，可以提醒我有相关的资料可以使用，促进我更好地实现目标。

但要注意的事，在迁移后原本类别的部分属性值会丢失（即便新类别的属性类型一样），再迁移回旧类别时，旧类别设置的属性仍然可以保留。例如下图所示，将一篇文章从 Resources 迁移到 Archives 后丢失了许多属性值。

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/205e21a6-0135-4945-8544-b851373fac16/image.png)

PARA 明确的信息分类方式让我不再纠结信息应该放在哪个类目，即便需要修改，它提供的流动性也可以帮助我快速调整，减少了我的信息管理负担。这是最初选择 PARA 的原因，但随着实践和深入了解后发现它的威力还不止这些。

### PARA 让我更加专注长期目标

PARA 强调不同信息之间的关系，例如「背诵 1000 个单词」就是「英语学习」Area 下的一个 Project，「每天收集 5 个新单词」就是对应 Project 下的 Task。这种强调信息关系的原则可以让我保持专注，专注在我真正需要关注的 Areas 和 Projects 上，在每次新增 Task 和 Projects 时就会问问自己**他们是否和某个 Project 或 Area 有关，如果无关是不是可以选择不做？**

这种为了保持长期专注的「关联性」原则也同样符合 [[notes/54f638f2-9ddd-4e75-b517-be25bdbe4c09|SMART 原则]]中的 Relevant（相关）原则：

> SMART 原则是由德国管理学家彼得·德鲁克提出的目标设定原则，5 个字母分别代表：
>
> - Specific（明确）
>
> - Measurable（可衡量）
>
> - Attainable（可达成）
>
> - Relevant（相关）
>
> - Time-bound（有时限）

## 在 Notion 中的实践

这是我的 Notion 首页，可以看出整个工作空间分为 Tasks、Areas、Projects 等。他们之间通过 Notion 的 [Relation](https://www.notion.so/help/relations-and-rollups) 功能关联。其中使用了大量的函数，函数使用方法可以参考这篇文章：[建立强大的 Notion 数据库，从了解函数开始 - 少数派](https://sspai.com/post/70713)

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/3c174626-1cfd-43cd-bb24-19e88d05da22/CleanShot2023-02-1023.31.05.png)

### Areas

在《巨人的工具》一书中，畅销漫画《呆伯特》的作者斯科特·亚当斯认为不要为了某个具体的目标而奋斗，具体的目标是指那些成功了你会高兴，失败你会感到沮丧的目标，而是要[[notes/c1b89b5d-f181-47e5-a77a-1ea188c08e04|追求构建一个不断变化、成长的系统]]。例如学习写作、设计就是一个成长系统，没有具体的目标和终点，过程的每一点进步都会让人感到愉悦。

同时发展多个 Area 可以让不同的知识发生碰撞和链接，迸发出新的洞见。例如著名的[[notes/697909cc-84ff-4302-b978-450139f15884|原子设计]]就是在化学元素和设计之间找到关联，将设计的不同单位比喻成原子、分子、有机体等进行管理，现如今已成为行业准则。[[notes/048c6703-f8d0-4cb4-8c4b-71bd99b3b8ff|《心流》]]的作者米哈里·契克森米哈赖也通过热力学中的[[notes/30467f2e-b84e-49fa-b205-a90e2d6cd2a8|熵]]构建了心理学领域的[[notes/5885e16c-a684-4f85-970a-62a81619ff9a|精神熵]]概念

> 精神熵指的是精神的无序状态，当大脑变得无序则会让人焦躁不安。—— 《心流》

**一个 Area **要达到世界第一会非常困难，但是[[notes/34173bfa-a7bf-41e3-89cd-3f801c9fa9ca|**发展多个 Area **]]并都达到前 25% 就要简单的多，它将打造出你的独特竞争力。例如斯科特在绘画上并不顶尖，但结合上他讲故事的能力以及多年的职场经验，打造了《呆伯特》这一职场主题的畅销漫画。

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/654e256e-22cb-4352-a500-2f58aa35003b/CleanShot2023-02-1210.42.02-2x.png)

在 Notion 的搭建中，我的每个 Area 都显示下属的 Project 数量，并且按 Project 数从多到少排序，**可以快速看到自己每个 Area 投入的精力定期复盘投入是否均衡**。例如工作相关的投入过多时就要考虑分一部分精力给到生活和通用技能的学习上。使用 Notion 数据库的 `Rollup` 属性可显示关联 Project 的数量。

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/2bea5f7c-ab0f-469c-895f-ecd6f015b953/CleanShot2023-02-1509.51.10-2x.png)

### Projects

现代管理学之父彼得·德鲁克的一个观点是，一个人要有所作为，只能靠发挥自己的长处。那么如何发现自己的长处？他提供的方法是[[notes/3f1f6218-fca9-4727-b113-c6cb49a29baf|回馈分析法]]，大致的做法如下：

- 在做重要的决定和行动前写下预期的结果

- 等到半年或更长时间后对比预期和结果

这样可以从一个相对客观的角度观察自己，避免出现类似「将创作热情当作创作的天赋」的情况。如果实际结果不符合预期，说明自己做的有问题

- 分析问题的原因

- 反复出现的问题说明是自己不擅长的点

- 多次做的好的点说明是自己的长处

Project 的制定方面，除了前文提到的要属于某个 Area 以及有明确的起始时间和拆分小任务降低执行难度，我还通过 Notion 的模版功能建立了一个「复盘」模块，专门**提醒自己进行思考和观察，定期反思自己的优缺点**。

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/f03ad609-63ca-4cac-9bca-eff099af9d68/CleanShot2023-02-1510.12.49-2x.png)

我在跟踪 Project 时比较关心当前的项目进度**相对项目截止时间是否正常**？有延期的风险吗？例如我有 100 天的时间完成 1 个 Project，那么理想状态下每天应该完成 1% 的进度。如果今天任务只剩下 50% 的时间，但进度还剩下 60% 未完成，则说明任务状态不理想，需要加快进度或进行调整。

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/7f6971d0-5ec4-4578-b143-65381e105b08/CleanShot2023-02-1509.53.49-2x.png)

进度状态的公式是

```bash
项目状态 Persent Status = 项目剩余进度 - 项目剩余时间
项目状态 Persent Status = if(1 - prop("Persent") > prop("Time Remaining"), concat("🟡 ", format(floor((prop("Time Remaining") - 1 + prop("Persent")) * 100)), "%"), concat("🟢 ", format(floor((prop("Time Remaining") - 1 + prop("Persent")) * 100)), "%"))
```

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/b95c1497-8cab-405c-90cb-1265a523bbea/CleanShot2023-02-1023.42.42.png)

```bash
进度 Persent = 已完成任务数/任务总数
进度 Persent = if(empty(prop("Custom persent")), floor(prop("Tasks Checked") / prop("Tasks count all") * 1000) / 1000, prop("Custom persent"))
```

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/bcc1c850-f3d4-4900-89d5-73cc3489ad72/CleanShot2023-02-1023.55.13.png)

其中 `Custom persent` 属性用于手动填写项目进度，例如背诵 1000 个单词的项目，我则是通过手动填写的方式更灵活的更新进度（当 `Custom persent` 存在值时，则取这里的值，忽略自动计算的值）。

```bash
项目剩余时间 Time Remaining = 任务已开始天数/任务总天数
项目剩余时间 Time Remaining = if(1 - floor(dateBetween(now(), prop("Start Date"), "days") / dateBetween(prop("End Date"), prop("Start Date"), "days") * 1000) / 1000 > 0, 1 - floor(dateBetween(now(), prop("Start Date"), "days") / dateBetween(prop("End Date"), prop("Start Date"), "days") * 1000) / 1000, 0)
# 这里使用了一个判断语句，当任务已开始天数大于任务总天数时，值取 0，避免出现负数影响数据显示
```

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/f570c26e-7565-493b-967e-ece244426c5b/CleanShot2023-02-1510.04.12-2x.png)

### Tasks

#### 使用 SMART 原则设计任务

Tasks 是 PARA 之外根据自己需求新增的内容，承载了 Project 下的的任务，基于 [[notes/54f638f2-9ddd-4e75-b517-be25bdbe4c09|SMART 原则]] 制定，并创建任务模版，时刻提醒自己要符合原则。

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/c6c29bb9-2803-40cb-9f5e-ec3ccd623b5c/CleanShot2023-02-1211.03.10-2x.png)

标题：提醒自己填写明确、可衡量、可达成的目标（Specific、Measurable、Attainable）。

Area、Projects ：提醒自己任务和更大目标之间的相关性（Relevant），保持专注。

截止时间：体现 Time-bound（有时限）原则。

#### 使用福格行为模型设计行为

有一类 Task 需要每天打卡，例如运动、阅读等，这类任务我尝试[[notes/9f16a3e1-2b98-4c5f-8940-2bf0e99df5f2|使用福格模型养成习惯]]，福格模型是美国行为心理学家 B.J.福格提出的理念，它可以帮助人们完成目标。

> 人们有时无法完成一件事不是因为意志力或者拖延症等人的因素，而是一个行为设计问题，只有当以下 3 个条件**同时满足**时一个行为才可能发生。
>
> - 动机
>
> - 能力
>
> - 提示

**动机**是抽象的，需要找到一个具体的行为。例如「让身体健康」就是抽象的，需要具化为「肩颈运动 10 分钟」等，行为、目标的制定可以参考前面提到的[[notes/54f638f2-9ddd-4e75-b517-be25bdbe4c09|SMART 原则]]。

**能力**方面，要求在制定任务和行为时必须有足够的能力可以完成，如果超出能力，可以[[notes/b8cc4607-6474-4da6-bf09-7c7946448c3f|简化为一个或多个小目标]]来降低执行的难度。例如跑马拉松可能对很多人来说都很困难，不妨碍从 1000 米跑起。福格甚至建议一位希望每天自己做饭的用户先从「打开煤气灶」这一动作开始（甚至前期可以不进行下一步的动作）。

**提示**方面，要求任务的执行需要有一个提醒机制，这种提醒不一定是闹钟这类显性提醒，也可以是潜意识的提醒，将希望做的事情放在自己日常会做的事情后面，例如在刷牙后浇水、洗碗时听书。

举个例子。我有使用 Inbox 收集信息的习惯，Inbox 作为信息的临时驿站需要进一步分类到 Areas 或 某个 Projects，但是很容易堆积，久而久之就更加难以整理，形成恶性循环。

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/aeaa5469-d45c-43af-9231-2054d96e3455/CleanShot2023-02-1510.25.59-2x.png)

我的**动机**是**「保持 Inbox 的整洁」**但不够具体，而且面对大量信息容易产生畏难情绪，于是将行为改为**「整理 3 篇 Inbox 的内容」**，这不但更具体，而且在**能力**上也非常容易达成。行为**提醒**方面，我制定了一个每日任务清单，其中一项就是整理 Inbox，这样我在完成其他任务时也顺便提醒自己完成整理任务。

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/1aa35d10-7de9-4a90-849c-565e50ae810f/CleanShot2023-02-1211.07.40-2x.png)

Notion 提供了定时自动创建任务的功能，可以每天自动新建一个每日任务清单提醒自己完成。

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/deb9625d-49f1-4a58-89a3-10711bb4d857/CleanShot2023-02-1510.32.02-2x.png)

通过行为的设计，将原本不断堆积而畏惧整理的 Inbox 通过每天很小的投入让其逐步恢复有序。

#### 评价任务

有时面对任务清单会开始不知所措，不知道应该做什么，分析发现其中一个原因是**当前状态、时间充裕度等因素与任务的复杂度难以匹配**。例如白天干扰比较多，写作效率就会比较低，放在早晚就比较合适，而背单词受环境影响较小，任务被打断时重新进入状态的成本也很低。

于是我开始对任务进行评价，一方面描述**任务预估的耗时**，另一方面评估任务**是否依赖一个可以专注的环境**。例如完成每日的 Anki 背单词任务耗时短，专注力的要求也相对较低（被打断后重新投入工作的切换成本较小），这类任务我会选择环境中干扰较多，时间碎片的情况下执行。阅读、写作、看视频教程等就会选在晚上时间充裕、干扰小的环境开展。

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/1aa35d10-7de9-4a90-849c-565e50ae810f/CleanShot2023-02-1211.07.40-2x.png)

#### 保持积极的情绪

[[notes/8369eb74-23b0-47ef-afb7-dcb1b01a2f24|创造习惯在于保持积极的情绪]]，在完成一个小任务后可以给自己一个奖励，哪怕只是简单的一个 V 手势也可以起到鼓舞作用。我使用 [Raycast](https://www.raycast.com/) 的 Confetti 功能进行庆祝，很喜欢这个功能，输入 `Confetti` 即可运行，我绑定了快捷键 ⌃+⌥+⌘+Enter 让彩带的绽放更佳爽快。

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/1dc0d9da-bc37-4e99-a5d2-d1aa7aabbe5d/CleanShot2023-02-1000.57.07.gif)

## 最后

使用 PARA 已有 4 个月，目前运行状态良好，没有了之前的分类焦虑。上述提到的设计点是在实践的过程中不断优化的，我一直把工作流当作一个产品进行设计和迭代。在不断优化的过程中也有机会将平时学习的效率思维、心理学知识进行应用，是一个过程和结果都非常令人愉快的事情。

![](https://media.heptabase.com/v1/images/3120a828-7e72-4637-aaff-ff8b5d72a2b3/beda0275-cd5f-4691-9268-c38f1edff6ae/image.png)

其中涉及到挺多复杂的 Notion 公式，篇幅有限没办法详细解释，感兴趣的同学我们可以评论区或私下进行交流🤝🏼。

参考资料

- [PARA 英文原文](https://fortelabs.com/blog/para/)

- [如何分類筆記？一套簡單又通用的分類架構 — PARA](https://medium.com/pm%E7%9A%84%E7%94%9F%E7%94%A2%E5%8A%9B%E5%B7%A5%E5%85%B7%E7%AE%B1/%E5%A6%82%E4%BD%95%E5%88%86%E9%A1%9E%E7%AD%86%E8%A8%98-e25c4cc39dba)

- [PARA个人信息管理实施的简要心得](https://zhuanlan.zhihu.com/p/190133958)

- [P.A.R.A. 是什么及在 Notion 中的应用](https://sspai.com/post/61459)

- [Build a Bulletproof Notion Workspace](https://www.youtube.com/watch?v=OMkGyMhM7OM)
