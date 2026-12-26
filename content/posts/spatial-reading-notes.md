---
title: Spatial Reading Notes
date: "2026-11-08"
summary: Turning linear highlights into connected ideas on a two-dimensional canvas.
whiteboard: reading-flow.canvas
---

线性笔记擅长记录过程，但不太擅长展示**概念之间的并行关系**。

当我们在书里标出十条高亮时，它们在时间上是有先后顺序的；然而在理解一本书的骨架时，第 2 章的某个论点往往和第 8 章的例子遥相呼应。

## 为什么把正文和白板并排？

把文章和白板放在同一个视口里，阅读时就能立刻建立 [[notes/spatial-anchoring|Spatial Anchoring]]；也可以随时把尚未摆放的摘录 [[books/The Timeless Way of Building/highlights/pattern-language|Pattern Language]] 插入当前画布视野中对照整理：

- 左侧保持连贯的叙述与论证；
- 右侧保留松散的卡片、分组与连线；
- 在小屏设备上，通过顶栏右上角的小按钮按需切换，不打断专注阅读。

```ts
interface WhiteboardData {
  filename: string;
  nodeCount: number;
  edgeCount: number;
  canvas: JsonCanvasDocument;
}
```

## 待办探索

- [x] 确定基于 `content/posts/*.md` 与 `content/whiteboards/*.canvas` 的文件约定
- [x] 复刻 Quipu 浅色/深色主题变量与分栏拖拽体验
- [ ] 接入 Quipu 通用只读白板组件并支持缩放平移
- [ ] 支持从白板节点反向高亮正文段落
