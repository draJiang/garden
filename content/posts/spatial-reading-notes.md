---
title: Spatial Reading Notes
date: "2026-11-08"
summary: Turning linear highlights into connected ideas on a two-dimensional canvas.
whiteboard: reading-flow.canvas
hidden: true
---

线性笔记擅长记录过程，但不太擅长展示**概念之间的并行关系**。

当我们在书里标出十条高亮时，它们在时间上是有先后顺序的；然而在理解一本书的骨架时，第 2 章的某个论点往往和第 8 章的例子遥相呼应。

## 为什么把正文和白板并排？

把文章和白板放在同一个视口里，阅读时就能立刻建立 [[notes/spatial-anchoring|Spatial Anchoring]]，并随时回看已摆在白板上的摘录 [[books/How to Take Smart Notes/highlights/slip-box-dialogue|Slip-Box Dialogue]]；遇到尚未上板的想法，可以直接把 [[notes/canvas-layout-heuristics|Canvas Layout Heuristics]] 或 [[books/The Timeless Way of Building/highlights/pattern-language|Pattern Language]] 插入当前画布视野中对照整理：

- 左侧保持连贯的叙述与论证；
- 右侧保留松散的卡片、分组与连线；
- 在小屏设备上，通过顶栏右上角的小按钮按需切换，不打断专注阅读。

## Mention 交互测试清单

- **已在白板中（点击定位聚焦）**：[[notes/spatial-anchoring|Spatial Anchoring]]、[[books/How to Take Smart Notes/highlights/slip-box-dialogue|Slip-Box Dialogue]]
- **尚未在白板中（点击插入当前视野，再点转为定位）**：[[notes/canvas-layout-heuristics|Canvas Layout Heuristics]]、[[books/The Timeless Way of Building/highlights/pattern-language|Pattern Language]]
- **缺失目标回退态**：[[notes/deleted-draft|Deleted Draft]]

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
- [x] 接入 `@quipu/ui` 交互白板并支持正文 Note / Highlight Mention 定位与插入
- [ ] 支持从白板节点反向高亮正文段落
