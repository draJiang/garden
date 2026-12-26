---
title: Canvas Layout Heuristics
color: green
---

在白板当前视野中插入新卡片时，遵循三条简单的空间规则：

1. **落点在当前视野中央**：不强行跳回画布原点或重算全局缩放。
2. **连续插入自动错位**：若中心点附近已有卡片，按 `(28px, 28px)` 阶梯偏移，避免完全重叠。
3. **无损 JSON Canvas 回写**：以标准 `type: "file"` 节点写入，导出 `.canvas` 可直接被 Quipu 与 Obsidian 识别。
