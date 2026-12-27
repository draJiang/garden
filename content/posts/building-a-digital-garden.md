---
title: Building a Digital Garden
date: "2026-12-25"
summary: Designing a calm three-pane personal website inspired by Quipu with local Markdown and optional JSON Canvas boards.
whiteboard: garden-architecture.canvas
hidden: true
---

搭建一个个人网站时，我最先考虑的不是动效或装饰，而是**阅读的连续性**和**思考的空间感**。

传统的博客大多是单列文章流：文字从上往下读完，关掉页面，思考也就结束了。但在 Quipu 的日常使用中，我习惯一边写正文，一边在旁边的白板上摆放概念、摘录和连线。把这套三栏结构带到网页端，文章和思维结构就能同时呈现在眼前。

## 核心原则

1. **离线友好的纯文本源**：所有文章都是仓库里的 `.md` 文件，白板则是标准的 JSON Canvas 1.0（`.canvas`）文件。
2. **克制的视觉层级**：沿用 Quipu 的中性 OKLCH 灰阶、系统离线字体栈和单一选区蓝，把注意力留给内容本身。
3. **为组件复用预留边界**：正文渲染与白板视图都封装为独立组件，后续 Quipu 通用组件库就绪后可以直接替换接入。

## 数据约定

每篇文章通过简洁的 frontmatter 声明元信息：

```yaml
---
title: Building a Digital Garden
date: "2026-12-25"
whiteboard: garden-architecture.canvas
---
```

当 `whiteboard` 字段指向的白板文件存在时，右侧栏会加载对应的白板数据；正文中的引用（例如笔记 [[notes/canvas-layout-heuristics|Canvas Layout Heuristics]] 或高亮 [[highlights/calm-technology|Calm Technology]]）点击后若不在白板中，会直接插入到当前视野里。没有关联白板时，右侧会保留一块安静的空白画布。

| 区域 | 职责 | 未来接入 |
| --- | --- | --- |
| Sidebar | 按年份与日期浏览文章 | 保持轻量导航 |
| Article | 720px 阅读宽度与 Markdown 排版 | Quipu 编辑器样式 |
| Whiteboard | 与文章绑定的空间草图 | Quipu 通用白板组件 |

> 好的工具界面像一张干净的桌面：需要时触手可及，不需要时不喧宾夺主。
