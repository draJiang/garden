---
title: Designing Calm Interfaces
date: "2025-06-02"
summary: Observations on spacing, neutral palettes, and micro-interactions in desktop-inspired web tools.
hidden: true
---

在信息密集的工具类界面里，“安静”是一种稀缺品质。

参考 Quipu 客户端的界面语言，有几个小细节特别值得在 Web 端保留：

1. **统一的 40px 顶部工具栏**：让侧边栏、正文和白板对齐在同一条水平基线上。
2. **细微的 1px 边界线**：用中性灰阶区分层级，避免过重的阴影堆叠。
3. **可预测的选中状态**：侧边栏选中项使用温和的背景高亮，分栏拖拽条仅在悬停或拖动时呈现选区蓝。
4. **完全离线的系统字体栈**：不依赖远程字体加载，首屏立刻呈现清晰的字形。

> 界面的克制，是为了让内容成为画面中唯一的主角。
