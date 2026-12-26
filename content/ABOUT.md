---
title: About
summary: Notes, essays, and spatial thinking boards in a calm local-first digital garden.
---

你好，欢迎来到我的个人空间 **Garden**。

这里存放着我的日常思考、技术笔记和与正文相伴的白板草图。网站的视觉语言参考了 **Quipu (Readspace)** 客户端：克制的中性灰阶、清晰的分割线、以及随时可以展开的右侧白板区域。

## 目录结构

内容以纯本地 Markdown 文件管理，方便长期维护与迁移：

- `content/ABOUT.md` — 当前首页内容，也支持通过 frontmatter 关联白板。
- `content/posts/*.md` — 按年份与日期倒序排列的文章。
- `content/whiteboards/*.canvas` — JSON Canvas 1.0 格式白板文件，通过文章 frontmatter 的 `whiteboard` 字段关联。

> 当前右侧白板区域预留了统一接口，后续 Quipu 通用白板与编辑器样式组件就绪后即可直接接入。

## 浏览方式

- **桌面端**：左侧按年份浏览文章，中间阅读正文，右侧同步查看对应白板；栏位之间均支持拖拽调宽，双击分割线可重置。使用 `⌘/` 或 `Ctrl+/` 可以快速折叠侧边栏。
- **移动端**：点击左上角菜单展开文章列表，点击右上角白板图标即可在正文与白板之间切换。
