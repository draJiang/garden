---
title: Markdown Rendering Showcase
date: "2026-12-26"
summary: A comprehensive Markdown specimen covering headings, inline formatting, images, tables, code blocks, task lists, blockquotes, and interactive Quipu Mentions.
hidden: true
---

这是一篇用于测试 Garden 正文排版、图片渲染、GFM 扩展语法与右侧白板 Mention 联动的完整 Markdown 示例文章。你可以在左下角切换 **Light / Dark / System** 主题，并拖动中间分隔条观察宽窄栏下的阅读体验。

![晨光下的书桌、打开的亚麻装帧笔记本与钢笔](/images/editorial-desk.jpg)

## 标题层级与段落混排

良好的阅读排版需要在中英文混排、数字与标点之间保持克制的节奏。正文采用系统离线字体栈，行宽限定在 `720px`，确保长段阅读不会造成视线疲劳。

### 三级标题：行内样式组合

这一段用于验证常见行内语法：**加粗强调（Bold）**、*斜体语气（Italic）*、***粗斜体组合***、~~删除线修订（Strikethrough）~~、行内代码 `animateCameraTo(target)`，以及外部链接 [JSON Canvas 1.0 Specification](https://jsoncanvas.org/)。

#### 四级标题：交互式 Mention 引用

点击正文中的引用标签，右侧白板会平滑呈现对应卡片；若卡片已在画布中，镜头会以三次缓出曲线平滑居中并柔和闪烁高亮边框：

- 概念笔记：[[notes/spatial-anchoring|Spatial Anchoring]] 与 [[notes/canvas-layout-heuristics|Canvas Layout Heuristics]]
- 书籍高亮：[[highlights/calm-technology|Calm Technology]] 与 [[books/The Timeless Way of Building/highlights/pattern-language|A Pattern Language]]
- 缺失引用回退态：[[notes/missing-reference-example|Missing Reference Demo]]（应显示删除线与不可点击态）

---

## 图片与矢量图渲染

上方是 `16:9` 宽幅静物摄影，下面分别是 `4:3` 卡片整理俯拍图和无损缩放的 SVG 架构示意图，可用于检查圆角边框、自适应宽度、暗色模式对比度以及图文间距。

![整齐排列在浅灰桌面上的空白索引卡片、陶杯清茶与铅笔](/images/spatial-cards.jpg)

![Garden Markdown 与白板联动流程示意图](/images/markdown-flow-diagram.svg)

---

## 引用块（Blockquote）

> 好的工具界面像一张干净的桌面：需要时触手可及，不需要时不喧宾夺主。
>
> 当文章流与空间白板并排呈现时，阅读不再只是线性的消耗，而成为随时可以落笔、摘录和重新组织的思考过程。
>
> > 嵌套引用测试：即使在多层级摘录中，左边框与次级文字颜色仍应保持清晰且不过度抢眼。

---

## 列表与任务清单

### 无序与嵌套列表

- **本地优先（Local-First）**
  - 文章正文保存为纯文本 `.md`
  - 空间白板保存为开放标准 `.canvas`
    - 可直接导出并在 Obsidian / Quipu 中继续编辑
- **组件同构**
  - 右侧白板由 `@quipu/ui` 的 `BoardViewer` 驱动
  - 正文与卡片共享统一的引用语义

### 有序列表

1. 在左侧边栏选择任意文章进入阅读视图。
2. 点击正文里的 Mention 标签，在右侧白板平滑定位或插入卡片。
3. 使用底部工具栏缩放、新建文本卡片或拖拽连线，必要时点击导航栏右上角导出 `.canvas`。

### GFM 任务清单

- [x] 验证各级标题（H2 / H3 / H4）字号与间距节奏
- [x] 验证位图（`.jpg`）与矢量图（`.svg`）响应式渲染
- [x] 验证 Mention 点击后的白板卡片入场与镜头平滑过渡
- [ ] 在窄屏分栏与移动端视图下复查表格与代码块滚动行为

---

## 表格（GFM Table）

| 语法元素 | 渲染目标 | 联动与视觉要点 | 测试状态 |
| :--- | :--- | :---: | ---: |
| 图片 `![alt](url)` | `<img>` 圆角描边 | `max-width: 100%` 自适应 | 通过 |
| Mention `[[...]]` | `.quipu-reference-chip` | 点击后右侧白板平滑定位/插入 | 重点测试 |
| 代码块 `` ```ts `` | `<pre><code>` 等宽块 | 长行触发横向滚动，不撑破正文 | 通过 |
| 引用 `> quote` | `<blockquote>` 左侧细线 | 多段与嵌套引用间距自然 | 通过 |
| 单元格内嵌引用 | [[notes/spatial-anchoring\|Spatial Anchoring]] | 表格内 Mention 芯片同样可点击 | 通过 |

---

## 代码块与长行滚动

### TypeScript 示例

```ts
export interface CameraTransitionOptions {
  animate?: boolean;
  animateMs?: number;
  mode?: "fit" | "center" | "reveal";
  margin?: number;
  enter?: boolean;
}

export function easeOutCubic(progress: number): number {
  const clamped = Math.min(1, Math.max(0, progress));
  return 1 - (1 - clamped) ** 3;
}

// Long single line to verify horizontal overflow scrolling inside the 720px article column without breaking layout:
const SAMPLE_CANVAS_EXPORT_PATH = "/content/whiteboards/markdown-rendering-showcase-with-long-unbroken-identifier-2026-12-26.canvas";
```

### JSON Canvas 片段

```json
{
  "nodes": [
    {
      "id": "note-spatial-anchoring",
      "type": "file",
      "file": "notes/spatial-anchoring.md",
      "x": 120,
      "y": 80,
      "width": 340,
      "height": 220
    }
  ],
  "edges": []
}
```

---

## 结语

如果以上每一项——从摄影图与 SVG 示意图、嵌套引用、表格对齐、长行代码块，到点击 [[notes/canvas-layout-heuristics|Canvas Layout Heuristics]] 后右侧白板卡片的平滑出现——在浅色和深色模式下都清晰舒适，那么当前 Markdown 渲染链路就已经具备良好的阅读完成度。
