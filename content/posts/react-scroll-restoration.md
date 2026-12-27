---
id: "b6c81cc6-3b9f-4dc4-a19c-eb0ece5da66d"
title: "React 页面跳转自动定位到顶部且返回时保留之前的位置"
date: "2022-11-15"
createdTime: "2022-11-15T01:33:10.320Z"
updatedTime: "2023-02-22T18:07:05.518Z"
category: "工具效率与思考"
maturity: "evergreen"
---

## 背景

在做交互设计时从没想过简单的页面跳转也有这么多细节需要设计，就像[@迪鲁宾说的](https://juejin.cn/post/7068110334636064798)

> 构建深思熟虑的、有创意的UI是很困难的。即使是优秀的UX/UI设计，也无法讲述一个网络应用的全部故事。
>
> 因为它们只是内在动态事物的静态表现，所以要由开发者来使设计变得生动，当然，这意味着要考虑到所有可能的状态。

在开发网站[[notes/b81a2f54-ec5b-4de0-9e97-ab841c0e18f9|使用 Heptabase 管理数字花园]]过程中就遇到了页面跳转后的 Y 轴位置问题

- 打开新页面不是定位在顶部

- 返回上一页不是停留在之前离开的位置

原因大概是 React 单页面应用会记住上一页的位置，从用户体验角度出发是很糟糕的体验。

搜索了一堆方法发现都不起作用，或体验总是存在瑕疵，后来发现 `window.history.scrollRestoratio` 属性，这个属性可以控制页面之间导航的位置，默认是 `auto` ，当设置成 `manual` 时可以对导航行为进行自定义。

## 解决思路

- 通过设置 `window.history.scrollRestoratio = ‘manual‘` 开启手动控制导航行为。

- 在「跳转到新页面」、「返回上一页」时记录跳转类型

- 父级组件根据跳转类型决定页面 Y 轴定位的位置

  - 跳转新页面：定位到页面顶部

  - 返回上一页：定位到之前离开的位置

    - 使用 `sessionStorage` 存取页面位置

## 具体步骤

先介绍一下文章主页的架构

```javascript
Post.js 
- Nav.js // 导航栏
- Container.js // 文章内容
```

定义一下什么是「跳转到新页面」

- 点击文章中的超链接

- 点击文章底部的反向链接

其他情况按「返回上一页」处理。正好上述 2 个事件都可以监听到，其中 `Link` 元素的点击事件如果绑定在 `Link` 或父元素上，由于页面跳转则事件不会执行，解决办法是在子元素上绑定

```javascript
// Container.js
<Link key={backLink.id} to={{ pathname: '/post/' + backLink.id }} >
    <span key={backLink.id} onClick={handleBackLinkClick}>
        {backLink.title}
    </span>
</Link>
```

Link 点击事件

```javascript
// Container.js
const handleBackLinkClick = () => {
    console.log('handleBackLinkClick');

    // 记录跳转类型
    sessionStorage.setItem('nav_type', 0)
    // 记录当前滚动的位置
    sessionStorage.setItem('scrollY', window.scrollY)

}
```

由于子组件更新必然触发父组件更新，当页面跳转后父组件可以监听到，然后根据跳转类型决定页面 Y 轴位置

```javascript
// Post.js
useEffect(()=>{

  if (nav_type > -1) {
      // 点击了 span 或 backLink

      setTimeout(() => {
          window.scrollTo({
              top:0,
              left:0,
              behavior:'auto'
          });
      }, 10);

      // window.scrollTo(0, 0);

      // 重置 nav_type
      sessionStorage.setItem('nav_type', -1)
  } else {

      // 返回上一页
      setTimeout(() => {

          window.scrollTo({
              top:sessionStorage.getItem('scrollY'),
              left:0,
              behavior:'auto'
          });

          // window.scrollTo(0, sessionStorage.getItem('scrollY'));

      }, 10);

})
```

`setTimeout` 是保证新页面载入后再执行 Y 轴定位，避免在旧页面完成定位导致新页面不再定位。

目前体验基本是所有试过的方法中最好的，唯一的瑕疵就是偶尔还是能看到轻微的闪动（快速地从默认位置定位到顶部造成的）。
