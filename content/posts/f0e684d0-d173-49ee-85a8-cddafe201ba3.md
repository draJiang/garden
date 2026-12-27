---
id: "f0e684d0-d173-49ee-85a8-cddafe201ba3"
title: "flomo2Heptabase 📡"
date: "2022-11-13"
createdTime: "2022-11-13T07:21:25.883Z"
updatedTime: "2023-02-22T18:07:05.518Z"
category: "工具效率与思考"
maturity: "evergreen"
---

将 flomo 的笔记导入 Heptabase

项目地址：[https://github.com/draJiang/flomo2Heptabase](https://github.com/draJiang/flomo2Heptabase)

## 支持的效果

- [x] 将 flomo 笔记以 md 格式保存到本地

- [x] 笔记：双向链接

- [x] 笔记：标签

- [x] 笔记：图片

小概率出现链接未被正确识别的情况

## 使用方法

1. 通过浏览器访问 flomo，获取 `cookie` 和 `token`

   ![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20220729200303.png)

2. 将 `cookie` 和 `token`添加到 `.py` 文件中，设置导出的 md 文件保存的本地路径

3. 安装第三方库

   ```python
   pip install html2text
   pip install urlextract
   ```

4. 运行脚本

5. 在 Hepta 中选择「导入 Obsidian 文件」

   ![](https://jiangzilong-image.oss-cn-beijing.aliyuncs.com/uPic/Company/20220729202244.png)

6. 选择前面导出的 md 文件即可
